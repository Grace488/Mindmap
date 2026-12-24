'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { AppLang, Translator } from '@/types/i18n';

const EN_DICT: Record<string, string> = {
  'Lompat ke view': 'Jump to view',
  Buat: 'Create',
  'Cara kerja': 'How it works',
  Manfaat: 'Benefits',
  Masuk: 'Sign in',
  'Sesi: {name}': 'Session: {name}',
  'Catatan — Ide — Rencana': 'Notes — Ideas — Plans',
  'Tempel catatan berantakan, dapatkan peta ide yang rapi dalam hitungan detik.':
    'Paste messy notes, get a tidy idea map in seconds.',
  'Coba Sekarang': 'Try It Now',
  'Lihat contoh': 'See an example',
  '01 · Masukan': '01 · Input',
  'rapat kamis?? fitur baru… budget belum fix, deadline minggu depan, siapa PIC-nya, risiko tim kecil':
    "thursday meeting?? new feature… budget not final, deadline next week, who's the PIC, small team risk",
  '02 · Hasil': '02 · Result',
  'Tempel • Tata • Rapikan • Simpan •': 'Paste • Sort • Tidy • Save •',
  'Kurang kusut.': 'Less mess.',
  'Lebih jelas.': 'More clarity.',
  'Contoh hasil': 'Example result',
  'Dari catatan acak ke peta yang': 'From random notes to a map that',
  'bisa dibaca.': 'you can read.',
  'Teks mentah': 'Raw text',
  'Peta · Perencanaan': 'Map · Planning',
  'Tiga langkah.': 'Three steps.',
  'Tanpa kusut.': 'No mess.',
  'Tempel teks': 'Paste text',
  'Salin catatan atau tulis topik, lalu tempel ke kolom teks.':
    'Copy your notes or write a topic, then paste it into the text box.',
  'AI menyusun': 'AI organizes',
  'AI memilah ide menjadi cabang dan subcabang yang rapi.':
    'AI sorts ideas into neat branches and sub-branches.',
  'Edit dan simpan': 'Edit and save',
  'Ubah label, pindahkan node, lalu simpan proyekmu.':
    'Edit labels, move nodes, then save your project.',
  Cepat: 'Fast',
  'Hasil dalam hitungan detik.': 'Results in seconds.',
  'Bisa diedit': 'Editable',
  'Ubah apa pun di kanvas.': 'Change anything on the canvas.',
  Tersimpan: 'Saved',
  'Temukan proyekmu di dashboard.': 'Find them in your dashboard.',
  'Ekspor PNG': 'Export PNG',
  'Bagikan sebagai gambar.': 'Share as an image.',
  'Teks diproses layanan AI eksternal': 'Text is processed by an external AI service',
  'Kebijakan privasi': 'Privacy policy',
  'Kebijakan Privasi': 'Privacy Policy',
  Kontak: 'Contact',
  'Kontak Tim MindMap AI': 'Contact MindMap AI Team',
  'Kenapa MindMap AI': 'Why MindMap AI',
  'Dari pikiran yang ramai,': 'From scattered thoughts,',
  'jadi langkah yang jelas.': 'to clear next steps.',
  'Bukan sekadar rangkuman. Susun ide, rapikan hubungan, lalu lanjutkan kapan saja.':
    'More than a summary. Organize ideas, connect them, and pick up where you left off.',
  'Teks diproses layanan AI eksternal. Hindari memasukkan informasi pribadi yang sensitif.':
    'Text is processed by an external AI service. Avoid entering sensitive personal information.',
  'Mulai buat mind map': 'Start making a mind map',
  'Tempat untuk mengubah catatan yang berantakan menjadi arah yang mudah diikuti.':
    'A place to turn scattered notes into a clear direction.',
  'Ide besar, langkah jelas.': 'Big ideas, clear next steps.',
  'Tautan informasi': 'Information links',
  'Mind map saya': 'My mind maps',
  'Judul proyek': 'Project title',
  'Klik untuk ganti judul': 'Click to rename',
  'Kanvas masih kosong': 'The canvas is empty',
  'Tambah node pertama': 'Add the first node',
  'Pintasan keyboard': 'Keyboard shortcuts',
  'Presentation / Focus mode': 'Presentation / Focus mode',
  Present: 'Present',
  'Exit Presentation': 'Exit presentation',
  'Export Markdown outline': 'Export Markdown outline',
  'Markdown outline downloaded': 'Markdown outline downloaded',
  'Export PNG': 'Export PNG',
  'Save (Ctrl+S)': 'Save (Ctrl+S)',
  'Zoom in': 'Zoom in',
  'Zoom out': 'Zoom out',
  'Fit view (F)': 'Fit view (F)',
  Undo: 'Undo',
  Redo: 'Redo',
  'Tutup banner': 'Close banner',
  'Tutup petunjuk': 'Close hint',
  'Shift + tarik': 'Shift + drag',
  'pilih banyak': 'select multiple',
  'tarik untuk pindah': 'drag to move',
  'Koneksi terputus. Perubahan tidak akan hilang':
    "Connection lost. Your changes won't be lost",
  'Pilih node tujuan relasi': 'Pick the target node for the relation',
  Batal: 'Cancel',
  'Highlighter mode': 'Highlighter mode',
  'Crayon draw mode': 'Crayon draw mode',
  Done: 'Done',
  'Click canvas to stamp': 'Click the canvas to stamp',
  'Tambah node': 'Add node',
  'Hubungkan node': 'Link nodes',
  'Hapus node': 'Delete node',
  'Hapus node (Delete)': 'Delete node (Delete)',
  'Select / Pointer mode': 'Select / pointer mode',
  'Select / Pan (V)': 'Select / pan (V)',
  'Add sticky note': 'Add sticky note',
  'Add sticker or stamp': 'Add sticker or stamp',
  'Crayon stickers & stamps': 'Crayon stickers & stamps',
  Stamp: 'Stamp',
  'Crayon drawing pen': 'Crayon drawing pen',
  'Draw (Crayon / Highlighter)': 'Draw (crayon / highlighter)',
  'Undo drawing stroke': 'Undo drawing stroke',
  'Undo stroke': 'Undo stroke',
  'Clear drawings': 'Clear drawings',
  'Clear all drawings': 'Clear all drawings',
  'Text tool': 'Text tool',
  'Text: click, then click the canvas (Esc to cancel)': 'Text: click, then click the canvas (Esc to cancel)',
  'Add section frame': 'Add section frame',
  'Add section group': 'Add section group',
  'Add washi tape': 'Add washi tape',
  'Canvas background theme': 'Canvas background theme',
  'Canvas background': 'Canvas background',
  'Jumlah node / batas maksimum': 'Node count / maximum',
  'Sesi akun tidak dapat diperiksa. Simpan proyek secara manual.':
    'Could not verify your account session. Save the project manually.',
  'Sesi akun tidak dapat diperiksa. Perubahan Anda masih aman di browser.':
    'Could not verify your account session. Your changes are still safe in the browser.',
  'Maksimum 4 tingkat. Node ini tidak bisa punya anak lagi.':
    'Maximum 4 levels. This node cannot have more children.',
  'Maksimum 50 node tercapai. Hapus sebagian node untuk menambah.':
    'Maximum of 50 nodes reached. Delete some nodes to add more.',
  'Hanya {n} node yang muat (maksimum 50).': 'Only {n} nodes fit (maximum 50).',
  'Tambahkan minimal satu node sebelum menyimpan.': 'Add at least one node before saving.',
  'Node akar tidak bisa dihapus': "The root node can't be deleted",
  'Pilih node lain sebagai tujuan relasi': 'Pick a different node as the relation target',
  'Node ini sudah terhubung sebagai induk-anak': 'These nodes are already connected as parent and child',
  'Relasi ini sudah ada': 'This relation already exists',
  'Relasi ditambahkan': 'Relation added',
  'Terhubung kembali': 'Back online',
  'Gambar terunduh': 'Image downloaded',
  'Subtopik ditambahkan': 'Subtopics added',
  'Perubahan lokal dipulihkan': 'Local changes restored',
  'Buka {name}': 'Open {name}',
  'Menu {name}': 'Menu {name}',
  'Hapus Proyek {name}?': 'Delete project {name}?',
  'Tidak dapat dibatalkan.': 'This cannot be undone.',
  'Gagal memuat daftar proyek.': 'Failed to load projects.',
  'Gagal mengganti nama proyek.': 'Failed to rename the project.',
  'Gagal menghapus proyek.': 'Failed to delete the project.',
  'Tidak dapat membuka mind map': 'Could not open the mind map',
  'Terjadi kendala saat membuka proyek. Periksa koneksi lalu coba lagi.':
    'There was a problem opening the project. Check your connection and try again.',
  'Proyek tidak ditemukan atau Anda tidak punya akses.':
    "The project was not found or you don't have access.",
  'Konfigurasi Supabase di frontend/.env.local belum diisi.':
    'Supabase is not configured in frontend/.env.local.',
  'Backend belum terhubung. Jalankan backend di port 3001.':
    'Backend is not connected. Start it on port 3001.',
  'Memeriksa koneksi backend...': 'Checking backend connection...',
  'Supabase belum dikonfigurasi di backend.': 'Supabase is not configured on the backend.',
  'Tambahkan API key {provider} di backend/.env.local untuk memakai AI.':
    'Add the {provider} API key to backend/.env.local to use AI.',
  'Backend dan konfigurasi AI sudah siap.': 'Backend and AI are configured.',
  'Email atau kata sandi salah. Periksa kembali lalu coba lagi.':
    'Incorrect email or password. Check your details and try again.',
  'Gagal mendaftar. Periksa email dan kata sandi Anda.':
    'Could not sign up. Check your email and password.',
  'Akun dibuat! Cek email bila verifikasi diaktifkan.':
    'Account created! Check your email if verification is enabled.',
  'Akun ditautkan ke sesi guest. Proyek tetap terjaga; verifikasi email bila diminta.':
    'Account linked to the guest session. Your projects are preserved; verify your email if prompted.',
  'Gagal menghubungkan akun. Proyek tetap ada di sesi guest saat ini; periksa email atau gunakan alamat lain.':
    'Could not link the account. Projects remain in this guest session; check your email or try another address.',
  'Autentikasi gagal karena koneksi bermasalah. Periksa koneksi lalu coba lagi.':
    'Authentication failed because of a connection issue. Check your connection and try again.',
  'Mode guest gagal karena koneksi bermasalah. Periksa koneksi lalu coba lagi.':
    'Guest mode failed because of a connection issue. Check your connection and try again.',
  'Masuk ke akun lain akan mengganti sesi guest. Proyek guest tetap di sesi lama dan tidak dipindahkan.':
    'Signing in to another account will replace this guest session. Guest projects remain in the old session and are not moved.',
  'Masuk ke akun lain akan mengganti akun aktif. Proyek akun saat ini tidak dipindahkan.':
    'Signing in to another account will replace the active account. Its projects are not moved.',
  'Beralih ke sesi guest akan mengganti akun aktif. Proyek akun saat ini tidak dipindahkan.':
    'Switching to a guest session will replace the active account. Its projects are not moved.',
  'Tetap di sesi ini': 'Stay in this session',
  'Lanjutkan dan ganti sesi': 'Continue and switch session',
  'Anda sudah berada di sesi guest ini.': 'You are already in this guest session.',
  'Mode guest gagal dimulai. Pastikan Anonymous Sign-Ins aktif di Supabase.':
    'Could not start guest mode. Make sure Anonymous Sign-Ins are enabled in Supabase.',
  'Masuk sebagai tamu (guest)': 'Signed in as a guest',
  'Ganti nama': 'Rename',
  'Tidak dapat memuat daftar proyek': 'Unable to load projects',
  'Memuat daftar proyek...': 'Loading projects...',
  'Dari {ago} • {n} node': 'Edited {ago} • {n} nodes',
  '{n} menit lalu': '{n} minutes ago',
  '{n} jam lalu': '{n} hours ago',
  '{n} hari lalu': '{n} days ago',
  'Warna node': 'Node color',
  Reset: 'Reset',
  Expand: 'Expand',
  Apply: 'Apply',
  Regenerate: 'Regenerate',
  Cancel: 'Cancel',
  'Detail Node': 'Node details',
  'fokus ke contoh praktis': 'focus on practical examples',
  'Batas percobaan tercapai untuk node ini. Pilih saran yang ada atau Cancel.':
    'Attempt limit reached for this node. Choose an existing suggestion or cancel.',
  'Gagal membuat saran subtopik. Silakan coba lagi.':
    'Could not generate subtopic suggestions. Please try again.',
  'Sisa percobaan: {a} dari {b}': 'Attempts left: {a} of {b}',
  'Nama A-Z': 'Name A-Z',
  'Urutkan': 'Sort',
  'Terbaru': 'Newest',
  'Sortir': 'Sort',
  'Buat yang pertama': 'Create your first',
  'Coba contoh di editor': 'Try sample in editor',
  'Buat Akun Baru': 'Create an account',
  'Selamat datang kembali': 'Welcome back',
  'Lanjutkan merapikan ide-ide besarmu.': 'Keep making sense of your big ideas.',
  'Ide jadi lebih jelas.': 'Ideas, made clearer.',
  'Kata sandi': 'Password',
  'Minimal 6 karakter': 'At least 6 characters',
  'Lanjut tanpa daftar (Mode Guest)': 'Continue without an account (guest mode)',
  'Mode guest menyimpan proyek di akun guest yang terkait sesi browser ini. Buat akun dari sesi ini agar akses proyek tetap terjaga.':
    'Guest mode saves projects under the guest account linked to this browser session. Create an account from this session to keep access to the projects.',
  'Mindi, maskot MindMap AI': 'Mindi, the MindMap AI mascot',
  'MindMap AI, ke beranda': 'MindMap AI, go to home',
  'Ke beranda': 'Go to home',
  'Mind Map Baru': 'New Mind Map',
  'Proyek tersimpan di sesi guest ini. Buat akun dari sesi ini agar aksesnya tetap terjaga; masuk ke akun lain tidak memindahkannya.':
    'Projects are saved in this guest session. Create an account from this session to keep access; signing in to another account does not move them.',
  'Tutup info mode tamu': 'Close guest mode info',
  'Cari judul': 'Search by title',
  'Belum ada mind map': 'No mind maps yet',
  'Mulai dari teks apa pun, AI yang menatanya.': 'Start from any text, AI will organize it.',
  'Tidak ada hasil': 'No results',
  'Coba kata kunci lain.': 'Try another keyword.',
  'Coba contoh': 'Try an example',
  'Contoh dimuat ke editor': 'Example loaded into editor',
  Judul: 'Title',
  Simpan: 'Save',
  Hapus: 'Delete',
  'Proyek dihapus': 'Project deleted',
  Buka: 'Open',
  'Diubah {ago}': 'Edited {ago}',
  'Diubah {ago} • {n} node': 'Edited {ago} • {n} nodes',
  'Baru saja': 'Just now',
  Kemarin: 'Yesterday',
  'Berhasil masuk': 'Signed in successfully',
  Daftar: 'Sign up',
  'Daftar Sekarang': 'Sign Up Now',
  'Tutup modal masuk': 'Close sign-in modal',
  Kembali: 'Back',
  Batalkan: 'Cancel',
  'Lihat hasil contoh': 'See sample result',
  Tutup: 'Close',
  'Coba lagi': 'Try again',
  'Kembali ke form': 'Back to form',
  'Batas percobaan tercapai. Ubah teks atau tunggu sebentar.':
    'Attempt limit reached. Edit the text or wait a moment.',
  'Judul mind map': 'Mind map title',
  'Boleh dikosongkan, otomatis diambil dari topik utama.':
    "Optional. It's taken from the main topic automatically.",
  Teks: 'Text',
  'Pakai contoh teks': 'Use sample text',
  karakter: 'characters',
  'Tempel catatan, paragraf, atau tulis topik': 'Paste notes, a paragraph, or write a topic',
  'Jumlah karakter sekarang / batas maksimum': 'Current character count / maximum limit',
  '{n} dari {max} karakter': '{n} of {max} characters',
  '— melebihi batas': '— over the limit',
  '— hampir penuh': '— almost full',
  'Isi teks terlebih dahulu': 'Enter some text first',
  'Teks melebihi batas. Ringkas atau bagi menjadi beberapa bagian.':
    'Text is over the limit. Shorten it or split it into several parts.',
  'Teks masih sangat pendek, hasilnya mungkin kecil. Tambah beberapa kalimat agar peta lebih kaya.':
    'The text is very short, so the map may be small. Add a few sentences for a richer map.',
  'Tip: tempel beberapa paragraf yang fokus pada satu topik untuk hasil terbaik.':
    'Tip: paste a few paragraphs focused on one topic for the best result.',
  'Tipe hasil': 'Result type',
  Ringkasan: 'Summary',
  'Rangkum teks jadi poin utama.': 'Condense the text into key points.',
  Brainstorming: 'Brainstorming',
  'Kembangkan ide ke segala arah.': 'Expand ideas in every direction.',
  Perencanaan: 'Planning',
  'Susun tujuan, langkah, dan risiko.': 'Lay out goals, steps, and risks.',
  'Teks Anda diproses oleh layanan AI eksternal. Hindari data pribadi sensitif.':
    'Your text is processed by an external AI service. Avoid sensitive personal data.',
  'Mode mock aktif: teks tidak dikirim ke penyedia AI eksternal.':
    'Mock mode is active: your text is not sent to an external AI provider.',
  'Mode pengembangan aktif. Hasil contoh dibuat tanpa panggilan ke AI eksternal.':
    'Development mode is active. Sample results are generated without calling an external AI provider.',
  'Membaca teks': 'Reading the text',
  'Menyusun cabang': 'Building branches',
  'Menata tampilan': 'Arranging the layout',
  'Gagal menyusun mind map. Teks Anda masih aman':
    "Couldn't build the mind map. Your text is safe",
  'Isi form tetap utuh. Coba lagi atau kembali untuk mengubahnya.':
    'Your form is intact. Try again or go back to edit it.',
  'Koneksi terputus. Teks Anda tidak akan hilang': "Connection lost. Your text won't be lost",
  'Periksa koneksi internet, lalu coba lagi.': 'Check your internet connection, then try again.',
  'Batas penggunaan tercapai. Coba lagi nanti': 'Usage limit reached. Try again later',
  'Teks Anda masih aman. Sambil menunggu, kamu bisa melihat hasil contoh.':
    'Your text is safe. While you wait, you can view a sample result.',
  'Sesi diperlukan untuk menyusun mind map': 'Sign in required to generate a mind map',
  'Masuk terlebih dahulu atau lanjutkan dengan mode guest.':
    'Sign in first or continue in guest mode.',
  'Notulen Rapat': 'Meeting Notes',
  'Catatan Kuliah': 'Lecture Notes',
  'Ide Usaha': 'Business Idea',
  'Topik Utama': 'Main Topic',
  'Bantuan pintasan keyboard': 'Keyboard shortcut help',
  'Selesai edit': 'Finish editing',
  'Tambah anak': 'Add child',
  'Batal mode hubungkan': 'Cancel link mode',
  'Belum tersimpan': 'Unsaved',
  'Menyimpan...': 'Saving...',
  'Gagal menyimpan': 'Failed to save',
  'Hasil AI perlu ditinjau': 'AI results need review',
  'Klik dua kali untuk mengubah, tarik untuk memindah': 'Double-click to edit, drag to move',
  Deskripsi: 'Description',
  'Kedalaman maksimum (tingkat 4) sudah tercapai.': 'Maximum depth (level 4) reached.',
  'Relasi tambahan': 'Extra relations',
  'Hubungkan ke node lain': 'Link to another node',
  'Node akar tidak bisa dihapus.': "The root node can't be deleted.",
  'Saran AI': 'AI Suggestions',
  'Instruksi opsional': 'Optional instruction',
  'Buat saran': 'Generate suggestions',
  'Menyusun saran...': 'Preparing suggestions...',
  'Label wajib diisi': 'Label is required',
  Opsional: 'Optional',
  'Label relasi': 'Relation label',
  'Hapus relasi': 'Delete relation',
  'Ke “{name}”': 'To “{name}”',
  'Subtopik untuk “{name}”': 'Subtopics for “{name}”',
  'Tutup panel': 'Close panel',
  'Tutup saran': 'Close suggestions',
  'Ubah label': 'Edit label',
  'Rapikan otomatis': 'Auto layout',
  node: 'nodes',
  'Buka cabang ({n} tersembunyi)': 'Expand branch ({n} hidden)',
  'Ciutkan cabang': 'Collapse branch',
  'Buka cabang': 'Expand branch',
  'Buka cabang {name}': 'Expand branch {name}',
  'Ciutkan cabang {name}': 'Collapse branch {name}',
  '(akar)': '(root)',
  'Hapus node?': 'Delete node?',
  'Hapus semua': 'Delete all',
  'Node {name} punya {n} subnode. Hapus node dan semua turunannya?':
    'Node {name} has {n} sub-nodes. Delete the node and all its descendants?',
  'Keluar tanpa menyimpan?': 'Leave without saving?',
  'Ada perubahan yang belum tersimpan.': 'You have unsaved changes.',
  Keluar: 'Leave',
  'Simpan & keluar': 'Save & leave',
  'Simpan proyek ini?': 'Save this project?',
  'Proyek guest tersimpan di sesi ini. Buat akun dari sesi ini untuk mempertahankan akses; masuk ke akun lain tidak memindahkan proyek.':
    'Guest projects are saved in this session. Create an account from this session to keep access; signing in to another account does not move them.',
  'Simpan sementara': 'Save temporarily',
  'Masuk & simpan': 'Sign in & save',
  'Sesi berakhir': 'Session expired',
  'Sesi berakhir atau gagal memulai sesi guest. Silakan masuk lagi.':
    'Your session expired or guest sign-in failed. Please sign in again.',
  'Layanan pembatasan permintaan sedang tidak tersedia. Coba lagi sebentar lagi.':
    'Request limiting is temporarily unavailable. Please try again shortly.',
  'Sesi berakhir. Masuk lagi untuk menyimpan. Perubahan di layar tetap aman.':
    'Your session expired. Sign in again to save. Your changes on screen are safe.',
  Nanti: 'Later',
  'Pulihkan perubahan terakhir?': 'Restore last changes?',
  'Ditemukan perubahan lokal yang belum sempat tersimpan ke server. Ingin memulihkannya?':
    'Local changes that have not been saved to the server were found. Restore them?',
  Abaikan: 'Ignore',
  Pulihkan: 'Restore',
  'Membuka editor mind map...': 'Opening mind map editor...',
  'Proyek tidak ditemukan': 'Project not found',
  'Kembali ke Dashboard': 'Back to Dashboard',
  'Satu ide, selangkah lebih dekat.': 'One idea, one step closer.',
  'DARI KUSUT JADI JELAS': 'FROM MESSY TO CLEAR',
  'Satu ide besar.': 'One big idea.',
  'Peta yang jelas.': 'A clearer map.',
  'Tuangkan catatanmu. Biar AI merapikan hubungan antaride, lalu kamu lanjutkan dengan caramu.':
    'Drop in your notes. Let AI connect the ideas, then take them wherever you want.',
  'Ide utama': 'Main idea',
  'PIC': 'Owner',
  'Rencana cadangan': 'Backup plan',
  'Tempel. Tata. Selesai.': 'Paste. Sort. Done.',
  'Gagal menyimpan. Perubahan Anda masih ada di layar':
    'Failed to save. Your changes are still on screen',
  'Perubahan tersimpan. Ada edit baru yang belum tersimpan.':
    'Changes saved. There are newer edits that are not saved yet.',
  'Gagal ekspor. Gambar gagal dibuat': "Export failed. The image couldn't be created",
  'Node baru': 'New node',
  berhubungan: 'related',
  Tujuan: 'Goals',
  Langkah: 'Steps',
  Risiko: 'Risks',
  sub: 'sub',
  'Bahasa / Language': 'Language / Bahasa',
  Akun: 'Account',
  'Diubah {time}': 'Updated {time}',
  'Klik kanvas untuk menempatkan judul': 'Click the canvas to place a title',
  'Urungkan (Ctrl+Z)': 'Undo (Ctrl+Z)',
  'Ulangi (Ctrl+Y)': 'Redo (Ctrl+Y)',
  'Mode presentasi / fokus': 'Presentation / focus mode',
  Presentasikan: 'Present',
  'Ekspor kerangka Markdown': 'Export Markdown outline',
  'Simpan (Ctrl+S)': 'Save (Ctrl+S)',
  'Keluar dari presentasi': 'Exit presentation',
  Perbesar: 'Zoom in',
  Perkecil: 'Zoom out',
  'Sesuaikan tampilan (F)': 'Fit view (F)',
  'Mode pilih / penunjuk': 'Select / pointer mode',
  'Mode pilih / geser (V)': 'Select / pan (V)',
  'Tambah catatan tempel': 'Add sticky note',
  'Tambah catatan tempel warna {name}': 'Add {name} sticky note',
  'Tambah stiker atau cap': 'Add sticker or stamp',
  'Stiker dan cap krayon': 'Crayon stickers and stamps',
  'Tambah stiker {name}': 'Add {name} sticker',
  'Cap:': 'Stamp:',
  'Cap {name}': 'Stamp {name}',
  'Pena gambar krayon': 'Crayon drawing pen',
  'Menggambar (krayon / stabilo)': 'Draw (crayon / highlighter)',
  'Warna pena {name}': 'Pen color {name}',
  Stabilo: 'Highlighter',
  Krayon: 'Crayon',
  'Urungkan goresan': 'Undo drawing stroke',
  'Hapus gambar': 'Clear drawings',
  'Hapus semua gambar': 'Clear all drawings',
  'Alat teks': 'Text tool',
  'Teks: klik, lalu klik kanvas (Esc untuk membatalkan)':
    'Text: click, then click the canvas (Esc to cancel)',
  'Tambah bingkai bagian': 'Add section frame',
  'Tambah kelompok bagian': 'Add section group',
  'Tambah selotip dekoratif': 'Add decorative tape',
  'Tambah selotip pola {name}': 'Add {name} washi tape',
  'Tema latar kanvas': 'Canvas background theme',
  'Latar kanvas': 'Canvas background',
  'Opsi teks': 'Text options',
  'Hapus teks': 'Delete text',
  'Edit teks': 'Edit text',
  'Klik dua kali untuk mengedit': 'Double-click to edit',
  'Perkecil teks': 'Shrink text',
  'Perbesar teks': 'Enlarge text',
  'Warna label {name}': 'Label color {name}',
  'Hapus label': 'Delete label',
  'Node {name}{root}': 'Node {name}{root}',
  'Tambah anak (Tab)': 'Add child (Tab)',
  'Label': 'Label',
  'Warna node {name}': 'Node color {name}',
  'Kembangkan node': 'Expand node',
  'Kembangkan node dengan AI': 'Expand node with AI',
  Terapkan: 'Apply',
  'Buat ulang': 'Regenerate',
  'Batas percobaan tercapai untuk node ini. Pilih saran yang ada atau batalkan.':
    'Attempt limit reached for this node. Choose an existing suggestion or cancel.',
  'Warna section {name}': 'Section color {name}',
  'Lebih sempit': 'Narrower',
  'Lebih lebar': 'Wider',
  'Lebih pendek': 'Shorter',
  'Lebih tinggi': 'Taller',
  'Hapus section': 'Delete section',
  'Stiker {name}': 'Sticker {name}',
  'Perkecil stiker': 'Shrink sticker',
  'Perbesar stiker': 'Enlarge sticker',
  'Hapus stiker': 'Delete sticker',
  'Tulis catatan...': 'Write a note...',
  'Klik dua kali untuk menulis...': 'Double-click to write...',
  'Warna catatan tempel {name}': 'Sticky note color {name}',
  'Hapus catatan tempel': 'Delete sticky note',
  'Hapus catatan': 'Delete note',
  'Putar ke kiri': 'Rotate left',
  'Putar ke kanan': 'Rotate right',
  'Hapus selotip dekoratif': 'Delete decorative tape',
  'Urungkan / ulangi': 'Undo / redo',
  'Sesuaikan tampilan': 'Fit view',
  'Terjadi kesalahan saat menghubungi server. Silakan coba lagi.':
    'An error occurred while contacting the server. Please try again.',
  'Sebagian data tidak sesuai. Periksa kembali isian Anda lalu coba lagi.':
    'Some information is invalid. Check your entries and try again.',
  'Teks terlalu panjang untuk diproses. Ringkas teks lalu coba lagi.':
    'The text is too long to process. Shorten it and try again.',
  'Layanan AI terlalu lama merespons. Coba lagi sebentar lagi.':
    'The AI service took too long to respond. Please try again shortly.',
  'Layanan AI sedang tidak tersedia. Coba lagi beberapa saat lagi.':
    'The AI service is temporarily unavailable. Please try again shortly.',
  'Hasil AI belum dapat disusun dengan benar. Coba lagi.':
    'The AI could not produce a valid result. Please try again.',
  'Data gagal dimuat atau disimpan. Coba lagi.':
    'Data could not be loaded or saved. Please try again.',
  'Terjadi gangguan pada server. Coba lagi nanti.':
    'A server problem occurred. Please try again later.',
  'Koneksi ke server terputus. Perubahan Anda tetap aman di browser.':
    'Connection to the server was lost. Your changes are safe in the browser.',
  'Bagian': 'Section',
  'Kuning mentega': 'Butter',
  Persik: 'Peach',
  'Merah muda': 'Blush',
  'Hijau mint': 'Mint',
  'Biru langit': 'Sky',
  Hitam: 'Ink',
  Bintang: 'Star',
  Kilau: 'Sparkle',
  Hati: 'Heart',
  Ide: 'Idea',
  Prioritas: 'Priority',
  Selesai: 'Done',
  Pin: 'Pin',
  Titik: 'Dots',
  Kisi: 'Grid',
  Garis: 'Lines',
  Polos: 'Plain',
  Bintik: 'Polka dot',
  'Kotak-kotak': 'Checkered',
  'Peta Pikiran Baru': 'New Mind Map',
  'mind map': 'mind map',
  Tamu: 'Guest',
  'Buat peta pikiran': 'Create a mind map',
  Dashboard: 'Dashboard',
  'Ubah pikiranmu': 'Turn your thoughts',
  menjadi: 'into',
  'lebih jelas.': 'clarity.',
  'Teks yang Anda masukkan dikirim ke layanan AI eksternal untuk disusun menjadi mind map. Kami tidak mempublikasikan catatan atau proyek Anda, dan log sistem tidak menyimpan isi teks sumber Anda. Hindari memasukkan data pribadi sensitif.':
    'Text you enter is sent to an external AI service to be organized into a mind map. We do not publish your notes or projects, and system logs do not store your source text. Avoid entering sensitive personal information.',
  'Ada pertanyaan atau masukan mengenai MindMap AI? Hubungi tim pengembang melalui repositori proyek tim Anda.':
    'Have questions or feedback about MindMap AI? Contact the development team through your team project repository.',
  'Mode stabilo': 'Highlighter mode',
  'Mode menggambar dengan krayon': 'Crayon drawing mode',
  'Klik kanvas untuk membubuhkan cap': 'Click the canvas to stamp',
};

function makeTranslator(lang: AppLang): Translator {
  return (key, vars) => {
    let out = lang === 'en' && EN_DICT[key] !== undefined ? EN_DICT[key]! : key;
    if (vars) {
      for (const name of Object.keys(vars)) {
        out = out.split(`{${name}}`).join(String(vars[name]));
      }
    }
    return out;
  };
}

interface LangContextValue {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
}

const LangContext = createContext<LangContextValue>({
  lang: 'id',
  setLang: () => {},
});

const STORAGE_KEY = 'mm-lang';

export function LangProvider({
  children,
  initialLang,
}: {
  children: React.ReactNode;
  initialLang: AppLang;
}) {
  const [lang, setLangState] = useState<AppLang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const hasCookie = document.cookie
        .split(';')
        .some((cookie) => cookie.trim().startsWith(`${STORAGE_KEY}=`));
      if (!hasCookie && (saved === 'en' || saved === 'id')) {
        setLangState(saved);
        document.documentElement.lang = saved;
        document.cookie = `${STORAGE_KEY}=${saved}; Path=/; Max-Age=31536000; SameSite=Lax`;
      } else if (saved !== lang) {
        localStorage.setItem(STORAGE_KEY, lang);
      }
    } catch {
      // The server-rendered cookie remains available if local storage is unavailable.
    }
  }, [lang]);

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
      document.cookie = `${STORAGE_KEY}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    }
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The cookie keeps the preference available on the next route load.
    }
  }, []);

  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}

export function useTr(): Translator {
  const { lang } = useLang();
  return useMemo(() => makeTranslator(lang), [lang]);
}

export function LangSwitch() {
  const { lang, setLang } = useLang();
  const tr = useTr();
  return (
    <div
      role="group"
      aria-label={tr('Bahasa / Language')}
      className="inline-flex rounded-full border border-[#D3CFC4] bg-white/70 p-0.5"
    >
      {(
        [
          ['id', 'ID', 'Bahasa Indonesia'],
          ['en', 'EN', 'English'],
        ] as const
      ).map(([code, label, ariaLabel]) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          aria-pressed={lang === code}
          aria-label={ariaLabel}
          title={ariaLabel}
          className={`min-h-[44px] min-w-[44px] cursor-pointer rounded-full px-3 text-sm font-semibold transition ${
            lang === code ? 'bg-[#141414] text-[#F5F3EE]' : 'text-[#2B2A27] hover:bg-white'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
