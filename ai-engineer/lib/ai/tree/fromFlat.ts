import type { FlatNode, MindMapTree, TreeNode } from "../types";

export type FlatNodeInput = Pick<
  FlatNode,
  "node_id" | "parent_id" | "label" | "description" | "order_index"
>;

export class TreeIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TreeIntegrityError";
  }
}

interface IndexedNode {
  row: FlatNodeInput;
  inputIndex: number;
  node: TreeNode;
}

export function flatNodesToTree(nodes: FlatNodeInput[]): MindMapTree {
  const byId = new Map<string, IndexedNode>();

  nodes.forEach((row, inputIndex) => {
    if (!row.node_id || byId.has(row.node_id)) {
      throw new TreeIntegrityError(`BR-04: node_id kosong atau duplikat: "${row.node_id}".`);
    }
    byId.set(row.node_id, {
      row,
      inputIndex,
      node: {
        id: row.node_id,
        label: row.label,
        description: row.description,
        children: [],
      },
    });
  });

  const roots = [...byId.values()].filter(({ row }) => row.parent_id === null);
  if (roots.length !== 1) {
    throw new TreeIntegrityError(`BR-02: harus ada tepat satu root; ditemukan ${roots.length}.`);
  }

  const childrenByParent = new Map<string, IndexedNode[]>();
  for (const entry of byId.values()) {
    const parentId = entry.row.parent_id;
    if (parentId === null) continue;
    if (!byId.has(parentId)) {
      throw new TreeIntegrityError(
        `BR-04: parent_id "${parentId}" untuk node "${entry.row.node_id}" tidak ditemukan.`,
      );
    }
    const siblings = childrenByParent.get(parentId) ?? [];
    siblings.push(entry);
    childrenByParent.set(parentId, siblings);
  }

  // Deteksi siklus di seluruh baris, termasuk komponen yang terpisah dari root.
  const state = new Map<string, "visiting" | "visited">();
  const checkCycle = (id: string): void => {
    const currentState = state.get(id);
    if (currentState === "visiting") {
      throw new TreeIntegrityError(`BR-05: siklus terdeteksi pada node "${id}".`);
    }
    if (currentState === "visited") return;
    state.set(id, "visiting");
    const parentId = byId.get(id)?.row.parent_id;
    if (parentId !== null && parentId !== undefined) checkCycle(parentId);
    state.set(id, "visited");
  };
  for (const id of byId.keys()) checkCycle(id);

  const attach = (entry: IndexedNode): void => {
    const children = childrenByParent.get(entry.row.node_id) ?? [];
    children.sort((left, right) => {
      const orderDifference = left.row.order_index - right.row.order_index;
      return orderDifference || left.inputIndex - right.inputIndex;
    });
    entry.node.children = children.map((child) => child.node);
    for (const child of children) attach(child);
  };

  const root = roots[0];
  if (!root) {
    throw new TreeIntegrityError("BR-04: root mind map tidak ditemukan.");
  }
  attach(root);

  // Pastikan tak ada komponen terpisah yang tidak terjangkau dari satu-satunya root.
  let attachedCount = 0;
  const countAttached = (node: TreeNode): void => {
    attachedCount += 1;
    node.children.forEach(countAttached);
  };
  countAttached(root.node);
  if (attachedCount !== byId.size) {
    throw new TreeIntegrityError("BR-04: ada node yang tidak terhubung ke root.");
  }

  return { root: root.node };
}