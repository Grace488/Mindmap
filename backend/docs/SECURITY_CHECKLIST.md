# Checklist keamanan API

## Route dan kontrol

| Route                       | Auth                          | Validasi input                | RLS/ownership                                | Rate limit                          | No-store | Tanpa kebocoran                      |
| --------------------------- | ----------------------------- | ----------------------------- | -------------------------------------------- | ----------------------------------- | -------- | ------------------------------------ |
| `GET /api/health`           | Publik                        | Tidak ada body                | Tidak memakai database                       | Tidak perlu                         | Lulus    | Lulus; hanya status                  |
| `POST /api/generate`        | Guest sesuai `ALLOW_GUEST_AI` | Zod + batas body 64 KiB       | Tidak menyimpan proyek                       | DB per menit/hari + in-flight lokal | Lulus    | Lulus; log berdaftar-putih           |
| `POST /api/expand`          | Guest sesuai `ALLOW_GUEST_AI` | Zod + batas body 64 KiB       | Proyek opsional diperiksa via klien pengguna | DB per menit/hari + in-flight lokal | Lulus    | Lulus; isi prompt tidak dicatat      |
| `GET /api/projects`         | Wajib login                   | Query dan cursor divalidasi   | Klien pengguna + RLS                         | Tidak perlu                         | Lulus    | Lulus                                |
| `POST /api/projects`        | Wajib login                   | Zod + batas body 1 MiB + graf | RPC invoker + RLS                            | In-memory per user                  | Lulus    | Lulus                                |
| `GET /api/projects/{id}`    | Wajib login                   | UUID dan kepemilikan          | Klien pengguna + RLS                         | Tidak perlu                         | Lulus    | Lulus; 404 untuk proyek tak terlihat |
| `PUT /api/projects/{id}`    | Wajib login                   | Zod + batas body 1 MiB + graf | RPC invoker + RLS                            | In-memory per user                  | Lulus    | Lulus; konflik tanpa pesan SQL       |
| `PATCH /api/projects/{id}`  | Wajib login                   | Zod + batas body 1 MiB        | Klien pengguna + RLS                         | In-memory per user                  | Lulus    | Lulus                                |
| `DELETE /api/projects/{id}` | Wajib login                   | UUID dan kepemilikan          | Klien pengguna + RLS                         | In-memory per user                  | Lulus    | Lulus                                |

Semua route memakai `withApi`, amplop respons konsisten, `X-Request-Id`, dan
header `Cache-Control: no-store`. Mutasi berbasis cookie menolak `Origin`
asing; permintaan Bearer dikecualikan. `POST`/`PUT`/`PATCH` mensyaratkan
`application/json`. Tidak ada CORS wildcard.

## Pemeriksaan dependency

`npm audit --omit=dev`: lulus, 0 vulnerabilities setelah `npm ci` dari
direktori `backend/`. Pemindaian `scripts/api-check-secrets.ts` lulus setelah
penambahan docs/scripts. Pemeriksaan nilai secret yang terkonfigurasi pada
hasil build `.next` menemukan 0 kebocoran; nilainya tidak dicetak.

`npm run test:api`: 74 tes lulus; line coverage `src/lib/server` 89.74%,
dengan ambang 85%. Tes keamanan memeriksa Origin cookie asing, pengecualian
Bearer, dan Content-Type JSON. `GET /api/health` pada server lokal menjawab
HTTP 200 dengan `status: "ok"`.

Full smoke test terhadap Supabase belum dijalankan: `TEST_EMAIL_A`,
`TEST_PASSWORD_A`, `TEST_EMAIL_B`, dan `TEST_PASSWORD_B` belum tersedia di
environment. Jangan menganggap isolasi akun atau operasi database nyata
terverifikasi.

## Risiko dan langkah manual

- Batas kuota AI dari `generation_logs` konsisten antar-instans; in-flight AI
  dan pembatas tulis proyek hanya berlaku per instans serverless.
- `supabase/migrations/0004_api_contract.sql` belum dijalankan pada database
  Supabase. Sampai migrasi dan `supabase/tests/verify.sql` lulus, RLS dan fungsi
  graf atomik belum diverifikasi terhadap database nyata.
- Target yang dikonfirmasi adalah production, tetapi backup belum tersedia;
  migrasi sengaja ditahan. Ambil backup/aktifkan point-in-time recovery sebelum
  meminta migrasi ulang.
- Smoke test akun A/B dilewati karena kredensial akun belum disiapkan. Satu
  panggilan `generateMindMap` langsung ke LLM nyata berhasil (`mocked: false`,
  5 node); full `smoke:api --real` masih menunggu akun uji.
- Setelah LLM dikonfigurasi, production build lulus dan pemindaian `.next`
  menemukan 0 kebocoran pada kedua secret yang terkonfigurasi.
- Atur `ALLOWED_ORIGINS` ke origin frontend produksi. Jangan gunakan wildcard.
- Service-role key dan LLM key hanya berada di environment server; jangan
  menaruhnya di `NEXT_PUBLIC_*`, log, atau respons.
