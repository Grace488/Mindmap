# MindMap AI: Lapisan AI

> Turn Your Thoughts Into Clarity

MindMap AI adalah website yang mengubah teks atau catatan menjadi mind map interaktif. Repositori ini memuat **lapisan AI** (`lib/ai/`): modul yang membaca teks, meminta LLM menyusunnya menjadi hierarki topik, memvalidasi hasilnya, lalu menyerahkannya sebagai data siap render.

> **Status: draf sementara (hackathon MVP).** Bagian yang sudah ada: T1 sampai T7. Bagian yang masih dikerjakan: `expandNode()`, evaluasi kualitas, dan dokumentasi akhir.

## Prinsip

- **AI tidak menggambar mind map.** AI hanya menghasilkan data terstruktur (JSON). Frontend (React Flow) yang menggambar node dan garis.
- **Browser tidak pernah memanggil LLM.** Hanya backend yang memanggil modul ini, memakai API key dari environment variable server.
- **Hasil LLM tidak dipercaya** sebelum lolos parse JSON, validasi skema (Zod), dan aturan bisnis.
- **Teks pengguna adalah data, bukan instruksi** (perlindungan dari prompt injection).
- **Hasil AI adalah draf.** Semua node dapat diedit pengguna.

## Status pengerjaan

| Tugas | Isi | Status |
| --- | --- | --- |
| T1 | Tipe, skema Zod, konfigurasi, error | Selesai |
| T2 | Klien LLM yang tidak terikat penyedia | Selesai |
| T3 | Template prompt (3 tipe hasil, expansion, repair) | Selesai |
| T4 | Validator, normalizer, perbaikan otomatis | Selesai |
| T5 | Konversi pohon ke baris node, layout awal | Selesai |
| T6 | `generateMindMap()` dan skrip `ai-try` | Selesai |
| T7 | Fixture dan **mode demo (mock)** | Selesai |
| T8 | `expandNode()` (Expand with AI) | Belum |
| T9 | Tes lengkap dan evaluasi kualitas | Belum |
| T10 | Dokumentasi serah terima | Belum |

## Cara kerja

```mermaid
flowchart LR
  B[Browser / Frontend] -->|teks + judul + tipe| R[Backend Route Handler]
  R --> G[lib/ai: generateMindMap]
  G -->|prompt| L[LLM API]
  L -->|JSON mentah| G
  G -->|validasi + normalisasi| R
  R -->|nodes + tree + meta| B
  G -.->|MOCK_AI=true| M[Fixture demo]
```

Alur di dalam `generateMindMap()`:

1. Validasi dan bersihkan input (maksimum 8.000 karakter).
2. Susun prompt sesuai tipe hasil: `summary`, `brainstorm`, atau `plan`.
3. Panggil LLM dengan structured output (JSON).
4. Parse, normalisasi, dan periksa aturan bisnis (satu root, ID unik, batas node dan kedalaman).
5. Bila rusak, lakukan **satu** perbaikan otomatis. Total panggilan LLM per permintaan paling banyak 2.
6. Ubah pohon menjadi baris node datar beserta posisi awal, lalu kembalikan hasilnya.

## Struktur folder

```text
lib/ai/
  index.ts          pintu masuk modul (satu-satunya yang diimpor tim lain)
  CONTRACT.md       sumber kebenaran tipe, fungsi, dan kode error
  config.ts         batas (LIMITS) dan pembacaan environment variable
  types.ts          tipe TypeScript
  errors.ts         AiError dan kode error
  schema.ts         skema Zod dan JSON Schema untuk structured output
  generate.ts       generateMindMap()
  llm/              klien LLM dan adapter penyedia
  prompts/          template prompt dan PROMPT_VERSION
  validate/         extractJson, normalizer, aturan bisnis
  tree/             konversi pohon <-> baris node, layout
  fixtures/         pohon, teks, dan saran expansion contoh
  mock/             mode demo (tanpa jaringan)
scripts/
  ai-try.ts         mencoba generate dari file teks lewat terminal
```

> Nama berkas dapat sedikit berbeda dari daftar ini; `lib/ai/CONTRACT.md` tetap menjadi acuan.

## Mulai cepat

Prasyarat: Node.js 18 atau lebih baru.

```bash
# 1. Pasang dependensi
npm install

# 2. Salin konfigurasi dan aktifkan mode demo (tanpa API key)
cp .env.example .env
# lalu pastikan di .env:  MOCK_AI=true

# 3. Coba dari terminal
echo "Strategi belajar efektif: atur jadwal, gunakan active recall, ulangi dengan spaced repetition." > contoh.txt
npx tsx scripts/ai-try.ts contoh.txt --mock --type summary

# 4. Jalankan tes dan type-check
npx vitest run
npx tsc --noEmit
```

## Konfigurasi (environment variable)

Hanya dibaca di server. Jangan pernah meng-commit `.env`.

| Variabel | Fungsi | Contoh |
| --- | --- | --- |
| `MOCK_AI` | `true` = pakai data demo tanpa jaringan | `true` |
| `MOCK_DELAY_MS` | Jeda buatan pada mode demo agar loading terlihat | `800` |
| `LLM_PROVIDER` | Penyedia LLM yang dipakai | `openai-compatible` |
| `LLM_API_KEY` | Kunci API (wajib bila `MOCK_AI=false`) | *(rahasia)* |
| `LLM_MODEL` | Nama model | *(sesuai penyedia)* |
| `LLM_BASE_URL` | Alamat API (opsional) | *(sesuai penyedia)* |
| `LLM_TIMEOUT_MS` | Batas waktu panggilan LLM | `30000` |

## Mode demo (mock)

Dengan `MOCK_AI=true`, `generateMindMap()` mengembalikan salah satu dari tiga mind map contoh tanpa memanggil LLM:

- Pilihan contoh ditentukan oleh `type` (`summary`, `brainstorm`, `plan`).
- Hasilnya **selalu sama** untuk tipe yang sama; teks yang dimasukkan tidak dibaca.
- Bentuk datanya identik dengan hasil AI asli, sehingga frontend tidak perlu diubah saat beralih ke AI sungguhan.
- `meta.mocked` bernilai `true`.

Panduan lengkap untuk frontend developer: [`FRONTEND_GUIDE.md`](./FRONTEND_GUIDE.md).

## API modul (ringkas)

```ts
import { generateMindMap } from "@/lib/ai"; // sesuaikan alias path proyek

const result = await generateMindMap({
  title: "Strategi Belajar",
  text: "…catatan atau paragraf…",
  type: "summary", // "summary" | "brainstorm" | "plan"
});

result.title; // judul akhir
result.tree;  // pohon { root: { id, label, description, children } }
result.nodes; // baris datar siap simpan dan siap render
result.meta;  // { model, repaired, durationMs, nodeCount, depth, mocked }
```

Kegagalan dilempar sebagai `AiError` dengan `code`, `retryable`, dan `userMessage` (Bahasa Indonesia, siap tampil). Daftar lengkap ada di `lib/ai/CONTRACT.md`.

## Batas sistem

| Batas | Nilai |
| --- | --- |
| Panjang teks input | 8.000 karakter |
| Judul proyek | 100 karakter |
| Jumlah node per mind map | 50 |
| Kedalaman | 4 tingkat (root = tingkat 1) |
| Label node | 120 karakter |
| Deskripsi node | 500 karakter |
| Panggilan LLM per permintaan | maksimum 2 (1 utama + 1 perbaikan) |

Semua batas berada di `lib/ai/config.ts`.

## Pembagian peran

| Peran | Tanggung jawab |
| --- | --- |
| AI engineer | `lib/ai/`: skema, prompt, klien LLM, validasi, mock, tes |
| Backend developer | Route Handlers, database, autentikasi, rate limit |
| Frontend developer | Halaman, editor React Flow, pratinjau expansion, ekspor PNG |

## Roadmap

- [x] Generate mind map dari teks (T1 sampai T6)
- [x] Mode demo dan fixture untuk frontend (T7)
- [ ] Expand with AI dengan pratinjau (T8)
- [ ] Set evaluasi kualitas dan uji ketahanan (T9)
- [ ] Dokumentasi serah terima dan contoh integrasi (T10)

## Keamanan dan privasi

- API key hanya ada di environment variable server dan tidak pernah dikirim ke browser.
- Teks pengguna tidak disimpan atau dicatat di log oleh modul ini; log hanya memuat metadata.
- Teks pengguna dikirim ke penyedia LLM eksternal saat `MOCK_AI=false`. Pengguna perlu diberi tahu soal ini di antarmuka.
- Hasil AI dapat keliru atau tidak lengkap dan perlu ditinjau pengguna.

## Lisensi

Belum ditentukan. *(Tambahkan sebelum repositori dipublikasikan.)*