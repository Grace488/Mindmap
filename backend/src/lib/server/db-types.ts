export interface ProjectRow {
  project_id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface MindMapNodeRow {
  project_id: string;
  node_id: string;
  parent_id: string | null;
  label: string;
  description: string;
  node_type: 'root' | 'branch' | 'leaf';
  order_index: number;
  position_x: number;
  position_y: number;
}

export interface MindMapEdgeRow {
  project_id: string;
  edge_id: string;
  source_node_id: string;
  target_node_id: string;
  relation_label: string;
}

export interface GenerationLogRow {
  log_id: string;
  project_id: string | null;
  user_id: string | null;
  client_key: string | null;
  operation_type: 'generate' | 'expand';
  model_name: string;
  status: 'success' | 'error' | 'repaired' | 'fallback' | 'failed';
  error_code: string | null;
  repaired: boolean | null;
  mocked: boolean | null;
  duration_ms: number | null;
  node_count: number | null;
  depth: number | null;
  created_at: string;
}

export type CreateProjectGraphResult = ProjectRow;

export type SaveProjectGraphResult = ProjectRow;
