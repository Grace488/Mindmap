export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'INPUT_EMPTY'
  | 'INPUT_TOO_LONG'
  | 'TITLE_TOO_LONG'
  | 'EXPAND_INVALID_NODE'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'AI_RATE_LIMIT'
  | 'AI_TIMEOUT'
  | 'AI_UNAVAILABLE'
  | 'AI_EMPTY_RESPONSE'
  | 'AI_INVALID_OUTPUT'
  | 'INTERNAL_ERROR';

export interface ApiError {
  code: ApiErrorCode;
  message: string;
  retryable: boolean;
  fields?: Array<{ path: string; code?: string }>;
  retryAfterSeconds?: number;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export interface MindMapNode {
  node_id: string;
  parent_id: string | null;
  label: string;
  description: string;
  node_type: 'root' | 'branch' | 'leaf';
  order_index: number;
  position_x: number;
  position_y: number;
}

export interface MindMapTreeNode {
  id: string;
  label: string;
  description: string;
  children: MindMapTreeNode[];
}

export interface Project {
  project_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface GenerationMeta {
  model: string;
  repaired: boolean;
  durationMs: number;
  mocked: boolean;
}

export interface GenerateData {
  title: string;
  tree: { root: MindMapTreeNode };
  nodes: MindMapNode[];
  meta: GenerationMeta & { nodeCount: number; depth: number };
}

export interface ExpandData {
  suggestions: MindMapTreeNode[];
  meta: GenerationMeta;
}

export interface ProjectSummary extends Project {
  node_count: number;
}

export interface ProjectGraph {
  title: string;
  nodes: MindMapNode[];
  edges?: Array<{
    edge_id: string;
    source_node_id: string;
    target_node_id: string;
    relation_label: string;
  }>;
}

const API_ERROR_CODES = new Set<ApiErrorCode>([
  'VALIDATION_ERROR',
  'INPUT_EMPTY',
  'INPUT_TOO_LONG',
  'TITLE_TOO_LONG',
  'EXPAND_INVALID_NODE',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'AI_RATE_LIMIT',
  'AI_TIMEOUT',
  'AI_UNAVAILABLE',
  'AI_EMPTY_RESPONSE',
  'AI_INVALID_OUTPUT',
  'INTERNAL_ERROR',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isApiError(value: unknown): value is ApiError {
  if (!isRecord(value)) return false;
  return (
    typeof value.code === 'string' &&
    API_ERROR_CODES.has(value.code as ApiErrorCode) &&
    typeof value.message === 'string' &&
    typeof value.retryable === 'boolean'
  );
}

async function request<T>(
  baseUrl: string,
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    token?: string;
    body?: unknown;
  } = {},
): Promise<ApiResult<T>> {
  const headers = new Headers();
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');

  const response = await fetch(`${baseUrl.replace(/\/+$/, '')}${path}`, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'same-origin',
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const payload: unknown = await response.json();
  if (!isRecord(payload)) throw new Error('Respons API tidak sesuai kontrak.');

  if (payload.ok === true && 'data' in payload) {
    return { ok: true, data: payload.data as T };
  }
  if (payload.ok === false && isRecord(payload.error) && isApiError(payload.error)) {
    return { ok: false, error: payload.error };
  }
  throw new Error(`Respons HTTP ${response.status} tidak sesuai kontrak API.`);
}

export function createApiClient(baseUrl: string, token?: string) {
  const auth = token ? { token } : {};
  return {
    health: () => request<{ status: 'ok' }>(baseUrl, '/api/health'),
    generate: (input: { title?: string; text: string; type?: 'summary' | 'brainstorm' | 'plan' }) =>
      request<GenerateData>(baseUrl, '/api/generate', {
        method: 'POST',
        ...auth,
        body: input,
      }),
    expand: (input: {
      node: { id: string; label: string; description: string };
      ancestors: string[];
      existingChildren: string[];
      instruction?: string;
      avoidLabels?: string[];
      mapTitle?: string;
      projectId?: string;
    }) =>
      request<ExpandData>(baseUrl, '/api/expand', {
        method: 'POST',
        ...auth,
        body: input,
      }),
    listProjects: (query: { q?: string; limit?: number; cursor?: string } = {}) => {
      const params = new URLSearchParams();
      if (query.q) params.set('q', query.q);
      if (query.limit !== undefined) params.set('limit', String(query.limit));
      if (query.cursor) params.set('cursor', query.cursor);
      const suffix = params.size > 0 ? `?${params.toString()}` : '';
      return request<{ projects: ProjectSummary[]; next_cursor: string | null }>(
        baseUrl,
        `/api/projects${suffix}`,
        auth,
      );
    },
    createProject: (graph: ProjectGraph) =>
      request<{ project: Project }>(baseUrl, '/api/projects', {
        method: 'POST',
        ...auth,
        body: graph,
      }),
    getProject: (projectId: string) =>
      request<{
        project: Project;
        nodes: MindMapNode[];
        edges: NonNullable<ProjectGraph['edges']>;
        tree: { root: MindMapTreeNode };
      }>(baseUrl, `/api/projects/${encodeURIComponent(projectId)}`, auth),
    saveProject: (
      projectId: string,
      input: Omit<ProjectGraph, 'title'> & {
        title?: string;
        expected_updated_at?: string;
      },
    ) =>
      request<{ project: Pick<Project, 'project_id' | 'title' | 'updated_at'> }>(
        baseUrl,
        `/api/projects/${encodeURIComponent(projectId)}`,
        { method: 'PUT', ...auth, body: input },
      ),
    renameProject: (projectId: string, title: string) =>
      request<{ project: Project }>(baseUrl, `/api/projects/${encodeURIComponent(projectId)}`, {
        method: 'PATCH',
        ...auth,
        body: { title },
      }),
    deleteProject: (projectId: string) =>
      request<{ deleted: true }>(baseUrl, `/api/projects/${encodeURIComponent(projectId)}`, {
        method: 'DELETE',
        ...auth,
      }),
  };
}
