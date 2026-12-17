# Panduan Frontend: Memakai AI Versi Demo (Mock)

Panduan ini untuk frontend developer MindMap AI. Tujuannya: Anda bisa membangun halaman Buat, Editor, dan pratinjau Expand with AI **sekarang**, tanpa menunggu LLM sungguhan dan tanpa API key.

## 1. Gambaran singkat

- AI engineer menyediakan modul `lib/ai/`. Modul ini punya **mode demo** (`MOCK_AI=true`) yang mengembalikan mind map contoh dengan bentuk data yang **sama persis** dengan AI asli.
- Saat AI asli diaktifkan, kode frontend Anda **tidak perlu diubah**. Yang berubah hanya isi data, waktu tunggu, dan kemungkinan error.
- Anda tidak memanggil LLM. Anda memanggil endpoint backend (atau endpoint sementara di bagian 4), lalu menerima data siap render.

## 2. Tiga hal yang perlu dipahami

**a. AI hanya menghasilkan data, bukan gambar.** Hasilnya berupa daftar node dengan posisi awal. Anda yang menggambarnya dengan React Flow.

**b. Mode demo tidak membaca teks Anda.** Mock memilih satu dari tiga mind map contoh berdasarkan `type`, dan hasilnya selalu sama untuk tipe yang sama:

| `type` | Mind map contoh | Cocok untuk menguji |
| --- | --- | --- |
| `summary` | Strategi belajar | Peta ringkasan dengan 3 sampai 4 cabang |
| `brainstorm` | Ide usaha kedai kopi | Peta lebar dengan banyak cabang |
| `plan` | Rencana peluncuran produk | Peta berurutan (tahap demi tahap) |

**c. Semua hasil sudah divalidasi.** Satu root, ID unik, maksimum 50 node, maksimum 4 tingkat, label maksimum 120 karakter. Anda tidak perlu memeriksa ulang skema; cukup tampilkan.

## 3. Mulai cepat (5 menit)

1. Tarik branch AI terbaru: `git pull origin [nama-branch]` lalu `npm install`.
2. Salin `.env.example` menjadi `.env` dan pastikan ada baris `MOCK_AI=true` (tanpa API key).
3. Baca `lib/ai/CONTRACT.md` (tipe, fungsi, kode error). Ini sumber kebenaran.
4. Pilih salah satu cara pakai di bagian 4.

> Jangan meng-commit `.env`. Jangan menaruh API key apa pun di kode frontend.

## 4. Dua cara memakai data demo

### Cara A: impor fixtures langsung (paling cepat, tanpa server)

Cocok untuk membangun tampilan editor. Fixtures berisi data contoh biasa, aman dipakai di komponen klien.

```ts
// Nama properti persisnya ada di lib/ai/fixtures/index.ts
import { sampleTrees, sampleTexts, sampleExpansions } from "@/lib/ai/fixtures";
```

| Berisi | Dipakai untuk |
| --- | --- |
| `sampleTexts` | Tombol **Pakai contoh teks** di halaman Buat |
| `sampleTrees` | Pohon contoh (struktur `TreeNode`) |
| `sampleExpansions` | Daftar saran untuk panel pratinjau **Expand with AI** |

Cara A tidak memberi Anda loading dan error asli. Untuk itu pakai cara B.

### Cara B: endpoint sementara di Next.js (meniru alur sesungguhnya)

Pakai ini bila endpoint `/api/generate` milik backend belum siap. Buat berkas **lokal** berikut dan **jangan di-commit** (backend developer yang akan menyediakan endpoint resminya).

```ts
// app/api/dev/generate/route.ts   (SEMENTARA, hanya untuk pengembangan)
import { NextResponse } from "next/server";
import { generateMindMap, isAiError } from "@/lib/ai"; // bila isAiError belum diekspor, impor dari "@/lib/ai/errors"

const STATUS: Record<string, number> = {
  INPUT_EMPTY: 400, INPUT_TOO_LONG: 400, TITLE_TOO_LONG: 400,
  AI_RATE_LIMIT: 429, AI_TIMEOUT: 504,
};

export async function POST(req: Request) {
  try {
    const body = await req.json(); // { title?, text, type? }
    const data = await generateMindMap(body);
    return NextResponse.json({ ok: true, data });
  } catch (e) {
    if (isAiError(e)) {
      return NextResponse.json(
        { ok: false, error: { code: e.code, message: e.userMessage, retryable: e.retryable } },
        { status: STATUS[e.code] ?? 502 },
      );
    }
    return NextResponse.json(
      { ok: false, error: { code: "AI_UNAVAILABLE", message: "Terjadi kesalahan. Coba lagi.", retryable: true } },
      { status: 500 },
    );
  }
}
```

Memanggilnya dari frontend:

```ts
const res = await fetch("/api/dev/generate", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ title, text, type }), // type: "summary" | "brainstorm" | "plan"
});
const json = await res.json();

if (!json.ok) {
  // json.error = { code, message, retryable }  -> tampilkan message; bila retryable, beri tombol "Coba lagi"
} else {
  const { title, nodes, meta } = json.data;    // nodes = baris datar siap render
}
```

Bentuk respons `{ ok, data | error }` di atas adalah usulan yang akan dipakai backend. Bila berbeda di versi akhir, hanya fungsi pemanggil ini yang perlu disesuaikan.

## 4.1 Bentuk data yang Anda terima

`data.nodes` adalah daftar datar. Contoh (ilustrasi disederhanakan):

```json
[
  { "node_id": "root", "parent_id": null,   "label": "Strategi Belajar", "description": "", "node_type": "root",   "order_index": 0, "position_x": 0,   "position_y": 45 },
  { "node_id": "n1",   "parent_id": "root", "label": "Manajemen Waktu",  "description": "", "node_type": "leaf",   "order_index": 0, "position_x": 280, "position_y": 0 },
  { "node_id": "n2",   "parent_id": "root", "label": "Teknik Belajar",   "description": "", "node_type": "leaf",   "order_index": 1, "position_x": 280, "position_y": 90 }
]
```

| Field | Arti |
| --- | --- |
| `node_id` | ID unik node |
| `parent_id` | ID induk; `null` hanya untuk root |
| `label` | Teks node (1 sampai 120 karakter) |
| `description` | Keterangan opsional (maksimum 500 karakter, boleh kosong) |
| `node_type` | `root`, `branch` (punya anak), atau `leaf` (tanpa anak) |
| `order_index` | Urutan di antara saudara, mulai 0 |
| `position_x`, `position_y` | Posisi awal di kanvas (tata letak kiri ke kanan); Anda boleh menghitung ulang |

Selain `nodes`, hasil juga berisi `title`, `tree` (versi bersarang), dan `meta` (`model`, `repaired`, `durationMs`, `nodeCount`, `depth`, `mocked`).

## 5. Mengubah ke React Flow

Garis (edge) tidak dikirim terpisah; buat dari `parent_id`.

```tsx
import type { FlatNode } from "@/lib/ai"; // import type saja, aman di klien
// Sesuaikan dengan versi: "@xyflow/react" (v12) atau "reactflow" (v11)
import type { Node, Edge } from "@xyflow/react";

export function toReactFlow(flat: FlatNode[]): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = flat.map((n) => ({
    id: n.node_id,
    position: { x: n.position_x, y: n.position_y },
    data: { label: n.label, description: n.description, nodeType: n.node_type },
  }));

  const edges: Edge[] = flat
    .filter((n) => n.parent_id !== null)
    .map((n) => ({
      id: `e-${n.parent_id}-${n.node_id}`,
      source: n.parent_id as string,
      target: n.node_id,
    }));

  return { nodes, edges };
}
```

Saran tampilan:
- Beri warna berbeda per cabang tingkat 2 (hitung dari leluhur node), dan jangan hanya mengandalkan warna.
- Potong label panjang dengan elipsis di node, tampilkan utuh di panel detail.
- Panggil `fitView` setelah hasil pertama muncul.

## 6. Yang perlu Anda tangani di UI

### Loading

Mode demo menunda respons sekitar 0,8 detik (`MOCK_DELAY_MS`). AI asli bisa 5 sampai 20 detik. **Rancang loading untuk kasus lambat**: status teks bertahap, tombol Batalkan, dan tombol Generate dinonaktifkan selama proses.

### Error

Setiap error punya `code`, `message` (siap tampil), dan `retryable`.

| Kode | Arti | Tampilan yang disarankan |
| --- | --- | --- |
| `INPUT_EMPTY` | Teks kosong | Pesan di bawah kolom teks |
| `INPUT_TOO_LONG` | Teks lebih dari 8.000 karakter | Penghitung merah, Generate nonaktif |
| `TITLE_TOO_LONG` | Judul lebih dari 100 karakter | Pesan di bawah kolom judul |
| `AI_TIMEOUT` | Terlalu lama | Kartu error + **Coba lagi**; teks form jangan dihapus |
| `AI_RATE_LIMIT` | Batas penggunaan tercapai | Pesan, tanpa tombol coba cepat |
| `AI_UNAVAILABLE` | Layanan AI bermasalah | Kartu error + **Coba lagi** |
| `AI_EMPTY_RESPONSE` | Hasil kosong | Kartu error + **Coba lagi** |
| `AI_INVALID_OUTPUT` | Hasil tidak bisa dibaca | Kartu error + **Coba lagi** |
| `EXPAND_INVALID_NODE` | Node tidak bisa dikembangkan | Pesan; nonaktifkan tombol Expand |

Dua kode pertama sebenarnya sudah harus dicegah form Anda (validasi di sisi klien), tetapi server tetap memeriksa ulang.

Mode demo tidak menghasilkan error. Untuk menguji tampilan error, buat error tiruan di endpoint sementara Anda, misalnya:

```ts
// di route sementara, untuk uji tampilan saja
return NextResponse.json(
  { ok: false, error: { code: "AI_TIMEOUT", message: "Gagal menyusun mind map. Teks Anda masih aman.", retryable: true } },
  { status: 504 },
);
```

## 7. Fitur yang bisa Anda bangun dengan data demo

| Fitur | Pakai apa | Catatan |
| --- | --- | --- |
| Tombol **Pakai contoh teks** | `sampleTexts` | Mengisi form; Generate lalu menampilkan peta contoh |
| Halaman Buat, loading, error | Cara B | Uji juga teks kosong dan teks lebih dari 8.000 karakter |
| Editor: render, pilih, edit, tambah, hapus, pindah, zoom, pan | Hasil `nodes` | Hapus node induk = hapus turunannya (dengan konfirmasi) |
| Indikator Tersimpan / Belum tersimpan | State lokal | Tandai belum tersimpan setiap ada perubahan |
| Panel pratinjau **Expand with AI** | `sampleExpansions` | Saran tampil dulu; kanvas berubah hanya setelah **Apply** |
| Ekspor PNG | Kanvas React Flow | Berjalan penuh di browser |

### Catatan Expand with AI

- Fungsi `expandNode()` untuk AI asli sedang dikerjakan. Sementara itu, bangun panel pratinjau dengan `sampleExpansions`.
- Saran hanya satu tingkat dan berisi 3 sampai 6 item dengan ID sementara (`s1`, `s2`, ...). Saat **Apply**, beri ID baru yang unik di kanvas Anda.
- Node di **tingkat 4** (terdalam) tidak boleh di-expand. Nonaktifkan tombolnya.
- Instruksi tambahan dari pengguna maksimum 200 karakter.
- Tombol **Regenerate** nantinya mengirim label saran sebelumnya (`avoidLabels`) agar hasilnya berbeda.
- Untuk posisi node baru, AI engineer menyediakan fungsi `layoutExpansion` (fungsi murni, aman di klien); Anda juga boleh menghitung posisi sendiri.

## 8. Batas yang perlu tercermin di UI

| Batas | Nilai | Tampilan |
| --- | --- | --- |
| Teks input | 8.000 karakter | Penghitung `n / 8.000`; kuning mendekati batas, merah bila lewat |
| Judul proyek | 100 karakter | Batas pada input |
| Label node | 120 karakter | Batas pada input edit |
| Deskripsi node | 500 karakter | Batas pada textarea |
| Jumlah node | 50 per hasil AI | Pengguna masih boleh menambah manual |
| Kedalaman | 4 tingkat (root = 1) | Tombol Expand nonaktif di tingkat 4 |

Angka ini bisa berubah. Sumbernya `lib/ai/config.ts`; jangan menulis ulang angka secara manual bila bisa diimpor.

## 9. Beralih dari demo ke AI asli

Frontend tidak perlu diubah. Backend developer cukup:

1. Menyetel `MOCK_AI=false`, mengisi `LLM_API_KEY`, `LLM_MODEL`, dan `LLM_PROVIDER` di server.
2. Memasang endpoint resmi (`/api/generate`, nanti `/api/expand`) dan Anda mengganti URL dari `/api/dev/generate`.

Yang akan terasa berbeda: waktu tunggu lebih lama, isi peta mengikuti teks pengguna (bukan contoh tetap), dan error nyata (timeout, rate limit) bisa muncul. Karena itu uji loading dan error sejak sekarang.

## 10. Yang tidak boleh dilakukan

- Memanggil LLM langsung dari browser, atau menaruh API key di kode atau `NEXT_PUBLIC_*`.
- Mengubah bentuk data (`FlatNode`, `TreeNode`) di sisi frontend. Bila butuh field tambahan, minta lewat AI engineer agar kontrak diubah di `CONTRACT.md`.
- Memvalidasi ulang skema hasil AI. Cukup tampilkan.
- Meng-commit endpoint `/api/dev/*` atau file `.env`.
- Menganggap hasil AI final. Tampilkan banner "Hasil AI perlu ditinjau" dan biarkan semua node dapat diedit.

## 11. Pemecahan masalah

| Gejala | Penyebab umum | Solusi |
| --- | --- | --- |
| Error "API key kosong" saat generate | `MOCK_AI` belum `true` atau `.env` tidak terbaca | Periksa `.env`, restart `npm run dev` |
| Hasil selalu sama walau teks diganti | Memang begitu di mode demo | Ganti `type` untuk melihat peta lain |
| Impor `@/lib/ai` gagal | Alias path berbeda di proyek | Sesuaikan dengan `tsconfig.json` |
| Modul server terbawa ke bundel klien | Mengimpor `@/lib/ai` (fungsi) di komponen klien | Di komponen klien, impor tipe dengan `import type` dan data dari `@/lib/ai/fixtures`; panggil fungsi hanya di server |
| Node saling menumpuk | Layout awal belum cocok dengan ukuran node Anda | Hitung ulang posisi di frontend |
| Garis tidak muncul | Edge belum dibuat dari `parent_id` | Pakai `toReactFlow` di bagian 5 |

Bila masih buntu, kirim ke AI engineer: pesan error lengkap, langkah yang dilakukan, dan isi `.env` **tanpa nilai rahasia**.

## 12. Checklist frontend

- [ ] Halaman Buat: form, penghitung karakter, loading, dan kartu error (teks form tidak hilang saat gagal)
- [ ] Tombol **Pakai contoh teks** berjalan
- [ ] Editor menampilkan node dan garis dari `nodes`
- [ ] Edit, tambah, hapus (dengan konfirmasi bila punya anak), dan pindah node berjalan
- [ ] Status Tersimpan / Belum tersimpan tampil
- [ ] Panel pratinjau Expand with AI: Apply, Regenerate, Cancel; Cancel tidak mengubah kanvas
- [ ] Tombol Expand nonaktif di node tingkat 4
- [ ] Uji tiga tipe: `summary`, `brainstorm`, `plan`
- [ ] Uji tampilan semua kode error di tabel bagian 6
- [ ] Banner "Hasil AI perlu ditinjau" dan catatan privasi (teks diproses penyedia AI eksternal) tampil