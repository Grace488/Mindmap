# Referensi API MindMap AI

Dokumen ini mengikuti [kontrak API](./API_CONTRACT.md). Semua URL relatif terhadap
origin backend, semua respons memakai `{ "ok": true, "data": ... }` atau
`{ "ok": false, "error": ... }`, dan setiap respons menyertakan `X-Request-Id`
serta `Cache-Control: no-store`.

Untuk contoh perintah, tetapkan `BASE_URL` ke alamat backend dan `TOKEN` ke
access token Supabase hasil login. Jangan mencetak atau menyimpan token di
repositori. Body contoh mind map untuk penyimpanan:

```json
{
  "title": "Strategi Belajar",
  "nodes": [
    {
      "node_id": "root",
      "parent_id": null,
      "label": "Strategi Belajar",
      "description": "",
      "node_type": "root",
      "order_index": 0,
      "position_x": 0,
      "position_y": 0
    }
  ],
  "edges": []
}
```

## `GET /api/health`

Pemeriksaan kesiapan sederhana; publik, tanpa body.

Sukses: `200 { "ok": true, "data": { "status": "ok" } }`.
Error yang mungkin: `INTERNAL_ERROR`.

```json
{ "ok": true, "data": { "status": "ok" } }
```

```ts
const response = await fetch(`${BASE_URL}/api/health`);
```

```powershell
Invoke-RestMethod -Method Get -Uri "$env:BASE_URL/api/health"
```

```sh
curl "$BASE_URL/api/health"
```

## `POST /api/generate`

Membuat draf tanpa menyimpan. Auth opsional jika `ALLOW_GUEST_AI=true`; selain
itu wajib Bearer/cookie login. Body: `{ title?, text, type? }`, `type` salah
satu `summary`, `brainstorm`, atau `plan`; teks 1–8.000 karakter.

Sukses `200`: `{ title, tree, nodes, meta }`. `meta` berisi `model`, `repaired`,
`durationMs`, `nodeCount`, `depth`, `mocked`. Potongan data nyata mode mock di
bawah menampilkan tiga node awal dan metadata; respons sebenarnya juga berisi
`tree` serta seluruh 21 node:

```json
{
  "ok": true,
  "data": {
    "title": "Strategi Belajar Efektif",
    "nodes": [
      {
        "node_id": "root",
        "parent_id": null,
        "label": "Strategi Belajar Efektif",
        "description": "Cara mengatur proses belajar dengan kebiasaan yang terencana dan evaluasi rutin.",
        "node_type": "root",
        "order_index": 0,
        "position_x": 0,
        "position_y": 630
      },
      {
        "node_id": "n1",
        "parent_id": "root",
        "label": "Manajemen Waktu",
        "description": "Atur sesi belajar agar fokus dan istirahat seimbang.",
        "node_type": "branch",
        "order_index": 0,
        "position_x": 280,
        "position_y": 90
      },
      {
        "node_id": "n2",
        "parent_id": "n1",
        "label": "Jadwal realistis",
        "description": "Pilih waktu yang sesuai rutinitas harian.",
        "node_type": "leaf",
        "order_index": 0,
        "position_x": 560,
        "position_y": 0
      }
    ],
    "meta": {
      "model": "mock",
      "repaired": false,
      "durationMs": 803.0806670000001,
      "nodeCount": 21,
      "depth": 3,
      "mocked": true
    }
  }
}
```

Kemungkinan error: `INPUT_EMPTY`, `INPUT_TOO_LONG`, `TITLE_TOO_LONG`,
`UNAUTHORIZED`, `RATE_LIMITED`, `AI_RATE_LIMIT`, `AI_TIMEOUT`,
`AI_UNAVAILABLE`, `AI_EMPTY_RESPONSE`, `AI_INVALID_OUTPUT`,
`PAYLOAD_TOO_LARGE`, `VALIDATION_ERROR`.

```ts
await fetch(`${BASE_URL}/api/generate`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({ text, type: 'summary' }),
});
```

```powershell
$headers = @{ Authorization = "Bearer $token" }
Invoke-RestMethod -Method Post -Uri "$env:BASE_URL/api/generate" -Headers $headers `
  -ContentType "application/json" -Body '{"text":"Susun strategi belajar mingguan.","type":"summary"}'
```

```sh
curl -X POST "$BASE_URL/api/generate" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"text":"Susun strategi belajar mingguan.","type":"summary"}'
```

## `POST /api/expand`

Meminta 3–6 saran untuk node, tanpa menyimpan. Auth mengikuti generate.
Body berisi `node: { id, label, description }`, `ancestors: string[]`,
`existingChildren: string[]`, dan opsional `instruction`, `avoidLabels`,
`mapTitle`, `projectId` (UUID).

Sukses `200`: `{ suggestions: TreeNode[], meta: { model, repaired, durationMs, mocked } }`.
Kemungkinan error: `EXPAND_INVALID_NODE`, `UNAUTHORIZED`, `RATE_LIMITED`,
`AI_RATE_LIMIT`, `AI_TIMEOUT`, `AI_UNAVAILABLE`, `AI_EMPTY_RESPONSE`,
`AI_INVALID_OUTPUT`, `PAYLOAD_TOO_LARGE`, `VALIDATION_ERROR`.

```json
{
  "ok": true,
  "data": {
    "suggestions": [
      {
        "id": "s1",
        "label": "Prioritas harian",
        "description": "Pilih materi yang paling perlu diselesaikan lebih dahulu.",
        "children": []
      },
      {
        "id": "s2",
        "label": "Perkiraan durasi",
        "description": "Perkirakan waktu untuk tiap tugas sebelum menyusun jadwal.",
        "children": []
      },
      {
        "id": "s3",
        "label": "Tinjau jadwal",
        "description": "Periksa kembali rencana saat kegiatan harian berubah.",
        "children": []
      },
      {
        "id": "s4",
        "label": "Batas sesi",
        "description": "Tentukan waktu mulai dan selesai agar sesi tetap terarah.",
        "children": []
      }
    ],
    "meta": {
      "model": "mock",
      "repaired": false,
      "durationMs": 805.198083,
      "mocked": true
    }
  }
}
```

```ts
await fetch(`${BASE_URL}/api/expand`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({
    node: { id: 'n1', label: 'Manajemen Waktu', description: '' },
    ancestors: ['Strategi Belajar'],
    existingChildren: [],
  }),
});
```

```powershell
Invoke-RestMethod -Method Post -Uri "$env:BASE_URL/api/expand" -Headers $headers `
  -ContentType "application/json" `
  -Body '{"node":{"id":"n1","label":"Manajemen Waktu","description":""},"ancestors":["Strategi Belajar"],"existingChildren":[]}'
```

```sh
curl -X POST "$BASE_URL/api/expand" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"node":{"id":"n1","label":"Manajemen Waktu","description":""},"ancestors":["Strategi Belajar"],"existingChildren":[]}'
```

## `GET /api/projects`

Daftar proyek milik akun aktif; wajib login. Query opsional: `q`, `limit`
(1–50, default 20), `cursor`.

Sukses `200`: `{ projects: [{ project_id, title, created_at, updated_at, node_count }], next_cursor }`.
Kemungkinan error: `UNAUTHORIZED`, `VALIDATION_ERROR`, `INTERNAL_ERROR`.

```json
{
  "ok": true,
  "data": {
    "projects": [
      {
        "project_id": "00000000-0000-4000-8000-000000000001",
        "title": "Strategi Belajar",
        "created_at": "2026-12-26T10:00:00.000Z",
        "updated_at": "2026-12-26T10:00:00.000Z",
        "node_count": 1
      }
    ],
    "next_cursor": null
  }
}
```

```ts
await fetch(`${BASE_URL}/api/projects?limit=20`, {
  headers: { Authorization: `Bearer ${token}` },
});
```

```powershell
Invoke-RestMethod -Method Get -Uri "$env:BASE_URL/api/projects?limit=20" -Headers $headers
```

```sh
curl "$BASE_URL/api/projects?limit=20" -H "Authorization: Bearer $TOKEN"
```

## `POST /api/projects`

Membuat proyek baru secara atomik; wajib login. Body: `{ title, nodes, edges? }`.
Sukses `201`: `{ project: { project_id, title, created_at, updated_at } }`.
Kemungkinan error: `UNAUTHORIZED`, `VALIDATION_ERROR`, `PAYLOAD_TOO_LARGE`,
`RATE_LIMITED`, `INTERNAL_ERROR`.

```json
{
  "ok": true,
  "data": {
    "project": {
      "project_id": "00000000-0000-4000-8000-000000000001",
      "title": "Strategi Belajar",
      "created_at": "2026-12-26T10:00:00.000Z",
      "updated_at": "2026-12-26T10:00:00.000Z"
    }
  }
}
```

```ts
await fetch(`${BASE_URL}/api/projects`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify(graph),
});
```

```powershell
Invoke-RestMethod -Method Post -Uri "$env:BASE_URL/api/projects" -Headers $headers `
  -ContentType "application/json" -Body $graphJson
```

```sh
curl -X POST "$BASE_URL/api/projects" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d @project.json
```

## `GET /api/projects/{id}`

Membuka proyek beserta graf; wajib login dan hanya pemilik yang dapat melihat.
Sukses `200`: `{ project, nodes, edges, tree: { root } }`.
Kemungkinan error: `UNAUTHORIZED`, `NOT_FOUND`, `INTERNAL_ERROR`.

```json
{
  "ok": true,
  "data": {
    "project": {
      "project_id": "00000000-0000-4000-8000-000000000001",
      "title": "Strategi Belajar",
      "created_at": "2026-12-26T10:00:00.000Z",
      "updated_at": "2026-12-26T10:00:00.000Z"
    },
    "nodes": [
      {
        "node_id": "root",
        "parent_id": null,
        "label": "Strategi Belajar",
        "description": "",
        "node_type": "root",
        "order_index": 0,
        "position_x": 0,
        "position_y": 0
      }
    ],
    "edges": [],
    "tree": {
      "root": { "id": "root", "label": "Strategi Belajar", "description": "", "children": [] }
    }
  }
}
```

```ts
await fetch(`${BASE_URL}/api/projects/${projectId}`, {
  headers: { Authorization: `Bearer ${token}` },
});
```

```powershell
Invoke-RestMethod -Method Get -Uri "$env:BASE_URL/api/projects/$projectId" -Headers $headers
```

```sh
curl "$BASE_URL/api/projects/$PROJECT_ID" -H "Authorization: Bearer $TOKEN"
```

## `PUT /api/projects/{id}`

Mengganti seluruh graf secara atomik; wajib login. Body: `{ title?, nodes, edges?,
expected_updated_at? }`. Gunakan `expected_updated_at` yang diterima dari GET
atau PUT terakhir. Jika nilainya sudah kedaluwarsa, server mengembalikan
`409 CONFLICT`; muat ulang proyek dan beri tahu pengguna sebelum menimpa.

Sukses `200`: `{ project: { project_id, title, updated_at } }`.
Kemungkinan error: `UNAUTHORIZED`, `NOT_FOUND`, `CONFLICT`, `VALIDATION_ERROR`,
`PAYLOAD_TOO_LARGE`, `RATE_LIMITED`, `INTERNAL_ERROR`.

```json
{
  "ok": true,
  "data": {
    "project": {
      "project_id": "00000000-0000-4000-8000-000000000001",
      "title": "Strategi Belajar",
      "updated_at": "2026-12-26T10:05:00.000Z"
    }
  }
}
```

```ts
await fetch(`${BASE_URL}/api/projects/${projectId}`, {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({ ...graph, expected_updated_at: project.updated_at }),
});
```

```powershell
Invoke-RestMethod -Method Put -Uri "$env:BASE_URL/api/projects/$projectId" -Headers $headers `
  -ContentType "application/json" -Body $updatedGraphJson
```

```sh
curl -X PUT "$BASE_URL/api/projects/$PROJECT_ID" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d @updated-project.json
```

## `PATCH /api/projects/{id}`

Mengganti judul saja; wajib login. Body: `{ title }`, 1–100 karakter.
Sukses `200`: `{ project }`.
Kemungkinan error: `UNAUTHORIZED`, `NOT_FOUND`, `VALIDATION_ERROR`,
`RATE_LIMITED`, `INTERNAL_ERROR`.

```json
{
  "ok": true,
  "data": {
    "project": {
      "project_id": "00000000-0000-4000-8000-000000000001",
      "title": "Judul baru",
      "created_at": "2026-12-26T10:00:00.000Z",
      "updated_at": "2026-12-26T10:05:00.000Z"
    }
  }
}
```

```ts
await fetch(`${BASE_URL}/api/projects/${projectId}`, {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({ title: 'Judul baru' }),
});
```

```powershell
Invoke-RestMethod -Method Patch -Uri "$env:BASE_URL/api/projects/$projectId" -Headers $headers `
  -ContentType "application/json" -Body '{"title":"Judul baru"}'
```

```sh
curl -X PATCH "$BASE_URL/api/projects/$PROJECT_ID" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"title":"Judul baru"}'
```

## `DELETE /api/projects/{id}`

Menghapus proyek dan seluruh grafnya; wajib login. Body kosong.
Sukses `200`: `{ deleted: true }`.
Kemungkinan error: `UNAUTHORIZED`, `NOT_FOUND`, `RATE_LIMITED`, `INTERNAL_ERROR`.

```json
{ "ok": true, "data": { "deleted": true } }
```

```ts
await fetch(`${BASE_URL}/api/projects/${projectId}`, {
  method: 'DELETE',
  headers: { Authorization: `Bearer ${token}` },
});
```

```powershell
Invoke-RestMethod -Method Delete -Uri "$env:BASE_URL/api/projects/$projectId" -Headers $headers
```

```sh
curl -X DELETE "$BASE_URL/api/projects/$PROJECT_ID" -H "Authorization: Bearer $TOKEN"
```

## Alur kerja frontend

1. `POST /api/generate` untuk membuat draf; edit `data.nodes` di editor.
2. Simpan pertama kali dengan `POST /api/projects`; simpan `project_id` dan
   `updated_at` yang diterima.
3. Simpan perubahan berikutnya dengan `PUT /api/projects/{id}` dan
   `expected_updated_at` terakhir.
4. Saat membuka dari Dashboard, gunakan `GET /api/projects/{id}`. Ambil
   `updated_at` baru sebagai versi berikutnya.
5. Ganti judul saja dengan PATCH; hapus dengan DELETE.

`GET /api/projects` menggunakan cursor opaque dari `next_cursor`. Kirim nilai
itu pada permintaan berikutnya, bersama `limit` yang sama. Berhenti ketika
`next_cursor` bernilai `null`; urutan adalah `updated_at` terbaru lebih dulu.

Untuk `RATE_LIMITED`, tunggu sekurangnya nilai detik pada header `Retry-After`
(juga tersedia sebagai `error.retryAfterSeconds`). Jangan melakukan retry
berulang tanpa jeda. `AI_RATE_LIMIT` berarti batas penyedia AI; tampilkan pesan
dan izinkan mencoba lagi setelah jeda.

## Kode error dan saran UI

| Kode                  | HTTP | Saran tampilan                                                 |
| --------------------- | ---: | -------------------------------------------------------------- |
| `VALIDATION_ERROR`    |  400 | Tandai field dari `error.fields`; tampilkan pesan dekat input. |
| `INPUT_EMPTY`         |  400 | Pesan di bawah editor teks.                                    |
| `INPUT_TOO_LONG`      |  400 | Penghitung karakter dan batas 8.000.                           |
| `TITLE_TOO_LONG`      |  400 | Validasi judul, maksimal 100 karakter.                         |
| `EXPAND_INVALID_NODE` |  400 | Nonaktifkan aksi expand pada node tingkat maksimum.            |
| `UNAUTHORIZED`        |  401 | Arahkan ke login atau perbarui sesi.                           |
| `FORBIDDEN`           |  403 | Tolak aksi; jangan otomatis mengulang dari origin lain.        |
| `NOT_FOUND`           |  404 | Tampilkan proyek tidak ditemukan atau tidak dapat diakses.     |
| `CONFLICT`            |  409 | Muat ulang dan minta pengguna menggabungkan perubahan.         |
| `PAYLOAD_TOO_LARGE`   |  413 | Kurangi graf atau ukuran permintaan.                           |
| `RATE_LIMITED`        |  429 | Hormati `Retry-After` sebelum mengaktifkan ulang aksi.         |
| `AI_RATE_LIMIT`       |  429 | Beri tahu bahwa kuota penyedia AI tercapai.                    |
| `AI_TIMEOUT`          |  504 | Pertahankan teks dan tampilkan tombol coba lagi.               |
| `AI_UNAVAILABLE`      |  502 | Tampilkan gangguan sementara.                                  |
| `AI_EMPTY_RESPONSE`   |  502 | Tawarkan generate ulang.                                       |
| `AI_INVALID_OUTPUT`   |  502 | Tawarkan generate ulang dan jangan simpan hasil rusak.         |
| `INTERNAL_ERROR`      |  500 | Pesan umum dengan `X-Request-Id` untuk dukungan.               |
