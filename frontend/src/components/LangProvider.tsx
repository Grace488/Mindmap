'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type AppLang = 'id' | 'en';

export const EN_DICT: Record<string, string> = {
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
  'Proyek menunggu di dashboard.': 'Your projects wait on the dashboard.',
  'Ekspor PNG': 'Export PNG',
  'Bagikan sebagai gambar.': 'Share as an image.',
  'Teks diproses layanan AI eksternal': 'Text is processed by an external AI service',
  'Kebijakan privasi': 'Privacy policy',
  'Kebijakan Privasi': 'Privacy Policy',
  Kontak: 'Contact',
  'Kontak Tim MindMap AI': 'Contact MindMap AI Team',
  'Mindi, maskot MindMap AI': 'Mindi, the MindMap AI mascot',
  'MindMap AI, ke beranda': 'MindMap AI, go to home',
  'Ke beranda': 'Go to home',
  'Mind Map Baru': 'New Mind Map',
  'Mind map': 'My mind',
  saya: 'maps',
  'Mode tamu: proyek tersimpan sementara di browser. Masuk untuk menyimpan permanen.':
    'Guest mode: projects are saved temporarily in your browser. Sign in to save permanently.',
  'Tutup info mode tamu': 'Close guest mode info',
  'Cari judul': 'Search by title',
  Urutkan: 'Sort',
  Terbaru: 'Newest',
  'Nama A-Z': 'Name A-Z',
  'Belum ada mind map': 'No mind maps yet',
  'Mulai dari teks apa pun, AI yang menatanya.': 'Start from any text, AI will organize it.',
  'Tidak ada hasil': 'No results',
  'Coba kata kunci lain.': 'Try another keyword.',
  'Buat yang pertama': 'Create your first',
  'Coba contoh': 'Try an example',
  'Coba contoh di editor': 'Try sample in editor',
  'Contoh dimuat ke editor': 'Example loaded into editor',
  'Memuat daftar proyek...': 'Loading projects...',
  'Tidak dapat memuat daftar proyek': 'Unable to load projects',
  Judul: 'Title',
  Batal: 'Cancel',
  Simpan: 'Save',
  'Ganti nama': 'Rename',
  'Hapus Proyek {name}?': 'Delete Project {name}?',
  'Tidak dapat dibatalkan.': 'This cannot be undone.',
  Hapus: 'Delete',
  'Proyek dihapus': 'Project deleted',
  Buka: 'Open',
  'Buka {name}': 'Open {name}',
  'Menu {name}': 'Menu {name}',
  'Diubah {ago}': 'Edited {ago}',
  'Diubah {ago} • {n} node': 'Edited {ago} • {n} nodes',
  'Baru saja': 'Just now',
  Kemarin: 'Yesterday',
  'Berhasil masuk': 'Signed in successfully',
  'Buat Akun Baru': 'Create New Account',
  Daftar: 'Sign up',
  'Daftar Sekarang': 'Sign Up Now',
  'Kata sandi': 'Password',
  'Minimal 6 karakter': 'At least 6 characters',
  'Tutup modal masuk': 'Close sign-in modal',
  'Lanjut tanpa daftar (Mode Guest)': 'Continue without account (Guest Mode)',
  'Mode guest menyimpan proyek sementara di sesi browser Anda saat ini.':
    'Guest mode saves projects temporarily in your current browser session.',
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
  'Pintasan keyboard': 'Keyboard shortcuts',
  'Bantuan pintasan keyboard': 'Keyboard shortcut help',
  'Selesai edit': 'Finish editing',
  'Tambah anak': 'Add child',
  'Hapus node': 'Delete node',
  'Batal mode hubungkan': 'Cancel link mode',
  'Judul proyek': 'Project title',
  'Klik untuk ganti judul': 'Click to rename',
  'Belum tersimpan': 'Unsaved',
  'Menyimpan...': 'Saving...',
  'Gagal menyimpan': 'Failed to save',
  'Koneksi terputus. Perubahan tidak akan hilang':
    "Connection lost. Your changes won't be lost",
  'Pilih node tujuan relasi': 'Pick the target node for the relation',
  'Hasil AI perlu ditinjau': 'AI results need review',
  'Klik dua kali untuk mengubah, tarik untuk memindah': 'Double-click to edit, drag to move',
  'Kanvas masih kosong': 'The canvas is empty',
  'Tambah node pertama': 'Add the first node',
  'Detail Node': 'Node Details',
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
  'fokus ke contoh praktis': 'focus on practical examples',
  'Ke “{name}”': 'To “{name}”',
  'Subtopik untuk “{name}”': 'Subtopics for “{name}”',
  'Tutup panel': 'Close panel',
  'Tutup saran': 'Close suggestions',
  'Tutup banner': 'Close banner',
  'Tutup petunjuk': 'Close hint',
  'Ubah label': 'Edit label',
  'Tambah node': 'Add node',
  'Hubungkan node': 'Link nodes',
  'Rapikan otomatis': 'Auto layout',
  'Jumlah node / batas maksimum': 'Node count / maximum',
  node: 'nodes',
  'Buka cabang ({n} tersembunyi)': 'Expand branch ({n} hidden)',
  'Ciutkan cabang': 'Collapse branch',
  'Buka cabang': 'Expand branch',
  'Buka cabang {name}': 'Expand branch {name}',
  'Ciutkan cabang {name}': 'Collapse branch {name}',
  '(akar)': '(root)',
  'Batas percobaan tercapai untuk node ini. Pilih saran yang ada atau Cancel.':
    'Attempt limit reached for this node. Choose an existing suggestion or Cancel.',
  'Sisa percobaan: {a} dari {b}': 'Attempts left: {a} of {b}',
  'Hapus node?': 'Delete node?',
  'Hapus semua': 'Delete all',
  'Node {name} punya {n} subnode. Hapus node dan semua turunannya?':
    'Node {name} has {n} sub-nodes. Delete the node and all its descendants?',
  'Keluar tanpa menyimpan?': 'Leave without saving?',
  'Ada perubahan yang belum tersimpan.': 'You have unsaved changes.',
  Keluar: 'Leave',
  'Simpan & keluar': 'Save & leave',
  'Simpan proyek ini?': 'Save this project?',
  'Masuk dengan satu langkah agar proyek tersimpan permanen di akunmu, atau simpan sementara di browser sebagai tamu.':
    'Sign in with one step to keep your project permanently in your account, or save it temporarily in your browser as a guest.',
  'Simpan sementara': 'Save temporarily',
  'Masuk & simpan': 'Sign in & save',
  'Sesi berakhir': 'Session expired',
  'Sesi berakhir. Masuk lagi untuk menyimpan. Perubahan di layar tetap aman.':
    'Your session expired. Sign in again to save. Your changes on screen are safe.',
  Nanti: 'Later',
  'Pulihkan perubahan terakhir?': 'Restore last changes?',
  'Ditemukan perubahan lokal yang belum sempat tersimpan ke server. Ingin memulihkannya?':
    'Local changes that have not been saved to the server were found. Restore them?',
  Abaikan: 'Ignore',
  Pulihkan: 'Restore',
  'Perubahan lokal dipulihkan': 'Local changes restored',
  'Membuka editor mind map...': 'Opening mind map editor...',
  'Proyek tidak ditemukan': 'Project not found',
  'Proyek tidak ditemukan atau Anda tidak punya akses.':
    "The project was not found or you don't have access.",
  'Kembali ke Dashboard': 'Back to Dashboard',
  'Node akar tidak bisa dihapus': "The root node can't be deleted",
  'Gagal menyimpan. Perubahan Anda masih ada di layar':
    'Failed to save. Your changes are still on screen',
  'Gagal ekspor. Gambar gagal dibuat': "Export failed. The image couldn't be created",
  'Gambar terunduh': 'Image downloaded',
  'Pilih node lain sebagai tujuan relasi': 'Pick a different node as the relation target',
  'Node ini sudah terhubung sebagai induk-anak':
    'These nodes are already connected as parent and child',
  'Relasi ini sudah ada': 'This relation already exists',
  'Relasi ditambahkan': 'Relation added',
  'Terhubung kembali': 'Back online',
  'Subtopik ditambahkan': 'Subtopics added',
  'Maksimum 4 tingkat. Node ini tidak bisa punya anak lagi.':
    "Maximum 4 levels. This node can't have more children.",
  'Maksimum 50 node tercapai. Hapus sebagian node untuk menambah.':
    'Maximum of 50 nodes reached. Delete some nodes to add more.',
  'Hanya {n} node yang muat (maksimum 50).': 'Only {n} nodes fit (maximum 50).',
  'Node baru': 'New node',
  berhubungan: 'related',
  Tujuan: 'Goals',
  Langkah: 'Steps',
  Risiko: 'Risks',
  sub: 'sub',
};

export type Translator = (key: string, vars?: Record<string, string | number>) => string;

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

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>('en');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'id') {
        setLangState(saved);
        document.documentElement.lang = saved;
      } else {
        document.documentElement.lang = 'en';
      }
    } catch {
      // Abaikan jika storage tidak tersedia
    }
  }, []);

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Abaikan
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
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
  return (
    <div
      role="group"
      aria-label="Language / Bahasa"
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
