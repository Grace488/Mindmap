import { performance } from "node:perf_hooks";
import { getEnv, LIMITS, MOCK_DELAY_MS } from "./config";
import { AiError, isAiError } from "./errors";
import { createLlmClient, type LlmClient } from "./llm/client";
import { buildGeneratePrompt } from "./prompts/generate";
import { buildRepairPrompt } from "./prompts/repair";
import { GenerateInputSchema, buildLlmJsonSchema } from "./schema";
import type { GenerateInput, GenerateResult, MindMapTree, TreeNode } from "./types";
import { assertTree } from "./validate/checkBusinessRules";
import { extractJson } from "./validate/extractJson";
import { NormalizeFailure, ParseFailure } from "./validate/errors";
import { normalizeTree } from "./validate/normalize";
import { layoutTree } from "./tree/layout";
import { treeToFlatNodes } from "./tree/toFlat";
import { getMockGenerate } from "./mock/index";

export interface GenerateDependencies {
  client?: LlmClient;
}

function sanitizeText(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[\t\f\v ]+/g, " ")
    .replace(/ *\r?\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function countTree(tree: MindMapTree): { nodeCount: number; depth: number } {
  let nodeCount = 0;
  let depth = 0;
  const visit = (node: TreeNode, currentDepth: number): void => {
    nodeCount += 1;
    depth = Math.max(depth, currentDepth);
    node.children.forEach((child) => visit(child, currentDepth + 1));
  };
  visit(tree.root, 1);
  return { nodeCount, depth };
}

function summarizeFailure(error: unknown): string {
  if (error instanceof ParseFailure || error instanceof NormalizeFailure) {
    return error.message;
  }
  return "Keluaran tidak sesuai dengan aturan pohon.";
}

function isOutputFailure(error: unknown): error is ParseFailure | NormalizeFailure {
  return error instanceof ParseFailure || error instanceof NormalizeFailure;
}

function mapUnexpectedError(error: unknown): AiError {
  if (isAiError(error)) return error;
  return new AiError("AI_UNAVAILABLE", error instanceof Error ? error.message : "Unexpected AI failure.");
}

function validateInput(input: GenerateInput): GenerateInput {
  if (!input || typeof input !== "object") {
    throw new AiError("INPUT_EMPTY");
  }

  const text = typeof input.text === "string" ? input.text : "";
  if (text.trim().length === 0) throw new AiError("INPUT_EMPTY");

  const sanitizedText = sanitizeText(text);
  if (sanitizedText.length === 0) throw new AiError("INPUT_EMPTY");
  if (sanitizedText.length > LIMITS.MAX_TEXT_CHARS) throw new AiError("INPUT_TOO_LONG");

  if (typeof input.title === "string" && input.title.length > LIMITS.MAX_TITLE_CHARS) {
    throw new AiError("TITLE_TOO_LONG");
  }

  const parsed = GenerateInputSchema.safeParse({
    ...input,
    text: sanitizedText,
  });
  if (!parsed.success) {
    const titleIssue = parsed.error.issues.find((issue) => issue.path[0] === "title");
    if (titleIssue) throw new AiError("TITLE_TOO_LONG");
    const textIssue = parsed.error.issues.find((issue) => issue.path[0] === "text");
    if (textIssue) {
      if (sanitizedText.length > LIMITS.MAX_TEXT_CHARS) throw new AiError("INPUT_TOO_LONG");
      throw new AiError("INPUT_EMPTY");
    }
    throw new AiError("INPUT_EMPTY", "Invalid generate input.");
  }
  return parsed.data;
}

function makeResult(
  input: GenerateInput,
  tree: MindMapTree,
  model: string,
  repaired: boolean,
  durationMs: number,
  mocked: boolean,
): GenerateResult {
  const positions = layoutTree(tree);
  const counts = countTree(tree);
  return {
    title: input.title?.trim() || tree.root.label,
    tree,
    nodes: treeToFlatNodes(tree, positions),
    meta: {
      model,
      repaired,
      durationMs,
      nodeCount: counts.nodeCount,
      depth: counts.depth,
      mocked,
    },
  };
}

export async function generateMindMap(
  input: GenerateInput,
  deps: GenerateDependencies = {},
): Promise<GenerateResult> {
  const startedAt = performance.now();
  const validatedInput = validateInput(input);
  const type = validatedInput.type ?? "summary";
  const normalizedInput: GenerateInput = { ...validatedInput, type };
  let environment: ReturnType<typeof getEnv>;
  try {
    environment = getEnv({ requireApiKey: deps.client === undefined });
  } catch (error) {
    throw mapUnexpectedError(error);
  }

  if (environment.mock) {
    await new Promise<void>((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
    try {
      const mockResult = await getMockGenerate(normalizedInput);
      return {
        ...mockResult,
        meta: {
          ...mockResult.meta,
          durationMs: performance.now() - startedAt,
          mocked: true,
        },
      };
    } catch (error) {
      throw mapUnexpectedError(error);
    }
  }

  let client: LlmClient;
  try {
    client = deps.client ?? createLlmClient();
  } catch (error) {
    throw mapUnexpectedError(error);
  }

  const prompt = buildGeneratePrompt(normalizedInput);
  const jsonSchema = buildLlmJsonSchema(LIMITS.MAX_DEPTH);
  const timeoutMs = environment.timeoutMs;
  let firstResponse;
  try {
    firstResponse = await client.completeJson({ ...prompt, jsonSchema, timeoutMs });
  } catch (error) {
    throw mapUnexpectedError(error);
  }

  let tree: MindMapTree;
  let normalizerRepaired = false;
  let repairUsed = false;
  try {
    const normalized = normalizeTree(extractJson(firstResponse.text));
    assertTree(normalized.tree);
    tree = normalized.tree;
    normalizerRepaired = normalized.repaired;
  } catch (error) {
    if (!isOutputFailure(error)) throw mapUnexpectedError(error);
    if (LIMITS.MAX_LLM_CALLS_PER_REQUEST < 2) {
      throw new AiError("AI_INVALID_OUTPUT", summarizeFailure(error));
    }

    repairUsed = true;
    const repairPrompt = buildRepairPrompt(firstResponse.text, summarizeFailure(error));
    let repairedResponse;
    try {
      repairedResponse = await client.completeJson({
        ...repairPrompt,
        jsonSchema,
        timeoutMs,
      });
    } catch (repairError) {
      throw mapUnexpectedError(repairError);
    }

    try {
      const normalized = normalizeTree(extractJson(repairedResponse.text));
      assertTree(normalized.tree);
      tree = normalized.tree;
      normalizerRepaired = normalized.repaired;
    } catch (repairError) {
      if (!isOutputFailure(repairError)) throw mapUnexpectedError(repairError);
      throw new AiError("AI_INVALID_OUTPUT", summarizeFailure(repairError));
    }

    return makeResult(
      normalizedInput,
      tree,
      repairedResponse.model || firstResponse.model,
      repairUsed || normalizerRepaired,
      performance.now() - startedAt,
      false,
    );
  }

  return makeResult(
    normalizedInput,
    tree,
    firstResponse.model,
    repairUsed || normalizerRepaired,
    performance.now() - startedAt,
    false,
  );
}
