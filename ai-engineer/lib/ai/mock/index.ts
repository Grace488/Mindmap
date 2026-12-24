import { sampleExpansions, sampleTrees } from "../fixtures";
import { treeToFlatNodes } from "../tree/toFlat";
import type { ExpandInput, ExpandResult, GenerateInput, GenerateResult, MindMapType } from "../types";
import { normalizeSuggestions } from "../validate/normalizeExpand";

function resolveType(type: MindMapType | undefined): MindMapType {
  return type ?? "summary";
}

function countTree(tree: GenerateResult["tree"]): { nodeCount: number; depth: number } {
  let nodeCount = 0;
  let depth = 0;
  const visit = (node: GenerateResult["tree"]["root"], currentDepth: number): void => {
    nodeCount += 1;
    depth = Math.max(depth, currentDepth);
    node.children.forEach((child) => visit(child, currentDepth + 1));
  };
  visit(tree.root, 1);
  return { nodeCount, depth };
}

export function getMockGenerate(input: GenerateInput): GenerateResult {
  const type = resolveType(input.type);
  const tree = structuredClone(sampleTrees[type]);
  const nodes = treeToFlatNodes(tree);
  const counts = countTree(tree);

  return {
    title: input.title?.trim() || tree.root.label,
    tree,
    nodes,
    meta: {
      model: "mock",
      repaired: false,
      durationMs: 0,
      nodeCount: counts.nodeCount,
      depth: counts.depth,
      mocked: true,
    },
  };
}

export function getMockExpand(input: ExpandInput): ExpandResult {
  const nodeLabel = input.node.label.trim().toLocaleLowerCase("id-ID");
  const entries = Object.values(sampleExpansions).filter(
    (entry) => entry.nodeLabel.toLocaleLowerCase("id-ID") === nodeLabel,
  );
  if (entries.length === 0) {
    throw new Error(`Fixture expansion tidak tersedia untuk node "${input.node.label}".`);
  }

  const standard = entries.find((entry) => entry.variant === "default") ?? entries[0];
  if (!standard) {
    throw new Error(`Fixture expansion tidak tersedia untuk node "${input.node.label}".`);
  }
  const regenerate = entries.find((entry) => entry.variant === "regenerate");
  const avoid = new Set(
    [...input.existingChildren, ...(input.avoidLabels ?? [])]
      .map((label) => label.trim().toLocaleLowerCase("id-ID")),
  );
  const standardLabels = standard.suggestions.map((suggestion) => suggestion.label.toLocaleLowerCase("id-ID"));
  const shouldRegenerate = regenerate && standardLabels.some((label) => avoid.has(label));
  const selected = shouldRegenerate && regenerate ? regenerate : standard;
  const suggestions = normalizeSuggestions(
    selected.suggestions,
    [input.node.label, ...input.ancestors, ...input.existingChildren],
    input.avoidLabels,
  );

  return {
    suggestions,
    meta: {
      model: "mock",
      repaired: false,
      durationMs: 0,
      mocked: true,
    },
  };
}
