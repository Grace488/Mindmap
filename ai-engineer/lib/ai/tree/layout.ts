import type { MindMapTree, TreeNode } from "../types";

export interface NodePosition {
  x: number;
  y: number;
}

export interface LayoutOptions {
  horizontalSpacing?: number;
  leafVerticalSpacing?: number;
}

export interface ExpansionLayoutOptions {
  horizontalSpacing?: number;
  verticalSpacing?: number;
}

const DEFAULT_HORIZONTAL_SPACING = 280;
const DEFAULT_LEAF_VERTICAL_SPACING = 90;

/** Posisi ini hanya layout awal; frontend boleh menghitung ulang layout sendiri. */
export function layoutTree(
  tree: MindMapTree,
  opts: LayoutOptions = {},
): Map<string, NodePosition> {
  const horizontalSpacing = opts.horizontalSpacing ?? DEFAULT_HORIZONTAL_SPACING;
  const leafVerticalSpacing = opts.leafVerticalSpacing ?? DEFAULT_LEAF_VERTICAL_SPACING;
  const positions = new Map<string, NodePosition>();
  let nextLeafY = 0;

  const place = (node: TreeNode, depth: number): number => {
    let y: number;
    if (node.children.length === 0) {
      y = nextLeafY;
      nextLeafY += leafVerticalSpacing;
    } else {
      const childYs = node.children.map((child) => place(child, depth + 1));
      const firstChildY = childYs[0];
      const lastChildY = childYs.at(-1);
      if (firstChildY === undefined || lastChildY === undefined) {
        throw new Error("Tidak dapat menghitung posisi node tanpa posisi anak.");
      }
      y = (firstChildY + lastChildY) / 2;
    }

    positions.set(node.id, { x: depth * horizontalSpacing, y });
    return y;
  };

  place(tree.root, 0);
  return positions;
}

/** Menempatkan saran di kanan node; frontend tetap bebas menghitung ulang layout. */
export function layoutExpansion(
  parent: NodePosition,
  existingChildrenPositions: NodePosition[],
  count: number,
  opts: ExpansionLayoutOptions = {},
): NodePosition[] {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError("count harus berupa bilangan bulat non-negatif.");
  }

  const horizontalSpacing = opts.horizontalSpacing ?? DEFAULT_HORIZONTAL_SPACING;
  const verticalSpacing = opts.verticalSpacing ?? DEFAULT_LEAF_VERTICAL_SPACING;
  const x = parent.x + horizontalSpacing;

  if (count === 0) return [];

  const occupiedYs = new Set(
    existingChildrenPositions
      .filter((position) => position.x === x)
      .map((position) => position.y),
  );

  let startY: number;
  if (existingChildrenPositions.length > 0) {
    const lowestY = Math.max(...existingChildrenPositions.map((position) => position.y));
    startY = lowestY + verticalSpacing;
  } else {
    startY = parent.y - ((count - 1) * verticalSpacing) / 2;
  }

  const positions: NodePosition[] = [];
  let candidateY = startY;
  while (positions.length < count) {
    if (!occupiedYs.has(candidateY)) {
      positions.push({ x, y: candidateY });
      occupiedYs.add(candidateY);
    }
    candidateY += verticalSpacing;
  }

  return positions;
}