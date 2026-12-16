import type { MindMapTreeNode, NodeType, PositionedMindMapTreeNode } from '@/types/mindmap';

const HORIZONTAL_STEP = 280;
const VERTICAL_GAP = 110;

function countLeaves(node: MindMapTreeNode): number {
  if (node.children.length === 0) {
    return 1;
  }
  return node.children.reduce((sum, child) => sum + countLeaves(child), 0);
}

function layoutRecursive(
  node: MindMapTreeNode,
  parentId: string | null,
  depth: number,
  orderIndex: number,
  yStart: number,
): { positioned: PositionedMindMapTreeNode; span: number } {
  const leafCount = countLeaves(node);
  const totalSpan = leafCount * VERTICAL_GAP;
  const x = depth * HORIZONTAL_STEP;

  const nodeType: NodeType =
    parentId === null ? 'root' : node.children.length > 0 ? 'branch' : 'leaf';

  if (node.children.length === 0) {
    const y = Math.round(yStart + totalSpan / 2);
    return {
      positioned: {
        id: node.id,
        parentId,
        label: node.label,
        description: node.description,
        nodeType,
        position: { x, y },
        orderIndex,
        children: [],
      },
      span: totalSpan,
    };
  }

  let cursorY = yStart;
  const positionedChildren: PositionedMindMapTreeNode[] = [];

  for (let i = 0; i < node.children.length; i += 1) {
    const child = node.children[i]!;
    const result = layoutRecursive(child, node.id, depth + 1, i, cursorY);
    positionedChildren.push(result.positioned);
    cursorY += result.span;
  }

  const firstChild = positionedChildren[0]!;
  const lastChild = positionedChildren[positionedChildren.length - 1]!;
  const centerY = Math.round((firstChild.position.y + lastChild.position.y) / 2);

  return {
    positioned: {
      id: node.id,
      parentId,
      label: node.label,
      description: node.description,
      nodeType,
      position: { x, y: centerY },
      orderIndex,
      children: positionedChildren,
    },
    span: totalSpan,
  };
}

/**
 * Menghitung posisi awal (x, y) setiap node pada pohon mind map agar tidak tumpang tindih.
 * Node root dipusatkan di koordinat (0, 0).
 */
export function applyTreeLayout(root: MindMapTreeNode): PositionedMindMapTreeNode {
  const { positioned } = layoutRecursive(root, null, 0, 0, 0);
  const offsetX = -positioned.position.x;
  const offsetY = -positioned.position.y;

  const shift = (node: PositionedMindMapTreeNode): PositionedMindMapTreeNode => ({
    ...node,
    position: {
      x: node.position.x + offsetX,
      y: node.position.y + offsetY,
    },
    children: node.children.map(shift),
  });

  return shift(positioned);
}
