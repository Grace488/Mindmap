import type {
  FlatMindMapNode,
  MindMapEdge,
  MindMapGraphData,
  PositionedMindMapTreeNode,
} from '@/types/mindmap';

/**
 * Meratakan pohon berposisi menjadi array nodes[] dan edges[] untuk React Flow & DB.
 */
export function flattenPositionedTree(root: PositionedMindMapTreeNode): MindMapGraphData {
  const nodes: FlatMindMapNode[] = [];
  const edges: MindMapEdge[] = [];

  const visit = (node: PositionedMindMapTreeNode) => {
    nodes.push({
      id: node.id,
      parentId: node.parentId,
      label: node.label,
      description: node.description,
      nodeType: node.nodeType,
      position: node.position,
      orderIndex: node.orderIndex,
    });

    if (node.parentId !== null) {
      edges.push({
        id: crypto.randomUUID(),
        source: node.parentId,
        target: node.id,
        relationLabel: '',
      });
    }

    for (const child of node.children) {
      visit(child);
    }
  };

  visit(root);

  return {
    root,
    nodes,
    edges,
  };
}
