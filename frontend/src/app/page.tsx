'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ClipboardPaste,
  Cloud,
  Image as ImageIcon,
  Lock,
  Network,
  Pencil,
  Sparkles,
  Zap,
} from 'lucide-react';
import { AuthModal } from '@/components/AuthModal';
import { Mascot } from '@/components/Mascot';
import { Modal } from '@/components/Modal';
import { StaticMindMapPreview } from '@/components/StaticMindMapPreview';
import { UI_CLASSES } from '@/config/limits';
import { buildHierarchyEdges, DEMO_SCENARIOS } from '@/lib/mindmap-utils';
import { savePendingNewDraft } from '@/lib/storage';
import { getCurrentUser } from '@/lib/supabase';

const HOW_IT_WORKS = [
  {
    Icon: ClipboardPaste,
    title: 'Tempel teks',
    desc: 'Salin catatan kuliah, hasil rapat, atau ide mentah hingga 8.000 karakter.',
  },
  {
    Icon: Sparkles,
    title: 'AI menyusun draf',
    desc: 'Topik utama, cabang, dan subcabang tersusun otomatis dalam hitungan detik.',
  },
  {
    Icon: Pencil,
    title: 'Edit & ekspor',
    desc: 'Rapikan langsung di kanvas, perluas cabang dengan AI, simpan, atau ekspor PNG.',
  },
];

const BENEFITS = [
  { Icon: Zap, label: 'Ringkas dalam detik' },
  { Icon: Pencil, label: 'Semua node bisa diedit' },
  { Icon: Cloud, label: 'Tersimpan di dashboard' },
  { Icon: ImageIcon, label: 'Ekspor PNG siap bagikan' },
];

export default function LandingPage() {
  const router = useRouter();
  const [activeScenarioId, setActiveScenarioId] = useState<'meeting' | 'lecture' | 'idea'>(
    'meeting',
  );
  const [authOpen, setAuthOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<'privacy' | 'contact' | null>(null);
  const [userLabel, setUserLabel] = useState<string | null>(null);

  const activeScenario =
    DEMO_SCENARIOS.find((s) => s.id === activeScenarioId) ?? DEMO_SCENARIOS[0]!;

  const refreshUser = async () => {
    const user = await getCurrentUser();
    if (!user) {
      setUserLabel(null);
    } else if (user.is_anonymous) {
      setUserLabel('Guest');
    } else {
      setUserLabel(user.email ?? 'Akun');
    }
  };

  useEffect(() => {
    void refreshUser();
  }, []);

  const handleTryScenarioInEditor = () => {
    savePendingNewDraft({
      title: activeScenario.title,
      sourceText: activeScenario.sourceText,
      mapType: activeScenario.mapType,
      nodes: activeScenario.nodes,
      edges: buildHierarchyEdges(activeScenario.nodes),
      fromAi: true,
      createdAt: new Date().toISOString(),
    });
    router.push('/editor/new');
  };

  return (
    <div>
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-4 sm:px-8">
        <Link
          href="/"
          className="flex min-h-[44px] items-center gap-2 text-xl font-black text-[#1E1B4B]"
        >
          <Network size={26} className="text-[#6B4FD8]" aria-hidden="true" />
          MindMap AI
        </Link>
        <nav className="flex items-center gap-2">
          <Link
            href="/dashboard"
            className="inline-flex min-h-[44px] items-center rounded-full px-4 font-bold text-[#4C3BA8] hover:bg-[#EDE9FE]"
          >
            Dashboard
          </Link>
          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className={UI_CLASSES.btnSecondary}
          >
            {userLabel ? `Sesi: ${userLabel}` : 'Masuk'}
          </button>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-3xl px-4 pb-10 pt-4 text-center">
          <Mascot className="mx-auto w-32 sm:w-40" />
          <h1 className="mt-2 text-4xl font-black leading-[1.06] tracking-tight sm:text-6xl">
            Turn Your Thoughts Into <span className="text-[#6B4FD8]">Clarity</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-lg font-semibold text-[#5B5488]">
            Tempel catatan berantakan, dapatkan draf peta ide interaktif dalam hitungan detik—lalu
            edit sesuka Anda.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/create"
              className={`${UI_CLASSES.btnPrimary} !min-h-[54px] !px-8 text-lg`}
            >
              Coba Sekarang <Sparkles size={18} aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* Before -> After Interaktif (3 skenario nyata) */}
        <section className="mx-auto max-w-5xl px-4">
          <div className={`${UI_CLASSES.card} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E0FB] bg-[#FAFAFF] px-4 py-3 sm:px-6">
              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Pilih contoh skenario">
                {DEMO_SCENARIOS.map((scenario) => {
                  const active = scenario.id === activeScenario.id;
                  return (
                    <button
                      key={scenario.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveScenarioId(scenario.id)}
                      className={`min-h-[38px] cursor-pointer rounded-full px-4 text-sm font-extrabold transition ${
                        active
                          ? 'bg-[#6B4FD8] text-white'
                          : 'bg-white text-[#4C3BA8] hover:bg-[#EDE9FE]'
                      }`}
                    >
                      {scenario.tabLabel}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleTryScenarioInEditor}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-extrabold text-[#6B4FD8] hover:bg-[#EDE9FE]"
              >
                Edit contoh ini
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="grid md:grid-cols-12">
              <div className="border-b border-[#E4E0FB] bg-white p-5 md:col-span-4 md:border-b-0 md:border-r">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F0FF] px-3 py-1 text-xs font-extrabold text-[#4C3BA8]">
                  Teks Mentah
                </span>
                <p className="mt-3 text-sm font-semibold leading-relaxed text-[#474270]">
                  “{activeScenario.sourceText}”
                </p>
                <p className="mt-3 text-xs font-bold text-[#7C75A6]">
                  {activeScenario.sourceText.length} karakter → {activeScenario.nodes.length} node
                  terstruktur
                </p>
              </div>

              <div className="flex items-center justify-center overflow-x-auto bg-[#FAFAFF] p-5 [background-image:radial-gradient(#D9D4F7_1.2px,transparent_1.2px)] [background-size:20px_20px] md:col-span-8">
                <StaticMindMapPreview nodes={activeScenario.nodes} scale={0.58} />
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto mt-14 max-w-5xl px-4">
          <h2 className="mb-6 text-center text-3xl font-black">Cara kerja</h2>
          <ol className="grid gap-4 sm:grid-cols-3">
            {HOW_IT_WORKS.map(({ Icon, title, desc }, index) => (
              <li key={title} className={`${UI_CLASSES.card} p-5`}>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EDE9FE] text-[#6B4FD8]">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h3 className="mt-3 text-lg font-extrabold">
                  {index + 1}. {title}
                </h3>
                <p className="mt-1 text-sm font-semibold text-[#5B5488]">{desc}</p>
              </li>
            ))}
          </ol>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-2xl border border-[#E4E0FB] bg-white px-5 py-3 text-sm font-bold text-[#4C3BA8]">
            {BENEFITS.map(({ Icon, label }) => (
              <span key={label} className="inline-flex items-center gap-1.5">
                <Icon size={16} className="text-[#6B4FD8]" aria-hidden="true" />
                {label}
              </span>
            ))}
          </div>

          <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-sm font-semibold text-[#5B5488]">
            <Lock size={14} aria-hidden="true" />
            Teks diproses layanan AI eksternal
          </p>
        </section>
      </main>

      <footer className="mx-auto mt-14 flex max-w-6xl flex-wrap justify-between gap-2 border-t border-[#E4E0FB] px-4 py-6 text-sm font-bold text-[#5B5488] sm:px-8">
        <span>© 2026 MindMap AI</span>
        <span className="flex gap-2">
          <button
            type="button"
            onClick={() => setInfoModal('privacy')}
            className="min-h-[44px] cursor-pointer px-2 underline"
          >
            Kebijakan privasi
          </button>
          <button
            type="button"
            onClick={() => setInfoModal('contact')}
            className="min-h-[44px] cursor-pointer px-2 underline"
          >
            Kontak
          </button>
        </span>
      </footer>

      {authOpen && (
        <AuthModal onClose={() => setAuthOpen(false)} onAuthenticated={refreshUser} />
      )}

      {infoModal && (
        <Modal
          title={infoModal === 'privacy' ? 'Kebijakan Privasi' : 'Kontak Tim MindMap AI'}
          onClose={() => setInfoModal(null)}
        >
          {infoModal === 'privacy' ? (
            <p className="font-semibold text-[#5B5488]">
              Teks yang Anda masukkan dikirim ke layanan AI eksternal untuk disusun menjadi mind
              map. Kami tidak mempublikasikan catatan atau proyek Anda, dan log sistem tidak
              menyimpan isi teks sumber Anda. Hindari memasukkan data pribadi sensitif.
            </p>
          ) : (
            <p className="font-semibold text-[#5B5488]">
              Ada pertanyaan atau masukan mengenai MindMap AI? Hubungi tim pengembang melalui
              repositori proyek tim Anda.
            </p>
          )}
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => setInfoModal(null)}
              className={UI_CLASSES.btnPrimary}
            >
              Tutup
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
