# MindMap AI — Panduan & Spesifikasi Frontend

Dokumen ini menjadi acuan lengkap pengembangan aplikasi **`frontend/`** untuk **MindMap AI** (*Turn Your Thoughts Into Clarity*), disusun dari **SKPL MindMap AI v1.0**, **Panduan Alur, Fitur & Analisis UX**, serta kontrak API aktual yang sudah selesai di [`backend/`](../backend/README.md).

---

## 1. Tech Stack & Dependensi Wajib

| Bagian | Teknologi / Package | Keterangan |
| --- | --- | --- |
| **Framework & Bahasa** | **Next.js (App Router) + TypeScript** | Berjalan di port `3000` (sudah diizinkan oleh CORS `backend/` secara default). |
| **Styling** | **Tailwind CSS** | Responsif untuk desktop, tablet, dan mobile (editor dioptimalkan untuk desktop). |
| **Kanvas Mind Map** | **`@xyflow/react`** (React Flow v12) | Render node, edge melengkung, drag-and-drop, zoom, pan, `fitView`, dan `MiniMap`. |
| **Ekspor Gambar** | **`html-to-image`** | Ekspor kanvas menjadi PNG 100% di sisi browser (`toPng`), tanpa lewat backend. |
| **Autentikasi & Sesi** | **`@supabase/supabase-js`** (dan `@supabase/ssr` jika memakai SSR) | Login akun & **Supabase Anonymous Sign-In** (mode guest) untuk memperoleh `access_token`. |
| **Ikon** | **`lucide-react`** (disarankan) | Semua tombol berikon wajib memiliki label atau tooltip. |
| **Generator ID Node** | **`crypto.randomUUID()`** (bawaan browser) | Wajib menghasilkan UUID valid saat membuat node baru / Apply AI Expand. |

### Environment Variables (`frontend/.env.local`)

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:3001
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

> **Larangan Keamanan (NFR-09):**  
> Jangan pernah menyimpan `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, atau `SUPABASE_SERVICE_ROLE_KEY` di `frontend/`, dan jangan pernah memanggil LLM langsung dari browser.

---

## 2. Prinsip UX & Alur Navigasi Utama

Target produk: **pengguna baru sampai ke mind map pertama dalam < 90 detik (≤ 2 klik dari Landing Page ke tombol Generate)** tanpa membaca petunjuk.

```text
Landing Page (/) ──▶ Dashboard (/dashboard) ──▶ Buat Mind Map (/create) ──▶ Editor (/editor/[id])
                                                                                  │
                                                      ┌───────────────────────────┴──────────────────────────┐
                                                      ▼                                                      ▼
                                               Save (DB via API)                                   Export PNG (Browser)
```

Prinsip inti yang wajib dijaga di UI:
1. **AI membuat draf, pengguna menjadi editor:** Semua node dapat diedit, dipindah, ditambah, atau dihapus. Wajib tampilkan banner **"Hasil AI perlu ditinjau"** di editor.
2. **Satu tindakan utama per layar:** Landing (`Coba Sekarang`), Dashboard (`+ Mind Map Baru`), Halaman Buat (`Generate Mind Map`), Editor (`Save`).
3. **Tidak ada yang berubah tanpa persetujuan pengguna:** Fitur *Expand with AI* wajib tampil sebagai **pratinjau** (Apply / Regenerate / Cancel).
4. **Pekerjaan tidak boleh hilang (NFR-07):** Kegagalan jaringan, timeout AI, atau sesi berakhir tidak boleh menghapus teks di form maupun state editor di layar.
5. **Bahasa sederhana & jujur:** Hindari istilah teknis seperti *JSON* atau *prompt* di tombol/pesan error.

---

## 3. Spesifikasi Halaman, Komponen, & Prioritas

Prioritas mengacu pada SKPL & Panduan UX: **P0 (Wajib MVP)**, **P1 (Penting)**, **P2 (Tambahan)**.

### 3.1 Landing Page (`/`)
| Elemen | Jenis | Isi & Perilaku | Prioritas |
| --- | --- | --- | --- |
| Navbar | Bar atas | Logo, tautan `Dashboard`, tombol `Masuk` / status sesi | P0 |
| Hero | Card besar | Judul *"Turn Your Thoughts Into Clarity"*, satu kalimat manfaat, tombol utama **`Coba Sekarang`** | P0 |
| Contoh mind map | Gambar / demo statis | Menampilkan contoh hasil nyata agar manfaat paham dalam 5 detik | P0 |
| Cara kerja | 3 card berurutan | `1) Tempel teks`, `2) AI menyusun`, `3) Edit dan simpan` | P0 |
| Catatan privasi | Teks kecil | Informasi bahwa teks diproses layanan AI eksternal | P0 |
| Manfaat | 3–4 card kecil | Cepat, bisa diedit, tersimpan, ekspor PNG | P1 |
| Footer | Bar bawah | Kebijakan privasi, kontak | P2 |

### 3.2 Dashboard (`/dashboard`)
| Elemen | Jenis | Isi & Perilaku | Prioritas |
| --- | --- | --- | --- |
| Tombol `+ Mind Map Baru` | Tombol utama | Selalu terlihat di kanan atas → menuju halaman Buat | P0 |
| Kartu proyek | Grid card | Thumbnail/ikon, judul, waktu terakhir diubah (`updatedAt`), jumlah node (`nodeCount`); klik membuka editor | P0 |
| Menu kartu (⋮) | Dropdown | `Buka`, `Ganti nama` (`PATCH /api/projects/[id]`), `Hapus` (`DELETE /api/projects/[id]`) | P0 |
| Empty state | Card ilustrasi | *"Belum ada mind map"* + tombol `Buat yang pertama` & `Coba contoh` | P0 |
| Dialog hapus | Modal | *"Hapus Proyek X? Tidak dapat dibatalkan."* + tombol `Hapus` (merah) & `Batal` | P0 |
| Kolom pencarian | Input | Filter proyek berdasarkan judul (`GET /api/projects?q=...`) | P1 |
| Dialog ganti nama | Modal / inline edit | Input judul (maks 100 karakter), `Simpan`, `Batal` | P1 |
| Pengurutan | Dropdown kecil | `Terbaru`, `Nama A-Z` | P2 |

### 3.3 Halaman Buat Mind Map (`/create`)
Tata letak **satu kolom** yang bersih:
| Elemen | Jenis | Isi & Perilaku | Prioritas |
| --- | --- | --- | --- |
| Kolom judul | Input | Placeholder *"Judul mind map"*, maks `100` karakter. *(Catatan: API `POST /api/generate` mewajibkan `title` tidak kosong; bila pengguna mengosongkan kolom ini di UI, isi otomatis sementara di frontend dari potongan teks pertama atau judul default sebelum mengirim ke backend).* | P0 |
| Area teks | Textarea besar | Placeholder *"Tempel catatan, paragraf, atau tulis topik"* | P0 |
| Penghitung karakter | Teks live | Format `n / 8.000`; kuning mendekati batas, merah jika melebihi `8.000` | P0 |
| Pilihan tipe hasil | Segmented control | `Ringkasan` (`summary`, default), `Brainstorming` (`brainstorming`), `Perencanaan` (`planning`) + 1 baris penjelasan tiap opsi | P1 |
| Tombol `Pakai contoh teks` | Tombol sekunder | Mengisi form dengan contoh teks siap pakai (dapat mengadaptasi contoh dari `../ai-engineer/lib/ai/fixtures/`) | P2 |
| Tombol `Generate Mind Map` | Tombol utama lebar | Nonaktif jika teks kosong atau `> 8.000` karakter; saat proses berubah menjadi loading (anti klik ganda) | P0 |
| Catatan privasi | Teks kecil | *"Teks Anda diproses oleh layanan AI eksternal. Hindari data pribadi sensitif."* | P0 |
| Status proses | Overlay / card | Status bertahap (*Membaca teks → Menyusun cabang → Menata tampilan*) + animasi + tombol `Batalkan` (`AbortController`) | P0 |
| Kartu error | Card merah lembut | Pesan jelas + tombol `Coba lagi` & `Kembali ke form`; **teks di form tetap utuh** | P0 |

### 3.4 Halaman Editor (`/editor/[id]` & `/editor/new`)

#### A. Bilah Atas
- **Tombol Kembali (P0):** Ke `/dashboard`; tampilkan dialog konfirmasi jika status masih `Belum tersimpan`.
- **Judul proyek (P1):** Klik untuk mengganti nama di tempat (maks 100 karakter).
- **Indikator status simpan (P0):** `Tersimpan` (hijau), `Belum tersimpan` (kuning), `Menyimpan...`, `Gagal menyimpan` (merah).
- **Tombol `Save` (P0):** Tombol utama + pintasan `Ctrl+S` / `Cmd+S`.
  - Jika belum tersimpan di DB (baru selesai `/api/generate`): panggil `POST /api/projects`, lalu arahkan ke `/editor/[projectId]`.
  - Jika sudah punya `projectId`: panggil `PUT /api/projects/[id]`.
  - Setelah penyimpanan pertama, perubahan proyek akun tersimpan otomatis setelah jeda singkat; mode guest tetap meminta persetujuan untuk penyimpanan pertama dan menyimpan cadangan lokal saat ada perubahan.
- **Tombol `Export PNG` (P1):** Tangkap elemen viewport React Flow dengan `html-to-image` (`toPng`) → unduh file `.png` → toast `Gambar terunduh` / `Gagal ekspor`.
- **Undo / Redo (P2):** Dua tombol ikon + pintasan `Ctrl+Z` / `Ctrl+Y`.

#### B. Kanvas React Flow
- **Node akar (`root`, P0):** Card besar di tengah; **tidak boleh dihapus** (hanya ubah label/deskripsi).
- **Node cabang & subcabang (`branch` / `leaf`, P0):**
  - Ukuran menurun menurut kedalaman.
  - **Warna berbeda per cabang tingkat 2** (tambahkan pembeda bentuk atau ketebalan garis agar tidak hanya bergantung pada warna — NFR-18).
  - Ukuran teks minimal `14px` pada zoom normal.
  - Label panjang dipotong elipsis di kanvas, tampil utuh di panel detail.
  - Klik → memilih node & membuka panel detail; **klik dua kali** → edit label langsung (`Enter` simpan); **tarik** → memindahkan posisi.
- **Garis relasi / edge (P0):** Garis melengkung (`smoothstep` atau `bezier`) otomatis dari induk ke anak (`parentId → id`).
- **Tombol `+` di samping node terpilih (P0):** Menambah anak dengan satu klik (pintasan `Tab`).
- **Navigasi kanvas (P0):** Scroll untuk zoom, seret latar untuk pan, `fitView` otomatis saat peta pertama kali muncul.
- **Minimap (P2):** Tidak ditampilkan sesuai keputusan UX; navigasi memakai zoom dan `Fit view`.
- **Empty state kanvas (P1):** Jika proyek tanpa node, tampilkan tombol `Tambah node pertama`.
- **Hint sekali tampil:** Tooltip singkat untuk pengguna baru (*"Klik dua kali untuk mengubah, tarik untuk memindah"*).

#### C. Toolbar Mengambang di Bawah Kanvas
- `Zoom in`, `Zoom out`, `Fit view` (`F`) — **P0**
- `Tambah node` (menambah anak pada node terpilih) — **P0**
- `Hapus node` (`Delete`) — **P0**. Wajib tampilkan **dialog konfirmasi** bila node memiliki anak (*"Node X punya N subnode. Hapus node dan semua turunannya?"*). Kebijakan tunggal (BR-06): **hapus node beserta seluruh turunannya** agar sinkron dengan `ON DELETE CASCADE` di database.
- `Rapikan otomatis (Auto layout)` — **P2**

#### D. Panel Detail Node (Kanan di Desktop/Tablet, Bottom Sheet di Ponsel)
- **Judul panel:** `Detail Node` (P0).
- **Kolom Label (P0):** Input, wajib diisi, maks `120` karakter; perubahan tampil langsung di kanvas.
- **Kolom Deskripsi (P0):** Textarea opsional, maks `500` karakter.
- **Tombol `Expand with AI` (P1):** Menonjol dengan ikon AI; membuka panel pratinjau AI Expansion. **Nonaktifkan tombol ini pada node kedalaman tingkat 4** (tingkat terdalam).
- **Tombol `Tambah anak` (P0)** & **Tombol `Hapus` merah (P0)**.

#### E. Panel Pratinjau AI Expansion (P1)
- **Kolom instruksi opsional:** Input maks `200` karakter (contoh: *"fokus ke contoh praktis"*).
- **Tombol `Buat saran`:** Memanggil `POST /api/expand`.
- **Daftar saran (`3–6` item):** Card dengan checkbox sehingga tiap subtopik bisa dicentang/dibuang sebelum diterapkan.
- **Tombol `Apply`:** Menambahkan subtopik yang dicentang ke kanvas (beri ID baru dengan `crypto.randomUUID()` dan hitung posisi anak di bawah node induk).
- **Tombol `Regenerate`:** Meminta saran baru ke `POST /api/expand`.
- **Tombol `Cancel`:** Menutup panel tanpa mengubah kanvas.

#### F. Elemen Sistem di Editor
- **Banner (P0):** *"Hasil AI perlu ditinjau"* muncul setelah generate (dapat ditutup).
- **Toast notifikasi (P0):** `Tersimpan`, `Gagal menyimpan`, `Gambar terunduh`, `Gagal ekspor`.
- **Peringatan tutup tab (P0):** Event `beforeunload` aktif saat status masih `Belum tersimpan`.
- **Daftar pintasan keyboard (P2):** Tooltip/panel bantuan kecil (`Enter` edit selesai, `Tab` tambah anak, `Delete` hapus, `Ctrl+S` simpan, `Ctrl+Z`/`Ctrl+Y` undo/redo, `F` fit view).

---

## 4. Kontrak Integrasi Backend (`http://localhost:3001`)

> **Penting:** Seluruh endpoint resmi sudah tersedia di [`backend/app/api/`](../backend/app/api/). Dokumentasi payload lengkap ada di [`backend/API.md`](../backend/API.md) dan definisi tipe TypeScript di [`backend/src/types/mindmap.ts`](../backend/src/types/mindmap.ts).

### 4.1 Autentikasi & Header Wajib
- Kecuali `GET /api/health`, semua endpoint wajib mengirim sesi Supabase (cookie SSR atau header `Authorization: Bearer <access_token>`).
- Untuk **mode guest**, panggil `supabase.auth.signInAnonymously()` sebelum request API pertama agar pengguna mendapat `access_token` dan `auth.uid()` valid di RLS.
- Sertakan `Content-Type: application/json` untuk `POST`, `PUT`, dan `PATCH`.

### 4.2 Format Respons Standar
```ts
// Sukses
interface ApiSuccess<T> {
  success: true;
  data: T;
}

// Gagal
interface ApiFailure {
  success: false;
  error: {
    code:
      | 'VALIDATION_ERROR'
      | 'UNAUTHORIZED'
      | 'FORBIDDEN'
      | 'NOT_FOUND'
      | 'INPUT_TOO_LONG'
      | 'RATE_LIMITED'
      | 'LLM_TIMEOUT'
      | 'LLM_UNAVAILABLE'
      | 'LLM_INVALID_OUTPUT'
      | 'DB_ERROR';
    message: string; // Pesan berbahasa Indonesia, siap ditampilkan ke pengguna
    details?: Record<string, unknown>;
  };
}
```

### 4.3 Daftar Endpoint yang Dipanggil Frontend

| Method | Endpoint | Dipakai di Halaman | Catatan Penting |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Opsional / cek koneksi | Publik, tanpa auth |
| `POST` | `/api/generate` | Halaman Buat | Body: `{ title, text, mapType }` (`mapType`: `'summary' \| 'brainstorming' \| 'planning'`). **Tidak menyimpan ke DB.** Mengembalikan `{ root, nodes, edges, meta }`. |
| `POST` | `/api/expand` | Editor (Panel Expand) | Body: `{ node: { label, description }, parentContext, instruction, existingChildLabels, currentDepth }`. Mengembalikan `{ children, meta }` ber-ID `tmp_...` (hanya pratinjau). |
| `GET` | `/api/projects` | Dashboard | Mendukung query `?q=kata`. Mengembalikan `{ projects: ProjectSummary[] }` urut `updatedAt` terbaru. |
| `POST` | `/api/projects` | Editor (Save pertama kali) | Body: `{ title, description?, sourceText?, mapType, nodes, edges }`. Mengembalikan `201` `{ projectId, title, createdAt, updatedAt }`. |
| `GET` | `/api/projects/[id]` | Editor (buka proyek) | Mengembalikan `{ projectId, title, description, mapType, createdAt, updatedAt, root, nodes, edges }`. |
| `PUT` | `/api/projects/[id]` | Editor (Save ulang) | Body: `{ title?, nodes, edges }`. Menyimpan seluruh state kanvas dalam satu transaksi atomik. |
| `PATCH` | `/api/projects/[id]` | Dashboard / Bilah atas Editor | Body: `{ title?, description? }` untuk rename proyek. |
| `DELETE` | `/api/projects/[id]` | Dashboard | Menghapus proyek beserta seluruh node & edge. |

### 4.4 Sinkronisasi dengan `ai-engineer/FRONTEND_GUIDE.md`
Jika Anda membaca [`ai-engineer/FRONTEND_GUIDE.md`](../ai-engineer/FRONTEND_GUIDE.md), perhatikan penyesuaian berikut agar cocok dengan [`backend/`](../backend/README.md) yang sudah jadi:
1. **Tidak perlu membuat `/api/dev/generate`** jika menjalankan server `backend/` lokal (`http://localhost:3001`). Untuk mode hemat kuota tanpa API key LLM, cukup set `LLM_FALLBACK_ENABLED=true` di `backend/.env.local`.
2. **Gunakan `mapType`: `'summary' | 'brainstorming' | 'planning'`** (bukan `'brainstorm'` / `'plan'`).
3. **Format node backend memakai camelCase** (`id`, `parentId`, `nodeType`, `position: { x, y }`, `orderIndex`) dan sudah menyediakan array `edges` secara langsung.
4. **UUID wajib untuk simpan proyek:** Saat membuat node baru secara manual atau menekan **Apply** dari hasil `/api/expand` (yang ber-ID `tmp_...`), ubah ID node menjadi `crypto.randomUUID()` sebelum dikirim ke `POST /api/projects` atau `PUT /api/projects/[id]`.

---

## 5. Batas Validasi & Penanganan Error di UI

Batas nilai default di [`backend/src/config/limits.ts`](../backend/src/config/limits.ts):
- **Judul proyek:** wajib, `1–100` karakter.
- **Input teks sumber:** wajib, `1–8.000` karakter.
- **Label node:** wajib, `1–120` karakter.
- **Deskripsi node:** opsional, maks `500` karakter.
- **Instruksi AI Expand:** opsional, maks `200` karakter.
- **Hasil generasi AI:** maks `50` node dan kedalaman `4` tingkat (`root` = tingkat `1`).

Penanganan error wajib di UI:
- **`400 VALIDATION_ERROR` / `413 INPUT_TOO_LONG`:** Tampilkan pesan di kolom terkait; cegah di form sebelum request terkirim.
- **`401 UNAUTHORIZED`:** *"Sesi berakhir. Masuk lagi untuk menyimpan."* Pertahankan state editor di browser/localStorage sampai pengguna masuk lagi.
- **`403 FORBIDDEN` / `404 NOT_FOUND`:** *"Proyek tidak ditemukan atau Anda tidak punya akses."* + tombol kembali ke Dashboard.
- **`429 RATE_LIMITED`:** Tampilkan `error.message` dan hormati header `Retry-After`.
- **`502` / `504` (`LLM_TIMEOUT`, `LLM_UNAVAILABLE`, `LLM_INVALID_OUTPUT`):** *"Gagal menyusun mind map. Teks Anda masih aman."* + tombol `Coba lagi` dan `Kembali ke form`.
- **Gagal simpan / koneksi putus:** Indikator tetap `Belum tersimpan`, pertahankan state di layar + simpan salinan sementara di `localStorage`, sediakan tombol `Coba lagi`.

---

## 6. Checklist Implementasi & Pengujian Frontend

- [ ] **Setup Next.js + Tailwind + `@xyflow/react` + `html-to-image` + `@supabase/supabase-js`** di `frontend/`
- [ ] **Auth & Guest:** Anonymous sign-in otomatis saat mencoba tanpa daftar + login akun ringan
- [ ] **Landing Page:** Hero, CTA `Coba Sekarang`, contoh mind map, 3 langkah cara kerja, catatan privasi
- [ ] **Dashboard:** Daftar kartu proyek, `+ Mind Map Baru`, empty state, search `?q=`, rename (`PATCH`), delete dengan modal konfirmasi (`DELETE`)
- [ ] **Halaman Buat:** Input judul, textarea + penghitung `n / 8.000`, 3 pilihan `mapType`, catatan privasi, loading bertahap + tombol Batalkan, kartu error tanpa menghapus teks form
- [ ] **Editor Kanvas:** Render `nodes` & `edges` dari API, warna cabang per level 2 + pembeda non-warna, edit label (klik 2x), edit deskripsi di panel kanan, tambah anak (`+` / `Tab`), hapus node dengan konfirmasi jika punya anak, drag posisi, zoom/pan/`Fit view`, banner *"Hasil AI perlu ditinjau"*
- [ ] **AI Expansion:** Panel pratinjau `POST /api/expand` dengan checkbox, Apply (ubah ID ke `crypto.randomUUID()`), Regenerate, Cancel; tombol Expand nonaktif di kedalaman tingkat 4
- [ ] **Simpan & Ekspor:** Indikator status simpan, `Save` (`Ctrl+S`), autosave tertunda untuk proyek akun yang sudah tersimpan, peringatan `beforeunload`, fallback `localStorage` saat offline, dan `Export PNG` (`html-to-image`)
- [ ] **Responsif & Aksesibilitas:** Cek tampilan desktop, tablet, dan mobile (tombol sentuh minimal `44px`, teks node minimal `14px`, navigasi keyboard & fokus terlihat)
