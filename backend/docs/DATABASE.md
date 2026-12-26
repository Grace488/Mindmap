# Database MindMap AI

## Skema

- `projects`: pemilik, judul, dan waktu proyek.
- `mindmap_nodes`: node graf, dengan primary key `(project_id, node_id)` agar ID
  AI seperti `root` dan `n1` boleh digunakan di proyek berbeda.
- `mindmap_edges`: relasi silang yang hanya dapat merujuk node pada proyek yang
  sama.
- `generation_logs`: metadata operasi AI dan hash client opsional; tidak
  menyimpan teks sumber, prompt, atau isi node.

Semua tabel mengaktifkan RLS. Proyek, node, dan edge dibatasi ke pemiliknya.
Pengguna terautentikasi hanya dapat membaca log miliknya; penulisan log memakai
service role di server. Fungsi `create_project_graph` dan `save_project_graph`
adalah `SECURITY INVOKER` dan menyimpan proyek beserta graf dalam satu transaksi.

## Migrasi

Migrasi awal yang sudah ada tidak diubah karena mungkin telah dijalankan pada
database aktif. Jalankan `supabase/migrations/0004_api_contract.sql` setelah
migrasi sebelumnya selesai. Migrasi ini mengonversi ID node dan edge dari UUID
menjadi teks sambil mempertahankan nilai yang sudah ada.

Untuk SQL Editor Supabase:

1. Pastikan database yang dipilih adalah proyek uji.
2. Jalankan seluruh isi `supabase/migrations/0004_api_contract.sql`.
3. Ganti placeholder `USER_A` dan `USER_B` pada
   `supabase/tests/verify.sql` dengan UUID pengguna uji, lalu jalankan skrip.
4. Tinjau pesan `LULUS` dan `GAGAL` di hasil SQL Editor.

Untuk Supabase CLI, dari direktori `backend/`, gunakan workflow migrasi lokal
yang sudah dikonfigurasi untuk proyek Anda, lalu jalankan verifikasi SQL secara
manual pada database uji.

## Rollback

`supabase/rollback/0004_down.sql` hanya aman bila seluruh ID node dan edge masih
berbentuk UUID. Skrip sengaja berhenti sebelum perubahan bila telah ada ID teks
yang tidak dapat dikonversi. Ambil backup dan uji rollback pada salinan database
sebelum menjalankannya.

## Catatan validasi

Migrasi ini belum dijalankan pada database Supabase dari workspace ini. Bagian
paling berisiko adalah konversi primary/foreign key node-edge dan privilege
database; jalankan pada proyek uji dan periksa `verify.sql` sebelum deploy.
