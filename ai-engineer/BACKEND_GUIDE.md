# Panduan Backend: Memasang Modul AI

Panduan ini untuk backend developer MindMap AI. Modul AI (`lib/ai/`) sudah menangani prompt, pemanggilan LLM, validasi, dan perbaikan hasil. Tugas Anda: membungkusnya dalam endpoint, mengamankannya, dan menyimpan hasilnya.

## 1. Pembagian tugas

| Dikerjakan modul AI | Dikerjakan backend |
| --- | --- |
| Validasi dan sanitasi teks | Route Handler `/api/generate` dan `/api/expand` |
| Prompt, panggilan LLM, timeout | Autentikasi dan kepemilikan proyek |
| Parse JSON, validasi skema, batas node dan kedalaman | Rate limit per pengguna |
| Perbaikan otomatis (maks 1 kali), maksimum 2 panggilan LLM | Penyimpanan ke database dan pembukaan proyek |
| `AiError` dengan `code`, `retryable`, `userMessage` | `GenerationLog` dan pemantauan biaya |
| Posisi awal node (layout) | Pengaturan environment variable di server |

Anda **tidak perlu** mem-parse JSON, memvalidasi skema Zod, menghitung kedalaman atau jumlah node, atau mengulang panggilan LLM.

## 2. Mulai cepat (tanpa API key)

1. Tarik branch AI, lalu `npm install`.
2. Salin `.env.example` menjadi `.env`. Defaultnya `MOCK_AI=true`, sehingga modul mengembalikan data contoh tanpa jaringan.
3. Baca `lib/ai/CONTRACT.md` (tipe dan kode error) dan `lib/ai/README.md`.
4. Lihat contoh di `lib/ai/examples/`: `route-generate.example.ts`, `route-expand.example.ts`, `save-nodes.example.ts`.

Ganti ke AI nyata dengan mengisi `MOCK_AI=false` dan variabel `LLM_*` (bagian 7). Kode backend tidak berubah.

## 3. Dua fungsi yang dipanggil

Impor hanya dari pintu masuk modul (alias path sesuaikan dengan `tsconfig.json`):

```ts
import { generateMindMap, expandNode, isAiError } from "@/lib/ai";
```

| Fungsi | Masukan | Hasil |
| --- | --- | --- |
| `generateMindMap` | `{ title?, text, type? }` dengan `type`: `summary`, `brainstorm`, atau `plan` | `{ title, tree, nodes, meta }` |
| `expandNode` | `{ node: {id,label,description}, ancestors, existingChildren, instruction?, avoidLabels?, mapTitle? }` | `{ suggestions, meta }` |

`nodes` adalah baris datar siap simpan. `suggestions` adalah 3 sampai 6 saran dengan ID sementara (`s1`, `s2`, ...); jangan disimpan sebelum pengguna menekan Apply.

## 4. Kontrak endpoint

### Bentuk respons

```json
{ "ok": true, "data": { } }
```

```json
{ "ok": false, "error": { "code": "AI_TIMEOUT", "message": "Gagal menyusun mind map. Teks Anda masih aman.", "retryable": true } }
```

`message` berasal dari `userMessage` modul (Bahasa Indonesia, siap tampil). Jangan menggantinya dengan pesan teknis.

### Status HTTP

| Kode error | Status HTTP |
| --- | --- |
| `INPUT_EMPTY`, `INPUT_TOO_LONG`, `TITLE_TOO_LONG`, `EXPAND_INVALID_NODE` | 400 |
| `AI_RATE_LIMIT` | 429 |
| `AI_TIMEOUT` | 504 |
| `AI_UNAVAILABLE`, `AI_EMPTY_RESPONSE`, `AI_INVALID_OUTPUT` | 502 |
| Tidak login | 401 |
| Proyek bukan milik pengguna atau tidak ada | 404 |

### Contoh Route Handler (Next.js App Router)

```ts
// app/api/generate/route.ts
import { NextResponse } from "next/server";
import { generateMindMap, isAiError } from "@/lib/ai";

export const runtime = "nodejs";   // modul memakai API Node dan env server
export const maxDuration = 60;     // sesuaikan dengan batas platform hosting

const STATUS: Record<string, number> = {
  INPUT_EMPTY: 400, INPUT_TOO_LONG: 400, TITLE_TOO_LONG: 400, EXPAND_INVALID_NODE: 400,
  AI_RATE_LIMIT: 429, AI_TIMEOUT: 504,
};

export async function POST(req: Request) {
  // 1) Autentikasi: tolak jika tidak login (sesuaikan dengan Supabase Auth Anda)
  // const user = await getUser(req); if (!user) return NextResponse.json({ ok:false, error:{ code:"UNAUTHORIZED", message:"Silakan masuk terlebih dahulu.", retryable:false } }, { status: 401 });

  // 2) Rate limit per pengguna (buat sendiri; lihat bagian 6)

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ ok:false, error:{ code:"INPUT_EMPTY", message:"Isi teks terlebih dahulu.", retryable:false } }, { status: 400 });
  }

  try {
    const data = await generateMindMap(body as any);
    // 3) Catat GenerationLog dari data.meta (tanpa teks pengguna)
    return NextResponse.json({ ok: true, data });
  } catch (e) {
    if (isAiError(e)) {
      return NextResponse.json(
        { ok: false, error: { code: e.code, message: e.userMessage, retryable: e.retryable } },
        { status: STATUS[e.code] ?? 502 },
      );
    }
    console.error("generate: kesalahan tak terduga"); // jangan cetak body atau error mentah berisi teks pengguna
    return NextResponse.json(
      { ok: false, error: { code: "AI_UNAVAILABLE", message: "Terjadi kesalahan. Coba lagi.", retryable: true } },
      { status: 500 },
    );
  }
}
```

`/api/expand` identik, dengan `expandNode` sebagai pengganti `generateMindMap`. Perhatikan: `generate` tidak menyimpan apa pun ke database. Penyimpanan dilakukan lewat endpoint proyek saat pengguna menekan Save, sesuai alur di dokumen utama.

## 5. Penyimpanan ke database

### Tabel (sesuai SKPL)

| Tabel | Kolom utama |
| --- | --- |
| Project | `project_id`, `user_id`, `title`, `created_at`, `updated_at` |
| MindMapNode | `node_id`, `project_id`, `parent_id`, `label`, `description`, `position_x`, `position_y`, `order_index`, `node_type` |
| MindMapEdge (opsional) | `edge_id`, `project_id`, `source_node_id`, `target_node_id`, `relation_label` |
| GenerationLog | `log_id`, `project_id`, `operation_type`, `model_name`, `status`, `created_at` |

`FlatNode` dari modul sudah memakai nama kolom yang sama (`node_id`, `parent_id`, `position_x`, ...), jadi pemetaannya langsung. Lihat `save-nodes.example.ts`.

### Alur simpan dan buka

- **Simpan:** frontend mengirim seluruh state editor. Simpan dalam **satu transaksi** (hapus node lama, sisipkan yang baru, perbarui `updated_at`) agar proyek tidak tersimpan setengah-setengah.
- **Buka:** ambil baris node, lalu rakit pohon dengan `flatNodesToTree` dari modul. Fungsi ini melempar `TreeIntegrityError` bila data rusak (dua root, parent hilang, siklus); tangani sebagai kesalahan server, bukan kesalahan pengguna.
- **Hapus node induk:** hapus turunannya (keputusan tim). Atur lewat `ON DELETE CASCADE` pada `parent_id` atau di logika aplikasi.
- **Kepemilikan:** setiap query proyek memeriksa `user_id`. Bila memakai Supabase, aktifkan Row Level Security.
- **ID node:** ID dari AI (`root`, `n1`, ...) unik hanya di dalam satu proyek. Jadikan kunci `(project_id, node_id)`, jangan `node_id` saja.

## 6. Keamanan, rate limit, dan biaya

- API key LLM hanya di environment variable server. Jangan pernah di `NEXT_PUBLIC_*` atau dikirim ke browser.
- Batasi frekuensi `/api/generate` dan `/api/expand` per pengguna (misalnya beberapa permintaan per menit dan batas per hari). Satu permintaan dapat memakai hingga 2 panggilan LLM, jadi rate limit melindungi kuota dan biaya.
- Tolak request tanpa login sebelum memanggil modul.
- Jangan catat ke log normal atau telemetri: teks pengguna, API key, `internalDetail`, dan `debug` pada error. Hanya `meta` yang boleh dicatat.
- Perlakukan teks pengguna sebagai data. Modul sudah melindungi prompt dari injeksi, tetapi backend tetap tidak boleh menyisipkan teks pengguna ke perintah atau query mentah.
- Gunakan HTTPS di produksi.

### GenerationLog

Catat dari `meta` hasil: `model`, `repaired`, `durationMs`, `mocked`, dan untuk generate juga `nodeCount` dan `depth`. Tambahkan `operation_type` (`generate` atau `expand`), `status` (sukses atau kode error), dan `project_id` bila ada.

## 7. Environment variable (server)

| Variabel | Fungsi |
| --- | --- |
| `MOCK_AI` | `true` = data contoh tanpa jaringan; `false` = LLM nyata |
| `LLM_PROVIDER` | Penyedia, mis. `openai-compatible` |
| `LLM_BASE_URL` | Alamat API penyedia |
| `LLM_MODEL` | Nama model |
| `LLM_API_KEY` | Kunci API (rahasia) |
| `LLM_TIMEOUT_MS` | Batas waktu panggilan LLM |
| `LLM_JSON_MODE` | `schema`, `object`, atau `auto` (default) |
| `MOCK_DELAY_MS` | Jeda buatan pada mode mock |

Nilai pastinya mengikuti AI engineer; daftar terbaru ada di `lib/ai/README.md` dan `.env.example`. Di platform hosting, isi variabel lewat pengaturan environment platform, bukan lewat file `.env` di repositori.

## 8. Menguji endpoint

PowerShell (Windows):

```powershell
$body = '{"title":"Strategi Belajar","text":"Atur jadwal harian, gunakan active recall, ulangi dengan spaced repetition.","type":"summary"}'
Invoke-RestMethod -Uri "http://localhost:3000/api/generate" -Method Post -ContentType "application/json" -Body $body
```

curl (macOS/Linux):

```bash
curl -X POST http://localhost:3000/api/generate \
  -H "Content-Type: application/json" \
  -d '{"title":"Strategi Belajar","text":"Atur jadwal harian, gunakan active recall, ulangi dengan spaced repetition.","type":"summary"}'
```

Kasus yang perlu diuji:

| Kasus | Hasil yang diharapkan |
| --- | --- |
| Teks valid, `MOCK_AI=true` | `ok: true`, `meta.mocked: true` |
| Teks kosong | 400, `INPUT_EMPTY` |
| Teks lebih dari 8.000 karakter | 400, `INPUT_TOO_LONG` |
| Tanpa login | 401 |
| `MOCK_AI=false` dengan kunci salah | Error rapi, tanpa stack trace dan tanpa kunci di pesan |
| Dua permintaan beruntun cepat | Rate limit bekerja |
| Simpan lalu buka proyek | Pohon sama persis, urutan saudara terjaga |

Setelah itu jalankan `npm run build` dan pastikan nilai API key tidak muncul di folder `.next`.

## 9. Checklist backend

- [ ] `POST /api/generate` dan `POST /api/expand` berjalan, bentuk respons `{ ok, data | error }`
- [ ] Status HTTP sesuai tabel di bagian 4
- [ ] Autentikasi dan pengecekan kepemilikan proyek
- [ ] Rate limit per pengguna pada kedua endpoint
- [ ] Simpan (transaksi tunggal), buka (`flatNodesToTree`), ganti nama, hapus proyek
- [ ] `GenerationLog` terisi dari `meta`, tanpa teks pengguna
- [ ] Tidak ada API key atau `debug` di log dan respons
- [ ] Diuji dengan `MOCK_AI=true`, lalu dengan LLM nyata
- [ ] Endpoint resmi sudah diberi tahu ke frontend developer (menggantikan `/api/dev/generate`)

## 10. Pemecahan masalah

| Gejala | Penyebab umum | Solusi |
| --- | --- | --- |
| Error "API key kosong" | `MOCK_AI=false` tetapi `LLM_API_KEY` belum diisi di server | Isi variabel di environment server, restart |
| Selalu `AI_UNAVAILABLE` | `LLM_MODEL` atau `LLM_BASE_URL` salah | Periksa nama model; minta AI engineer menjalankan `ai-try --verbose` |
| `AI_TIMEOUT` pada teks panjang | Model reasoning butuh waktu | Naikkan `LLM_TIMEOUT_MS` dan `maxDuration` route |
| Impor `@/lib/ai` gagal | Alias path berbeda | Sesuaikan `tsconfig.json` |
| `TreeIntegrityError` saat membuka proyek | Data node rusak atau tersimpan sebagian | Pastikan simpan memakai transaksi; periksa baris proyek itu |
| Hasil selalu sama | Masih `MOCK_AI=true` | Ubah ke `false` di environment server |

Untuk perubahan tipe, kode error, atau bentuk respons, hubungi AI engineer agar `CONTRACT.md` diperbarui dan frontend ikut tahu.