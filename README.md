<div align="center">

<img src="./frontend/public/icon-192.png" width="112" alt="Logo MindMap AI" />

# MindMap AI

### *Turn Your Thoughts Into Clarity*

Ubah catatan dan ide mentah menjadi **mind map interaktif** dengan AI. Edit hasilnya, kembangkan cabang, simpan proyek, lalu ekspor sebagai gambar.

<br />

[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2015-000000?style=flat-square&logo=next.js)](./frontend/README.md)
[![Backend](https://img.shields.io/badge/Backend-Next.js%20API-000000?style=flat-square&logo=next.js)](./backend/API.md)
[![Database](https://img.shields.io/badge/Database-Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white)](./backend/docs/DATABASE.md)
[![Hosting](https://img.shields.io/badge/Hosting-Vercel-000000?style=flat-square&logo=vercel)](https://mindmapp-ai.vercel.app)

<br />

[🌐 Buka MindMap AI](https://mindmapp-ai.vercel.app) &nbsp;&bull;&nbsp;
[📖 Panduan Frontend](./frontend/README.md) &nbsp;&bull;&nbsp;
[⚙️ Referensi API](./backend/API.md) &nbsp;&bull;&nbsp;
[🚀 Mulai Menjalankan Lokal](#cara-menjalankan-backend-secara-lokal-untuk-tim)

</div>

---

## Masalah yang Dipecahkan

Pelajar, mahasiswa, pekerja, hingga peneliti sering menghadapi informasi dalam bentuk paragraf panjang atau catatan yang belum terstruktur. Memilah gagasan utama, menentukan subtopik, dan memetakan hubungan antaride secara manual memakan banyak waktu dan energi. Akibatnya, orang sering menunda merangkum atau kewalahan saat memulai dari kanvas kosong.

## Solusi & Inovasi

MindMap AI memangkas proses tersebut menjadi satu alur pendek: **Tempel teks → Generate → Edit → Simpan / Ekspor**.

- **AI sebagai penyusun draf, manusia sebagai editor:** AI menghasilkan struktur data tervalidasi (JSON), bukan gambar statis. Semua node dan cabang dirender di kanvas interaktif (**React Flow**) sehingga pengguna bebas mengubah label, menambah/menghapus node, melipat cabang, dan menata ulang posisi.
- **Pratinjau AI Expansion (Human-in-the-Loop):** Pengguna dapat memperluas satu node terpilih menjadi 3–6 subtopik baru dengan instruksi opsional. Hasil selalu tampil sebagai **pratinjau** (Apply / Regenerate / Cancel) sehingga kanvas tidak pernah berubah tanpa persetujuan pengguna.
- **Tiga Mode Berpikir:** Mendukung tipe hasil **Ringkasan** (`summary`), **Brainstorming** (`brainstorming`), dan **Perencanaan** (`planning`).
- **Akses Cepat tanpa Hambatan:** Mendukung mode *guest* (Supabase Anonymous Sign-In) sehingga pengguna baru dapat langsung mencoba dan melihat hasil dalam hitungan detik.

---

## Struktur Repositori

- `frontend/` — UI Next.js (App Router), TypeScript, Tailwind CSS, React Flow (`@xyflow/react`), dan `html-to-image` (**dalam pengembangan**)
- `backend/` — REST API Next.js Route Handlers, Supabase (PostgreSQL + Auth + RLS), dan layanan AI terabstraksi (**selesai diimplementasikan sesuai SKPL**)
- `ai-engineer/` — Modul eksplorasi AI, kontrak, dan *fixtures* contoh data

---

## Ringkasan Pekerjaan Backend

Berikut seluruh modul dan fitur backend yang telah dikerjakan di folder `backend/`:

### 1. REST API Endpoints (`backend/app/api/**`)

Semua endpoint memakai format respons terstandar:
- **Sukses:** `{ "success": true, "data": { ... } }`
- **Gagal:** `{ "success": false, "error": { "code": "...", "message": "Pesan bahasa Indonesia", "details": {} } }`

| Method | Endpoint | Fungsi | Catatan Penting |
|---|---|---|---|
| `GET` | `/api/health` | Cek status server | Publik (tanpa auth) |
| `POST` | `/api/generate` | Mengubah `{ title, text, mapType }` menjadi mind map siap render (`root`, `nodes`, `edges`) | Tidak menyimpan ke DB; ada auto-layout & deduplikasi klik ganda |
| `POST` | `/api/expand` | Mengembangkan 1 node menjadi 3–6 subtopik baru | Hanya pratinjau (ID berawalan `tmp_`), tidak mengubah DB |
| `GET` | `/api/projects` | Daftar proyek milik pengguna (`?q=` untuk pencarian judul) | Urut `updatedAt` terbaru |
| `POST` | `/api/projects` | Membuat proyek baru + menyimpan graph awal | Satu transaksi atomik di PostgreSQL |
| `GET` | `/api/projects/[id]` | Membuka detail proyek + `nodes` + `edges` + `root` | Pohon `root` dirakit ulang dari `parentId` |
| `PUT` | `/api/projects/[id]` | Menyimpan perubahan editor (judul, node, edge, posisi) | Satu transaksi atomik (`save_project_graph`) |
| `PATCH` | `/api/projects/[id]` | Mengganti nama / deskripsi proyek | — |
| `DELETE` | `/api/projects/[id]` | Menghapus proyek beserta seluruh node & edge | Cascade otomatis di DB |

> Dokumentasi payload lengkap & contoh tiap endpoint tersedia di [backend/API.md](backend/API.md), dan koleksi request siap coba ada di [backend/api-requests.http](backend/api-requests.http).

---

### 2. Database, RLS, & Transaksi Atomik (`backend/supabase/migrations/0001_init.sql`)

Skema PostgreSQL/Supabase yang dibuat:
- `projects`: data proyek milik pengguna (`user_id`, `title`, `description`, `source_text`, `map_type`, `created_at`, `updated_at` dengan trigger auto-update).
- `mindmap_nodes`: node hierarkis (`parent_id` bernilai `NULL` hanya untuk root, `position_x`, `position_y`, `order_index`, `node_type`: `root | branch | leaf`). Dilengkapi constraint anti-self-parent, maksimal 1 root per proyek, dan `ON DELETE CASCADE` (menghapus induk ikut menghapus turunan).
- `mindmap_edges`: relasi antar node dengan validasi tanpa self-loop.
- `generation_logs`: log pemanggilan AI (`operation_type`, `model_name`, `status`, `error_code`, `latency_ms`) — **tanpa menyimpan teks sumber pengguna** demi privasi.
- `api_rate_limit_counters`: penghitung kuota AI dan tulis proyek, diubah secara atomik oleh RPC server-only.
- **Row Level Security (RLS):** Aktif di seluruh tabel agar pengguna hanya bisa mengakses data miliknya sendiri (`auth.uid() = user_id`).
- **RPC Transaksi Tunggal:** `create_project_with_graph` dan `save_project_graph` memastikan penyimpanan proyek dan seluruh node/edge berjalan atomik (gagal simpan tidak merusak data lama).
- **Dekorasi Editor:** migrasi `0002_editor_decorations.sql` menambah penyimpanan sticky notes, section, label, stiker, warna node, gambar, dan tema kanvas sebagai bagian dari dokumen proyek. Terapkan seluruh SQL pada `backend/supabase/migrations/` sebelum menjalankan versi backend ini.

---

### 3. Layanan AI & Validasi Aturan Bisnis (`backend/src/services/**`)

- **Abstraksi LLM (`LLMProvider`):** Mendukung OpenAI (`openai.ts`) dan Anthropic (`anthropic.ts`) yang dapat ditukar lewat ENV `LLM_PROVIDER`, lengkap dengan JSON mode dan timeout (`30 detik` default).
- **3 Tipe Mind Map:** `summary` (default), `brainstorming`, dan `planning` dengan instruksi prompt berbeda.
- **Keamanan Prompt Injection:** Teks pengguna dibungkus tag `<source_text>...</source_text>` dan diinstruksikan sebagai **data mentah**, bukan perintah.
- **Penanganan Output AI Buruk:**
  - Membersihkan pembungkus markdown (` ```json ... ``` `).
  - Validasi skema tunggal Zod `{ root: { id, label, description, children } }`.
  - Maksimal **1x perbaikan otomatis (repair)** bila JSON/skema gagal; jika tetap gagal mengembalikan error terstruktur `502 LLM_INVALID_OUTPUT`.
  - Mode cadangan demo opsional (`LLM_FALLBACK_ENABLED=true`) memakai [backend/fixtures/sample-mindmap.json](backend/fixtures/sample-mindmap.json).
- **Aturan Bisnis & Graph:**
  - Validasi awal sebelum memanggil AI: judul wajib ≤ 100 karakter, teks wajib ≤ 8.000 karakter (teks kosong ditolak `400`, terlalu panjang ditolak `413` tanpa memanggil LLM).
  - Label node ≤ 120 karakter, deskripsi ≤ 500 karakter.
  - Maksimal **50 node** dan **4 tingkat kedalaman** (pemangkasan deterministik + flag `truncated: true` bila berlebih).
  - Backend membuat ulang UUID unik, mendeteksi siklus, menghapus duplikasi label saudara, menghitung posisi awal (`layout.ts`), dan merakit ulang pohon (`reassemble.ts`).

---

### 4. Keamanan, Rate Limit, & Pengujian (`backend/src/lib/**` & `backend/tests/**`)

- **Autentikasi & Guest:** Memverifikasi sesi Supabase dari cookie SSR atau header `Authorization: Bearer <token>`, termasuk membedakan token kedaluwarsa (`401`). Mode guest didukung lewat Supabase Anonymous Sign-In agar RLS tetap aktif.
- **Rate Limiting & Anti Klik Ganda:** Kuota AI dan penulisan proyek disimpan atomik di Supabase PostgreSQL, dilengkapi header `Retry-After`. Pembatasan request AI serentak masih per instans serverless.
- **Rate Limiter Production:** Terapkan migrasi `backend/supabase/migrations/0005_atomic_rate_limits.sql`; counter hanya dapat diakses melalui service role server. Tidak diperlukan Redis atau layanan rate-limit tambahan.
- **Sanitasi & CORS:** Pembersihan tag HTML/script berbahaya & karakter kontrol (`sanitize.ts`), pembatasan ukuran body `1 MB` (`request.ts`), serta middleware CORS (`middleware.ts`) sesuai `ALLOWED_ORIGINS`.
- **Testing:** Tersedia unit test & integration test (dengan mock Supabase & mock LLM) di `backend/tests/` mencakup seluruh skenario inti SKPL (`TC-01` s.d. `TC-11`).

---

## Cara Menjalankan Backend Secara Lokal (Untuk Tim)

1. **Masuk ke folder backend dan install dependensi:**
   ```bash
   cd backend
   npm install
   ```
2. **Siapkan Environment Variables:**
   Salin `backend/.env.example` menjadi `backend/.env.local` (atau `backend/.env`), lalu isi kredensial Supabase dan API key LLM.
   > **Penting:** Jangan pernah menaruh secret key (`SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`) dengan prefix `NEXT_PUBLIC_` dan jangan pernah meng-commit file `.env*`.
3. **Pastikan migrasi SQL sudah dijalankan di Supabase:**
   Jalankan seluruh file pada `backend/supabase/migrations/` secara berurutan di **SQL Editor** proyek Supabase tim, termasuk migrasi counter rate limit 0005; aktifkan **Allow anonymous sign-ins** bila menggunakan mode guest.
4. **Jalankan server development:**
   ```bash
   npm run dev
   ```
   Server backend berjalan di **`http://localhost:3001`** (cek status lewat `GET http://localhost:3001/api/health`).
5. **Jalankan pemeriksaan kualitas & test:**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   ```

---

## Catatan Integrasi untuk Tim Frontend

1. **Base URL lokal:** `http://localhost:3001`
2. **CORS:** Default mengizinkan `http://localhost:3000`. Jika frontend berjalan di port lain (misalnya Vite `http://localhost:5173`), tambahkan di `backend/.env.local`:
   ```env
   ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5173
   ```
3. **Header wajib pada request terproteksi:**
   - `Content-Type: application/json` (untuk `POST`/`PUT`/`PATCH`)
   - `Authorization: Bearer <supabase_access_token>` (atau cookie session Supabase)
4. **Mode demo hemat kuota AI:** Set `LLM_FALLBACK_ENABLED=true` di `.env.local` jika ingin menguji UI tanpa API key LLM aktif.
