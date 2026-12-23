export type {
  ExpandInput,
  ExpandResult,
  FlatNode,
  GenerateInput,
  GenerateResult,
  MindMapTree,
  MindMapType,
  TreeNode,
} from "./types";

export { AI_ERROR_MESSAGES, AiError, isAiError } from "./errors";
export type { AiErrorCode } from "./errors";

export { extractJson } from "./validate/extractJson";
export { normalizeTree } from "./validate/normalize";
export { assertTree } from "./validate/checkBusinessRules";
export { normalizeSuggestions } from "./validate/normalizeExpand";
export { ParseFailure, NormalizeFailure } from "./validate/errors";

export { treeToFlatNodes } from "./tree/toFlat";
export { flatNodesToTree, TreeIntegrityError } from "./tree/fromFlat";
export { layoutTree, layoutExpansion } from "./tree/layout";
export type {
  ExpansionLayoutOptions,
  LayoutOptions,
  NodePosition,
} from "./tree/layout";
export type { FlatNodeInput } from "./tree/fromFlat";

export { generateMindMap } from "./generate";
export type { GenerateDependencies } from "./generate";
export { expandNode } from "./expand";
export type { ExpandDependencies } from "./expand";
export { getMockGenerate, getMockExpand } from "./mock/index";
export { createMockClient } from "./mock/mockClient";
export type { MockClientBehavior, MockClientOptions } from "./mock/mockClient";
export { sampleTrees, sampleTexts, sampleExpansions } from "./fixtures";