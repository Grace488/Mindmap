# Serah terima backend MindMap AI

## Pesan untuk frontend developer

> Backend menyediakan `POST /api/generate`, `POST /api/expand`, dan CRUD
> `/api/projects` (list, create, get, save, rename, delete). Mulai dari
> [referensi API](./API.md), [contoh klien bertipe](./examples/api-client.example.ts),
> dan [autentikasi](./AUTH.md).
>
> Gunakan `createSupabaseBrowserClient()` dari
> `src/lib/supabase/browser.ts` untuk sign-up, sign-in, dan sign-out. Request
> same-origin akan membawa sesi cookie. Untuk tools non-browser, pakai
> `Authorization: Bearer <access_token>` dan jangan log token.
>
> Generate/expand hanya menghasilkan draf. Setelah edit, penyimpanan pertama
> adalah POST `/api/projects`; simpan `project_id` dan `updated_at`. Save
> berikutnya adalah PUT `/api/projects/{id}` dengan `expected_updated_at`
> terakhir. Bila server menjawab `409 CONFLICT`, muat ulang/rekonsiliasi sebelum
> mencoba menyimpan lagi. Buka proyek dari Dashboard lewat GET; ganti judul
> melalui PATCH dan hapus melalui DELETE.
>
> Tangani amplop `{ ok, data | error }`. Minta login ulang untuk 401, tampilkan
> pesan validasi untuk 400, hormati `Retry-After` pada `RATE_LIMITED`, dan
> tampilkan konflik agar pengguna tidak kehilangan suntingan. Jangan menampilkan
> stack trace atau detail database.

## Status untuk tim

Sudah diimplementasikan pada branch `feature/backend-foundation`: helper API
dan auth, validasi graf, rate limit dan generation logs, generate/expand,
CRUD proyek atomik, pemeriksaan Origin/Content-Type, security headers,
secret-checker, tests, smoke script, dan dokumen API/setup.

Belum diverifikasi terhadap Supabase nyata: migrasi sampai
`0005_atomic_rate_limits.sql`,
`supabase/tests/verify.sql`, dua akun nyata, smoke test database end-to-end,
dan panggilan LLM nyata. Jangan deploy sebelum langkah manual pada
[BACKEND_SETUP.md](./BACKEND_SETUP.md) dan [DEPLOY.md](./DEPLOY.md) selesai.

## Perubahan kontrak

Riwayat dari [API_CONTRACT.md](./API_CONTRACT.md):

- 26 Desember 2026: ditambahkan `FORBIDDEN` (403) untuk menolak permintaan
  mutasi berbasis cookie dari `Origin` yang tidak diizinkan. Bearer token
  dikecualikan karena tidak memakai kredensial otomatis browser.
