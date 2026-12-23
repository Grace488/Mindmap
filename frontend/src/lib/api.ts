import { getAccessToken, isSupabaseConfigured } from '@/lib/supabase';
import type { Translator } from '@/types/i18n';
import type { EditorDecorations } from '@/lib/storage';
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
  readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    status: number,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const API_ERROR_TRANSLATIONS: Record<string, string> = {
  SUPABASE_NOT_CONFIGURED: 'Konfigurasi Supabase di frontend/.env.local belum diisi.',
  UNAUTHORIZED: 'Sesi berakhir atau gagal memulai sesi guest. Silakan masuk lagi.',
  VALIDATION_ERROR: 'Sebagian data tidak sesuai. Periksa kembali isian Anda lalu coba lagi.',
  INPUT_TOO_LONG: 'Teks terlalu panjang untuk diproses. Ringkas teks lalu coba lagi.',
  NETWORK_ERROR: 'Koneksi ke server terputus. Perubahan Anda tetap aman di browser.',
  NOT_FOUND: 'Proyek tidak ditemukan atau Anda tidak punya akses.',
  FORBIDDEN: 'Proyek tidak ditemukan atau Anda tidak punya akses.',
  RATE_LIMITED: 'Batas penggunaan tercapai. Coba lagi nanti.',
  RATE_LIMIT_UNAVAILABLE: 'Layanan pembatasan permintaan sedang tidak tersedia. Coba lagi sebentar lagi.',
  LLM_TIMEOUT: 'Layanan AI terlalu lama merespons. Coba lagi sebentar lagi.',
  LLM_UNAVAILABLE: 'Layanan AI sedang tidak tersedia. Coba lagi beberapa saat lagi.',
  LLM_INVALID_OUTPUT: 'Hasil AI belum dapat disusun dengan benar. Coba lagi.',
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
  };
}

async function apiFetch<T>(
  path: string,
  options: RequestInit & { requireAuth?: boolean; allowAnonymous?: boolean } = {},
): Promise<T> {
  const { requireAuth = true, allowAnonymous = true, headers, ...rest } = options;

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

  let payload: EnvelopeSuccess<T> | EnvelopeFailure | null = null;
  try {
    payload = (await response.json()) as EnvelopeSuccess<T> | EnvelopeFailure;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload || !payload.success) {
    const code = payload && !payload.success ? payload.error.code : 'UNKNOWN_ERROR';
    const message =
      payload && !payload.success
        ? payload.error.message
        : 'Terjadi kesalahan saat menghubungi server. Silakan coba lagi.';
    const details = payload && !payload.success ? payload.error.details : undefined;
    throw new ApiClientError(code, message, response.status, details);
  }

  return payload.data;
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
  return apiFetch<GenerateResponseData>('/api/generate', {
    method: 'POST',
    body: JSON.stringify(input),
    signal,
  });
}

export function expandMindMapNode(input: {
  node: { label: string; description: string };
  parentContext: string[];
  instruction: string;
  existingChildLabels: string[];
  currentDepth: number;
}): Promise<ExpandResponseData> {
  return apiFetch<ExpandResponseData>('/api/expand', {
    method: 'POST',
    body: JSON.stringify(input),
  });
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
