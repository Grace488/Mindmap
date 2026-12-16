export type MindMapType = "summary" | "brainstorm" | "plan";

export interface TreeNode {
  id: string;
  label: string;
  description: string;
  children: TreeNode[];
}

export interface MindMapTree {
  root: TreeNode;
}

export interface FlatNode {
  node_id: string;
  parent_id: string | null;
  label: string;
  description: string;
  node_type: "root" | "branch" | "leaf";
  order_index: number;
  position_x: number;
  position_y: number;
}

export interface GenerateInput {
  title?: string;
  text: string;
  type?: MindMapType;
}

export interface GenerateResult {
  title: string;
  tree: MindMapTree;
  nodes: FlatNode[];
  meta: {
    model: string;
    repaired: boolean;
    durationMs: number;
    nodeCount: number;
    depth: number;
    mocked: boolean;
  };
}

export interface ExpandInput {
  node: { id: string; label: string; description: string };
  ancestors: string[];
  existingChildren: string[];
  instruction?: string;
  avoidLabels?: string[];
  mapTitle?: string;
}

export interface ExpandResult {
  suggestions: TreeNode[];
  meta: { model: string; repaired: boolean; durationMs: number; mocked: boolean };
}