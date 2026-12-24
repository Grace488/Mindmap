export type MapType = 'summary' | 'brainstorming' | 'planning';

export type NodeType = 'root' | 'branch' | 'leaf';

export interface NodePosition {
  x: number;
  y: number;
}

export interface FlatMindMapNode {
  id: string;
  parentId: string | null;
  label: string;
  description: string;
  nodeType: NodeType;
  position: NodePosition;
  orderIndex: number;
}

export interface MindMapEdge {
  id: string;
  source: string;
  target: string;
  relationLabel: string;
}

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

export interface GenerateResponseData {
  title: string;
  nodes: FlatMindMapNode[];
  edges: MindMapEdge[];
  meta: {
    mapType: MapType;
    model: string;
    repaired: boolean;
    durationMs: number;
    nodeCount: number;
    depth: number;
    mocked: boolean;
  };
}

export interface ExpandChildItem {
  id: string;
  label: string;
  description: string;
  children: ExpandChildItem[];
}

export interface ExpandResponseData {
  children: ExpandChildItem[];
  meta: {
    model: string;
    repaired: boolean;
    durationMs: number;
    mocked: boolean;
  };
}

export interface ProjectSummary {
  projectId: string;
  title: string;
  description: string;
  mapType: MapType;
  createdAt: string;
  updatedAt: string;
  nodeCount: number;
}

export interface ProjectDetail extends ProjectSummary {
  root: PositionedMindMapTreeNode;
  nodes: FlatMindMapNode[];
  edges: MindMapEdge[];
}

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'failed';
