# Modul AI MindMap

Modul `lib/ai/` menghasilkan data mind map terstruktur dari teks. Modul hanya menyediakan logika AI, skema, validasi, normalisasi, fixture, dan konversi pohon; tidak menyentuh UI, database, autentikasi, atau Route Handler aplikasi.

## Mulai cepat

1. Salin `.env.example` ke `.env`, lalu jangan masukkan rahasia ke klien atau log.
2. Untuk demo: `MOCK_AI=true` tidak memerlukan API key. Untuk penyedia nyata: isi `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, dan opsional `LLM_BASE_URL`.
3. Jalankan contoh dari terminal:

```bash
npx tsx scripts/ai-try.ts contoh.txt --type summary --mock
```

## Fungsi publik

Impor hanya dari pintu masuk `lib/ai/index.ts`.

### `generateMindMap(input)`

```ts
import { generateMindMap } from "./lib/ai";

const result = await generateMindMap({
  title: "Strategi Belajar",
  text: "Buat jadwal realistis, gunakan active recall, spaced repetition, dan evaluasi mingguan.",
  type: "summary",
});
```

Contoh hasil mode mock:

```json
{
  "title": "Strategi Belajar Efektif",
  "tree": { "root": { "id": "root", "label": "Strategi Belajar Efektif", "description": "Cara mengatur proses belajar.", "children": [] } },
  "nodes": [{ "node_id": "root", "parent_id": null, "label": "Strategi Belajar Efektif", "description": "Cara mengatur proses belajar.", "node_type": "root", "order_index": 0, "position_x": 0, "position_y": 45 }],
  "meta": { "model": "mock", "repaired": false, "durationMs": 800, "nodeCount": 21, "depth": 3, "mocked": true }
}
```

Output nyata dipastikan memiliki satu root, ID unik, maksimum 50 node, kedalaman maksimum 4, label 120 karakter, dan deskripsi 500 karakter.

### `expandNode(input)`

```ts
import { expandNode } from "./lib/ai";

const result = await expandNode({
  node: { id: "n1", label: "Manajemen Waktu", description: "Atur sesi belajar." },
  ancestors: ["Strategi Belajar Efektif"],
  existingChildren: ["Jadwal realistis", "Sesi fokus"],
  avoidLabels: ["Prioritas harian"],
  instruction: "Fokus pada kebiasaan harian",
  mapTitle: "Strategi Belajar",
});
```

Contoh output:

```json
{
  "suggestions": [
    { "id": "s1", "label": "Perkiraan durasi", "description": "Perkirakan waktu untuk tiap tugas.", "children": [] }
  ],
  "meta": { "model": "mock", "repaired": false, "durationMs": 800, "mocked": true }
}
```

Mode nyata mengembalikan 3–6 saran. Saran ini tetap pratinjau dan tidak mengubah pohon secara otomatis.

## Kode error

| Kode | Kapan terjadi | retryable | `userMessage` |
| --- | --- | --- | --- |
| `INPUT_EMPTY` | Teks kosong atau hanya spasi | tidak | Isi teks terlebih dahulu. |
| `INPUT_TOO_LONG` | Teks > 8.000 karakter | tidak | Teks melebihi batas. Ringkas atau bagi menjadi beberapa bagian. |
| `TITLE_TOO_LONG` | Judul > 100 karakter | tidak | Judul maksimal 100 karakter. |
| `AI_TIMEOUT` | Panggilan LLM melebihi timeout | ya | Gagal menyusun mind map. Teks Anda masih aman. |
| `AI_RATE_LIMIT` | Penyedia membatasi kuota atau permintaan | ya | Batas penggunaan tercapai. Coba lagi nanti. |
| `AI_UNAVAILABLE` | Penyedia atau jaringan tidak tersedia | ya | Layanan AI sedang tidak tersedia. Coba lagi sebentar lagi. |
| `AI_EMPTY_RESPONSE` | Penyedia mengembalikan respons kosong | ya | Hasil belum bisa dibuat. Silakan coba lagi. |
| `AI_INVALID_OUTPUT` | Hasil gagal validasi setelah satu repair | ya | Hasil belum bisa dibaca. Silakan coba lagi. |
| `EXPAND_INVALID_NODE` | Input expansion tidak valid atau node pada tingkat 4 | tidak | Node tidak dapat dikembangkan. / pesan kedalaman khusus |

Backend boleh meneruskan `code`, `userMessage`, dan `retryable`; jangan meneruskan `internalDetail`, `debug`, kunci API, atau teks pengguna mentah.

## Environment variable

| Variabel | Fungsi |
| --- | --- |
| `LLM_PROVIDER` | Nama factory penyedia, misalnya `openai-compatible`. |
| `LLM_API_KEY` | Kunci penyedia; hanya dibaca di server dan wajib jika mock nonaktif. |
| `LLM_MODEL` | Nama model. |
| `LLM_BASE_URL` | Base URL API yang kompatibel; opsional. |
| `LLM_TIMEOUT_MS` | Timeout satu panggilan LLM dalam milidetik; default 30.000. |
| `LLM_JSON_MODE` | `auto`, `schema`, atau `object` pada provider kompatibel. |
| `MOCK_AI` | `true` memakai fixture tanpa jaringan; `false` memakai penyedia nyata. |

## Mode mock dan fixture

Dengan `MOCK_AI=true`, `generateMindMap()` memilih fixture menurut `summary`, `brainstorm`, atau `plan`; hasilnya tidak bergantung pada teks. `expandNode()` memakai fixture ekspansi dan mendukung `avoidLabels` untuk menghasilkan varian Regenerate. Import aman untuk frontend:

```ts
import { sampleTexts, sampleTrees, sampleExpansions } from "./lib/ai";
```

Frontend dapat memakai fixture untuk pengembangan layar; backend tetap bertanggung jawab memanggil fungsi dan menyembunyikan environment.

## Menambah penyedia LLM

1. Buat adapter baru di `lib/ai/llm/providers/<nama>.ts` yang mengimplementasikan `LlmClient.completeJson`.
2. Daftarkan nama penyedia dan factory di `lib/ai/llm/client.ts`.
3. Tambahkan parsing environment yang diperlukan di `lib/ai/config.ts` dan `.env.example`.
4. Tambahkan tes pemetaan timeout, status, error, dan keluaran kosong di `lib/ai/__tests__/llm-client.test.ts`.

Tidak perlu mengubah fungsi publik, skema, atau validasi hasil.

## Prompt dan evaluasi

Versi prompt berada di `PROMPT_VERSION` pada `lib/ai/prompts/version.ts`. Perubahan template terjadi di `lib/ai/prompts/generate.ts`, `expand.ts`, atau `repair.ts`; setelah itu naikkan `PROMPT_VERSION` secara sadar.

```bash
# Sebelum perubahan: lewatkan satu menjalankan baseline
npx tsx scripts/ai-eval.ts

# Sesudah perubahan
npx tsx scripts/ai-eval.ts
npx vitest run --coverage
```

Evaluasi nyata dilewati bila mock aktif atau API key kosong. Hasil status ditulis ke `lib/ai/eval/REPORT.md` dan tidak boleh berisi teks pengguna atau API key.

## Batas dan keterbatasan

- Teks 8.000 karakter; judul 100; label 120; deskripsi 500; instruksi expansion 200.
- Maksimum 50 node, kedalaman 4, dan ekspansi 3–6 node.
- Root dihitung tingkat 1; node tingkat 4 tidak dapat diekspansi.
- Maksimum 2 panggilan LLM per permintaan: satu respons utama ditambah satu perbaikan otomatis.
- Hasil tetap draf pengguna dan dapat salah atau tidak lengkap.
- Ekspansi hanya saran untuk pratinjau; Apply sepenuhnya ditangani frontend.
- API key tidak pernah digunakan di browser.

Contoh integrasi tersedia di `lib/ai/examples/`.