import strategyTree from "./strategi-belajar.json";
import coffeeTree from "./ide-usaha-kopi.json";
import launchTree from "./rencana-peluncuran.json";
import timeExpansion from "./expansions/manajemen-waktu.json";
import timeExpansionRegenerate from "./expansions/manajemen-waktu-regenerate.json";
import marketingExpansion from "./expansions/pemasaran.json";
import testingExpansion from "./expansions/uji-coba.json";
import type { MindMapTree } from "../types";

export const sampleTrees: Record<"summary" | "brainstorm" | "plan", MindMapTree> = {
  summary: strategyTree,
  brainstorm: coffeeTree,
  plan: launchTree,
};

export const sampleTexts = {
  summary:
    "Belajar akan terasa lebih terarah jika waktu, cara belajar, dan suasana diperhatikan bersama. Buat jadwal yang realistis sesuai kegiatan harian, lalu bagi tugas menjadi sesi fokus yang tidak terlalu panjang. Sisipkan waktu istirahat agar perhatian dapat kembali segar. Saat mempelajari materi, jangan hanya membaca ulang catatan. Cobalah active recall dengan mengingat kembali isi materi tanpa melihat sumber, kemudian gunakan spaced repetition untuk mengulangnya pada jarak waktu yang terencana. Latihan soal juga dapat membantu memeriksa bagian yang sudah dipahami dan yang masih perlu dipelajari. Siapkan lingkungan yang nyaman, cukup terang, dan minim gangguan. Letakkan bahan yang diperlukan di dekat tempat belajar sebelum sesi dimulai. Setelah belajar, catat kemajuan dan hal yang masih membingungkan. Luangkan waktu setiap minggu untuk meninjau apakah jadwal dan teknik yang digunakan terasa membantu. Jika ada bagian yang sulit dipertahankan, sesuaikan rencana menjadi lebih sederhana. Mulailah dari target kecil dan bangun rutinitas secara bertahap.",
  brainstorm:
    "Sebuah kedai kopi kecil dapat dimulai dari konsep yang sederhana dan mudah diuji. Pemilik dapat menyusun menu inti yang ringkas, misalnya beberapa pilihan kopi, minuman nonkopi, serta camilan ringan yang cocok disajikan bersama. Sebelum menentukan menu lebih banyak, penting untuk memahami calon pelanggan di sekitar lokasi. Pekerja mungkin mengutamakan pelayanan praktis, mahasiswa bisa mencari tempat untuk berbincang atau belajar, sementara warga sekitar mungkin menyukai suasana yang akrab. Pemasaran dapat dimulai lewat media sosial dengan membagikan menu, cerita proses, dan suasana kedai. Program loyalitas sederhana atau kolaborasi dengan komunitas lokal juga dapat dicoba jika sesuai. Dalam operasional harian, pemilik perlu memikirkan jam buka, persediaan bahan, alur pemesanan, dan pembagian tugas. Rencana usaha sebaiknya memperhatikan biaya awal dan kapasitas alat maupun tenaga. Permintaan pelanggan dapat berubah, sehingga menu dan jumlah persediaan perlu ditinjau berkala. Mulailah pada skala yang dapat dikelola, kumpulkan masukan, lalu sesuaikan konsep berdasarkan pengalaman tanpa membuat asumsi berlebihan.",
  plan:
    "Peluncuran produk akan lebih terkoordinasi jika tim menyepakati tujuan, ruang lingkup, dan jadwal sejak awal. Pada tahap persiapan, rangkum kebutuhan pengguna, tentukan hasil yang ingin dicapai, dan tetapkan penanggung jawab untuk setiap pekerjaan. Tahap pengembangan berfokus pada fitur utama yang diperlukan untuk versi awal, materi informasi produk, serta kesiapan anggota tim. Setelah produk dapat dicoba, lakukan uji coba menggunakan skenario yang mewakili alur penting. Kumpulkan masukan dengan pertanyaan yang jelas dan kelompokkan masalah berdasarkan prioritas agar perbaikan dapat dilakukan secara terarah. Menjelang peluncuran, pastikan waktu publikasi sesuai dengan kesiapan produk. Pilih kanal komunikasi yang akan digunakan dan siapkan cara untuk menerima pertanyaan maupun laporan kendala. Setelah produk diluncurkan, tinjau indikator yang telah disepakati, baca masukan pengguna, dan catat kendala yang muncul. Gunakan hasil evaluasi untuk menentukan langkah lanjutan, seperti memperbaiki alur, memperjelas informasi, atau menyusun pengembangan berikutnya. Rencana dapat disesuaikan bila kondisi tim atau kebutuhan pengguna berubah.",
} as const;

export const sampleExpansions = {
  manajemenWaktu: timeExpansion,
  manajemenWaktuRegenerate: timeExpansionRegenerate,
  pemasaran: marketingExpansion,
  ujiCoba: testingExpansion,
} as const;
