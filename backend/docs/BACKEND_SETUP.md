# Menyiapkan backend MindMap AI

Panduan ini menyiapkan backend lokal dari awal. Jalankan perintah dari
`backend/`. Jangan salin nilai rahasia ke chat, contoh kode, atau repositori.

## 1. Siapkan Supabase

1. Buat proyek Supabase untuk development/test.
2. Dari pengaturan API proyek, salin Project URL, anon/public key, dan
   service-role key ke `.env.local` sesuai nama pada `.env.example`.
   Service-role key hanya untuk server dan tidak boleh memakai prefix
   `NEXT_PUBLIC_`.
3. Jalankan SQL migrasi berurutan dari `supabase/migrations/0001_init.sql`
   sampai `0005_atomic_rate_limits.sql` pada proyek development. Jangan jalankan
   migrasi di production sebelum diuji dan di-backup.
4. Jalankan `supabase/tests/verify.sql` pada proyek tersebut setelah
   mengganti placeholder `USER_A` dan `USER_B` dengan UUID akun uji. Periksa
   hasil `LULUS`/`GAGAL`. Lihat [catatan migrasi](./DATABASE.md).
5. Pada pengaturan Authentication, aktifkan provider email/password. Untuk
   demo lokal saja, konfirmasi email boleh dimatikan agar akun uji dapat segera
   masuk. Jangan menonaktifkan kontrol produksi tanpa keputusan keamanan.
6. Buat dua akun uji terpisah (A dan B); keduanya diperlukan untuk menguji
   isolasi kepemilikan proyek.

## 2. Konfigurasi lokal

```powershell
Copy-Item .env.example .env.local
```

Isi `.env.local` menggunakan nilai proyek lokal. Pertahankan `MOCK_AI=true`
untuk development tanpa panggilan LLM. `LLM_API_KEY` boleh kosong pada mode
mock. Atur `ALLOW_GUEST_AI` sesuai perilaku yang ingin diuji; production juga
wajib memiliki `RATE_HASH_SALT` acak yang disimpan sebagai secret server.
Untuk LLM nyata, `LLM_PROVIDER=openai-compatible` memakai `LLM_API_KEY`,
`LLM_MODEL`, dan `LLM_BASE_URL` opsional. Provider langsung `openai` dan
`anthropic` memakai `OPENAI_API_KEY` atau `ANTHROPIC_API_KEY`.
Jangan pernah mengekspos `SUPABASE_SERVICE_ROLE_KEY` atau `LLM_API_KEY` ke
client.

## 3. Pasang, uji, dan jalankan

Gunakan versi Node/npm yang sesuai dengan proyek dan lockfile. Dari terminal
PowerShell:

```powershell
Set-Location backend
npm ci
npm run lint
npm run typecheck
npm run test:api
npm run test:ai
npm run build
npm run dev
```

Server development berjalan pada `http://localhost:3001`. Di terminal lain,
cek `http://localhost:3001/api/health`. `test:api` mengukur coverage API dan
gagal bila coverage garis pada keseluruhan cakupan route/server kurang dari
85%; laporan juga mencetak persentase khusus `src/lib/server`. Tes AI tetap
dimiliki paket `ai-engineer/lib/ai` dan dijalankan terpisah.

## 4. Jalankan smoke test

Prerequisite: server yang sedang berjalan, migrasi database telah diterapkan,
dua akun email/password valid, serta URL dan anon key Supabase. Smoke test
login sebagai A dan B, menguji seluruh endpoint proyek, lalu selalu mencoba
menghapus proyek yang dibuat. Kredensial dan token tidak dicetak. Akun harus
diizinkan login lewat password; bila email confirmation aktif, konfirmasi
akun sebelum pengujian.

Contoh PowerShell (password dimasukkan melalui prompt tersembunyi):

```powershell
$env:BASE_URL = "http://localhost:3001"
$env:NEXT_PUBLIC_SUPABASE_URL = Read-Host "Supabase Project URL"
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = Read-Host "Supabase anon/public key"
$env:TEST_EMAIL_A = Read-Host "Email akun A"
$passwordA = Read-Host "Password akun A" -AsSecureString
$env:TEST_PASSWORD_A = [System.Net.NetworkCredential]::new("", $passwordA).Password
$env:TEST_EMAIL_B = Read-Host "Email akun B"
$passwordB = Read-Host "Password akun B" -AsSecureString
$env:TEST_PASSWORD_B = [System.Net.NetworkCredential]::new("", $passwordB).Password
npm run smoke:api
```

Mode default `npm run smoke:api` mengharapkan server memakai `MOCK_AI=true` dan
memverifikasi `meta.mocked=true`. Jalankan `npm run smoke:api -- --real` hanya
bila server memakai LLM nyata; mode ini memverifikasi `meta.mocked=false` dan
membuat paling banyak tiga permintaan AI sukses dalam alur normal (tiap
permintaan dapat memakai hingga dua panggilan provider karena retry). Siapkan
kuota dan timeout provider terlebih dahulu. Untuk menguji kuota backend lokal, pakai
`npm run smoke:api -- --rate` dengan `MOCK_AI=true`; loop dibatasi 50
permintaan. Jika batas belum tercapai, turunkan `RATE_AI_USER_PER_MIN` dan
`RATE_AI_USER_PER_DAY` pada konfigurasi server lokal, lalu mulai ulang server.
Opsi `--real` dan `--rate` tidak dapat dipakai bersamaan.

Jika `ALLOW_GUEST_AI` tidak diset di environment terminal smoke, langkah guest
menerima status 200 atau 401 dan mencetak catatan konfigurasi. Pastikan nilai
server di `.env.local` dan hasilnya sesuai dengan pengaturan yang dimaksud.

## Pemecahan masalah

| Gejala                               | Pemeriksaan                                                                                                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `401 UNAUTHORIZED` terus-menerus     | Pastikan URL/anon key cocok dengan proyek, email/password benar, akun sudah dikonfirmasi bila perlu, dan token sesi belum kedaluwarsa.                      |
| `404 NOT_FOUND` untuk proyek sendiri | Pastikan project ID berasal dari akun yang sama, bukan akun B; periksa migrasi dan RLS dengan `verify.sql`.                                                 |
| RLS menolak operasi                  | Jalankan migrasi berurutan, verifikasi policy dan fungsi `SECURITY INVOKER`; jangan mengganti klien pengguna dengan service-role untuk query proyek.        |
| `AI_UNAVAILABLE`                     | Dengan mock, pastikan `MOCK_AI=true` pada proses server. Dengan LLM nyata, cek konfigurasi provider/key/model dan ketersediaan provider tanpa mencetak key. |
| `RATE_LIMITED`                       | Tunggu `Retry-After`; untuk uji lokal sesuaikan rate-limit env lalu restart server.                                                                         |
| Gagal membuka koneksi                | Pastikan `npm run dev` aktif pada port 3001 dan `BASE_URL` sama dengan alamat server.                                                                       |
| Migration verify gagal               | Hentikan pengujian akun, periksa hasil SQL Editor dan gunakan database test; lihat [DATABASE.md](./DATABASE.md).                                            |
