import { AppError } from '@/lib/errors';
import type { FlatMindMapNode, PositionedMindMapTreeNode } from '@/types/mindmap';

/**
 * Merakit kembali array node datar dari database menjadi struktur pohon menggunakan parentId & orderIndex.
 */
export function reassembleTreeFromNodes(nodes: FlatMindMapNode[]): PositionedMindMapTreeNode {
  if (nodes.length === 0) {
    throw new AppError('NOT_FOUND', 'Proyek tidak memiliki node mind map.');
  }

  const roots = nodes.filter((n) => n.parentId === null);
  if (roots.length !== 1) {
    throw new AppError(
      'DB_ERROR',
      'Struktur data node proyek tidak konsisten (root tidak tunggal).',
    );
  }

  const childrenByParent = new Map<string, FlatMindMapNode[]>();
  for (const node of nodes) {
    if (node.parentId !== null) {
      const list = childrenByParent.get(node.parentId) ?? [];
      list.push(node);
      childrenByParent.set(node.parentId, list);
    }
  }

  for (const list of childrenByParent.values()) {
    list.sort((a, b) => a.orderIndex - b.orderIndex);
  }

  const visited = new Set<string>();

  const buildNode = (flat: FlatMindMapNode): PositionedMindMapTreeNode => {
    if (visited.has(flat.id)) {
      throw new AppError('DB_ERROR', 'Terdeteksi siklus referensi pada data node proyek.');
    }
    visited.add(flat.id);

    const children = (childrenByParent.get(flat.id) ?? []).map(buildNode);
    return {
      id: flat.id,
      parentId: flat.parentId,
      label: flat.label,
      description: flat.description,
      nodeType: flat.parentId === null ? 'root' : children.length > 0 ? 'branch' : 'leaf',
      position: flat.position,
      orderIndex: flat.orderIndex,
      children,
    };
  };

  return buildNode(roots[0]!);
}
