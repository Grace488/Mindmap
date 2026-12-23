# Paket Serah Terima Modul AI

## Pesan untuk Backend Developer

Halo Backend,

Panggil modul hanya dari server melalui pintu masuk `lib/ai/index.ts`:

- `generateMindMap({ title?, text, type? })` untuk Generate.
- `expandNode({ node, ancestors, existingChildren, instruction?, avoidLabels?, mapTitle? })` untuk Expand with AI.

Respons generate berisi `title`, `tree`, `nodes`, dan `meta`. Respons expand berisi `suggestions` dan `meta`. Backend tidak perlu mem-parse JSON, memvalidasi Zod, menghitung kedalaman/node, memperbaiki schema, atau mengulang panggilan LLM: semua sudah ditangani modul. Backend hanya memeriksa input HTTP yang diperlukan dan meneruskan hasil atau error yang aman.

Respons yang direkomendasikan adalah:

```json
{ "ok": true, "data": "GenerateResult atau ExpandResult" }
```

atau:

```json
{ "ok": false, "error": { "code": "AI_TIMEOUT", "message": "...", "retryable": true } }
```

Status HTTP: `400` untuk input, `429` untuk `AI_RATE_LIMIT`, `504` untuk `AI_TIMEOUT`, dan `502` untuk kegagalan penyedia lainnya.

Catat ke `GenerationLog` dari `meta`:

- `model`
- `repaired`
- `durationMs`
- `mocked`
- Untuk generate: `nodeCount` dan `depth`

Jangan catat teks pengguna mentah, API key, `internalDetail`, atau `debug` ke log normal/telemetri. Terapkan autentikasi jika route dipasang ke aplikasi, serta rate limit di route sesuai batas pengguna/proyek. Jangan panggil LLM dari browser.

Contoh implementasi tersedia di `lib/ai/examples/route-generate.example.ts` dan `route-expand.example.ts`.

## Pesan untuk Frontend Developer

Halo Frontend,

Gunakan import type dari `lib/ai/index.ts`: `GenerateInput`, `GenerateResult`, `ExpandInput`, `ExpandResult`, `TreeNode`, `MindMapTree`, `FlatNode`, `AiErrorCode`, serta tipe layout bila diperlukan.

Untuk pengembangan tanpa backend/LLM, gunakan:

- `sampleTexts` untuk mengisi teks contoh.
- `sampleTrees` untuk melihat tiga tipe pohon.
- `sampleExpansions` untuk panel pratinjau expansion.
- `MOCK_AI=true` untuk mencoba alur `generateMindMap` dan `expandNode` tanpa jaringan.

Tampilan error yang disarankan:

| Kode | Tampilan |
| --- | --- |
| `INPUT_EMPTY` | Pesan di bawah input teks |
| `INPUT_TOO_LONG` | Penghitung merah dan Generate nonaktif |
| `TITLE_TOO_LONG` | Pesan di bawah judul |
| `AI_TIMEOUT` | Kartu error + tombol Coba lagi; pertahankan teks |
| `AI_RATE_LIMIT` | Pesan batas penggunaan; hindari retry cepat |
| `AI_UNAVAILABLE` | Kartu error + tombol Coba lagi |
| `AI_EMPTY_RESPONSE` | Kartu error + tombol Coba lagi |
| `AI_INVALID_OUTPUT` | Kartu error + tombol Coba lagi |
| `EXPAND_INVALID_NODE` | Pesan di node/panel dan tombol Expand nonaktif |

Pertahankan `saran` expansion sebagai pratinjau. Kanvas baru berubah hanya setelah Apply; Cancel tidak mengubah kanvas, dan Regenerate mengirim `avoidLabels` berisi label saran sebelumnya. Saat Apply, berikan ID baru yang unik dan hapus ID sementara `s1`, `s2`, dan seterusnya.

Node pada tingkat 4 tidak dapat di-expand. Root adalah tingkat 1. Jangan memanggil LLM dari browser atau mengirim API key ke klien. Hasil AI adalah draf dan semua node harus dapat diedit.

## Permintaan untuk tim lain

Permintaan yang tercatat selama T1 sampai T10:

- **Backend:** buat Route Handler `POST /api/generate` dan `POST /api/expand`; respons harus memakai bentuk `{ ok, data/error }`, lakukan autentikasi dan rate limit bila route dipasang ke aplikasi.
- **Backend:** buat tabel atau log `GenerationLog`; catat metadata `model`, `repaired`, `durationMs`, `mocked`, generate `nodeCount/depth`, tanpa teks pengguna atau rahasia.
- **Backend:** tentukan penyimpanan dan penghapusan node induk beserta turunannya sesuai model data aplikasi; logika ini di luar modul AI.
- **Backend:** siapkan skema database `MindMap`, `MindMapNode`, dan relasi versi/proyek bila belum tersedia; gunakan contoh `save-nodes.example.ts` sebagai pemetaan.
- **Frontend:** buat UI Generate, Editor, React Flow, pratinjau Expand/Apply/Regenerate/Cancel, indikator tersimpan, dan ekspor PNG.
- **Frontend:** implementasikan validasi form untuk teks dan judul, sambil tetap mengandalkan validasi server modul.
- **Frontend:** hitung ulang atau sesuaikan layout React Flow; posisi di `FlatNode` hanya posisi awal.
- **Frontend:** jangan ubah tipe data kontrak atau menambah field berbasis AI tanpa sinkronisasi ke `CONTRACT.md`.
- **Tim proyek:** tentukan penyedia LLM produksi, model, base URL, batas timeout, dan kebijakan kuota sebelum evaluasi nyata.
- **Tim proyek:** siapkan kredensial penyedia untuk menjalankan evaluasi tanpa mencatat API key atau teks pengguna ke laporan.
- **Tim proyek:** pastikan banner privasi menyatakan bahwa teks dikirim ke penyedia luar saat mode nyata aktif.
- **Tim proyek:** lisensi repositori dan kebijakan penyimpanan/retensi data teks belum ditentukan.