import sampleMindmapFixture from '../../../fixtures/sample-mindmap.json';
import { limits } from '@/config/limits';
import { AppError } from '@/lib/errors';
import { sanitizeDescription, sanitizeInlineText } from '@/lib/sanitize';
import { LLM_MINDMAP_JSON_SCHEMA, LlmTreeOutputSchema } from '@/schemas/llm-output';
import type { ValidatedExpandInput } from '@/schemas/expand';
import type { ValidatedGenerateInput } from '@/schemas/generate';
import { flattenPositionedTree } from '@/services/graph/flatten';
import { applyTreeLayout } from '@/services/graph/layout';
import { normalizeAndValidateLlmTree } from '@/services/graph/validate-tree';
import type {
  FlatMindMapNode,
  MapType,
  MindMapEdge,
  PositionedMindMapTreeNode,
} from '@/types/mindmap';
import { parseLlmOutputWithRepair } from './parse-repair';
import { buildExpandPrompts, buildGeneratePrompts } from './prompts';
import type { LLMProvider } from './provider';

export type GenerationOutcomeStatus = 'success' | 'repaired' | 'fallback';

export interface GenerateMindMapResult {
  root: PositionedMindMapTreeNode;
  nodes: FlatMindMapNode[];
  edges: MindMapEdge[];
  meta: {
    mapType: MapType;
    truncated: boolean;
    fallback: boolean;
    model: string;
    totalNodes: number;
    maxDepthReached: number;
  };
  logStatus: GenerationOutcomeStatus;
}

export interface ExpandChildPreview {
  id: string;
  label: string;
  description: string;
  children: [];
}

export interface ExpandMindMapResult {
  children: ExpandChildPreview[];
  meta: {
    fallback: boolean;
    model: string;
  };
  logStatus: GenerationOutcomeStatus;
}

export interface GeneratorRuntimeOptions {
  timeoutMs?: number;
  maxRepairAttempts?: number;
  fallbackEnabled?: boolean;
}

function buildFallbackGenerateResult(mapType: MapType): GenerateMindMapResult {
  const parsed = LlmTreeOutputSchema.parse(sampleMindmapFixture);
  const normalized = normalizeAndValidateLlmTree(parsed.root);
  const positionedRoot = applyTreeLayout(normalized.root);
  const flattened = flattenPositionedTree(positionedRoot);

  return {
    ...flattened,
    meta: {
      mapType,
      truncated: normalized.truncated,
      fallback: true,
      model: 'fixture:sample-mindmap',
      totalNodes: normalized.totalNodes,
      maxDepthReached: normalized.maxDepthReached,
    },
    logStatus: 'fallback',
  };
}

/**
 * Menghasilkan mind map terstruktur dari input yang sudah divalidasi & dibersihkan.
 */
export async function generateMindMap(
  input: ValidatedGenerateInput,
  providerOrFactory: LLMProvider | (() => LLMProvider),
  options: GeneratorRuntimeOptions = {},
): Promise<GenerateMindMapResult> {
  const timeoutMs = options.timeoutMs ?? limits.llmTimeoutMs;
  const maxRepairAttempts = options.maxRepairAttempts ?? limits.llmMaxRepairAttempts;
  const fallbackEnabled = options.fallbackEnabled ?? limits.llmFallbackEnabled;

  const { system, user } = buildGeneratePrompts({
    title: input.title,
    text: input.text,
    mapType: input.mapType,
  });

  try {
    const provider =
      typeof providerOrFactory === 'function' ? providerOrFactory() : providerOrFactory;

    const initialRaw = await provider.generateJSON({
      system,
      user,
      schema: LLM_MINDMAP_JSON_SCHEMA,
      timeoutMs,
    });

    const { output, repaired } = await parseLlmOutputWithRepair({
      initialRaw,
      provider,
      systemPrompt: system,
      schema: LLM_MINDMAP_JSON_SCHEMA,
      timeoutMs,
      maxRepairAttempts,
    });

    const normalized = normalizeAndValidateLlmTree(output.root);
    const positionedRoot = applyTreeLayout(normalized.root);
    const flattened = flattenPositionedTree(positionedRoot);

    return {
      ...flattened,
      meta: {
        mapType: input.mapType,
        truncated: normalized.truncated,
        fallback: false,
        model: provider.modelName,
        totalNodes: normalized.totalNodes,
        maxDepthReached: normalized.maxDepthReached,
      },
      logStatus: repaired ? 'repaired' : 'success',
    };
  } catch (err) {
    if (
      fallbackEnabled &&
      err instanceof AppError &&
      (err.code === 'LLM_UNAVAILABLE' ||
        err.code === 'LLM_TIMEOUT' ||
        err.code === 'LLM_INVALID_OUTPUT')
    ) {
      return buildFallbackGenerateResult(input.mapType);
    }
    throw err;
  }
}

/**
 * Menghasilkan 3 sampai 6 node anak baru sebagai pratinjau tanpa menulis ke database.
 */
export async function expandMindMapNode(
  input: ValidatedExpandInput,
  provider: LLMProvider,
  options: GeneratorRuntimeOptions = {},
): Promise<ExpandMindMapResult> {
  const timeoutMs = options.timeoutMs ?? limits.llmTimeoutMs;
  const maxRepairAttempts = options.maxRepairAttempts ?? limits.llmMaxRepairAttempts;

  const { system, user } = buildExpandPrompts(input);

  const initialRaw = await provider.generateJSON({
    system,
    user,
    schema: LLM_MINDMAP_JSON_SCHEMA,
    timeoutMs,
  });

  const { output, repaired } = await parseLlmOutputWithRepair({
    initialRaw,
    provider,
    systemPrompt: system,
    schema: LLM_MINDMAP_JSON_SCHEMA,
    timeoutMs,
    maxRepairAttempts,
  });

  const existingSet = new Set(input.existingChildLabels.map((l) => l.toLowerCase()));
  const seenNew = new Set<string>();
  const children: ExpandChildPreview[] = [];

  for (const rawChild of output.root.children) {
    if (children.length >= limits.expandMaxChildren) {
      break;
    }

    const label = sanitizeInlineText(rawChild.label).slice(0, limits.maxNodeLabelLength).trim();
    if (!label) continue;

    const key = label.toLowerCase();
    if (existingSet.has(key) || seenNew.has(key)) {
      continue;
    }
    seenNew.add(key);

    const description = sanitizeDescription(rawChild.description ?? '')
      .slice(0, limits.maxNodeDescLength)
      .trim();

    children.push({
      id: `tmp_${crypto.randomUUID()}`,
      label,
      description,
      children: [],
    });
  }

  if (children.length < limits.expandMinChildren) {
    throw new AppError(
      'LLM_INVALID_OUTPUT',
      `AI hanya menghasilkan ${children.length} subtopik baru; minimal ${limits.expandMinChildren} diperlukan. Silakan coba lagi dengan instruksi lebih spesifik.`,
    );
  }

  return {
    children,
    meta: {
      fallback: false,
      model: provider.modelName,
    },
    logStatus: repaired ? 'repaired' : 'success',
  };
}
