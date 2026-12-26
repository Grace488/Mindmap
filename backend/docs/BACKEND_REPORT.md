# Laporan status backend MindMap AI

## Ringkasan

Fondasi API, auth Supabase, rate limiting, route generate/expand, CRUD proyek,
hardening request, tes, smoke script, dan dokumen serah terima telah dibuat di
branch `feature/backend-foundation`. Hasil tes lokal dicatat di bawah. Migrasi
dan smoke test terhadap Supabase nyata belum dijalankan; backend belum dapat
ditandai siap production sebelum langkah manual selesai.

## Pemetaan endpoint ke implementasi dan tes

| Kontrak                     | Implementasi                                                  | Tes yang mencakup                                                                                                                            | Status / batas                                                              |
| --------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `GET /api/health`           | `app/api/health/route.ts`, `src/lib/health.ts`                | `tests/unit/stage1-setup.test.ts` (route dan helper)                                                                                         | Teruji otomatis; tidak memakai Supabase                                     |
| `POST /api/generate`        | `app/api/generate/route.ts`                                   | `tests/integration/api-routes.test.ts` (generate, validasi, error AI, release in-flight, rate limit)                                         | Teruji dengan mock; belum smoke ke provider nyata                           |
| `POST /api/expand`          | `app/api/expand/route.ts`                                     | `tests/integration/api-routes.test.ts` (pratinjau tanpa simpan), `ai-engineer/lib/ai/__tests__/expand.test.ts` (validasi kedalaman/provider) | Unit API teruji; belum smoke Supabase/LLM nyata                             |
| `GET /api/projects`         | `app/api/projects/route.ts`, `src/lib/server/projects.ts`     | `api-routes.test.ts` (filter, jumlah node, auth); `tests/unit/server-projects.test.ts` (cursor/search)                                       | Teruji dengan mock database                                                 |
| `POST /api/projects`        | `app/api/projects/route.ts`, `projects.ts`, `schemas.ts`      | `api-routes.test.ts` (CRUD), `server-projects.test.ts` (graf)                                                                                | Teruji dengan mock; RPC/migrasi nyata belum diverifikasi                    |
| `GET /api/projects/{id}`    | `app/api/projects/[id]/route.ts`, `projects.ts`, `auth.ts`    | `api-routes.test.ts` (buka/ownership/UUID), `server-auth.test.ts`                                                                            | Teruji dengan mock RLS                                                      |
| `PUT /api/projects/{id}`    | `app/api/projects/[id]/route.ts`, `projects.ts`, `schemas.ts` | `api-routes.test.ts` (simpan, baca kembali, conflict), `server-projects.test.ts` (graf)                                                      | Teruji dengan mock; transaksi atomik perlu `verify.sql` nyata               |
| `PATCH /api/projects/{id}`  | `app/api/projects/[id]/route.ts`, `projects.ts`, `schemas.ts` | `api-routes.test.ts` (rename)                                                                                                                | Teruji dengan mock; kasus judul kosong tercakup pada schema validation umum |
| `DELETE /api/projects/{id}` | `app/api/projects/[id]/route.ts`, `projects.ts`               | `api-routes.test.ts` (hapus dan lintas pemilik)                                                                                              | Teruji dengan mock                                                          |

### Kode error

| Kode                                                                                         | Pemetaan status                                                     | Bukti tes / cakupan                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VALIDATION_ERROR`, `INPUT_EMPTY`, `INPUT_TOO_LONG`, `TITLE_TOO_LONG`, `EXPAND_INVALID_NODE` | `src/lib/server/errors.ts`, `http.ts`, route generate/expand/proyek | Pemetaan status umum diuji di `server-foundation.test.ts`; input kosong/panjang diuji integrasi, graf dan ekspansi diuji unit. Judul terlalu panjang pada handler tidak punya kasus smoke khusus. |
| `UNAUTHORIZED`, `FORBIDDEN`                                                                  | `auth.ts`, `with-api.ts`                                            | `server-auth.test.ts`, `server-request-security.test.ts`, `api-routes.test.ts`                                                                                                                    |
| `NOT_FOUND`, `CONFLICT`                                                                      | `projects.ts`, handler `[id]`                                       | `api-routes.test.ts`, `server-auth.test.ts`                                                                                                                                                       |
| `PAYLOAD_TOO_LARGE`                                                                          | `validate.ts` dan route body parser                                 | `server-foundation.test.ts`, `request.test.ts`; batas besar khusus seluruh route belum diuji end-to-end                                                                                           |
| `RATE_LIMITED`                                                                               | `rate-limit.ts`, route AI/proyek                                    | `server-rate-limit.test.ts`, `api-routes.test.ts`; header `Retry-After` diuji                                                                                                                     |
| `AI_RATE_LIMIT`, `AI_TIMEOUT`, `AI_UNAVAILABLE`, `AI_EMPTY_RESPONSE`, `AI_INVALID_OUTPUT`    | `http.ts`, route AI, adapter AI                                     | `server-foundation.test.ts` menguji mapping status; integrasi route menguji error AI non-detail; variasi provider diuji pada suite AI                                                             |
| `INTERNAL_ERROR`                                                                             | `http.ts`, route AI/proyek                                          | `server-foundation.test.ts` menguji respons aman tanpa detail mentah; kasus produksi nyata tidak disimulasikan                                                                                    |

Uji integrasi route menggunakan Supabase mock dan tidak membuktikan perilaku
PostgreSQL/RLS sebenarnya. Jalankan smoke script dan SQL verifikasi pada staging
untuk bukti end-to-end.

## Konfigurasi environment

Semua variabel yang dibaca oleh `src/lib/server/env.ts` dan konfigurasi
`ai-engineer/lib/ai` tersedia di `.env.example`.

| Nama                                             | Fungsi                                              | Wajib atau opsional                          | Publik/rahasia     |
| ------------------------------------------------ | --------------------------------------------------- | -------------------------------------------- | ------------------ |
| `NODE_ENV`                                       | Pemilihan mode aplikasi; production memerlukan salt | Dikelola platform; local opsional            | Bukan rahasia      |
| `NEXT_PUBLIC_SUPABASE_URL`                       | URL proyek Supabase                                 | Wajib                                        | Publik             |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`                  | Klien Supabase browser/server                       | Wajib                                        | Publik             |
| `SUPABASE_SERVICE_ROLE_KEY`                      | Tulis log dan update counter rate limit              | Wajib untuk backend                          | **Rahasia server** |
| `ALLOW_GUEST_AI`                                 | Mengizinkan AI tanpa login                          | Opsional, default `false`                    | Bukan rahasia      |
| `RATE_HASH_SALT`                                 | Hash identitas guest; wajib pada production         | Opsional local, wajib production             | **Rahasia server** |
| `RATE_AI_USER_PER_MIN`, `RATE_AI_USER_PER_DAY`   | Kuota AI akun (jendela tetap UTC)                  | Opsional, default 10/100                     | Bukan rahasia      |
| `RATE_AI_GUEST_PER_MIN`, `RATE_AI_GUEST_PER_DAY` | Kuota AI tamu (jendela tetap UTC)                  | Opsional, default 3/10                       | Bukan rahasia      |
| `RATE_AI_MAX_INFLIGHT`                           | Batas AI serentak per instans                       | Opsional, default 2                          | Bukan rahasia      |
| `RATE_PROJECT_WRITE_PER_MIN`                     | Batas tulis proyek per akun, atomik di Supabase    | Opsional, default 30                         | Bukan rahasia      |
| `ALLOWED_ORIGINS`                                | Allowlist origin mutation cookie                    | Opsional; kosong default                     | Publik             |
| `MOCK_AI`                                        | Mengaktifkan fixture alih-alih provider             | Opsional, default `false` di modul AI        | Bukan rahasia      |
| `LLM_PROVIDER`                                   | Adapter provider AI                                 | Opsional di mock; diperlukan untuk LLM nyata | Bukan rahasia      |
| `LLM_API_KEY`                                    | Kredensial LLM                                      | Opsional di mock; wajib saat LLM aktif       | **Rahasia server** |
| `LLM_MODEL`                                      | Nama model provider                                 | Opsional; tergantung adapter                 | Bukan rahasia      |
| `LLM_BASE_URL`                                   | URL provider kompatibel                             | Opsional; tergantung adapter                 | URL publik         |
| `LLM_TIMEOUT_MS`                                 | Timeout provider                                    | Opsional, default 30000                      | Bukan rahasia      |
| `LLM_JSON_MODE`                                  | Mode respons JSON adapter                           | Opsional, default `auto`                     | Bukan rahasia      |

Batas ukuran request/teks juga dapat diatur melalui `.env.example`. Rate limit
persisten memakai RPC Supabase `consume_api_rate_limit` dari migrasi 0005.
Batas in-flight AI tetap per instans; tidak diperlukan layanan Redis.

## Pemeriksaan yang dijalankan

| Pemeriksaan                            | Hasil                                                      | Catatan                                                                                                                             |
| -------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                               | Lulus                                                      | Memasang 415 packages; install audit 0 vulnerabilities. npm menampilkan peringatan deprecated `eslint`/`tsconfck`.                  |
| `npm run lint`                         | Lulus                                                      | ESLint selesai tanpa error atau warning setelah folder coverage hasil generate dikecualikan.                                        |
| `npm run typecheck`                    | Lulus                                                      | Termasuk `scripts/api-smoke.ts` dan contoh klien TypeScript.                                                                        |
| `npm run test:api`                     | Lulus: 73 tes                                              | 89.92% line coverage gabungan; `src/lib/server` 89.52%. Ambang global dan `src/lib/server/**` adalah 85%; tes memakai mock/fixture. |
| `npm run test:ai`                      | Lulus: 134 tes                                             | 93.73% line coverage; dijalankan terpisah pada `ai-engineer/lib/ai`.                                                                |
| `npm run build`                        | Lulus                                                      | Next.js production build berhasil pada pemeriksaan terakhir.                                                                        |
| `npx tsx scripts/api-check-secrets.ts` | Lulus                                                      | Pemindaian tracked files setelah penambahan docs/scripts.                                                                           |
| `npm audit --omit=dev`                 | Lulus                                                      | 0 vulnerabilities.                                                                                                                  |
| API smoke                              | Sebagian                                                   | Health lokal lulus HTTP 200; full smoke dilewati karena akun A/B belum disiapkan.                                                   |
| Migrasi dan `verify.sql`               | Belum dijalankan                                           | Target production dikonfirmasi, tetapi backup belum tersedia; migrasi ditahan.                                                      |
| Panggilan LLM nyata                    | Parsial                                                    | Generate langsung sukses (`mocked=false`, 5 node); full `smoke:api --real` masih menunggu akun A/B.                                 |
| Rahasia dalam `.next`                  | Lulus untuk secret yang terkonfigurasi                     | Nilai diperiksa secara internal; 0 kebocoran terdeteksi dan tidak dicetak.                                                          |
| `git status`                           | `.env.local` tidak tampil sebagai berkas tracked/untracked | Berkas lokal diabaikan oleh Git; jangan pernah menambahkan paksa                                                                    |

## Keterbatasan dan langkah manual

- In-flight AI hanya berlaku per instans; kuota AI dan pembatas tulis proyek
  persisten memakai counter atomik di Supabase PostgreSQL.
- Tidak ada autosave; frontend menentukan kapan POST/PUT dipanggil.
- Pagination memakai cursor sederhana berdasarkan `updated_at` dan ID proyek.
- Tidak tersedia pemulihan versi proyek.
- RPC graf atomik dan RLS perlu diverifikasi pada Supabase yang sesungguhnya.
- Pengguna harus menerapkan migrasi sampai 0005, menjalankan `verify.sql`, membuat dua
  akun uji, menjalankan smoke test dengan mock, menjalankan `--real` setelah
  konfigurasi provider siap, lalu deploy mengikuti [DEPLOY.md](./DEPLOY.md).
