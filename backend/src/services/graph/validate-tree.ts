import { limits } from '@/config/limits';
import { AppError } from '@/lib/errors';
import { sanitizeDescription, sanitizeInlineText } from '@/lib/sanitize';
import type { FlatMindMapNode, MindMapEdge, MindMapTreeNode, NodeType } from '@/types/mindmap';

export interface TreeNormalizationOptions {
  maxNodes?: number;
  maxDepth?: number;
  maxLabelLength?: number;
  maxDescLength?: number;
}

export interface NormalizedTreeResult {
  root: MindMapTreeNode;
  truncated: boolean;
  totalNodes: number;
  maxDepthReached: number;
}

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength).trim();
}

/**
 * Mensterilkan pohon keluaran LLM, mengganti semua ID dengan UUID unik dari backend,
 * menghapus duplikasi label saudara, serta memangkas secara deterministik bila melebihi
 * batas kedalaman (maks 4) atau jumlah node (maks 50).
 */
export function normalizeAndValidateLlmTree(
  rawRoot: MindMapTreeNode,
  options: TreeNormalizationOptions = {},
): NormalizedTreeResult {
  const maxNodes = options.maxNodes ?? limits.maxNodesPerGeneration;
  const maxDepth = options.maxDepth ?? limits.maxTreeDepth;
  const maxLabelLength = options.maxLabelLength ?? limits.maxNodeLabelLength;
  const maxDescLength = options.maxDescLength ?? limits.maxNodeDescLength;

  const rootLabel = truncateText(sanitizeInlineText(rawRoot.label), maxLabelLength);
  if (rootLabel.length === 0) {
    throw new AppError(
      'LLM_INVALID_OUTPUT',
      'AI menghasilkan node utama tanpa label yang valid. Silakan coba lagi.',
    );
  }

  const rootNode: MindMapTreeNode = {
    id: crypto.randomUUID(),
    label: rootLabel,
    description: truncateText(sanitizeDescription(rawRoot.description ?? ''), maxDescLength),
    children: [],
  };

  let truncated = false;
  let totalNodes = 1;
  let maxDepthReached = 1;

  interface QueueItem {
    source: MindMapTreeNode;
    target: MindMapTreeNode;
    depth: number;
  }

  const queue: QueueItem[] = [{ source: rawRoot, target: rootNode, depth: 1 }];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;

    const rawChildren = current.source.children ?? [];
    if (rawChildren.length === 0) continue;

    if (current.depth >= maxDepth) {
      truncated = true;
      continue;
    }

    const seenSiblingLabels = new Set<string>();

    for (const rawChild of rawChildren) {
      if (totalNodes >= maxNodes) {
        truncated = true;
        break;
      }

      const childLabel = truncateText(sanitizeInlineText(rawChild.label), maxLabelLength);
      if (childLabel.length === 0) {
        continue;
      }

      const normalizedKey = childLabel.toLowerCase();
      if (seenSiblingLabels.has(normalizedKey)) {
        continue;
      }
      seenSiblingLabels.add(normalizedKey);

      const nextDepth = current.depth + 1;
      const childNode: MindMapTreeNode = {
        id: crypto.randomUUID(),
        label: childLabel,
        description: truncateText(sanitizeDescription(rawChild.description ?? ''), maxDescLength),
        children: [],
      };

      current.target.children.push(childNode);
      totalNodes += 1;
      if (nextDepth > maxDepthReached) {
        maxDepthReached = nextDepth;
      }

      queue.push({
        source: rawChild,
        target: childNode,
        depth: nextDepth,
      });
    }
  }

  return {
    root: rootNode,
    truncated,
    totalNodes,
    maxDepthReached,
  };
}

/**
 * Memvalidasi daftar node datar dan edge (BR-02..BR-05, BR-09) serta menormalkan nodeType.
 * Menjamin tepat satu root, ID unik, parentId valid, tidak ada siklus, dan edge valid.
 */
export function validateFlatGraph(
  nodes: FlatMindMapNode[],
  edges: MindMapEdge[],
  options: { maxNodes?: number; maxDepth?: number } = {},
): { nodes: FlatMindMapNode[]; edges: MindMapEdge[] } {
  const maxNodes = options.maxNodes ?? limits.maxNodesPerGeneration;
  const maxDepth = options.maxDepth ?? limits.maxTreeDepth;

  if (nodes.length === 0) {
    throw new AppError('VALIDATION_ERROR', 'Mind map harus memiliki minimal satu node root.');
  }

  if (nodes.length > maxNodes) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Jumlah node melebihi batas maksimal ${maxNodes} node.`,
      { details: { maxNodes, actualNodes: nodes.length } },
    );
  }

  // BR-03: ID node unik
  const nodeMap = new Map<string, FlatMindMapNode>();
  for (const node of nodes) {
    if (nodeMap.has(node.id)) {
      throw new AppError('VALIDATION_ERROR', `Terdapat ID node ganda: ${node.id}.`, {
        details: { nodeId: node.id },
      });
    }
    if (node.parentId === node.id) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Node tidak boleh menjadi induk bagi dirinya sendiri.',
        {
          details: { nodeId: node.id },
        },
      );
    }
    nodeMap.set(node.id, node);
  }

  // BR-02: Tepat satu root
  const roots = nodes.filter((node) => node.parentId === null);
  if (roots.length === 0) {
    throw new AppError('VALIDATION_ERROR', 'Mind map harus memiliki tepat satu node root.');
  }
  if (roots.length > 1) {
    throw new AppError('VALIDATION_ERROR', 'Mind map hanya boleh memiliki satu node root.', {
      details: { rootCount: roots.length },
    });
  }

  // BR-04: Setiap parentId harus valid dan ada di proyek yang sama
  const childrenMap = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.parentId !== null) {
      if (!nodeMap.has(node.parentId)) {
        throw new AppError(
          'VALIDATION_ERROR',
          `Node "${node.label}" merujuk parentId yang tidak ditemukan.`,
          { details: { nodeId: node.id, parentId: node.parentId } },
        );
      }
      const list = childrenMap.get(node.parentId) ?? [];
      list.push(node.id);
      childrenMap.set(node.parentId, list);
    }
  }

  // BR-05: Deteksi siklus dan keterjangkauan dari root + kedalaman (BR-09)
  const root = roots[0]!;
  const visited = new Set<string>();
  const bfsQueue: Array<{ id: string; depth: number }> = [{ id: root.id, depth: 1 }];

  while (bfsQueue.length > 0) {
    const current = bfsQueue.shift()!;
    if (visited.has(current.id)) {
      throw new AppError('VALIDATION_ERROR', 'Struktur mind map mengandung siklus referensi.', {
        details: { nodeId: current.id },
      });
    }
    if (current.depth > maxDepth) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Kedalaman mind map melebihi batas maksimal ${maxDepth} tingkat.`,
        { details: { maxDepth, actualDepth: current.depth } },
      );
    }
    visited.add(current.id);

    const children = childrenMap.get(current.id) ?? [];
    for (const childId of children) {
      bfsQueue.push({ id: childId, depth: current.depth + 1 });
    }
  }

  if (visited.size !== nodes.length) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Terdapat node yatim atau siklus yang tidak terhubung ke node root.',
    );
  }

  // Validasi edge: source & target valid, tanpa self-loop, tanpa duplikat
  const seenEdgePairs = new Set<string>();
  const normalizedEdges: MindMapEdge[] = [];

  for (const edge of edges) {
    if (edge.source === edge.target) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Edge tidak boleh menghubungkan node ke dirinya sendiri.',
      );
    }
    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Edge merujuk node yang tidak ada di dalam proyek ini.',
        { details: { source: edge.source, target: edge.target } },
      );
    }
    const pairKey = `${edge.source}->${edge.target}`;
    if (seenEdgePairs.has(pairKey)) {
      continue;
    }
    seenEdgePairs.add(pairKey);
    normalizedEdges.push(edge);
  }

  // Normalisasi nodeType secara konsisten (jika semua anak dihapus, induk menjadi leaf)
  const normalizedNodes: FlatMindMapNode[] = nodes.map((node) => {
    const hasChildren = (childrenMap.get(node.id)?.length ?? 0) > 0;
    const nodeType: NodeType = node.parentId === null ? 'root' : hasChildren ? 'branch' : 'leaf';
    return {
      ...node,
      nodeType,
    };
  });

  return {
    nodes: normalizedNodes,
    edges: normalizedEdges,
  };
}

/**
 * BR-06: Menghapus node beserta seluruh turunannya dan edge terkait.
 * Jika semua anak sebuah node dihapus, node induk berubah menjadi leaf tanpa error.
 */
export function deleteNodeWithDescendants(
  nodes: FlatMindMapNode[],
  edges: MindMapEdge[],
  targetNodeId: string,
): { nodes: FlatMindMapNode[]; edges: MindMapEdge[] } {
  const target = nodes.find((n) => n.id === targetNodeId);
  if (!target) {
    throw new AppError('NOT_FOUND', 'Node yang akan dihapus tidak ditemukan.');
  }
  if (target.parentId === null) {
    throw new AppError('VALIDATION_ERROR', 'Node root tidak dapat dihapus.');
  }

  const childrenMap = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.parentId) {
      const list = childrenMap.get(node.parentId) ?? [];
      list.push(node.id);
      childrenMap.set(node.parentId, list);
    }
  }

  const toDelete = new Set<string>([targetNodeId]);
  const stack = [targetNodeId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    for (const childId of childrenMap.get(id) ?? []) {
      if (!toDelete.has(childId)) {
        toDelete.add(childId);
        stack.push(childId);
      }
    }
  }

  const remainingNodes = nodes.filter((n) => !toDelete.has(n.id));
  const remainingEdges = edges.filter((e) => !toDelete.has(e.source) && !toDelete.has(e.target));

  return validateFlatGraph(remainingNodes, remainingEdges);
}
