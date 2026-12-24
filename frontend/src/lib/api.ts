import { getAccessToken, isSupabaseConfigured } from '@/lib/supabase';
import type { Translator } from '@/types/i18n';
import type { EditorDecorations } from '@/lib/storage';
import type { ExpandResult, GenerateResult } from '@mindmap-ai/ai-layer';
import { buildHierarchyEdges, makeUuid } from '@/lib/mindmap-utils';
import type {
  ExpandResponseData,
  FlatMindMapNode,
  GenerateResponseData,
  MapType,
  MindMapEdge,
  ProjectDetail,
  ProjectSummary,
} from '@/types/mindmap';

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    status: number,
    details?: Record<string, unknown>,
    retryable = status >= 500 || status === 429,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.retryable = retryable;
    this.details = details;
  }
}

interface AiEnvelopeSuccess<T> {
  ok: true;
  data: T;
}

interface AiEnvelopeFailure {
  ok: false;
  error: {
    code: string;
    message: string;
    retryable: boolean;
  };
}

const API_ERROR_TRANSLATIONS: Record<string, string> = {
  SUPABASE_NOT_CONFIGURED: 'Konfigurasi Supabase di frontend/.env.local belum diisi.',
  UNAUTHORIZED: 'Sesi berakhir atau gagal memulai sesi guest. Silakan masuk lagi.',
  VALIDATION_ERROR: 'Sebagian data tidak sesuai. Periksa kembali isian Anda lalu coba lagi.',
  INPUT_TOO_LONG: 'Teks terlalu panjang untuk diproses. Ringkas teks lalu coba lagi.',
  INPUT_EMPTY: 'Isi teks terlebih dahulu.',
  TITLE_TOO_LONG: 'Judul maksimal 100 karakter.',
  NETWORK_ERROR: 'Koneksi ke server terputus. Perubahan Anda tetap aman di browser.',
  NOT_FOUND: 'Proyek tidak ditemukan atau Anda tidak punya akses.',
  FORBIDDEN: 'Proyek tidak ditemukan atau Anda tidak punya akses.',
  RATE_LIMITED: 'Batas penggunaan tercapai. Coba lagi nanti.',
  RATE_LIMIT_UNAVAILABLE: 'Layanan pembatasan permintaan sedang tidak tersedia. Coba lagi sebentar lagi.',
  AI_RATE_LIMIT: 'Batas penggunaan tercapai. Coba lagi nanti.',
  LLM_TIMEOUT: 'Layanan AI terlalu lama merespons. Coba lagi sebentar lagi.',
  AI_TIMEOUT: 'Layanan AI terlalu lama merespons. Coba lagi sebentar lagi.',
  LLM_UNAVAILABLE: 'Layanan AI sedang tidak tersedia. Coba lagi beberapa saat lagi.',
  AI_UNAVAILABLE: 'Layanan AI sedang tidak tersedia. Coba lagi beberapa saat lagi.',
  LLM_INVALID_OUTPUT: 'Hasil AI belum dapat disusun dengan benar. Coba lagi.',
  AI_INVALID_OUTPUT: 'Hasil AI belum dapat disusun dengan benar. Coba lagi.',
  AI_EMPTY_RESPONSE: 'Hasil belum bisa dibuat. Silakan coba lagi.',
  EXPAND_INVALID_NODE: 'Node tidak dapat dikembangkan.',
  DB_ERROR: 'Data gagal dimuat atau disimpan. Coba lagi.',
  INTERNAL_ERROR: 'Terjadi gangguan pada server. Coba lagi nanti.',
};

export function getApiErrorTranslationKey(error: unknown): string {
  if (error instanceof ApiClientError) {
    const translationKey = API_ERROR_TRANSLATIONS[error.code];
    if (translationKey) return translationKey;
  }
  return 'Terjadi kesalahan saat menghubungi server. Silakan coba lagi.';
}

export function getApiErrorMessage(error: unknown, tr: Translator): string {
  return tr(getApiErrorTranslationKey(error));
}

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001').replace(
  /\/+$/,
  '',
);

interface EnvelopeSuccess<T> {
  success: true;
  data: T;
}

interface EnvelopeFailure {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export interface BackendHealth {
  status: 'ok';
  service: string;
  timestamp: string;
  environment: string;
  configuration: {
    supabase: boolean;
    aiProvider: string;
    ai: boolean;
    mocked: boolean;
  };
}

async function apiFetch<T>(
  path: string,
  options: RequestInit & {
    requireAuth?: boolean;
    allowAnonymous?: boolean;
    envelope?: 'success' | 'ok';
  } = {},
): Promise<T> {
  const { requireAuth = true, allowAnonymous = true, envelope = 'success', headers, ...rest } = options;

  const requestHeaders = new Headers(headers);
  if (rest.body && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  if (requireAuth) {
    if (!isSupabaseConfigured()) {
      throw new ApiClientError(
        'SUPABASE_NOT_CONFIGURED',
        'Konfigurasi Supabase di frontend/.env.local belum diisi.',
        503,
      );
    }
    const token = await getAccessToken(allowAnonymous);
    if (!token) {
      throw new ApiClientError(
        'UNAUTHORIZED',
        'Sesi berakhir atau gagal memulai sesi guest. Silakan masuk lagi.',
        401,
      );
    }
    requestHeaders.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: requestHeaders,
      credentials: 'include',
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiClientError(
      'NETWORK_ERROR',
      'Koneksi ke server terputus. Perubahan Anda tetap aman di browser.',
      0,
    );
  }

  let payload: EnvelopeSuccess<T> | EnvelopeFailure | AiEnvelopeSuccess<T> | AiEnvelopeFailure | null =
    null;
  try {
    payload = (await response.json()) as EnvelopeSuccess<T> | EnvelopeFailure;
  } catch {
    payload = null;
  }

  if (envelope === 'ok') {
    const aiPayload = payload as AiEnvelopeSuccess<T> | AiEnvelopeFailure | null;
    if (!response.ok || !aiPayload || !aiPayload.ok) {
      const error = aiPayload && !aiPayload.ok ? aiPayload.error : undefined;
      throw new ApiClientError(
        error?.code ?? 'UNKNOWN_ERROR',
        error?.message ?? 'Terjadi kesalahan saat menghubungi server. Silakan coba lagi.',
        response.status,
        undefined,
        error?.retryable,
      );
    }
    return aiPayload.data;
  }

  const legacyPayload = payload as EnvelopeSuccess<T> | EnvelopeFailure | null;
  if (!response.ok || !legacyPayload || !legacyPayload.success) {
    const error = legacyPayload && !legacyPayload.success ? legacyPayload.error : undefined;
    throw new ApiClientError(
      error?.code ?? 'UNKNOWN_ERROR',
      error?.message ?? 'Terjadi kesalahan saat menghubungi server. Silakan coba lagi.',
      response.status,
      error?.details,
    );
  }

  return legacyPayload.data;
}

export function getBackendHealth(): Promise<BackendHealth> {
  return apiFetch<BackendHealth>('/api/health', {
    method: 'GET',
    requireAuth: false,
  });
}

export function generateMindMap(
  input: { title: string; text: string; mapType: MapType },
  signal?: AbortSignal,
): Promise<GenerateResponseData> {
  const type =
    input.mapType === 'brainstorming'
      ? 'brainstorm'
      : input.mapType === 'planning'
        ? 'plan'
        : 'summary';

  return apiFetch<GenerateResult>('/api/generate', {
    method: 'POST',
    body: JSON.stringify({ title: input.title, text: input.text, type }),
    signal,
    envelope: 'ok',
  }).then((result) => {
    const sourceIds = result.nodes.map((node) => node.node_id);
    if (new Set(sourceIds).size !== sourceIds.length) {
      throw new ApiClientError(
        'AI_INVALID_OUTPUT',
        'Hasil AI belum bisa dibaca. Silakan coba lagi.',
        502,
        undefined,
        true,
      );
    }

    const ids = new Map(sourceIds.map((sourceId) => [sourceId, makeUuid()]));
    const nodes: FlatMindMapNode[] = result.nodes.map((node) => {
      const id = ids.get(node.node_id);
      const parentId = node.parent_id === null ? null : ids.get(node.parent_id);
      if (!id || (node.parent_id !== null && !parentId)) {
        throw new ApiClientError(
          'AI_INVALID_OUTPUT',
          'Hasil AI belum bisa dibaca. Silakan coba lagi.',
          502,
          undefined,
          true,
        );
      }

      return {
        id,
        parentId: parentId ?? null,
        label: node.label,
        description: node.description,
        nodeType: node.node_type,
        position: { x: node.position_x, y: node.position_y },
        orderIndex: node.order_index,
      };
    });

    if (nodes.filter((node) => node.parentId === null).length !== 1) {
      throw new ApiClientError(
        'AI_INVALID_OUTPUT',
        'Hasil AI belum bisa dibaca. Silakan coba lagi.',
        502,
        undefined,
        true,
      );
    }

    return {
      title: result.title,
      nodes,
      edges: buildHierarchyEdges(nodes),
      meta: {
        mapType: input.mapType,
        ...result.meta,
      },
    };
  });
}

export function expandMindMapNode(input: {
  node: { id: string; label: string; description: string };
  ancestors: string[];
  instruction?: string;
  existingChildren: string[];
  avoidLabels?: string[];
  mapTitle?: string;
}): Promise<ExpandResponseData> {
  return apiFetch<ExpandResult>('/api/expand', {
    method: 'POST',
    body: JSON.stringify({
      ...input,
      instruction: input.instruction?.trim() || undefined,
    }),
    envelope: 'ok',
  }).then((result) => ({
    children: result.suggestions.map((suggestion) => ({
      id: suggestion.id,
      label: suggestion.label,
      description: suggestion.description,
      children: suggestion.children.map((child) => ({
        id: child.id,
        label: child.label,
        description: child.description,
        children: [],
      })),
    })),
    meta: result.meta,
  }));
}

export async function listProjects(query?: string): Promise<ProjectSummary[]> {
  const qs = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
  const data = await apiFetch<{ projects: ProjectSummary[] }>(`/api/projects${qs}`, {
    method: 'GET',
  });
  return data.projects;
}

export function getProjectById(
  projectId: string,
): Promise<ProjectDetail & { decorations: EditorDecorations | null }> {
  return apiFetch<ProjectDetail & { decorations: EditorDecorations | null }>(
    `/api/projects/${encodeURIComponent(projectId)}`,
    {
      method: 'GET',
    },
  );
}

export function createProject(input: {
  title: string;
  description?: string;
  sourceText?: string | null;
  mapType: MapType;
  nodes: FlatMindMapNode[];
  edges: MindMapEdge[];
  decorations: EditorDecorations;
}): Promise<{ projectId: string; title: string; createdAt: string; updatedAt: string }> {
  return apiFetch('/api/projects', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function saveProjectGraph(
  projectId: string,
  input: {
    title?: string;
    nodes: FlatMindMapNode[];
    edges: MindMapEdge[];
    decorations: EditorDecorations;
  },
): Promise<{ projectId: string; updatedAt: string }> {
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function renameProject(
  projectId: string,
  input: { title?: string; description?: string },
): Promise<ProjectSummary> {
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteProject(projectId: string): Promise<{ projectId: string; deleted: boolean }> {
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
  });
}
