import { flatNodesToTree, treeToFlatNodes } from "../index";
import type { FlatNode, GenerateResult, MindMapTree } from "../types";

export interface MindMapNodeInsert {
  node_id: string;
  mindmap_id: string;
  parent_id: string | null;
  label: string;
  description: string;
  node_type: "root" | "branch" | "leaf";
  order_index: number;
  position_x: number;
  position_y: number;
}

export function mapResultNodesToRows(mindmapId: string, nodes: FlatNode[]): MindMapNodeInsert[] {
  return nodes.map((node) => ({
    node_id: node.node_id,
    mindmap_id: mindmapId,
    parent_id: node.parent_id,
    label: node.label,
    description: node.description,
    node_type: node.node_type,
    order_index: node.order_index,
    position_x: node.position_x,
    position_y: node.position_y,
  }));
}

export function rebuildTreeWhenProjectOpens(rows: Array<{
  node_id: string;
  parent_id: string | null;
  label: string;
  description: string;
  order_index: number;
}>): MindMapTree {
  return flatNodesToTree(rows);
}

export function preparePersistedResult(
  mindmapId: string,
  result: GenerateResult,
): { rows: MindMapNodeInsert[]; tree: MindMapTree } {
  const rows = mapResultNodesToRows(mindmapId, result.nodes);
  const tree = rebuildTreeWhenProjectOpens(result.nodes);

  // Pilihan: simpan ulang posisi node dengan layout yang dihitung ulang.
  const normalizedRows = treeToFlatNodes(tree).map((node) => ({
    node_id: node.node_id,
    mindmap_id: mindmapId,
    parent_id: node.parent_id,
    label: node.label,
    description: node.description,
    node_type: node.node_type,
    order_index: node.order_index,
    position_x: node.position_x,
    position_y: node.position_y,
  }));

  return { rows: normalizedRows, tree };
}
