# Checklist deploy backend

## CI dan CD

- GitHub Actions menjalankan lint, typecheck, test, dan build untuk AI, backend,
  dan frontend lewat `.github/workflows/ci.yml` pada pull request menuju `main`
  dan setiap push ke `main`. Build memakai nilai placeholder, bukan kredensial
  Supabase atau LLM.
- Workflow tersebut hanya CI; workflow tidak melakukan deploy.
- Vercel Git integration menangani CD setelah perubahan di-push. Status deploy
  Vercel yang sukses belum membuktikan domain production yang benar sudah
  terpasang atau endpoint backend dapat diakses. Verifikasi environment
  Production, domain, dan `/api/health` setelah deploy.
- CI saat ini belum menjadi gerbang deploy Vercel. Atur required status checks
  dan perlindungan branch secara terpisah bila deploy harus menunggu CI lulus.

## Environment di hosting

Isi environment variable pada hosting; untuk cara mengelola nilai, lihat
dokumentasi platform. Secret hanya dipasang di runtime server, tidak di build
client dan tidak memakai prefix `NEXT_PUBLIC_`.

| Variable                        | Nilai / aturan                                                         |
| ------------------------------- | ---------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | URL proyek Supabase; publik                                            |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon/public key; publik                                                |
| `SUPABASE_SERVICE_ROLE_KEY`     | Service-role key; **rahasia server**                                   |
| `ALLOW_GUEST_AI`                | `true` atau `false`; sebaiknya `false` kecuali guest memang diaktifkan |
| `RATE_HASH_SALT`                | **Rahasia** acak; wajib di production                                  |
| `RATE_AI_USER_PER_MIN`          | Opsional, default 10; jendela tetap per menit UTC                     |
| `RATE_AI_USER_PER_DAY`          | Opsional, default 100; jendela tetap per hari UTC                     |
| `RATE_AI_GUEST_PER_MIN`         | Opsional, default 3; jendela tetap per menit UTC                      |
| `RATE_AI_GUEST_PER_DAY`          | Opsional, default 10; jendela tetap per hari UTC                      |
| `RATE_AI_MAX_INFLIGHT`          | Opsional, default 2 per instans                                        |
| `RATE_PROJECT_WRITE_PER_MIN`    | Opsional, default 30 per akun, dihitung atomik di Supabase              |
| `ALLOWED_ORIGINS`               | Daftar origin frontend yang diizinkan, pisahkan koma; tanpa wildcard   |
| `MOCK_AI`                       | `false` untuk provider LLM production                                  |
| `LLM_PROVIDER`                  | `openai-compatible` (default), `openai`, atau `anthropic`              |
| `LLM_API_KEY`                   | **Rahasia server** provider LLM                                        |
| `LLM_MODEL`                     | Nama model provider                                                    |
| `LLM_BASE_URL`                  | URL API OpenAI-compatible; default API OpenAI                          |
| `OPENAI_API_KEY`                | **Rahasia server** jika `LLM_PROVIDER=openai`                          |
| `OPENAI_MODEL`                  | Opsional untuk provider OpenAI; default `gpt-4o-mini`                  |
| `ANTHROPIC_API_KEY`             | **Rahasia server** jika `LLM_PROVIDER=anthropic`                       |
| `ANTHROPIC_MODEL`               | Opsional untuk provider Anthropic; default `claude-3-5-haiku-latest`   |
| `LLM_TIMEOUT_MS`                | Batas waktu provider dalam ms, default 30000                           |
| `LLM_JSON_MODE`                 | Mode JSON provider, default `auto`                                     |
`NODE_ENV=production` biasanya ditetapkan otomatis oleh framework/platform;
cek dokumentasi platform. Jangan mengatur `MOCK_AI=true` untuk production
tanpa keputusan eksplisit.

## Durasi dan origin

Route generate dan expand menetapkan `maxDuration = 60` detik. Batas fungsi
serverless pada paket gratis dapat lebih pendek daripada latensi LLM, sehingga
timeout hosting dapat terjadi sebelum `LLM_TIMEOUT_MS`; sesuaikan timeout,
provider, dan paket setelah memeriksa dokumentasi platform.

Set `ALLOWED_ORIGINS` ke origin frontend production yang tepat, misalnya origin
HTTPS tanpa path. Jangan gunakan wildcard. Setelah URL production diketahui,
sesuaikan **Site URL** dan **Redirect URLs** pada pengaturan Auth Supabase.
Pertahankan URL development hanya pada proyek development.

## Database dan verifikasi pascadeploy

1. Backup database dan pastikan migrasi sebelumnya sudah diterapkan.
2. Terapkan migrasi secara berurutan sampai `supabase/migrations/0005_atomic_rate_limits.sql`
   pada proyek production melalui proses migrasi yang ditinjau. Migrasi 0005
   membuat counter rate limit dan RPC atomik yang hanya dapat dipanggil service
   role. Jangan menganggap migration berhasil hanya karena aplikasi berhasil
   dibuild.
3. Jalankan `supabase/tests/verify.sql` dengan UUID pengguna uji dan tinjau
   seluruh hasilnya. Verifikasi manual harus dilakukan dengan akun berizin
   sebelum melepas fitur ke pengguna.
4. Deploy aplikasi, lalu GET `/api/health` pada domain backend. Respons yang
   diharapkan: `{ "ok": true, "data": { "status": "ok" } }`; endpoint tidak
   mengungkap konfigurasi atau rahasia.
5. Jalankan alur smoke test terkontrol pada environment staging dengan dua
   akun uji dan mode mock; uji provider LLM nyata terpisah setelah kuota dan
   biaya disetujui.

Periksa dokumentasi hosting untuk batas durasi fungsi, konfigurasi environment,
dan proses migrasi yang didukung; nama menu platform tidak diasumsikan di sini.
