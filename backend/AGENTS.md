# Backend MindMap AI

## Peran dan batas kerja

Bangun sisi server MindMap AI dengan Next.js App Router, TypeScript strict,
Supabase Auth/PostgreSQL/RLS, Zod, dan Vitest. Struktur aplikasi backend berada
di `backend/`; alias `@/` menunjuk ke `backend/src/`. Modul AI berada di
`ai-engineer/lib/ai/` dan hanya boleh digunakan lewat ekspor publik
`@mindmap-ai/ai-layer`.

Perubahan backend dibatasi pada `app/api/**`, `src/lib/server/**`,
`src/lib/supabase/**`, `src/services/**` yang langsung terkait API,
`supabase/**`, `tests/**`, `scripts/api-*.ts`, `docs/**`, `.env.example`, dan
konfigurasi build/test seperlunya. Jangan mengubah UI, styling, atau
`ai-engineer/lib/ai/**`. Jika kontrak AI perlu berubah, tulis sebagai
permintaan untuk AI engineer.

## Aturan produk dan API

- `docs/API_CONTRACT.md` adalah sumber kebenaran untuk endpoint, status,
  payload, dan bentuk respons.
- Generate dan expand menghasilkan draf tanpa menyimpan proyek. Proyek baru
  dibuat saat pengguna menyimpan untuk pertama kali.
- Endpoint proyek wajib login. Generate/expand boleh menerima tamu hanya bila
  `ALLOW_GUEST_AI=true`.
- Semua query proyek memakai klien Supabase terikat pengguna dan dilindungi
  pemeriksaan kepemilikan di aplikasi serta RLS. Proyek milik orang lain
  diperlakukan sebagai `NOT_FOUND`.
- Penyimpanan graf harus atomik melalui fungsi database. Penghapusan node
  induk menghapus turunannya.
- Impor tipe dan fungsi AI dari `@mindmap-ai/ai-layer`; jangan menyalin
  validasi atau batas modul AI ke backend bila sudah tersedia di modul.

## Keamanan

- `SUPABASE_SERVICE_ROLE_KEY` dan `LLM_API_KEY` hanya boleh dibaca di server,
  tidak pernah dikirim ke browser, dicatat, atau dimasukkan ke respons.
- Jangan mencatat teks pengguna, prompt, token, cookie, header Authorization,
  `internalDetail`, `debug`, stack trace, atau pesan error mentah.
- Validasi semua input di tepi dengan Zod dan batasi ukuran body sebelum
  parsing. Buang field yang tidak dikenal bila kontrak menyatakan demikian.
- Semua respons memakai amplop kontrak, `X-Request-Id`, dan tanpa stack trace.
- File `.env.local` bersifat lokal dan tidak boleh di-commit. `.env.example`
  hanya memuat placeholder non-rahasia.

## Cara kerja

- Periksa implementasi dan tes yang sudah ada sebelum menambahkan pola baru.
- Handler route tipis: validasi, autentikasi, panggil fungsi server, lalu
  petakan hasil/error ke kontrak.
- Gunakan nama kode berbahasa Inggris; dokumentasi dan komentar singkat
  berbahasa Indonesia.
- Jangan menambah dependensi atau fitur di luar permintaan tugas.
- Jalankan tes, type-check, lint, dan build yang relevan; laporkan hasil nyata
  serta langkah manual yang belum dapat dijalankan.
- Jangan mengklaim migrasi Supabase atau smoke test nyata berhasil tanpa
  benar-benar menjalankannya.
