### 3.1 Tipe dan fungsi yang diekspor

```ts
// lib/ai/index.ts  (satu-satunya pintu masuk modul)

export type MindMapType = 'summary' | 'brainstorm' | 'plan';

export interface TreeNode {
  id: string;            // unik di seluruh pohon, mis. "root", "n1", "n2"
  label: string;         // 1..120 karakter
  description: string;   // 0..500 karakter, boleh string kosong
  children: TreeNode[];
}
export interface MindMapTree { root: TreeNode }

// Baris datar, siap disimpan ke tabel MindMapNode
export interface FlatNode {
  node_id: string;
  parent_id: string | null;      // null hanya untuk root
  label: string;
  description: string;
  node_type: 'root' | 'branch' | 'leaf';
  order_index: number;           // urutan di antara saudara, mulai 0
  position_x: number;
  position_y: number;
}

export interface GenerateInput { title?: string; text: string; type?: MindMapType }
export interface GenerateResult {
  title: string;                 // judul pengguna, atau label root bila kosong
  tree: MindMapTree;
  nodes: FlatNode[];
  meta: { model: string; repaired: boolean; durationMs: number;
          nodeCount: number; depth: number; mocked: boolean };
}
export function generateMindMap(input: GenerateInput): Promise<GenerateResult>;

export interface ExpandInput {
  node: { id: string; label: string; description: string };
  ancestors: string[];           // label dari root sampai induk node
  existingChildren: string[];    // label anak yang sudah ada (jangan diulang)
  instruction?: string;          // opsional, maks 200 karakter
  avoidLabels?: string[];        // opsional: label saran pratinjau sebelumnya; Regenerate harus menghindarinya
  mapTitle?: string;
}
export interface ExpandResult {
  suggestions: TreeNode[];       // 3..6 anak baru, id sementara "s1", "s2", ...
  meta: { model: string; repaired: boolean; durationMs: number; mocked: boolean };
}
export function expandNode(input: ExpandInput): Promise<ExpandResult>;

export class AiError extends Error {
  code: AiErrorCode;
  retryable: boolean;            // true = tombol "Coba lagi" masuk akal
  userMessage: string;           // kalimat ramah berbahasa Indonesia, siap tampil
}
```

`avoidLabels` berisi label saran yang sudah ditampilkan pada pratinjau sebelumnya. Saat pengguna meminta Regenerate, ekspansi harus menghindari label-label tersebut (tanpa membedakan huruf besar-kecil) agar saran baru berbeda. Nilai ini hanya konteks untuk membuat saran dan tidak mengubah pohon atau kanvas.

### 3.2 Kode error

Backend meneruskan code, userMessage, dan retryable ke frontend; frontend memilih tampilan berdasarkan code. Dua kondisi pertama sebenarnya sudah dicegah form, tetapi modul tetap memeriksa ulang.

| Kode | Penyebab | retryable | Pesan untuk pengguna |
| --- | --- | --- | --- |
| INPUT\_EMPTY | Teks kosong | tidak | Isi teks terlebih dahulu. |
| INPUT\_TOO\_LONG | Teks lebih dari 8.000 karakter | tidak | Teks melebihi batas. Ringkas atau bagi menjadi beberapa bagian. |
| TITLE\_TOO\_LONG | Judul lebih dari 100 karakter | tidak | Judul maksimal 100 karakter. |
| AI\_TIMEOUT | LLM melewati batas waktu | ya | Gagal menyusun mind map. Teks Anda masih aman. |
| AI\_RATE\_LIMIT | Kuota atau batas penyedia tercapai | ya | Batas penggunaan tercapai. Coba lagi nanti. |
| AI\_UNAVAILABLE | Penyedia error atau jaringan putus | ya | Layanan AI sedang tidak tersedia. Coba lagi sebentar lagi. |
| AI\_EMPTY\_RESPONSE | Respons kosong | ya | Hasil belum bisa dibuat. Silakan coba lagi. |
| AI\_INVALID\_OUTPUT | Hasil tidak valid setelah perbaikan otomatis | ya | Hasil belum bisa dibaca. Silakan coba lagi. |
| EXPAND\_INVALID\_NODE | Data node untuk expansion tidak valid | tidak | Node tidak dapat dikembangkan. |

## 3.3 Perubahan kontrak

Tidak ada perbedaan keputusan yang memerlukan perubahan kontrak pada implementasi final T10. Sinkronisasi mencakup:

- `avoidLabels?: string[]` sudah menjadi bagian dari `ExpandInput` dan dipakai untuk Regenerate agar saran lama tidak diulang.
- Penyimpanan respon llm bisa memakai `LLM_BASE_URL` dan mode `LLM_JSON_MODE` pada penyedia kompatibel OpenAI; keduanya tidak mengubah kontrak respons `generateMindMap` maupun `expandNode`.
- Node pada tingkat 4 tidak dapat diekspansi. `EXPAND_INVALID_NODE` dipakai untuk node yang melebihi atau sudah mencapai kedalaman maksimum.
- Hasil memiliki metadata final: generate mencatat `nodeCount`, `depth`, dan `mocked`; expansion mencatat `model`, `repaired`, `durationMs`, dan `mocked`.
- `AiError` juga menyimpan `internalDetail` dan `debug` untuk diagnostik server. Nilai tersebut tidak boleh dikirim ke klien; respons backend hanya boleh meneruskan `code`, `userMessage`, dan `retryable`.