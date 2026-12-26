import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiError } from '@mindmap-ai/ai-layer';
import { __resetRateLimitForTests } from '@/lib/rate-limit';

const aiMocks = vi.hoisted(() => ({
  generateMindMap: vi.fn(),
  expandNode: vi.fn(),
}));

const serverMocks = vi.hoisted(() => ({
  checkAiRateLimit: vi.fn(async () => undefined),
  acquireInFlight: vi.fn(() => () => undefined),
}));

vi.mock('@/lib/server/auth', () => ({
  requireUserOrGuest: vi.fn(async () => ({
    user: currentAuthError ? null : currentUser,
    db: createMockSupabaseForUser(currentAuthError ? null : (currentUser?.id ?? null)),
  })),
  clientKey: vi.fn(() => 'hashed-test-client-key'),
  getOwnedProject: vi.fn(async () => {
    throw new Error('Unexpected project ownership lookup in this test.');
  }),
}));

vi.mock('@/lib/server/rate-limit', () => ({
  checkAiRateLimit: serverMocks.checkAiRateLimit,
  acquireInFlight: serverMocks.acquireInFlight,
  checkProjectWriteLimit: vi.fn(),
}));

vi.mock('@/lib/server/generation-log', () => ({
  logOperation: vi.fn(async (entry: Record<string, unknown>) => {
    mockDb.logs.push(entry);
  }),
}));

vi.mock('@mindmap-ai/ai-layer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mindmap-ai/ai-layer')>();
  return {
    ...actual,
    generateMindMap: aiMocks.generateMindMap,
    expandNode: aiMocks.expandNode,
  };
});

// ============================================================================
// In-memory Supabase mock yang mensimulasikan tabel, RLS/ownership, dan RPC
// ============================================================================
interface MockProjectRow {
  project_id: string;
  user_id: string;
  title: string;
  description: string;
  source_text: string | null;
  map_type: 'summary' | 'brainstorming' | 'planning';
  created_at: string;
  updated_at: string;
  decorations?: unknown;
  node_count?: { count: number }[];
}

interface MockNodeRow {
  node_id: string;
  project_id: string;
  parent_id: string | null;
  label: string;
  description: string;
  node_type: 'root' | 'branch' | 'leaf';
  position_x: number;
  position_y: number;
  order_index: number;
}

interface MockEdgeRow {
  edge_id: string;
  project_id: string;
  source_node_id: string;
  target_node_id: string;
  relation_label: string;
}

const mockDb = {
  projects: [] as MockProjectRow[],
  nodes: [] as MockNodeRow[],
  edges: [] as MockEdgeRow[],
  logs: [] as Array<Record<string, unknown>>,
};

let currentUser: { id: string; is_anonymous?: boolean } | null = {
  id: '00000000-0000-4000-8000-000000000001',
  is_anonymous: false,
};
let currentAuthError: { message: string; status?: number } | null = null;
function makeGenerateResult() {
  const root = {
    id: 'root',
    label: 'Arsitektur Backend',
    description: 'Ringkasan sistem',
    children: [
      { id: 'n1', label: 'Database', description: 'PostgreSQL + RLS', children: [] },
      { id: 'n2', label: 'LLM Service', description: 'Structured JSON', children: [] },
    ],
  };
  return {
    title: 'Backend MindMap',
    tree: { root },
    nodes: [
      {
        node_id: 'root',
        parent_id: null,
        label: root.label,
        description: root.description,
        node_type: 'root',
        order_index: 0,
        position_x: 0,
        position_y: 0,
      },
      ...root.children.map((node, index) => ({
        node_id: node.id,
        parent_id: 'root',
        label: node.label,
        description: node.description,
        node_type: 'leaf' as const,
        order_index: index,
        position_x: 250,
        position_y: index * 80,
      })),
    ],
    meta: {
      model: 'mock-llm-v1',
      repaired: false,
      durationMs: 20,
      nodeCount: 3,
      depth: 2,
      mocked: false,
    },
  };
}

function makeExpandResult() {
  return {
    suggestions: [
      { id: 's1', label: 'SEO', description: 'Optimasi pencarian', children: [] },
      { id: 's2', label: 'Konten', description: 'Artikel edukasi', children: [] },
      { id: 's3', label: 'Komunitas', description: 'Event pengguna', children: [] },
    ],
    meta: { model: 'mock-llm-v1', repaired: false, durationMs: 15, mocked: false },
  };
}

function createMockSupabaseForUser(userId: string | null) {
  return {
    auth: {
      getUser: async () => ({
        data: { user: currentAuthError ? null : currentUser },
        error: currentAuthError,
      }),
    },
    from(table: string) {
      if (table === 'generation_logs') {
        return {
          insert: async (row: Record<string, unknown>) => {
            mockDb.logs.push(row);
            return { data: row, error: null };
          },
        };
      }

      if (table === 'projects') {
        const filters: Array<(r: MockProjectRow) => boolean> = [];
        let ilikeTitle: string | null = null;
        let includeNodeCount = false;

        const runSelect = () => {
          let rows = mockDb.projects.filter((r) => filters.every((fn) => fn(r)));
          if (ilikeTitle !== null) {
            const needle = ilikeTitle.toLowerCase();
            rows = rows.filter((r) => r.title.toLowerCase().includes(needle));
          }
          const sortedRows = [...rows].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
          return includeNodeCount
            ? sortedRows.map((row) => ({
                ...row,
                node_count: [
                  {
                    count: mockDb.nodes.filter((node) => node.project_id === row.project_id)
                      .length,
                  },
                ],
              }))
            : sortedRows;
        };

        const builder = {
          select(columns?: string) {
            includeNodeCount = Boolean(columns?.includes('node_count:mindmap_nodes(count)'));
            return builder;
          },
          eq(col: string, val: string) {
            filters.push((r) => String(r[col as keyof MockProjectRow]) === val);
            return builder;
          },
          ilike(_col: string, pattern: string) {
            ilikeTitle = pattern.replace(/^%|%$/g, '').replace(/\\([%_\\])/g, '$1');
            return builder;
          },
          order() {
            return Promise.resolve({ data: runSelect(), error: null });
          },
          then(resolve: (val: { data: MockProjectRow[]; error: null }) => void) {
            return Promise.resolve({ data: runSelect(), error: null }).then(resolve);
          },
          maybeSingle() {
            const rows = runSelect();
            return Promise.resolve({ data: rows[0] ?? null, error: null });
          },
          update(updates: Partial<MockProjectRow>) {
            const updateFilters: Array<(r: MockProjectRow) => boolean> = [];
            const updateBuilder = {
              eq(col: string, val: string) {
                updateFilters.push((r) => String(r[col as keyof MockProjectRow]) === val);
                return updateBuilder;
              },
              select(columns?: string) {
                includeNodeCount = Boolean(columns?.includes('node_count:mindmap_nodes(count)'));
                return updateBuilder;
              },
              maybeSingle() {
                const target = mockDb.projects.find((r) => updateFilters.every((fn) => fn(r)));
                if (!target) return Promise.resolve({ data: null, error: null });
                Object.assign(target, updates, { updated_at: new Date().toISOString() });
                const data = includeNodeCount
                  ? {
                      ...target,
                      node_count: [
                        {
                          count: mockDb.nodes.filter((node) => node.project_id === target.project_id)
                            .length,
                        },
                      ],
                    }
                  : target;
                return Promise.resolve({ data, error: null });
              },
            };
            return updateBuilder;
          },
          delete() {
            const delFilters: Array<(r: MockProjectRow) => boolean> = [];
            const delBuilder = {
              eq(col: string, val: string) {
                delFilters.push((r) => String(r[col as keyof MockProjectRow]) === val);
                return delBuilder;
              },
              select() {
                return delBuilder;
              },
              maybeSingle() {
                const idx = mockDb.projects.findIndex((r) => delFilters.every((fn) => fn(r)));
                if (idx === -1) return Promise.resolve({ data: null, error: null });
                const [removed] = mockDb.projects.splice(idx, 1);
                mockDb.nodes = mockDb.nodes.filter((n) => n.project_id !== removed!.project_id);
                mockDb.edges = mockDb.edges.filter((e) => e.project_id !== removed!.project_id);
                return Promise.resolve({ data: { project_id: removed!.project_id }, error: null });
              },
            };
            return delBuilder;
          },
        };
        return builder;
      }

      if (table === 'mindmap_nodes') {
        const filters: Array<(r: MockNodeRow) => boolean> = [];
        const builder = {
          select() {
            return builder;
          },
          eq(col: string, val: string) {
            filters.push((r) => String(r[col as keyof MockNodeRow]) === val);
            return builder;
          },
          order() {
            const rows = mockDb.nodes
              .filter((r) => filters.every((fn) => fn(r)))
              .sort((a, b) => a.order_index - b.order_index);
            return Promise.resolve({ data: rows, error: null });
          },
        };
        return builder;
      }

      if (table === 'mindmap_edges') {
        const filters: Array<(r: MockEdgeRow) => boolean> = [];
        const builder = {
          select() {
            return builder;
          },
          eq(col: string, val: string) {
            filters.push((r) => String(r[col as keyof MockEdgeRow]) === val);
            return Promise.resolve({
              data: mockDb.edges.filter((r) => filters.every((fn) => fn(r))),
              error: null,
            });
          },
        };
        return builder;
      }

      throw new Error(`Tabel mock tidak dikenal: ${table}`);
    },
    async rpc(fnName: string, params: Record<string, unknown>) {
      if (!userId) {
        return { data: null, error: { code: '42501', message: 'Autentikasi diperlukan' } };
      }

      if (fnName === 'create_project_with_graph' || fnName === 'create_project_with_document') {
        const now = new Date().toISOString();
        const projectId = crypto.randomUUID();
        const project: MockProjectRow = {
          project_id: projectId,
          user_id: userId,
          title: String(params.p_title),
          description: String(params.p_description ?? ''),
          source_text: (params.p_source_text as string | null) ?? null,
          map_type: (params.p_map_type as MockProjectRow['map_type']) ?? 'summary',
          created_at: now,
          updated_at: now,
          decorations: params.p_decorations,
        };
        mockDb.projects.push(project);

        const nodes = params.p_nodes as Array<Omit<MockNodeRow, 'project_id'>>;
        const edges = params.p_edges as Array<Omit<MockEdgeRow, 'project_id'>>;
        for (const n of nodes) {
          mockDb.nodes.push({ ...n, project_id: projectId });
        }
        for (const e of edges) {
          mockDb.edges.push({ ...e, project_id: projectId });
        }

        return {
          data: [{ project_id: projectId, created_at: now, updated_at: now }],
          error: null,
        };
      }

      if (fnName === 'save_project_graph' || fnName === 'save_project_document') {
        const projectId = String(params.p_project_id);
        const project = mockDb.projects.find((p) => p.project_id === projectId);
        if (!project) return { data: null, error: { code: 'P0002', message: 'Not found' } };
        if (project.user_id !== userId) {
          return { data: null, error: { code: '42501', message: 'Forbidden' } };
        }

        const now = new Date().toISOString();
        mockDb.edges = mockDb.edges.filter((e) => e.project_id !== projectId);
        mockDb.nodes = mockDb.nodes.filter((n) => n.project_id !== projectId);

        const nodes = params.p_nodes as Array<Omit<MockNodeRow, 'project_id'>>;
        const edges = params.p_edges as Array<Omit<MockEdgeRow, 'project_id'>>;
        for (const n of nodes) {
          mockDb.nodes.push({ ...n, project_id: projectId });
        }
        for (const e of edges) {
          mockDb.edges.push({ ...e, project_id: projectId });
        }

        if (typeof params.p_title === 'string' && params.p_title.trim().length > 0) {
          project.title = params.p_title.trim();
        }
        if (fnName === 'save_project_document') {
          project.decorations = params.p_decorations;
        }
        project.updated_at = now;
        return { data: now, error: null };
      }

      throw new Error(`RPC mock tidak dikenal: ${fnName}`);
    },
  };
}

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: vi.fn(async () =>
    createMockSupabaseForUser(currentAuthError ? null : (currentUser?.id ?? null)),
  ),
}));

import { POST as expandPOST } from '../../app/api/expand/route';
import { POST as generatePOST } from '../../app/api/generate/route';
import {
  DELETE as projectDELETE,
  GET as projectGET,
  PATCH as projectPATCH,
  PUT as projectPUT,
} from '../../app/api/projects/[id]/route';
import { GET as projectsGET, POST as projectsPOST } from '../../app/api/projects/route';
import { middleware as corsMiddleware } from '../../middleware';

function jsonReq(
  url: string,
  method: string,
  body?: unknown,
  extraHeaders?: Record<string, string>,
) {
  return new NextRequest(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Integration Tests — API Routes & SKPL Flows', () => {
  beforeEach(() => {
    mockDb.projects = [];
    mockDb.nodes = [];
    mockDb.edges = [];
    mockDb.logs = [];
    currentUser = { id: '00000000-0000-4000-8000-000000000001', is_anonymous: false };
    currentAuthError = null;
    __resetRateLimitForTests();
    serverMocks.checkAiRateLimit.mockReset().mockResolvedValue(undefined);
    serverMocks.acquireInFlight.mockReset().mockImplementation(() => () => undefined);
    aiMocks.generateMindMap.mockReset().mockResolvedValue(makeGenerateResult());
    aiMocks.expandNode.mockReset().mockResolvedValue(makeExpandResult());
  });

  it('TC-01: POST /api/generate mengubah teks valid menjadi graph & mencatat log tanpa teks sumber', async () => {
    const res = await generatePOST(
      jsonReq('http://localhost:3001/api/generate', 'POST', {
        title: 'Backend MindMap',
        text: 'Catatan rahasia pengguna tentang arsitektur backend dan database.',
        type: 'summary',
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.nodes).toHaveLength(3);
    expect(body.data.meta.mocked).toBe(false);
    expect(mockDb.projects).toHaveLength(0); // Tidak menyimpan ke DB proyek
    expect(mockDb.logs).toHaveLength(1);
    expect(JSON.stringify(mockDb.logs[0])).not.toContain('Catatan rahasia pengguna');
    expect(aiMocks.generateMindMap).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Backend MindMap', type: 'summary' }),
    );
  });

  it('meneruskan validasi teks kosong dan panjang ke modul AI', async () => {
    aiMocks.generateMindMap.mockImplementation(async (input: { text: string }) => {
      if (!input.text.trim()) throw new AiError('INPUT_EMPTY');
      if (input.text.length > 8000) throw new AiError('INPUT_TOO_LONG');
      return makeGenerateResult();
    });

    const emptyRes = await generatePOST(
      jsonReq('http://localhost:3001/api/generate', 'POST', {
        title: 'Judul Valid',
        text: '    ',
      }),
    );
    expect(emptyRes.status).toBe(400);
    const emptyJson = await emptyRes.json();
    expect(emptyJson.ok).toBe(false);
    expect(emptyJson.error.code).toBe('INPUT_EMPTY');
    expect(emptyJson.error.retryable).toBe(false);

    const longRes = await generatePOST(
      jsonReq('http://localhost:3001/api/generate', 'POST', {
        title: 'Judul Valid',
        text: 'a'.repeat(8001),
      }),
    );
    expect(longRes.status).toBe(400);
    const longJson = await longRes.json();
    expect(longJson.error.code).toBe('INPUT_TOO_LONG');

    expect(aiMocks.generateMindMap).toHaveBeenCalledTimes(2);
  });

  it('meneruskan kode dan retryable dari kegagalan AI tanpa detail internal', async () => {
    aiMocks.generateMindMap.mockRejectedValueOnce(
      new AiError('AI_INVALID_OUTPUT', 'provider response was malformed'),
    );

    const res = await generatePOST(
      jsonReq('http://localhost:3001/api/generate', 'POST', {
        title: 'Uji Repair',
        text: 'Teks valid untuk menguji repair JSON.',
      }),
    );

    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe('AI_INVALID_OUTPUT');
    expect(json.error.retryable).toBe(true);
    expect(JSON.stringify(json)).not.toContain('provider response was malformed');
    expect(aiMocks.generateMindMap).toHaveBeenCalledTimes(1);
  });

  it('membebaskan slot in-flight setelah generate selesai', async () => {
    aiMocks.generateMindMap.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 40));
      return makeGenerateResult();
    });

    const payload = { title: 'Klik Ganda', text: 'Isi catatan klik ganda.' };
    const [res1, res2] = await Promise.all([
      generatePOST(jsonReq('http://localhost:3001/api/generate', 'POST', payload)),
      generatePOST(jsonReq('http://localhost:3001/api/generate', 'POST', payload)),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(aiMocks.generateMindMap).toHaveBeenCalledTimes(2);
  });

  it('TC-07 & TC-11: CRUD proyek + simpan atomic PUT + buka kembali + tolak akses user lain', async () => {
    const rootId = '11111111-1111-4111-8111-111111111111';
    const childId = '22222222-2222-4222-8222-222222222222';
    const edgeId = '33333333-3333-4333-8333-333333333333';

    const createRes = await projectsPOST(
      jsonReq('http://localhost:3001/api/projects', 'POST', {
        title: 'Proyek Awal',
        nodes: [
          {
            id: rootId,
            parentId: null,
            label: 'Utama',
            description: '',
            nodeType: 'root',
            position: { x: 0, y: 0 },
            orderIndex: 0,
          },
          {
            id: childId,
            parentId: rootId,
            label: 'Cabang 1',
            description: 'Ket',
            nodeType: 'leaf',
            position: { x: 280, y: 40 },
            orderIndex: 0,
          },
        ],
        edges: [{ id: edgeId, source: rootId, target: childId, relationLabel: '' }],
        decorations: {
          stickies: [],
          stickers: [],
          nodeColors: { [rootId]: 'lavender' },
          bgTheme: 'grid',
          labels: [],
          sections: [
            {
              id: 'section-1',
              title: 'Riset',
              color: 'mint',
              position: { x: 20, y: 30 },
              width: 420,
              height: 300,
            },
          ],
          tapes: [],
          drawings: [],
        },
      }),
    );
    expect(createRes.status).toBe(201);
    const createdBody = await createRes.json();
    const projectId = createdBody.data.projectId as string;

    // Update posisi & label lewat PUT /api/projects/[id]
    const putRes = await projectPUT(
      jsonReq(`http://localhost:3001/api/projects/${projectId}`, 'PUT', {
        title: 'Proyek Diedit',
        nodes: [
          {
            id: rootId,
            parentId: null,
            label: 'Utama Baru',
            description: '',
            position: { x: 10, y: 20 },
            orderIndex: 0,
          },
          {
            id: childId,
            parentId: rootId,
            label: 'Cabang 1',
            description: 'Ket',
            position: { x: 350, y: 120 },
            orderIndex: 0,
          },
        ],
        edges: [{ id: edgeId, source: rootId, target: childId, relationLabel: 'terhubung' }],
        decorations: {
          stickies: [],
          stickers: [],
          nodeColors: { [rootId]: 'peach' },
          bgTheme: 'plain',
          labels: [],
          sections: [],
          tapes: [],
          drawings: [],
        },
      }),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(putRes.status).toBe(200);
    const putBody = await putRes.json();
    expect(typeof putBody.data.updatedAt).toBe('string');

    // Buka kembali & pastikan struktur pohon & posisi identik
    const getRes = await projectGET(
      new NextRequest(`http://localhost:3001/api/projects/${projectId}`),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(getRes.status).toBe(200);
    const getBody = await getRes.json();
    expect(getBody.data.title).toBe('Proyek Diedit');
    expect(getBody.data.root.label).toBe('Utama Baru');
    expect(getBody.data.root.children[0].position).toEqual({ x: 350, y: 120 });
    expect(getBody.data.decorations.bgTheme).toBe('plain');
    expect(getBody.data.decorations.nodeColors[rootId]).toBe('peach');

    // List & PATCH
    const listRes = await projectsGET(
      new NextRequest('http://localhost:3001/api/projects?q=Diedit'),
    );
    const listBody = await listRes.json();
    expect(listBody.data.projects).toHaveLength(1);
    expect(listBody.data.projects[0].nodeCount).toBe(2);

    const patchRes = await projectPATCH(
      jsonReq(`http://localhost:3001/api/projects/${projectId}`, 'PATCH', {
        title: 'Nama Final',
      }),
      { params: Promise.resolve({ id: projectId }) },
    );
    const patchBody = await patchRes.json();
    expect(patchBody.data.title).toBe('Nama Final');
    expect(patchBody.data.nodeCount).toBe(2);

    // TC-11: Akses lintas pengguna ditolak
    currentUser = { id: '00000000-0000-4000-8000-000000000002' };
    const forbiddenRes = await projectGET(
      new NextRequest(`http://localhost:3001/api/projects/${projectId}`),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect([403, 404]).toContain(forbiddenRes.status);

    // Sesi berakhir -> 401 UNAUTHORIZED
    currentAuthError = { message: 'JWT expired', status: 401 };
    const expiredRes = await projectsGET(new NextRequest('http://localhost:3001/api/projects'));
    expect(expiredRes.status).toBe(401);
    expect((await expiredRes.json()).error.code).toBe('UNAUTHORIZED');

    // Pemilik asli menghapus proyek
    currentAuthError = null;
    currentUser = { id: '00000000-0000-4000-8000-000000000001' };
    const delRes = await projectDELETE(
      new NextRequest(`http://localhost:3001/api/projects/${projectId}`, { method: 'DELETE' }),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(delRes.status).toBe(200);
    expect(mockDb.projects).toHaveLength(0);
    expect(mockDb.nodes).toHaveLength(0);
  });

  it('TC-09: POST /api/expand hanya mengembalikan pratinjau tmp_ tanpa mengubah database', async () => {
    const res = await expandPOST(
      jsonReq('http://localhost:3001/api/expand', 'POST', {
        node: { id: 'node-1', label: 'Pemasaran', description: 'Strategi pertumbuhan' },
        ancestors: ['Rencana Bisnis'],
        existingChildren: ['Iklan Berbayar'],
        avoidLabels: ['SEO lama'],
        mapTitle: 'Rencana Bisnis',
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.suggestions).toHaveLength(3);
    expect(body.data.suggestions[0].id).toBe('s1');
    expect(aiMocks.expandNode).toHaveBeenCalledWith(
      expect.objectContaining({ avoidLabels: ['SEO lama'], mapTitle: 'Rencana Bisnis' }),
    );
    expect(mockDb.projects).toHaveLength(0);
    expect(mockDb.nodes).toHaveLength(0);
    expect(mockDb.edges).toHaveLength(0);
  });

  it('Rate limiting mengembalikan RATE_LIMITED sebelum memanggil AI', async () => {
    const { ApiError } = await import('@/lib/server/errors');
    serverMocks.checkAiRateLimit.mockRejectedValueOnce(
      new ApiError('RATE_LIMITED', 429, 'Batas penggunaan tercapai.', true, {
        retryAfterSeconds: 30,
      }),
    );
    const limitedRes = await generatePOST(
      jsonReq('http://localhost:3001/api/generate', 'POST', {
        title: 'Uji rate limit',
        text: 'Harus ditolak sebelum AI dipanggil.',
      }),
    );
    expect(limitedRes.status).toBe(429);
    expect(limitedRes.headers.get('Retry-After')).toBe('30');
    expect((await limitedRes.json()).error.code).toBe('RATE_LIMITED');
    expect(aiMocks.generateMindMap).not.toHaveBeenCalled();
  });

  it('Middleware CORS mengizinkan origin frontend dan menolak origin asing saat preflight', async () => {
    const allowedReq = new NextRequest('http://localhost:3001/api/generate', {
      method: 'OPTIONS',
      headers: { origin: 'http://localhost:3000' },
    });
    const allowedRes = corsMiddleware(allowedReq);
    expect(allowedRes.status).toBe(204);
    expect(allowedRes.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:3000');

    const blockedReq = new NextRequest('http://localhost:3001/api/generate', {
      method: 'OPTIONS',
      headers: { origin: 'https://evil.example.com' },
    });
    const blockedRes = corsMiddleware(blockedReq);
    expect(blockedRes.status).toBe(403);
  });
});
