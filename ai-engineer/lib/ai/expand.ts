import { performance } from "node:perf_hooks";
import { getEnv, LIMITS, MOCK_DELAY_MS } from "./config";
import { AiError, isAiError } from "./errors";
import { createLlmClient, type LlmClient } from "./llm/client";
import { buildExpandPrompt } from "./prompts/expand";
import { buildRepairPrompt } from "./prompts/repair";
import { buildExpandJsonSchema, ExpandInputSchema } from "./schema";
import type { ExpandInput, ExpandResult, TreeNode } from "./types";
import { extractJson } from "./validate/extractJson";
import { NormalizeFailure, ParseFailure } from "./validate/errors";
import { normalizeSuggestions } from "./validate/normalizeExpand";
import { getMockExpand } from "./mock/index";

export interface ExpandDependencies {
  client?: LlmClient;
}

const DEEPEST_NODE_MESSAGE = "Node sudah berada di tingkat terdalam dan tidak dapat dikembangkan lagi.";

function sanitizeText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[\t\f\v ]+/g, " ")
    .replace(/ *\r?\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function validateInput(input: ExpandInput): ExpandInput {
  const parsed = ExpandInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new AiError("EXPAND_INVALID_NODE", "Expansion input tidak valid.");
  }

  const sanitizedLabel = sanitizeText(parsed.data.node.label);
  if (!parsed.data.node.id.trim() || !sanitizedLabel) {
    throw new AiError("EXPAND_INVALID_NODE");
  }

  if (parsed.data.ancestors.length + 1 >= LIMITS.MAX_DEPTH) {
    throw new AiError("EXPAND_INVALID_NODE", "Node berada di kedalaman maksimum.", DEEPEST_NODE_MESSAGE);
  }

  return {
    ...parsed.data,
    node: {
      ...parsed.data.node,
      id: parsed.data.node.id.trim(),
      label: sanitizedLabel,
      description: sanitizeText(parsed.data.node.description),
    },
    instruction: parsed.data.instruction === undefined
      ? undefined
      : sanitizeText(parsed.data.instruction),
    ancestors: parsed.data.ancestors.map(sanitizeText),
    existingChildren: parsed.data.existingChildren.map(sanitizeText),
    avoidLabels: parsed.data.avoidLabels?.map(sanitizeText),
    mapTitle: parsed.data.mapTitle === undefined ? undefined : sanitizeText(parsed.data.mapTitle),
  };
}

function isOutputFailure(error: unknown): error is ParseFailure | NormalizeFailure {
  return error instanceof ParseFailure || error instanceof NormalizeFailure;
}

function summarizeFailure(error: ParseFailure | NormalizeFailure): string {
  return error.message;
}

function toAiError(error: unknown): AiError {
  if (isAiError(error)) return error;
  return new AiError("AI_UNAVAILABLE", error instanceof Error ? error.message : "Unexpected AI failure.");
}

function normalizeResponse(
  raw: string,
  nodeAndAncestors: string[],
  existingChildren: string[],
  avoidLabels?: string[],
): { suggestions: TreeNode[]; normalized: boolean } {
  const parsed = extractJson(raw);
  const suggestions = normalizeSuggestions(
    parsed,
    [...nodeAndAncestors, ...existingChildren],
    avoidLabels,
  );
  const canonicalInput = JSON.stringify(parsed);
  const canonicalOutput = JSON.stringify({ suggestions });
  return { suggestions, normalized: canonicalInput !== canonicalOutput };
}

export async function expandNode(
  input: ExpandInput,
  deps: ExpandDependencies = {},
): Promise<ExpandResult> {
  const startedAt = performance.now();
  const validatedInput = validateInput(input);
  let environment: ReturnType<typeof getEnv>;
  try {
    environment = getEnv({ requireApiKey: deps.client === undefined });
  } catch (error) {
    throw toAiError(error);
  }

  if (environment.mock) {
    await new Promise<void>((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
    try {
      const result = getMockExpand(validatedInput);
      return {
        ...result,
        meta: {
          ...result.meta,
          durationMs: performance.now() - startedAt,
          mocked: true,
        },
      };
    } catch (error) {
      throw toAiError(error);
    }
  }

  let client: LlmClient;
  try {
    client = deps.client ?? createLlmClient();
  } catch (error) {
    throw toAiError(error);
  }

  const prompt = buildExpandPrompt(validatedInput);
  const jsonSchema = buildExpandJsonSchema();
  const timeoutMs = environment.timeoutMs;
  let firstResponse;
  try {
    firstResponse = await client.completeJson({ ...prompt, jsonSchema, timeoutMs });
  } catch (error) {
    throw toAiError(error);
  }

  let suggestions: TreeNode[];
  let normalized = false;
  let repairUsed = false;
  try {
    const result = normalizeResponse(
      firstResponse.text,
      [validatedInput.node.label, ...validatedInput.ancestors],
      validatedInput.existingChildren,
      validatedInput.avoidLabels,
    );
    suggestions = result.suggestions;
    normalized = result.normalized;
  } catch (error) {
    if (!isOutputFailure(error)) throw toAiError(error);
    if (LIMITS.MAX_LLM_CALLS_PER_REQUEST < 2) {
      throw new AiError("AI_INVALID_OUTPUT", summarizeFailure(error));
    }

    repairUsed = true;
    let repairedResponse;
    try {
      repairedResponse = await client.completeJson({
        ...buildRepairPrompt(firstResponse.text, summarizeFailure(error)),
        jsonSchema,
        timeoutMs,
      });
    } catch (repairError) {
      throw toAiError(repairError);
    }

    try {
      const result = normalizeResponse(
        repairedResponse.text,
        [validatedInput.node.label, ...validatedInput.ancestors],
        validatedInput.existingChildren,
        validatedInput.avoidLabels,
      );
      suggestions = result.suggestions;
      normalized = result.normalized;
      return {
        suggestions,
        meta: {
          model: repairedResponse.model || firstResponse.model,
          repaired: true,
          durationMs: performance.now() - startedAt,
          mocked: false,
        },
      };
    } catch (repairError) {
      if (!isOutputFailure(repairError)) throw toAiError(repairError);
      throw new AiError("AI_INVALID_OUTPUT", summarizeFailure(repairError));
    }
  }

  return {
    suggestions,
    meta: {
      model: firstResponse.model,
      repaired: repairUsed || normalized,
      durationMs: performance.now() - startedAt,
      mocked: false,
    },
  };
}
