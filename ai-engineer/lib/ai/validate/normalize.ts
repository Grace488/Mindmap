import { LIMITS } from "../config";
import type { MindMapTree, TreeNode } from "../types";
import { assertTree } from "./checkBusinessRules";
import { NormalizeFailure } from "./errors";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function truncateLabel(label: string): string {
  return label.length > LIMITS.MAX_LABEL_CHARS
    ? `${label.slice(0, LIMITS.MAX_LABEL_CHARS - 1)}…`
    : label;
}

function countNodes(root: TreeNode): number {
  let count = 0;
  const visit = (node: TreeNode): void => {
    count += 1;
    for (const child of node.children) visit(child);
  };
  visit(root);
  return count;
}

function getDepth(root: TreeNode): number {
  let depth = 0;
  const visit = (node: TreeNode, current: number): void => {
    depth = Math.max(depth, current);
    for (const child of node.children) visit(child, current + 1);
  };
  visit(root, 1);
  return depth;
}

export function normalizeTree(input: unknown): {
  tree: MindMapTree;
  repaired: boolean;
  warnings: string[];
} {
  if (!isRecord(input)) throw new NormalizeFailure("Bentuk pohon harus berupa objek.");

  let rootValue: unknown;
  if (Object.prototype.hasOwnProperty.call(input, "root")) {
    const directRootFields = ["label", "id", "description", "children"];
    if (directRootFields.some((field) => Object.prototype.hasOwnProperty.call(input, field))) {
      throw new NormalizeFailure("Lebih dari satu bentuk root ditemukan.");
    }
    rootValue = input.root;
  } else {
    rootValue = input;
  }

  if (!isRecord(rootValue)) throw new NormalizeFailure("Tidak ada root yang valid.");

  const warnings: string[] = [];
  let repaired = false;
  const usedIds = new Set<string>(["root"]);
  const preservedIds = new Set<string>();
  let generatedIndex = 1;

  const collectPreservedIds = (raw: unknown): void => {
    if (!isRecord(raw) || typeof raw.id !== "string") return;
    const id = raw.id.trim();
    if (id && id !== "root") preservedIds.add(id);
    if (Array.isArray(raw.children)) {
      for (const child of raw.children) collectPreservedIds(child);
    }
  };
  collectPreservedIds(rootValue);

  const mergeDuplicateSiblings = (rawChildren: unknown[]): unknown[] => {
    const merged: Record<string, unknown>[] = [];
    const firstByLabel = new Map<string, Record<string, unknown>>();

    for (const child of rawChildren) {
      if (!isRecord(child)) {
        repaired = true;
        warnings.push("Anak yang bukan objek dibuang.");
        continue;
      }

      const rawLabel = typeof child.label === "string" ? child.label.trim() : "";
      if (!rawLabel) {
        repaired = true;
        warnings.push("Node dengan label kosong dibuang beserta turunannya.");
        continue;
      }

      const key = rawLabel.toLocaleLowerCase("id-ID");
      const existing = firstByLabel.get(key);
      if (existing) {
        repaired = true;
        warnings.push(`Saudara berlabel duplikat digabung: ${rawLabel}.`);
        const existingChildren = Array.isArray(existing.children) ? existing.children : [];
        const nextChildren = Array.isArray(child.children) ? child.children : [];
        existing.children = [...existingChildren, ...nextChildren];
        continue;
      }

      const copy = { ...child };
      firstByLabel.set(key, copy);
      merged.push(copy);
    }

    return merged;
  };

  const attachNode = (raw: Record<string, unknown>, isRoot: boolean): TreeNode | null => {
    let label = typeof raw.label === "string" ? raw.label.trim() : "";
    if (!label) {
      repaired = true;
      warnings.push("Node dengan label kosong dibuang beserta turunannya.");
      return null;
    }

    if (label.length > LIMITS.MAX_LABEL_CHARS) {
      label = truncateLabel(label);
      repaired = true;
      warnings.push(`Label dipotong menjadi ${LIMITS.MAX_LABEL_CHARS} karakter.`);
    }

    let description = typeof raw.description === "string" ? raw.description : "";
    if (!Object.prototype.hasOwnProperty.call(raw, "description") || typeof raw.description !== "string") {
      repaired = true;
    }
    if (description.length > LIMITS.MAX_DESC_CHARS) {
      description = description.slice(0, LIMITS.MAX_DESC_CHARS);
      repaired = true;
      warnings.push(`Deskripsi dipotong menjadi ${LIMITS.MAX_DESC_CHARS} karakter.`);
    }

    if (!Object.prototype.hasOwnProperty.call(raw, "children") || !Array.isArray(raw.children)) {
      repaired = true;
    }

    let id: string;
    if (isRoot) {
      if (!Object.prototype.hasOwnProperty.call(raw, "id") || typeof raw.id !== "string" || raw.id.trim() !== "root") {
        repaired = true;
      }
      id = "root";
    } else {
      const sourceId = typeof raw.id === "string" ? raw.id.trim() : "";
      if (!sourceId || sourceId === "root" || usedIds.has(sourceId)) {
        do {
          id = `n${generatedIndex}`;
          generatedIndex += 1;
        } while (usedIds.has(id) || preservedIds.has(id));
        repaired = true;
      } else {
        id = sourceId;
      }
      usedIds.add(id);
    }

    const rawChildren = Array.isArray(raw.children) ? raw.children : [];
    const children: TreeNode[] = [];
    for (const child of mergeDuplicateSiblings(rawChildren)) {
      if (isRecord(child)) {
        const normalized = attachNode(child, false);
        if (normalized) children.push(normalized);
      }
    }

    return { id, label, description, children };
  };

  const root = attachNode(rootValue, true);
  if (!root) throw new NormalizeFailure("Root tidak memiliki label yang valid.");

  const pruneDepth = (node: TreeNode, depth: number): void => {
    if (depth >= LIMITS.MAX_DEPTH) {
      if (node.children.length > 0) {
        node.children = [];
        repaired = true;
        warnings.push(`Cabang di bawah tingkat ${LIMITS.MAX_DEPTH} dipotong.`);
      }
      return;
    }
    for (const child of node.children) pruneDepth(child, depth + 1);
  };
  pruneDepth(root, 1);

  while (countNodes(root) > LIMITS.MAX_NODES) {
    const targetDepth = getDepth(root);
    const deepest: Array<{ parent: TreeNode; index: number }> = [];

    const collect = (node: TreeNode, depth: number): void => {
      for (let index = 0; index < node.children.length; index += 1) {
        const child = node.children[index];
        if (!child) {
          throw new NormalizeFailure("Pohon berisi indeks anak yang tidak valid.");
        }
        if (depth + 1 === targetDepth) deepest.push({ parent: node, index });
        collect(child, depth + 1);
      }
    };
    collect(root, 1);

    if (deepest.length === 0) throw new NormalizeFailure("Pohon tidak dapat dipangkas ke batas maksimum.");
    const last = deepest[deepest.length - 1];
    if (!last) throw new NormalizeFailure("Pohon tidak dapat dipangkas ke batas maksimum.");
    last.parent.children.splice(last.index, 1);
    repaired = true;
    warnings.push("Pohon dipangkas agar tidak melebihi jumlah node maksimum.");
  }

  const tree = { root };
  assertTree(tree);
  return { tree, repaired, warnings };
}
