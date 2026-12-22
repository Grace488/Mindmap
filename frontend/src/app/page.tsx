'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Cloud,
  Image as ImageIcon,
  Lock,
  Pencil,
  Zap,
} from 'lucide-react';
import { AuthModal } from '@/components/AuthModal';
import { LangSwitch, useLang, useTr } from '@/components/LangProvider';
import { Logo } from '@/components/Logo';
import { Mascot } from '@/components/Mascot';
import { Modal } from '@/components/Modal';
import { PixelCorner } from '@/components/PixelCorner';
import { StaticMindMapPreview } from '@/components/StaticMindMapPreview';
import { UI_CLASSES } from '@/config/limits';
import { getDemoScenarios } from '@/lib/mindmap-utils';
import { getCurrentUser } from '@/lib/supabase';

const MICRO = 'text-xs font-semibold uppercase tracking-[0.16em] text-[#6B675F]';

const HOW_IT_WORKS = [
  ['Tempel teks', 'Salin catatan atau tulis topik, lalu tempel ke kolom teks.'],
  ['AI menyusun', 'AI memilah ide menjadi cabang dan subcabang yang rapi.'],
  ['Edit dan simpan', 'Ubah label, pindahkan node, lalu simpan proyekmu.'],
] as const;

const BENEFITS = [
  { title: 'Cepat', desc: 'Hasil dalam hitungan detik.', Icon: Zap },
  { title: 'Bisa diedit', desc: 'Ubah apa pun di kanvas.', Icon: Pencil },
  { title: 'Tersimpan', desc: 'Proyek menunggu di dashboard.', Icon: Cloud },
  { title: 'Ekspor PNG', desc: 'Bagikan sebagai gambar.', Icon: ImageIcon },
] as const;

const VIZ_COLORS = ['#6B6CF0', '#8F91F6', '#B9BAFB', '#F7F7FF'] as const;

function Viz({ index }: { index: number }) {
  const scatter = [
    [10, 14, 8],
    [46, 52, 10],
    [74, 8, 7],
    [104, 40, 9],
    [138, 16, 8],
    [158, 56, 7],
    [182, 28, 10],
    [30, 64, 7],
  ] as const;
  const treeNodes = [
    [100, 16],
    [100, 56],
    [168, 6],
    [168, 26],
    [168, 48],
    [168, 66],
  ] as const;

  return (
    <svg viewBox="0 0 200 80" className="h-20 w-full" aria-hidden="true">
      {index === 0 &&
        scatter.map(([x, y, s], i) => (
          <rect
            key={i}
            x={x}
            y={y}
            width={s}
            height={s}
            fill={VIZ_COLORS[i % 4]}
            transform={`rotate(${i * 23 - 40} ${x + s / 2} ${y + s / 2})`}
          />
        ))}
      {index === 1 &&
        [0, 1, 2].map((g) =>
          [0, 1, 2].map((r) => (
            <rect
              key={`${g}-${r}`}
              x={20 + g * 68}
              y={8 + r * 22}
              width="12"
              height="12"
              fill={VIZ_COLORS[(g + r) % 3]}
            />
          )),
        )}
      {index === 2 && (
        <g>
          <path
            d="M22 40H60V20H100M60 40V60H100M108 20H130V10H168M130 20V30H168M108 60H130V52H168M130 60V70H168"
            fill="none"
            stroke="#8F91F6"
            strokeWidth="1.2"
          />
          <rect x="8" y="33" width="14" height="14" fill="#F5F3EE" />
          {treeNodes.map(([x, y], i) => (
            <rect key={i} x={x} y={y} width="8" height="8" fill={VIZ_COLORS[i % 3]} />
          ))}
        </g>
      )}
    </svg>
  );
}

export default function LandingPage() {
  const tr = useTr();
  const { lang } = useLang();
  const [authOpen, setAuthOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<'privacy' | 'contact' | null>(null);
  const [userLabel, setUserLabel] = useState<string | null>(null);
  const demoScenario = getDemoScenarios(lang)[0]!;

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

  const scrollToId = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="relative overflow-x-clip">
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-8">
        <Link
          href="/"
          aria-label={tr('MindMap AI, ke beranda')}
          className="flex min-h-[44px] items-center gap-2"
        >
          <Logo />
          <span className="hidden font-serif text-2xl sm:inline">MindMap AI</span>
        </Link>

        <nav className="flex items-center gap-1 rounded-full border border-[#DAD6CC] bg-white/60 px-1.5 py-1 backdrop-blur">
          <Link
            href="/dashboard"
            className="inline-flex min-h-[44px] items-center rounded-full px-4 text-sm font-medium transition hover:bg-white"
          >
            Dashboard
          </Link>
          <button
            type="button"
            onClick={() => scrollToId('cara-kerja')}
            className="hidden min-h-[44px] cursor-pointer items-center rounded-full px-4 text-sm hover:bg-white sm:inline-flex"
          >
            {tr('Cara kerja')}
          </button>
          <button
            type="button"
            onClick={() => scrollToId('manfaat')}
            className="hidden min-h-[44px] cursor-pointer items-center rounded-full px-4 text-sm hover:bg-white sm:inline-flex"
          >
            {tr('Manfaat')}
          </button>
        </nav>

        <div className="flex items-center gap-2">
          <LangSwitch />
          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className={UI_CLASSES.btnSecondary}
          >
            {userLabel ? tr('Sesi: {name}', { name: userLabel }) : tr('Masuk')}
          </button>
        </div>
      </header>

      <main>
        <section className="relative mx-auto max-w-6xl px-4 pt-10 text-center">
          <p className={MICRO}>{tr('Catatan — Ide — Rencana')}</p>
          <h1 className="mt-5 font-serif text-[clamp(2.9rem,8.6vw,7rem)] leading-[1.04] tracking-[-0.01em]">
            Turn Your Thoughts
            <br />
            Into <em className="text-[#5E60E8]">Clarity.</em>
          </h1>
          <p className="mx-auto mt-6 max-w-md text-lg text-[#6B675F]">
            {tr('Tempel catatan berantakan, dapatkan peta ide yang rapi dalam hitungan detik.')}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/create"
              className={`${UI_CLASSES.btnPrimary} !min-h-[52px] !pr-3 text-base`}
            >
              {tr('Coba Sekarang')}
              <span className="-mr-1 ml-1 inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F3EE] text-[#141414]">
                <ArrowRight size={16} aria-hidden="true" />
              </span>
            </Link>
            <button
              type="button"
              onClick={() => scrollToId('contoh')}
              className={`${UI_CLASSES.btnSecondary} !min-h-[52px]`}
            >
              {tr('Lihat contoh')}
            </button>
          </div>
        </section>

        <section className="relative mx-auto mt-6 max-w-6xl px-4 md:min-h-[560px]">
          <svg
            className="absolute inset-0 hidden h-full w-full md:block"
            viewBox="0 0 1000 560"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M235 160C340 160 330 340 420 350"
              fill="none"
              stroke="#B9B4A6"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d="M590 350C690 340 690 250 770 250"
              fill="none"
              stroke="#B9B4A6"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          <div className="relative flex justify-center">
            <Mascot className="mm-fl w-[290px] md:w-[420px]" />
          </div>

          <div
            className={`${UI_CLASSES.card} mx-auto mt-2 max-w-sm p-5 md:absolute md:left-[2%] md:top-[4%] md:mt-0 md:w-[250px] md:max-w-none md:-rotate-[5deg]`}
          >
            <p className={MICRO}>{tr('01 · Masukan')}</p>
            <p className="mt-2 text-[15px] leading-relaxed text-[#6B675F]">
              {tr(
                'rapat kamis?? fitur baru… budget belum fix, deadline minggu depan, siapa PIC-nya, risiko tim kecil',
              )}
            </p>
          </div>

          <div
            className={`${UI_CLASSES.card} mx-auto mt-3 max-w-sm p-5 md:absolute md:right-[2%] md:top-[26%] md:mt-0 md:w-[270px] md:max-w-none md:rotate-[4deg]`}
          >
            <p className={MICRO}>{tr('02 · Hasil')}</p>
            <ul className="mt-2 space-y-1.5 text-[15px]">
              {(
                [
                  ['●', 'Tujuan', '2'],
                  ['■', 'Langkah', '3'],
                  ['▲', 'Risiko', '4'],
                ] as const
              ).map(([glyph, label, count]) => (
                <li
                  key={label}
                  className="flex items-center justify-between border-b border-[#DAD6CC] pb-1.5"
                >
                  <span>
                    <span className="mr-2 text-[#5E60E8]" aria-hidden="true">
                      {glyph}
                    </span>
                    {tr(label)}
                  </span>
                  <span className="text-xs text-[#6B675F]">
                    {count} {tr('sub')}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="absolute right-[6%] top-0 hidden md:block" aria-hidden="true">
            <div className="relative h-24 w-24">
              <svg viewBox="0 0 100 100" className="mm-rot h-full w-full">
                <defs>
                  <path
                    id="cp"
                    d="M50,50 m-37,0 a37,37 0 1,1 74,0 a37,37 0 1,1 -74,0"
                  />
                </defs>
                <text fontSize="7.5" letterSpacing="1.5" fill="#141414" className="uppercase">
                  <textPath href="#cp" textLength="228">
                    {tr('Tempel • Tata • Rapikan • Simpan •')}
                  </textPath>
                </text>
              </svg>
              <svg viewBox="0 0 24 24" className="absolute inset-0 m-auto h-5 w-5">
                <path d="M12 1l2.2 8.8L23 12l-8.8 2.2L12 23l-2.2-8.8L1 12l8.8-2.2z" fill="#141414" />
              </svg>
            </div>
          </div>

          <p className="absolute bottom-[6%] right-[2%] hidden items-center gap-2 text-sm text-[#6B675F] md:flex">
            <span className="h-px w-8 bg-[#B9B4A6]" />
            {tr('Kurang kusut.')}
            <br />
            {tr('Lebih jelas.')}
          </p>
        </section>

        <section id="contoh" className="mx-auto mt-24 max-w-6xl px-4">
          <p className={MICRO}>{tr('Contoh hasil')}</p>
          <h2 className="mt-3 max-w-3xl font-serif text-4xl leading-[1.08] tracking-[-0.005em] sm:text-5xl">
            {tr('Dari catatan acak ke peta yang')} <em>{tr('bisa dibaca.')}</em>
          </h2>
          <div className="mt-8 grid gap-4 md:grid-cols-[300px_1fr]">
            <div className={`${UI_CLASSES.card} p-5`}>
              <p className={MICRO}>{tr('Teks mentah')}</p>
              <p className="mt-3 text-[13px] leading-relaxed text-[#6B675F]">
                {demoScenario.sourceText}
              </p>
            </div>
            <div className="overflow-x-auto rounded-[28px] border border-[#DAD6CC] bg-[#ECE9E1] p-6 [background-image:radial-gradient(#CFCABD_1px,transparent_1px)] [background-size:22px_22px]">
              <p className={MICRO}>{tr('Peta · Perencanaan')}</p>
              <div className="mt-4 flex justify-center">
                <StaticMindMapPreview nodes={demoScenario.nodes} scale={0.72} />
              </div>
            </div>
          </div>
        </section>

        <section
          id="cara-kerja"
          className="relative mt-28 overflow-hidden bg-[#121212] px-4 pb-64 pt-24 text-[#F5F3EE] [background-image:radial-gradient(#2c2c2c_1.2px,transparent_1.2px)] [background-size:22px_22px]"
        >
          <div className="relative z-10 mx-auto max-w-5xl">
            <p className={`${MICRO} !text-[#A9A599]`}>{tr('Cara kerja')}</p>
            <h2 className="mt-3 font-serif text-5xl leading-[1.06] tracking-[-0.01em] sm:text-6xl">
              {tr('Tiga langkah.')}
              <br />
              <em className="text-[#8F91F6]">{tr('Tanpa kusut.')}</em>
            </h2>
            <ol className="mt-12 grid gap-4 md:grid-cols-3">
              {HOW_IT_WORKS.map(([title, desc], idx) => (
                <li
                  key={title}
                  className="flex min-h-[280px] flex-col rounded-[28px] border border-white/10 bg-white/[0.04] p-6 backdrop-blur"
                >
                  <Viz index={idx} />
                  <h3 className="mt-8 font-serif text-3xl">
                    {idx + 1}) {tr(title)}
                  </h3>
                  <p className="mt-2 text-[#B7B3A8]">{tr(desc)}</p>
                </li>
              ))}
            </ol>
          </div>
          <PixelCorner className="absolute bottom-0 left-0 w-[52vw] max-w-[520px]" seed={7} />
          <PixelCorner
            dots
            flip
            className="absolute bottom-0 right-0 w-[52vw] max-w-[520px]"
            seed={11}
          />
        </section>

        <section id="manfaat" className="mx-auto mt-28 max-w-6xl px-4">
          <div className="grid items-end gap-5 md:grid-cols-[1fr_auto]">
            <div>
              <p className={MICRO}>{tr('Kenapa MindMap AI')}</p>
              <h2 className="mt-3 max-w-2xl font-serif text-4xl leading-[1.06] tracking-[-0.01em] sm:text-5xl">
                {tr('Dari pikiran yang ramai,')} <em className="text-[#5E60E8]">{tr('jadi langkah yang jelas.')}</em>
              </h2>
            </div>
            <p className="max-w-xs pb-1 text-sm leading-relaxed text-[#6B675F]">
              {tr('Bukan sekadar rangkuman. Susun ide, rapikan hubungan, lalu lanjutkan kapan saja.')}
            </p>
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {BENEFITS.map(({ title, desc, Icon }, index) => (
              <article
                key={title}
                className="group relative min-h-[230px] overflow-hidden rounded-[28px] border border-[#DAD6CC] bg-white/65 p-6 transition duration-300 hover:-translate-y-1 hover:border-[#9B9BF4] hover:bg-white hover:shadow-[0_20px_40px_-26px_rgba(43,42,39,0.55)]"
              >
                <span className="absolute right-5 top-4 font-serif text-5xl leading-none text-[#5E60E8]/10 transition group-hover:text-[#5E60E8]/20">
                  0{index + 1}
                </span>
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8E8FF] text-[#5E60E8]">
                  <Icon size={21} aria-hidden="true" />
                </span>
                <h3 className="mt-10 font-serif text-3xl leading-none">{tr(title)}</h3>
                <p className="mt-3 max-w-[19ch] text-[15px] leading-relaxed text-[#6B675F]">{tr(desc)}</p>
                <span className="absolute bottom-5 h-px w-10 bg-[#5E60E8]/40 transition-all duration-300 group-hover:w-16" />
              </article>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-4 rounded-[28px] border border-[#DAD6CC] bg-[#E9E7FF] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <p className="flex max-w-xl items-start gap-2 text-sm leading-relaxed text-[#514F84]">
              <Lock size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              {tr('Teks diproses layanan AI eksternal. Hindari memasukkan informasi pribadi yang sensitif.')}
            </p>
            <Link href="/create" className={`${UI_CLASSES.btnPrimary} shrink-0`}>
              {tr('Mulai buat mind map')}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="mt-28 border-t border-[#DAD6CC] bg-[#ECE9E1]">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <div className="flex items-center gap-2">
              <Logo />
              <span className="font-serif text-2xl">MindMap AI</span>
            </div>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#6B675F]">
              {tr('Tempat untuk mengubah catatan yang berantakan menjadi arah yang mudah diikuti.')}
            </p>
            <span className={`${MICRO} mt-6 block`}>© 2026 MindMap AI</span>
          </div>
          <span className="flex flex-wrap gap-x-2 gap-y-1 text-sm text-[#6B675F] sm:justify-end">
            <button
              type="button"
              onClick={() => setInfoModal('privacy')}
              className="min-h-[44px] cursor-pointer px-2 underline decoration-[#AAA69C] underline-offset-4 hover:text-[#141414]"
            >
              {tr('Kebijakan privasi')}
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('contact')}
              className="min-h-[44px] cursor-pointer px-2 underline decoration-[#AAA69C] underline-offset-4 hover:text-[#141414]"
            >
              {tr('Kontak')}
            </button>
          </span>
        </div>
      </footer>

      {authOpen && (
        <AuthModal onClose={() => setAuthOpen(false)} onAuthenticated={refreshUser} />
      )}

      {infoModal && (
        <Modal
          title={
            infoModal === 'privacy' ? tr('Kebijakan Privasi') : tr('Kontak Tim MindMap AI')
          }
          onClose={() => setInfoModal(null)}
        >
          {infoModal === 'privacy' ? (
            <p className="text-[#6B675F]">
              Teks yang Anda masukkan dikirim ke layanan AI eksternal untuk disusun menjadi mind
              map. Kami tidak mempublikasikan catatan atau proyek Anda, dan log sistem tidak
              menyimpan isi teks sumber Anda. Hindari memasukkan data pribadi sensitif.
            </p>
          ) : (
            <p className="text-[#6B675F]">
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
              {tr('Tutup')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
