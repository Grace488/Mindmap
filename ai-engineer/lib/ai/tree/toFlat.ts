import type { FlatNode, MindMapTree, TreeNode } from "../types";
import { layoutTree, type NodePosition } from "./layout";

export function treeToFlatNodes(
  tree: MindMapTree,
  positions?: Map<string, NodePosition>,
): FlatNode[] {
  const resolvedPositions = positions ?? layoutTree(tree);
  const flatNodes: FlatNode[] = [];

  const visit = (
    node: TreeNode,
    parentId: string | null,
    orderIndex: number,
    isRoot: boolean,
  ): void => {
    const position = resolvedPositions.get(node.id) ?? { x: 0, y: 0 };
    flatNodes.push({
      node_id: node.id,
      parent_id: parentId,
      label: node.label,
      description: node.description,
      node_type: isRoot ? "root" : node.children.length === 0 ? "leaf" : "branch",
      order_index: orderIndex,
      position_x: position.x,
      position_y: position.y,
    });

    node.children.forEach((child, index) => visit(child, node.id, index, false));
  };

  visit(tree.root, null, 0, true);
  return flatNodes;
}