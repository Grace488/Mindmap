# MindMap AI — Backend

Backend REST API untuk aplikasi **MindMap AI** menggunakan Next.js App Router (Route Handlers), TypeScript strict, Supabase (PostgreSQL + Auth + RLS), Zod, dan integrasi LLM terabstraksi.

## Prasyarat

- Node.js >= 20
- Akun/proyek Supabase (PostgreSQL + Auth, aktifkan Anonymous Sign-Ins bila menggunakan mode guest)
- API key LLM (`OPENAI_API_KEY` atau `ANTHROPIC_API_KEY`)

## Setup Lokal

1. Masuk ke folder backend dan pasang dependensi:
   ```bash
   cd backend
   npm install
   ```
2. Salin konfigurasi environment:
   ```bash
   cp .env.example .env.local
   ```
   Isi kredensial Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) dan key LLM di `.env.local`.
   **Jangan pernah** menambahkan prefix `NEXT_PUBLIC_` pada secret atau API key LLM.
   Frontend juga memerlukan `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, dan `NEXT_PUBLIC_API_BASE_URL=http://localhost:3001` di `frontend/.env.local`. Gunakan Supabase project yang sama pada kedua file dan aktifkan Anonymous Sign-Ins bila memakai mode guest.
3. Jalankan migrasi SQL [0001_init.sql](supabase/migrations/0001_init.sql) di SQL Editor Supabase (atau `supabase db push`).
4. Di terminal terpisah, jalankan frontend pada port `3000`:
   ```bash
   cd frontend
   npm run dev
   ```
5. Jalankan server pengembangan backend (port `3001`):
   ```bash
   npm run dev
   ```
6. Buka `http://localhost:3000/create`. Indikator koneksi di form memeriksa backend, konfigurasi Supabase, serta keberadaan API key AI. `GET http://localhost:3001/api/health` juga menampilkan status konfigurasi tanpa mengembalikan nilai secret.

## Pengujian & Pemeriksaan Kualitas

```bash
npm run typecheck      # Pemeriksaan TypeScript strict
npm run lint           # ESLint
npm run format:check   # Prettier
npm test               # Seluruh unit test & integration test (Vitest)
npm run build          # Build produksi Next.js
```

## Struktur Utama

- `app/api/**` — Route Handlers (`/api/health`, `/api/generate`, `/api/expand`, `/api/projects`, `/api/projects/[id]`)
- `middleware.ts` — Penanganan CORS sesuai `ALLOWED_ORIGINS`
- `src/config/limits.ts` — Seluruh batas aplikasi berbasis ENV (NFR-17)
- `src/lib/` — Auth sesi Supabase, error terstandar, response helpers, sanitasi, rate limiter, parser JSON body
- `src/schemas/` — Validasi Zod input & skema output LLM tunggal
- `src/services/llm/` — Abstraksi `LLMProvider` (`openai.ts`, `anthropic.ts`), prompt anti-injection, parse + 1x repair, fallback fixture demo
- `src/services/graph/` — Validasi hierarki & deteksi siklus, pemangkasan deterministik, auto-layout, flatten, reassembly pohon
- `src/services/projects.service.ts` — CRUD proyek dan simpan atomik via RPC PostgreSQL
- `supabase/migrations/0001_init.sql` — Skema tabel, indeks, constraint, trigger `updated_at`, RLS, dan RPC transaksi atomik

Lihat [API.md](./API.md) untuk spesifikasi lengkap tiap endpoint dan contoh payload.
