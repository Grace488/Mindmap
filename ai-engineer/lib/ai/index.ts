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