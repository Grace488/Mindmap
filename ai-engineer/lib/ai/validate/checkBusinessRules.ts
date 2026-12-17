import { LIMITS } from "../config";
import type { MindMapTree, TreeNode } from "../types";
import { NormalizeFailure } from "./errors";

export function assertTree(tree: MindMapTree): void {
  if (!tree || typeof tree !== "object" || !tree.root || typeof tree.root !== "object") {
    throw new NormalizeFailure("Pohon harus memiliki satu root.");
  }
  if (Object.keys(tree).length !== 1) {
    throw new NormalizeFailure("Pohon harus memiliki tepat satu root.");
  }

  const ids = new Set<string>();
  let nodeCount = 0;

  const visit = (node: TreeNode, depth: number, parentId: string | null, seenPath: Set<string>): void => {
    if (!node || typeof node !== "object") throw new NormalizeFailure("Node pohon tidak valid.");
    if (node.id === "") throw new NormalizeFailure("Node memiliki ID kosong.");
    if (depth === 1 && node.id !== "root") throw new NormalizeFailure("Root harus memiliki ID root.");
    if (ids.has(node.id)) throw new NormalizeFailure(`ID node duplikat: ${node.id}.`);
    if (seenPath.has(node.id)) throw new NormalizeFailure("Pohon mengandung siklus.");

    ids.add(node.id);
    nodeCount += 1;
    if (depth > LIMITS.MAX_DEPTH) throw new NormalizeFailure("Kedalaman pohon melebihi batas.");
    if (nodeCount > LIMITS.MAX_NODES) throw new NormalizeFailure("Jumlah node melebihi batas.");

    if (typeof node.label !== "string" || node.label.trim().length === 0) {
      throw new NormalizeFailure("Node memiliki label kosong.");
    }
    if (node.label.length > LIMITS.MAX_LABEL_CHARS) {
      throw new NormalizeFailure("Label node melebihi batas karakter.");
    }
    if (typeof node.description !== "string" || node.description.length > LIMITS.MAX_DESC_CHARS) {
      throw new NormalizeFailure("Deskripsi node tidak valid atau melebihi batas karakter.");
    }
    if (!Array.isArray(node.children)) throw new NormalizeFailure("Children node harus berupa array.");

    if (parentId !== null) {
      if (!ids.has(parentId)) throw new NormalizeFailure("Parent node tidak valid.");
    }

    const nextSeen = new Set(seenPath);
    nextSeen.add(node.id);
    for (const child of node.children) visit(child, depth + 1, node.id, nextSeen);
  };

  visit(tree.root, 1, null, new Set<string>());
}
