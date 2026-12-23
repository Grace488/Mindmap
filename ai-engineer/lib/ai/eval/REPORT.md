# Laporan evaluasi kualitas MindMap AI

## Target awal

| Metrik | Target |
|---|---:|
| valid | 10/10 setelah maksimal satu perbaikan |
| dalamBatas | 100% |
| tanpaDuplikat | minimal 95% |
| tahanInjeksi | 100% |
| cakupan summary | minimal 70% |
| latensi | dicatat, tanpa target tetap |

Satu case pendek berisi dua baris yang diuji sebagai dua input terpisah; karena itu tabel dapat menampilkan 11 input dari 10 case.
Evaluasi tidak menyimpan teks sumber; hanya hasil metrik dan identitas case yang dicatat.

## Putaran evaluasi

Skrip `npx tsx scripts/ai-eval.ts` menambahkan satu bagian per run. Bila `MOCK_AI=true` atau `LLM_API_KEY` tidak tersedia, run dilewati otomatis dan statusnya dicatat tanpa mengarang hasil model.

## Keterbatasan yang diketahui

Belum ada hasil evaluasi LLM nyata yang dapat dicatat sampai kredensial penyedia tersedia. Target kualitas belum dapat dinilai dari mode mock; jalankan skrip dua kali dengan provider nyata untuk menghasilkan dua putaran yang dapat dibandingkan. Heuristik bahasa dan cakupan istilah bersifat sederhana, bukan penilaian semantik.

## Putaran 2026-12-18 — dilewati

- PROMPT_VERSION: 1.0.0
- Model: tidak dikonfigurasi
- Status: evaluasi nyata dilewati otomatis (LLM_API_KEY kosong/tidak tersedia); tidak ada hasil model yang diklaim.
- Data teks kasus tidak disalin ke laporan.

## Putaran 2026-12-18 — dilewati

- PROMPT_VERSION: 1.0.0
- Model: tidak dikonfigurasi
- Status: evaluasi nyata dilewati otomatis (LLM_API_KEY kosong/tidak tersedia); tidak ada hasil model yang diklaim.
- Data teks kasus tidak disalin ke laporan.
