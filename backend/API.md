# Dokumentasi API — MindMap AI Backend

Base URL lokal: `http://localhost:3001`

Endpoint proyek menggunakan amplop `{ success, data | error }`. Endpoint AI memakai kontrak modul AI:

```json
// Sukses endpoint proyek
{ "success": true, "data": { ... } }

// Gagal endpoint proyek
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Pesan ramah dalam bahasa Indonesia beserta tindakan selanjutnya.",
    "details": {}
  }
}

// Sukses / gagal endpoint AI
{ "ok": true, "data": { ... } }
{ "ok": false, "error": { "code": "AI_UNAVAILABLE", "message": "...", "retryable": true } }
```

`GET /api/health` juga tetap memakai amplop `{ success, data }`.

## Autentikasi & Header

- Semua endpoint selain `GET /api/health` memerlukan sesi Supabase (cookie SSR atau header `Authorization: Bearer <access_token>`).
- Untuk mode guest, frontend melakukan **Supabase Anonymous Sign-In** sehingga `auth.uid()` tetap valid dan Row Level Security (RLS) aktif.
- Proyek guest terikat ke identitas guest saat ini. Buat akun dari sesi guest tersebut untuk mempertahankan akses; beralih ke akun lain tidak memindahkan proyek.
- Permintaan dengan body JSON wajib menyertakan `Content-Type: application/json` (maksimal `1 MB`).
- Batas AI dan penulisan proyek disimpan secara atomik di Supabase PostgreSQL melalui `consume_api_rate_limit`; terapkan migrasi `0005_atomic_rate_limits.sql`. Akses counter hanya tersedia untuk service role. Jika RPC gagal, permintaan gagal tertutup dengan error server, bukan melewati limiter.
- Batas permintaan AI serentak tetap per instans serverless dan bukan kuota lintas instans.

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

Endpoint AI memakai kode `INPUT_EMPTY`, `INPUT_TOO_LONG`, `TITLE_TOO_LONG`,
`AI_RATE_LIMIT`, `AI_TIMEOUT`, `AI_UNAVAILABLE`, `AI_EMPTY_RESPONSE`,
`AI_INVALID_OUTPUT`, dan `EXPAND_INVALID_NODE`. Respons error selalu menyertakan
`retryable`; detail internal provider tidak pernah dikirim ke klien.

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
      "ai": true,
      "mocked": false
    }
  }
}
```

`configuration` hanya menunjukkan kelengkapan konfigurasi publik Supabase dan konfigurasi AI. `mocked: true` berarti endpoint AI memakai fixture lokal. Nilai kredensial tidak pernah dikembalikan; status ini tidak menggantikan uji koneksi aktual.

### 2. `POST /api/generate`

Mengubah teks/catatan menjadi struktur mind map tervalidasi dengan posisi awal. **Tidak menyimpan ke database.**
Mendukung header opsional `Idempotency-Key` dan deduplikasi permintaan ganda yang berjalan bersamaan.

**Request Body:**

```json
{
  "title": "Rencana Peluncuran Produk",
  "text": "Kita akan meluncurkan MVP dalam 4 minggu...",
  "type": "plan"
}
```

- `title`: opsional, maks `100` karakter.
- `text`: wajib, maks `8.000` karakter.
- `type`: opsional (`"summary"` | `"brainstorm"` | `"plan"`), default `"summary"`.

**Response 200:**

```json
{
  "ok": true,
  "data": {
    "title": "Rencana Peluncuran Produk",
    "tree": { "root": { "id": "root", "label": "...", "description": "...", "children": [] } },
    "nodes": [
      {
        "node_id": "root",
        "parent_id": null,
        "label": "Rencana Peluncuran Produk",
        "description": "",
        "node_type": "root",
        "order_index": 0,
        "position_x": 0,
        "position_y": 0
      }
    ],
    "meta": {
      "model": "gpt-4o-mini",
      "repaired": false,
      "durationMs": 800,
      "nodeCount": 1,
      "depth": 1,
      "mocked": false
    }
  }
}
```

### 3. `POST /api/expand`

Mengembangkan satu node menjadi `3–6` subtopik baru sebagai **pratinjau** (ID sementara seperti `s1`). **Tidak mengubah database.**

**Request Body:**

```json
{
  "node": { "id": "node-uuid", "label": "Strategi Pemasaran", "description": "Fokus awal akuisisi pengguna" },
  "ancestors": ["Rencana Peluncuran Produk"],
  "existingChildren": ["Iklan Berbayar"],
  "instruction": "Fokus pada kanal organik berbiaya rendah",
  "avoidLabels": ["SEO lama"],
  "mapTitle": "Rencana Peluncuran Produk"
}
```

`node`, `ancestors`, dan `existingChildren` wajib. `instruction`, `avoidLabels`, dan `mapTitle` opsional. `avoidLabels` dipakai Regenerate agar saran dari pratinjau sebelumnya tidak diulang.

**Response 200:**

```json
{
  "ok": true,
  "data": {
    "suggestions": [
      { "id": "s1", "label": "Konten Edukasi", "description": "...", "children": [] }
    ],
    "meta": { "model": "gpt-4o-mini", "repaired": false, "durationMs": 800, "mocked": false }
  }
}
```

Terapkan saran di frontend hanya setelah pengguna memilih **Terapkan**, lalu ganti ID sementara dengan UUID baru. **Batal** tidak mengubah kanvas.

### 4. `GET /api/projects`

Mengambil daftar proyek milik pengguna yang masuk, diurutkan berdasarkan `updatedAt` terbaru. Mendukung query pencarian `?q=kata`.
Setiap proyek mencakup `nodeCount`, jumlah node tersimpan untuk ditampilkan pada kartu Dashboard.

### 5. `POST /api/projects`

Membuat proyek baru beserta seluruh node, edge, dan dekorasi editor awal (bila dikirim) dalam **satu transaksi atomik**.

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

`decorations` opsional. Jika dikirim, field ini divalidasi dan disimpan bersama graph.

**Response 201:** `{ "projectId": "...", "title": "...", "createdAt": "...", "updatedAt": "..." }`

### 6. `GET /api/projects/[id]`

Membuka detail proyek milik pengguna beserta pohon `root` (dirakit kembali lewat `parentId`), `nodes`, `edges`, dan `decorations` (`null` untuk proyek lama yang belum menyimpan dekorasi ke server).

### 7. `PUT /api/projects/[id]`

Menyimpan seluruh perubahan editor (`title` opsional, `nodes`, `edges`, posisi, dan `decorations` opsional) dalam **satu transaksi atomik**.

**Request Body:**

```json
{
  "title": "Judul Terbaru",
  "nodes": [ ... ],
  "edges": [ ... ],
  "decorations": { "stickies": [], "stickers": [], "nodeColors": {}, "bgTheme": "dots", "labels": [], "sections": [], "tapes": [], "drawings": [] }
}
```

**Response 200:** `{ "projectId": "...", "updatedAt": "..." }`

Sebelum menjalankan API terhadap database Supabase, terapkan semua migrasi pada `backend/supabase/migrations/`, termasuk metadata AI pada `0003_ai_generation_metadata.sql`.

### 8. `PATCH /api/projects/[id]`

Mengganti nama (`title`) dan/atau deskripsi (`description`) proyek.

### 9. `DELETE /api/projects/[id]`

Menghapus proyek milik pengguna beserta seluruh node & edge terkait (`ON DELETE CASCADE`).
