# Dokumentasi API — MindMap AI Backend

Base URL lokal: `http://localhost:3001`

Semua respons menggunakan amplop JSON konsisten:

```json
// Sukses
{ "success": true, "data": { ... } }

// Gagal
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Pesan ramah dalam bahasa Indonesia beserta tindakan selanjutnya.",
    "details": {}
  }
}
```

## Autentikasi & Header

- Semua endpoint selain `GET /api/health` memerlukan sesi Supabase (cookie SSR atau header `Authorization: Bearer <access_token>`).
- Untuk mode guest, frontend melakukan **Supabase Anonymous Sign-In** sehingga `auth.uid()` tetap valid dan Row Level Security (RLS) aktif.
- Permintaan dengan body JSON wajib menyertakan `Content-Type: application/json` (maksimal `1 MB`).

## Daftar Kode Error

| Kode                 | HTTP | Keterangan                                                             |
| -------------------- | ---- | ---------------------------------------------------------------------- |
| `VALIDATION_ERROR`   | 400  | Input kosong, tipe salah, UUID invalid, atau melanggar aturan hierarki |
| `UNAUTHORIZED`       | 401  | Sesi tidak ditemukan atau sudah berakhir                               |
| `FORBIDDEN`          | 403  | Tidak memiliki izin mengakses proyek milik pengguna lain               |
| `NOT_FOUND`          | 404  | Proyek atau node tidak ditemukan                                       |
| `INPUT_TOO_LONG`     | 413  | Judul > 100 karakter, teks > 8.000 karakter, atau body > 1 MB          |
| `RATE_LIMITED`       | 429  | Batas permintaan/kuota tercapai (menyertakan header `Retry-After`)     |
| `LLM_TIMEOUT`        | 504  | Pemanggilan AI melebihi batas waktu (`30 detik`)                       |
| `LLM_UNAVAILABLE`    | 502  | Layanan AI tidak tersedia / gangguan jaringan                          |
| `LLM_INVALID_OUTPUT` | 502  | JSON AI tetap tidak valid setelah maks 1x perbaikan otomatis           |
| `DB_ERROR`           | 500  | Kegagalan penyimpanan atau pembacaan database                          |

## Kebijakan Penghapusan Node Induk (BR-06)

- Ketika sebuah node induk dihapus di editor dan disimpan lewat `PUT /api/projects/[id]`, seluruh node turunan dan edge yang terhubung **ikut terhapus** (konsisten antara validator backend dan foreign key `ON DELETE CASCADE` di PostgreSQL).
- Jika seluruh anak sebuah node dihapus, node induk berubah menjadi `nodeType: "leaf"` secara otomatis tanpa error.

---

## Endpoint

### 1. `GET /api/health`

Cek status layanan.

**Response 200:**

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "mindmap-ai-backend",
    "timestamp": "2026-12-16T11:30:00.000Z",
    "environment": "development",
    "configuration": {
      "supabase": true,
      "aiProvider": "openai",
      "ai": true
    }
  }
}
```

`configuration` hanya menunjukkan kelengkapan konfigurasi publik Supabase dan API key provider AI yang dipilih. Nilai kredensial tidak pernah dikembalikan; status ini tidak menggantikan uji koneksi aktual.

### 2. `POST /api/generate`

Mengubah teks/catatan menjadi struktur mind map tervalidasi dengan posisi awal. **Tidak menyimpan ke database.**
Mendukung header opsional `Idempotency-Key` dan deduplikasi permintaan ganda yang berjalan bersamaan.

**Request Body:**

```json
{
  "title": "Rencana Peluncuran Produk",
  "text": "Kita akan meluncurkan MVP dalam 4 minggu...",
  "mapType": "planning"
}
```

- `title`: wajib, maks `100` karakter.
- `text`: wajib, maks `8.000` karakter.
- `mapType`: opsional (`"summary"` | `"brainstorming"` | `"planning"`), default `"summary"`.

**Response 200:**

```json
{
  "success": true,
  "data": {
    "root": {
      "id": "uuid",
      "parentId": null,
      "label": "Rencana Peluncuran Produk",
      "description": "Ringkasan jadwal",
      "nodeType": "root",
      "position": { "x": 0, "y": 0 },
      "orderIndex": 0,
      "children": []
    },
    "nodes": [],
    "edges": [],
    "meta": {
      "mapType": "planning",
      "truncated": false,
      "fallback": false,
      "model": "gpt-4o-mini",
      "totalNodes": 12,
      "maxDepthReached": 3
    }
  }
}
```

### 3. `POST /api/expand`

Mengembangkan satu node menjadi `3–6` subtopik baru sebagai **pratinjau** (ID berawalan `tmp_`). **Tidak mengubah database.**

**Request Body:**

```json
{
  "node": { "label": "Strategi Pemasaran", "description": "Fokus awal akuisisi pengguna" },
  "parentContext": ["Rencana Peluncuran Produk"],
  "instruction": "Fokus pada kanal organik berbiaya rendah",
  "existingChildLabels": ["Iklan Berbayar"],
  "currentDepth": 2
}
```

**Response 200:**

```json
{
  "success": true,
  "data": {
    "children": [
      { "id": "tmp_...", "label": "Konten Edukasi", "description": "...", "children": [] }
    ],
    "meta": { "fallback": false, "model": "gpt-4o-mini" }
  }
}
```

### 4. `GET /api/projects`

Mengambil daftar proyek milik pengguna yang masuk, diurutkan berdasarkan `updatedAt` terbaru. Mendukung query pencarian `?q=kata`.
Setiap proyek mencakup `nodeCount`, jumlah node tersimpan untuk ditampilkan pada kartu Dashboard.

### 5. `POST /api/projects`

Membuat proyek baru beserta seluruh node & edge awal dalam **satu transaksi atomik**.

**Request Body:**

```json
{
  "title": "Proyek Baru",
  "description": "Catatan proyek",
  "mapType": "summary",
  "nodes": [
    {
      "id": "11111111-1111-4111-8111-111111111111",
      "parentId": null,
      "label": "Topik Utama",
      "description": "",
      "nodeType": "root",
      "position": { "x": 0, "y": 0 },
      "orderIndex": 0
    }
  ],
  "edges": []
}
```

**Response 201:** `{ "projectId": "...", "title": "...", "createdAt": "...", "updatedAt": "..." }`

### 6. `GET /api/projects/[id]`

Membuka detail proyek milik pengguna beserta pohon `root` (dirakit kembali lewat `parentId`), `nodes`, dan `edges`.

### 7. `PUT /api/projects/[id]`

Menyimpan seluruh perubahan editor (`title` opsional, `nodes`, `edges`, posisi) dalam **satu transaksi atomik**.

**Request Body:**

```json
{
  "title": "Judul Terbaru",
  "nodes": [ ... ],
  "edges": [ ... ]
}
```

**Response 200:** `{ "projectId": "...", "updatedAt": "..." }`

### 8. `PATCH /api/projects/[id]`

Mengganti nama (`title`) dan/atau deskripsi (`description`) proyek.

### 9. `DELETE /api/projects/[id]`

Menghapus proyek milik pengguna beserta seluruh node & edge terkait (`ON DELETE CASCADE`).
