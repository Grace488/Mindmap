export type MapType = 'summary' | 'brainstorming' | 'planning';

export type NodeType = 'root' | 'branch' | 'leaf';

export interface NodePosition {
  x: number;
  y: number;
}

/**
 * Representasi node pohon mentah (sebelum atau sesudah validasi).
 */
export interface MindMapTreeNode {
  id: string;
  label: string;
  description: string;
  position?: NodePosition;
  children: MindMapTreeNode[];
}

/**
 * Representasi node pohon yang sudah memiliki posisi, tipe, dan relasi induk.
 */
export interface PositionedMindMapTreeNode {
  id: string;
  parentId: string | null;
  label: string;
  description: string;
  nodeType: NodeType;
  position: NodePosition;
  orderIndex: number;
  children: PositionedMindMapTreeNode[];
}

/**
 * Representasi node datar untuk React Flow dan penyimpanan tabel mindmap_nodes.
 */
export interface FlatMindMapNode {
  id: string;
  parentId: string | null;
  label: string;
  description: string;
  nodeType: NodeType;
  position: NodePosition;
  orderIndex: number;
}

/**
 * Representasi edge datar untuk React Flow dan tabel mindmap_edges.
 */
export interface MindMapEdge {
  id: string;
  source: string;
  target: string;
  relationLabel: string;
}

export interface MindMapGraphData {
  root: PositionedMindMapTreeNode;
  nodes: FlatMindMapNode[];
  edges: MindMapEdge[];
}
