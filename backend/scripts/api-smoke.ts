import { createClient } from '@supabase/supabase-js';

type JsonObject = Record<string, unknown>;
type StepResult = { name: string; passed: boolean; detail: string };

const args = new Set(process.argv.slice(2));
const real = args.has('--real');
const rate = args.has('--rate');
const baseUrl = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const text =
  'Susun rencana belajar dengan target kecil, sesi fokus, jeda istirahat, latihan aktif, dan evaluasi mingguan.';
const results: StepResult[] = [];
let tokenA = '';
let tokenB = '';
let projectId: string | undefined;
let lastProjectId: string | undefined;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function object(value: unknown): JsonObject {
  assert(
    typeof value === 'object' && value !== null && !Array.isArray(value),
    'Respons bukan objek JSON.',
  );
  return value as JsonObject;
}

function apiError(body: JsonObject): JsonObject {
  return object(body.error);
}

async function step(name: string, run: () => Promise<string>): Promise<void> {
  try {
    results.push({ name, passed: true, detail: await run() });
  } catch (error) {
    results.push({
      name,
      passed: false,
      detail: error instanceof Error ? error.message : 'Kesalahan tak terduga.',
    });
  }
}

async function request(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
): Promise<{ response: Response; body: JsonObject }> {
  const headers = new Headers();
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
  } catch {
    throw new Error(`Tidak dapat menghubungi server pada ${baseUrl}.`);
  }
  let body: JsonObject;
  try {
    body = object(await response.json());
  } catch {
    throw new Error(`Respons ${path} bukan JSON.`);
  }
  return { response, body };
}

function expectStatus(response: Response, body: JsonObject, status: number, code?: string): void {
  assert(
    response.status === status,
    `Status yang diharapkan ${status}, diterima ${response.status}.`,
  );
  if (code) {
    const error = apiError(body);
    assert(error.code === code, `Kode error yang diharapkan ${code}.`);
  }
}

function tokenFromEnv(
  emailName: 'TEST_EMAIL_A' | 'TEST_EMAIL_B',
  passwordName: 'TEST_PASSWORD_A' | 'TEST_PASSWORD_B',
): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const email = process.env[emailName];
  const password = process.env[passwordName];
  assert(
    url && anonKey && email && password,
    `Variabel login ${emailName}/${passwordName} belum diatur.`,
  );

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return supabase.auth.signInWithPassword({ email, password }).then(({ data, error }) => {
    assert(
      !error && data.session?.access_token,
      `Login ${emailName === 'TEST_EMAIL_A' ? 'A' : 'B'} gagal.`,
    );
    return data.session.access_token;
  });
}

function flattenSignature(nodes: unknown): string {
  assert(Array.isArray(nodes), 'data.nodes tidak tersedia.');
  const typed = nodes.map((value) => object(value));
  const byParent = new Map<string | null, JsonObject[]>();
  for (const node of typed) {
    const parentId = node.parent_id;
    assert(parentId === null || typeof parentId === 'string', 'parent_id tidak valid.');
    const siblings = byParent.get(parentId) ?? [];
    siblings.push(node);
    byParent.set(parentId, siblings);
  }
  for (const siblings of byParent.values()) {
    siblings.sort((left, right) => Number(left.order_index) - Number(right.order_index));
  }
  const roots = byParent.get(null) ?? [];
  assert(roots.length === 1, 'Graf harus memiliki tepat satu root.');
  const root = roots[0];
  assert(root, 'Root tidak tersedia.');

  const visit = (node: JsonObject): unknown => ({
    label: node.label,
    children: (byParent.get(String(node.node_id)) ?? []).map(visit),
  });
  return JSON.stringify(visit(root));
}

function treeSignature(treeValue: unknown): string {
  const tree = object(treeValue);
  const root = object(tree.root);
  const visit = (node: JsonObject): unknown => ({
    label: node.label,
    children: Array.isArray(node.children)
      ? node.children.map((child) => visit(object(child)))
      : [],
  });
  return JSON.stringify(visit(root));
}

function mapNodesFromResponse(data: JsonObject): JsonObject[] {
  assert(Array.isArray(data.nodes), 'data.nodes tidak tersedia.');
  return data.nodes.map((node) => object(node));
}

function depthAndAncestors(nodes: JsonObject[], targetId: string): string[] {
  const byId = new Map(nodes.map((node) => [String(node.node_id), node]));
  const ancestors: string[] = [];
  let current = byId.get(targetId);
  while (current && current.parent_id !== null) {
    const parent = byId.get(String(current.parent_id));
    assert(parent, 'Node memiliki parent yang tidak ditemukan.');
    ancestors.unshift(String(parent.label));
    current = parent;
    assert(ancestors.length <= nodes.length, 'Siklus terdeteksi pada graf.');
  }
  return ancestors;
}

function expandInput(node: JsonObject, ancestors: string[], mapTitle: string): JsonObject {
  return {
    node: {
      id: String(node.node_id),
      label: String(node.label),
      description: String(node.description ?? ''),
    },
    ancestors,
    existingChildren: [],
    mapTitle,
  };
}

async function runChecks(): Promise<void> {
  if ([...args].some((arg) => arg !== '--real' && arg !== '--rate')) {
    throw new Error('Opsi yang didukung hanya --real dan --rate.');
  }
  if (real && rate) throw new Error('--real dan --rate tidak dapat dipakai bersamaan.');

  await step('GET /api/health', async () => {
    const { response, body } = await request('/api/health');
    assert(
      response.ok && body.ok === true && object(body.data).status === 'ok',
      'Health check gagal.',
    );
    return '200 dan status ok';
  });

  await step('Login Supabase akun A', async () => {
    tokenA = await tokenFromEnv('TEST_EMAIL_A', 'TEST_PASSWORD_A');
    return 'berhasil; token tidak ditampilkan';
  });
  await step('Login Supabase akun B', async () => {
    tokenB = await tokenFromEnv('TEST_EMAIL_B', 'TEST_PASSWORD_B');
    return 'berhasil; token tidak ditampilkan';
  });

  const allowGuest = process.env.ALLOW_GUEST_AI;
  await step('Generate tanpa login', async () => {
    const { response, body } = await request('/api/generate', {
      method: 'POST',
      body: { text, type: 'summary' },
    });
    if (allowGuest === 'true') {
      assert(response.status === 200 && body.ok === true, 'Tamu seharusnya diizinkan generate.');
    } else if (allowGuest === 'false') {
      expectStatus(response, body, 401, 'UNAUTHORIZED');
    } else {
      assert(
        [200, 401].includes(response.status),
        'Diharapkan 200 atau 401 sesuai ALLOW_GUEST_AI.',
      );
      results.push({
        name: 'Catatan konfigurasi tamu',
        passed: true,
        detail: 'ALLOW_GUEST_AI tidak tersedia; status 200/401 diterima.',
      });
    }
    return `status ${response.status}${allowGuest === undefined ? ' (mode tamu tidak dikonfigurasi)' : ''}`;
  });

  let generatedData: JsonObject | undefined;
  await step('Generate sebagai A', async () => {
    assert(tokenA, 'Akun A belum login.');
    const { response, body } = await request('/api/generate', {
      method: 'POST',
      token: tokenA,
      body: { text, type: 'summary' },
    });
    assert(response.status === 200 && body.ok === true, 'Generate gagal.');
    generatedData = object(body.data);
    const nodes = mapNodesFromResponse(generatedData);
    assert(nodes.length > 0, 'Generate mengembalikan nodes kosong.');
    assert(
      nodes.filter((node) => node.parent_id === null).length === 1,
      'Generate tidak menghasilkan satu root.',
    );
    const meta = object(generatedData.meta);
    for (const field of ['model', 'repaired', 'durationMs', 'nodeCount', 'depth', 'mocked']) {
      assert(field in meta, `Meta tidak memiliki ${field}.`);
    }
    if (real) {
      assert(meta.mocked === false, '--real dipakai tetapi server mengembalikan hasil mock.');
    } else {
      assert(
        meta.mocked === true,
        'Smoke default mengharapkan MOCK_AI=true; gunakan --real untuk provider nyata.',
      );
    }
    return `${nodes.length} node`;
  });

  await step('Generate teks kosong', async () => {
    assert(tokenA, 'Akun A belum login.');
    const { response, body } = await request('/api/generate', {
      method: 'POST',
      token: tokenA,
      body: { text: '   ', type: 'summary' },
    });
    expectStatus(response, body, 400, 'INPUT_EMPTY');
    return '400 INPUT_EMPTY';
  });
  await step('Generate teks 8.001 karakter', async () => {
    assert(tokenA, 'Akun A belum login.');
    const { response, body } = await request('/api/generate', {
      method: 'POST',
      token: tokenA,
      body: { text: 'x'.repeat(8001), type: 'summary' },
    });
    expectStatus(response, body, 400, 'INPUT_TOO_LONG');
    return '400 INPUT_TOO_LONG';
  });

  if (generatedData) {
    const nodes = mapNodesFromResponse(generatedData);
    const expandable = nodes.find(
      (node) => depthAndAncestors(nodes, String(node.node_id)).length + 1 < 4,
    );
    await step('Expand node di bawah tingkat 4', async () => {
      assert(tokenA && expandable, 'Tidak ditemukan node yang dapat dikembangkan.');
      const { response, body } = await request('/api/expand', {
        method: 'POST',
        token: tokenA,
        body: expandInput(
          expandable,
          depthAndAncestors(nodes, String(expandable.node_id)),
          String(generatedData?.title ?? 'Mind map'),
        ),
      });
      assert(response.status === 200 && body.ok === true, 'Expand gagal.');
      const data = object(body.data);
      assert(
        Array.isArray(data.suggestions) &&
          data.suggestions.length >= 3 &&
          data.suggestions.length <= 6,
        'Jumlah saran bukan 3..6.',
      );
      return `${data.suggestions.length} saran`;
    });
    await step('Expand node tingkat 4', async () => {
      assert(tokenA && nodes.length, 'Akun A belum login atau hasil generate kosong.');
      const deepest = nodes.find(
        (node) => depthAndAncestors(nodes, String(node.node_id)).length === 3,
      );
      const node = deepest ?? {
        node_id: 'smoke-level-4',
        label: 'Node tingkat empat',
        description: '',
      };
      const ancestors =
        deepest !== undefined
          ? depthAndAncestors(nodes, String(deepest.node_id))
          : ['Root', 'Cabang', 'Subcabang'];
      const { response, body } = await request('/api/expand', {
        method: 'POST',
        token: tokenA,
        body: expandInput(node, ancestors, String(generatedData?.title ?? 'Mind map')),
      });
      expectStatus(response, body, 400, 'EXPAND_INVALID_NODE');
      return '400 EXPAND_INVALID_NODE';
    });
  } else {
    results.push({
      name: 'Expand node di bawah tingkat 4',
      passed: false,
      detail: 'Dilewati karena generate gagal.',
    });
    results.push({
      name: 'Expand node tingkat 4',
      passed: false,
      detail: 'Dilewati karena generate gagal.',
    });
  }

  await step('GET /api/projects tanpa login', async () => {
    const { response, body } = await request('/api/projects');
    expectStatus(response, body, 401, 'UNAUTHORIZED');
    return '401 UNAUTHORIZED';
  });

  let savedNodes: JsonObject[] | undefined;
  let projectUpdatedAt = '';
  await step('A membuat proyek dan daftar menghitung node', async () => {
    assert(tokenA && generatedData, 'Login A atau hasil generate tidak tersedia.');
    savedNodes = mapNodesFromResponse(generatedData);
    const { response, body } = await request('/api/projects', {
      method: 'POST',
      token: tokenA,
      body: { title: generatedData.title ?? 'Smoke test MindMap', nodes: savedNodes, edges: [] },
    });
    assert(response.status === 201 && body.ok === true, 'Pembuatan proyek gagal.');
    const data = object(body.data);
    const project = object(data.project);
    assert(typeof project.project_id === 'string', 'project_id tidak tersedia.');
    projectId = project.project_id;
    lastProjectId = projectId;
    projectUpdatedAt = String(project.updated_at);
    const list = await request('/api/projects', { token: tokenA });
    assert(list.response.status === 200 && list.body.ok === true, 'Daftar proyek A gagal.');
    const projects = object(list.body.data).projects;
    assert(Array.isArray(projects), 'Daftar proyek tidak tersedia.');
    const row = projects.map(object).find((item) => item.project_id === projectId);
    assert(row && row.node_count === savedNodes.length, 'node_count proyek tidak sesuai.');
    return `${savedNodes.length} node`;
  });

  await step('A membuka proyek dan struktur graf cocok', async () => {
    assert(tokenA && projectId && savedNodes, 'Proyek belum berhasil dibuat.');
    const { response, body } = await request(`/api/projects/${projectId}`, { token: tokenA });
    assert(response.status === 200 && body.ok === true, 'Membuka proyek gagal.');
    const data = object(body.data);
    assert(
      flattenSignature(savedNodes) === treeSignature(data.tree),
      'Label, parent, atau urutan saudara berubah.',
    );
    return 'struktur pohon sama';
  });

  let updatedNodes: JsonObject[] | undefined;
  await step('A menyimpan perubahan graf', async () => {
    assert(tokenA && projectId && savedNodes?.length, 'Proyek belum berhasil dibuat.');
    updatedNodes = savedNodes.map((node) => ({ ...node }));
    const firstNode = updatedNodes[0];
    assert(firstNode, 'Graf proyek kosong.');
    updatedNodes[0] = { ...firstNode, label: `${String(firstNode.label)} (diubah)` };
    const root = updatedNodes.find((node) => node.parent_id === null);
    assert(root, 'Root tidak tersedia.');
    const childOrder = updatedNodes
      .filter((node) => node.parent_id === root.node_id)
      .reduce((max, node) => Math.max(max, Number(node.order_index)), -1);
    updatedNodes.push({
      node_id: 'smoke-added-node',
      parent_id: root.node_id,
      label: 'Node smoke tambahan',
      description: '',
      order_index: childOrder + 1,
      position_x: Number(root.position_x) + 100,
      position_y: Number(root.position_y) + 100,
    });
    const { response, body } = await request(`/api/projects/${projectId}`, {
      method: 'PUT',
      token: tokenA,
      body: { nodes: updatedNodes, edges: [], expected_updated_at: projectUpdatedAt },
    });
    assert(response.status === 200 && body.ok === true, 'Penyimpanan ulang gagal.');
    projectUpdatedAt = String(object(object(body.data).project).updated_at);
    const reloaded = await request(`/api/projects/${projectId}`, { token: tokenA });
    assert(
      reloaded.response.status === 200 && reloaded.body.ok === true,
      'Membuka proyek setelah simpan gagal.',
    );
    const data = object(reloaded.body.data);
    assert(
      flattenSignature(updatedNodes) === treeSignature(data.tree),
      'Perubahan graf tidak tersimpan.',
    );
    assert(
      updatedNodes.some((node) => node.node_id === 'smoke-added-node'),
      'Node tambahan tidak tersimpan.',
    );
    return `${updatedNodes.length} node tersimpan`;
  });

  await step('expected_updated_at lama menghasilkan conflict', async () => {
    assert(tokenA && projectId && updatedNodes, 'Perubahan proyek belum tersedia.');
    const { response, body } = await request(`/api/projects/${projectId}`, {
      method: 'PUT',
      token: tokenA,
      body: {
        nodes: updatedNodes,
        edges: [],
        expected_updated_at: '2000-01-01T00:00:00.000Z',
      },
    });
    expectStatus(response, body, 409, 'CONFLICT');
    return '409 CONFLICT';
  });

  const bChecks: Array<{ method: string; body?: unknown }> = [
    { method: 'GET' },
    { method: 'PUT', body: { nodes: savedNodes ?? [], edges: [] } },
    { method: 'PATCH', body: { title: 'Tidak diizinkan' } },
    { method: 'DELETE' },
  ];
  for (const check of bChecks) {
    await step(`B ${check.method} proyek A`, async () => {
      assert(tokenB && projectId, 'Login B atau project_id tidak tersedia.');
      const { response, body } = await request(`/api/projects/${projectId}`, {
        method: check.method,
        token: tokenB,
        ...(check.body !== undefined ? { body: check.body } : {}),
      });
      expectStatus(response, body, 404, 'NOT_FOUND');
      return '404 NOT_FOUND';
    });
  }
  await step('Daftar B tidak memuat proyek A', async () => {
    assert(tokenB && projectId, 'Login B atau project_id tidak tersedia.');
    const { response, body } = await request('/api/projects', { token: tokenB });
    assert(response.status === 200 && body.ok === true, 'Daftar proyek B gagal.');
    const projects = object(body.data).projects;
    assert(
      Array.isArray(projects) &&
        !projects.map(object).some((item) => item.project_id === projectId),
      'Daftar B memuat proyek A.',
    );
    return 'proyek tidak terlihat';
  });

  await step('PUT dua root ditolak', async () => {
    assert(tokenA && projectId && savedNodes?.length, 'Proyek belum tersedia.');
    const invalidGraph = [
      ...savedNodes,
      {
        node_id: 'smoke-second-root',
        parent_id: null,
        label: 'Root kedua',
        description: '',
        order_index: 1,
        position_x: 0,
        position_y: 0,
      },
    ];
    const { response, body } = await request(`/api/projects/${projectId}`, {
      method: 'PUT',
      token: tokenA,
      body: { nodes: invalidGraph, edges: [] },
    });
    expectStatus(response, body, 400, 'VALIDATION_ERROR');
    return '400 VALIDATION_ERROR';
  });
  await step('ID bukan UUID menghasilkan 404', async () => {
    assert(tokenA, 'Akun A belum login.');
    const { response, body } = await request('/api/projects/not-a-uuid', { token: tokenA });
    expectStatus(response, body, 404, 'NOT_FOUND');
    return '404 NOT_FOUND';
  });

  await step('A mengganti nama proyek', async () => {
    assert(tokenA && projectId, 'Proyek belum tersedia.');
    const { response, body } = await request(`/api/projects/${projectId}`, {
      method: 'PATCH',
      token: tokenA,
      body: { title: 'Smoke test - diperbarui' },
    });
    assert(response.status === 200 && body.ok === true, 'Ganti nama gagal.');
    return '200';
  });
  await step('Judul kosong ditolak', async () => {
    assert(tokenA && projectId, 'Proyek belum tersedia.');
    const { response, body } = await request(`/api/projects/${projectId}`, {
      method: 'PATCH',
      token: tokenA,
      body: { title: '' },
    });
    expectStatus(response, body, 400, 'VALIDATION_ERROR');
    return '400 VALIDATION_ERROR';
  });

  if (rate) {
    await step('Rate limit dan Retry-After', async () => {
      assert(tokenA, 'Akun A belum login.');
      const maxRequests = 50;
      for (let index = 0; index < maxRequests; index += 1) {
        const { response, body } = await request('/api/generate', {
          method: 'POST',
          token: tokenA,
          body: { text, type: 'summary' },
        });
        const error = response.status === 429 ? apiError(body) : {};
        if (response.status === 429 && error.code === 'RATE_LIMITED') {
          assert(response.headers.has('Retry-After'), 'Header Retry-After tidak tersedia.');
          return `429 setelah ${index + 1} permintaan; turunkan RATE_AI_USER_PER_MIN bila perlu`;
        }
      }
      throw new Error(
        `Batas tidak tercapai setelah ${maxRequests} permintaan; turunkan RATE_AI_USER_PER_MIN dan RATE_AI_USER_PER_DAY lalu ulangi.`,
      );
    });
  }

  await step('A menghapus proyek', async () => {
    assert(tokenA && projectId, 'Proyek belum tersedia.');
    const { response, body } = await request(`/api/projects/${projectId}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert(
      response.status === 200 && object(body.data).deleted === true,
      'Penghapusan proyek gagal.',
    );
    projectId = undefined;
    return '200 deleted=true';
  });
  await step('Proyek terhapus tidak ditemukan', async () => {
    assert(tokenA && lastProjectId, 'Akun A atau ID proyek tidak tersedia.');
    const { response, body } = await request(`/api/projects/${lastProjectId}`, { token: tokenA });
    expectStatus(response, body, 404, 'NOT_FOUND');
    return '404 NOT_FOUND';
  });
}

async function main(): Promise<void> {
  try {
    await runChecks();
  } finally {
    if (projectId) {
      try {
        assert(tokenA, 'Akun A belum login; proyek tidak dapat dibersihkan otomatis.');
        const { response, body } = await request(`/api/projects/${projectId}`, {
          method: 'DELETE',
          token: tokenA,
        });
        assert(response.ok || response.status === 404, 'Penghapusan otomatis gagal.');
        if (response.status !== 404)
          assert(object(body.data).deleted === true, 'Respons cleanup tidak valid.');
        results.push({ name: 'Pembersihan proyek', passed: true, detail: 'proyek smoke dihapus' });
      } catch (error) {
        results.push({
          name: 'Pembersihan proyek',
          passed: false,
          detail: error instanceof Error ? error.message : 'Penghapusan otomatis gagal.',
        });
      }
    } else {
      results.push({
        name: 'Pembersihan proyek',
        passed: true,
        detail: 'tidak ada proyek tersisa',
      });
    }
    const nameWidth = Math.max(...results.map((item) => item.name.length), 4);
    console.log(`\n${'HASIL'.padEnd(8)} ${'LANGKAH'.padEnd(nameWidth)} DETAIL`);
    for (const result of results) {
      console.log(
        `${(result.passed ? 'LULUS' : 'GAGAL').padEnd(8)} ${result.name.padEnd(nameWidth)} ${result.detail}`,
      );
    }
    if (results.some((result) => !result.passed)) process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Kesalahan tak terduga.');
  process.exitCode = 1;
});
