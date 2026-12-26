# Kontrak API MindMap AI

Semua respons JSON menggunakan amplop yang sama. Header respons selalu memuat
`X-Request-Id`.

Sukses: `{ "ok": true, "data": { ... } }`

Gagal: `{ "ok": false, "error": { "code": "...", "message": "...", "retryable": true|false } }`

`message` siap ditampilkan ke pengguna (Bahasa Indonesia). Tidak ada stack
trace.

## Autentikasi

Sesi Supabase lewat cookie (dipakai browser) atau header
`Authorization: Bearer <access_token>` (dipakai skrip dan tes).

- `/api/generate` dan `/api/expand`: login opsional bila
  `ALLOW_GUEST_AI=true`; tamu dibatasi lebih ketat. Bila `false`, login wajib.
- `/api/projects/**`: login wajib.
- `/api/health`: tanpa login.

## Kode error dan status HTTP

| code | HTTP | retryable | Arti |
| --- | ---: | :---: | --- |
| `VALIDATION_ERROR` | 400 | tidak | Body tidak sesuai skema (opsional `error.fields`) |
| `INPUT_EMPTY` | 400 | tidak | Teks kosong |
| `INPUT_TOO_LONG` | 400 | tidak | Teks lebih dari 8.000 karakter |
| `TITLE_TOO_LONG` | 400 | tidak | Judul lebih dari 100 karakter |
| `EXPAND_INVALID_NODE` | 400 | tidak | Node tidak bisa dikembangkan (termasuk tingkat 4) |
| `UNAUTHORIZED` | 401 | tidak | Belum login atau sesi berakhir |
| `FORBIDDEN` | 403 | tidak | Origin permintaan cookie tidak diizinkan |
| `NOT_FOUND` | 404 | tidak | Proyek tidak ada atau bukan milik pengguna |
| `CONFLICT` | 409 | tidak | Proyek sudah berubah sejak dibuka |
| `PAYLOAD_TOO_LARGE` | 413 | tidak | Body terlalu besar |
| `RATE_LIMITED` | 429 | ya | Batas backend tercapai; sertakan `Retry-After` dan `error.retryAfterSeconds` |
| `AI_RATE_LIMIT` | 429 | ya | Batas penyedia LLM tercapai |
| `AI_TIMEOUT` | 504 | ya | LLM terlalu lama |
| `AI_UNAVAILABLE` | 502 | ya | Penyedia LLM bermasalah |
| `AI_EMPTY_RESPONSE` | 502 | ya | LLM tidak mengembalikan isi |
| `AI_INVALID_OUTPUT` | 502 | ya | Hasil LLM tidak valid setelah perbaikan |
| `INTERNAL_ERROR` | 500 | ya | Kesalahan tak terduga |

## Tipe data

Node:

```ts
{
  node_id: string;
  parent_id: string | null;
  label: string;        // 1..120 karakter
  description: string;  // 0..500 karakter
  node_type: "root" | "branch" | "leaf";
  order_index: number;  // integer >= 0
  position_x: number;
  position_y: number;
}
```

Edge:

```ts
{
  edge_id: string;
  source_node_id: string;
  target_node_id: string;
  relation_label: string; // 0..120 karakter
}
```

Project:

```ts
{
  project_id: string; // UUID
  title: string;      // 1..100 karakter
  created_at: string; // ISO 8601
  updated_at: string; // ISO 8601
}
```

Saat menyimpan graf harus ada tepat satu root (`parent_id: null`), setiap
`node_id` unik, setiap `parent_id` merujuk node yang ada, dan tidak ada siklus.
Maksimum 300 node dan 300 edge. Posisi harus berupa angka terbatas. Server
menghitung ulang `node_type` dari struktur dan membuang field di luar skema.

## Endpoint

### `POST /api/generate`

Body: `{ title?: string, text: string, type?: "summary"|"brainstorm"|"plan" }`

200: `data = { title, tree, nodes: Node[], meta: { model, repaired, durationMs, nodeCount, depth, mocked } }`.

Tidak menyimpan apa pun.

### `POST /api/expand`

Body:

```ts
{
  node: { id: string; label: string; description: string };
  ancestors: string[];
  existingChildren: string[];
  instruction?: string; // <= 200 karakter
  avoidLabels?: string[];
  mapTitle?: string;
  projectId?: string; // UUID
}
```

200: `data = { suggestions: TreeNode[] /* 3..6, id sementara s1, s2, ... */, meta: { model, repaired, durationMs, mocked } }`.

`projectId` hanya untuk pencatatan log; abaikan bila bukan milik pengguna.
Tidak menyimpan apa pun.

### `GET /api/projects?q=&limit=20&cursor=`

200: `data = { projects: [{ project_id, title, created_at, updated_at, node_count }], next_cursor: string|null }`.

Urutan `updated_at` terbaru lebih dulu. `q` menyaring judul tanpa membedakan
huruf besar-kecil. `limit` 1..50.

### `POST /api/projects`

Body: `{ title: string, nodes: Node[], edges?: Edge[] }`

201: `data = { project: Project }`.

### `GET /api/projects/{id}`

200: `data = { project: Project, nodes: Node[], edges: Edge[], tree: { root: TreeNode } }`.

404 `NOT_FOUND` bila proyek tidak ada atau bukan milik pengguna.

### `PUT /api/projects/{id}`

Body: `{ title?: string, nodes: Node[], edges?: Edge[], expected_updated_at?: string }`.

Menggantikan seluruh isi graf secara atomik. Bila `expected_updated_at`
diberikan dan tidak sama dengan nilai di server: 409 `CONFLICT`.

200: `data = { project: { project_id, title, updated_at } }`.

### `PATCH /api/projects/{id}`

Body: `{ title: string }`

200: `data = { project: Project }`.

### `DELETE /api/projects/{id}`

200: `data = { deleted: true }`.

Menghapus proyek beserta semua node dan edge.

### `GET /api/health`

200: `{ ok: true, data: { status: "ok" } }`. Tanpa login dan tanpa informasi
rahasia atau konfigurasi.

## Perubahan kontrak

- 26 Desember 2026: ditambahkan `FORBIDDEN` (403) untuk menolak permintaan
  mutasi berbasis cookie dari `Origin` yang tidak diizinkan. Bearer token
  dikecualikan karena tidak memakai kredensial otomatis browser.
