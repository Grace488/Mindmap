'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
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
  { title: 'Cepat', desc: 'Hasil dalam hitungan detik.' },
  { title: 'Bisa diedit', desc: 'Ubah apa pun di kanvas.' },
  { title: 'Tersimpan', desc: 'Temukan proyekmu di dashboard.' },
  { title: 'Ekspor PNG', desc: 'Bagikan sebagai gambar.' },
] as const;

const VIZ_COLORS = ['#6B6CF0', '#8F91F6', '#B9BAFB', '#F7F7FF'] as const;

function ScrollReveal({
  children,
  className = '',
  delayMs = 0,
}: {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(true);
  const [isPending, setIsPending] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    if (
      !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setIsVisible(true);
      setIsPending(false);
      return;
    }

    let observer: IntersectionObserver | null = null;
    let revealTimer: ReturnType<typeof setTimeout> | null = null;
    const reveal = () => {
      setIsVisible(true);
      revealTimer = setTimeout(() => setIsPending(false), 700);
      observer?.disconnect();
      window.removeEventListener('scroll', checkVisibility);
      window.removeEventListener('resize', checkVisibility);
    };
    const checkVisibility = () => {
      const bounds = element.getBoundingClientRect();
      if (
        bounds.bottom < 0 ||
        (bounds.top < window.innerHeight * 0.9 && bounds.bottom > 0)
      ) {
        reveal();
      }
    };

    setIsVisible(false);
    setIsPending(true);
    observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          reveal();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' },
    );

    observer.observe(element);
    window.addEventListener('scroll', checkVisibility, { passive: true });
    window.addEventListener('resize', checkVisibility);
    checkVisibility();

    return () => {
      observer?.disconnect();
      if (revealTimer) clearTimeout(revealTimer);
      window.removeEventListener('scroll', checkVisibility);
      window.removeEventListener('resize', checkVisibility);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`scroll-reveal${isPending ? ' is-pending' : ''}${isVisible ? ' is-visible' : ''} ${className}`}
      style={{ transitionDelay: `${delayMs}ms` }}
    >
      {children}
    </div>
  );
}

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

function BenefitArtwork({ index }: { index: number }) {
  const pencilStroke = {
    fill: 'none',
    stroke: '#5E60E8',
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  return (
    <svg
      viewBox="0 0 280 180"
      className="h-full w-full overflow-visible"
      aria-hidden="true"
    >
      {index === 0 && (
        <g>
          <path d="M30 115c16-15 29-19 42-16M25 137c15-7 28-8 43-4" {...pencilStroke} strokeWidth="3" />
          <path d="M53 62c18-25 52-33 79-19" {...pencilStroke} strokeWidth="2" strokeDasharray="2 7" />
          <circle cx="145" cy="91" r="51" fill="#FFF9E9" stroke="#141414" strokeWidth="3" strokeDasharray="145 5 80 4" transform="rotate(-18 145 91)" />
          <path d="M145 58v35l24 13" {...pencilStroke} strokeWidth="5" />
          <circle cx="145" cy="91" r="5" fill="#5E60E8" />
          <path d="m202 41 5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1z" fill="#F2B84B" stroke="#141414" strokeWidth="2" strokeLinejoin="round" />
          <path d="m76 48 5 8M65 61l-8 3M207 126l10 4" {...pencilStroke} strokeWidth="2" />
          <text x="144" y="164" textAnchor="middle" fill="#5E60E8" fontFamily="Georgia, serif" fontSize="18" fontStyle="italic">tick, done!</text>
        </g>
      )}
      {index === 1 && (
        <g>
          <path d="M75 91c26 0 27-43 55-43M75 91c29 0 28 40 56 40M153 48h38M153 131h38" {...pencilStroke} strokeWidth="3" />
          <path d="M55 71c-7 8-7 29 1 38l34-1c8-8 6-29-2-36z" fill="#E6E5FF" stroke="#141414" strokeWidth="2.5" />
          <path d="M132 31c-6 9-6 27 1 35l36-1c7-8 6-27-1-34z" fill="#F9D7CF" stroke="#141414" strokeWidth="2.5" transform="rotate(-4 150 48)" />
          <path d="M132 113c-6 8-5 27 2 35l36-1c7-8 6-26-1-34z" fill="#DDF0DE" stroke="#141414" strokeWidth="2.5" transform="rotate(3 150 130)" />
          <rect x="187" y="38" width="48" height="22" rx="11" fill="#FFF9E9" stroke="#141414" strokeWidth="2" transform="rotate(-5 211 49)" />
          <rect x="187" y="120" width="54" height="22" rx="11" fill="#FFF9E9" stroke="#141414" strokeWidth="2" transform="rotate(4 214 131)" />
          <path d="m205 84 20-20 9 9-20 20-12 4z" fill="#F2B84B" stroke="#141414" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="m205 84 9 9" {...pencilStroke} strokeWidth="2" />
          <path d="m201 98 4-2 3 3-2 4-6-1z" fill="#141414" />
        </g>
      )}
      {index === 2 && (
        <g>
          <path d="m100 28 73 4 12 16-5 98-78-3-7-13z" fill="#D8D6FF" stroke="#141414" strokeWidth="2.5" transform="rotate(5 138 87)" />
          <path d="m86 37 76-5 13 15-3 100-81 2-9-13z" fill="#FFFCF1" stroke="#141414" strokeWidth="2.5" transform="rotate(-4 125 86)" />
          <path d="m111 57 29-2M110 69l48-2M109 82l36-1" {...pencilStroke} strokeWidth="2" />
          <path d="m151 117 12 11 22-28" fill="none" stroke="#4E9A68" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" transform="rotate(-4 168 117)" />
          <path d="M55 123c15-11 24-10 34-1M194 55l8-10 9 5M207 65l11-2" {...pencilStroke} strokeWidth="2.5" />
          <path d="M49 66c4-7 15-9 22-4 9 7 3 18-3 21-8 4-24-6-19-17z" fill="#EFA8A1" stroke="#141414" strokeWidth="2" transform="rotate(-12 60 72)" />
        </g>
      )}
      {index === 3 && (
        <g>
          <path d="m42 45 100-12 15 18-7 89-99 8-13-18z" fill="#FFF9E9" stroke="#141414" strokeWidth="2.5" transform="rotate(-4 97 91)" />
          <path d="m58 55 73-7 5 64-73 7z" fill="#DDF0DE" stroke="#141414" strokeWidth="2" transform="rotate(-4 98 87)" />
          <circle cx="113" cy="68" r="8" fill="#F2B84B" stroke="#141414" strokeWidth="1.5" />
          <path d="m65 106 21-24 13 12 11-16 20 24z" fill="#A4A4E8" stroke="#141414" strokeWidth="2" strokeLinejoin="round" />
          <path d="m159 59 34 1m-28 11 27 1" {...pencilStroke} strokeWidth="2" />
          <path d="m184 103 13 13 25-32" fill="none" stroke="#5E60E8" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" transform="rotate(7 200 101)" />
          <path d="m214 47 5 11 12 2-9 7 2 12-10-6-10 6 3-12-9-7 12-2z" fill="#F2B84B" stroke="#141414" strokeWidth="2" strokeLinejoin="round" />
          <text x="192" y="143" textAnchor="middle" fill="#5E60E8" fontFamily="ui-monospace, monospace" fontSize="14" fontWeight="700">.PNG</text>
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
      setUserLabel('Tamu');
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
            {tr('Dashboard')}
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
            {userLabel
              ? tr('Sesi: {name}', {
                  name: userLabel === 'Tamu' || userLabel === 'Akun' ? tr(userLabel) : userLabel,
                })
              : tr('Masuk')}
          </button>
        </div>
      </header>

      <main>
        <section className="relative mx-auto max-w-6xl px-4 pt-10 text-center">
          <p className={MICRO}>{tr('Catatan — Ide — Rencana')}</p>
          <h1 className="mt-5 font-serif text-[clamp(2.9rem,8.6vw,7rem)] leading-[1.04] tracking-[-0.01em]">
            {tr('Ubah pikiranmu')}
            <br />
            {tr('menjadi')}{' '}
            <em className="mm-marker-underline text-[#5E60E8]">{tr('lebih jelas.')}</em>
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
                  className="mm-step-card flex min-h-[280px] flex-col rounded-[28px] border border-white/10 bg-white/[0.04] p-6 backdrop-blur"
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
          <ScrollReveal>
            <div className="grid items-end gap-5 md:grid-cols-[1fr_auto]">
              <div>
                <p className={MICRO}>{tr('Kenapa MindMap AI')}</p>
                <h2 className="mt-3 max-w-2xl font-serif text-4xl leading-[1.06] tracking-[-0.01em] sm:text-5xl">
                  {tr('Dari pikiran yang ramai,')}{' '}
                  <em className="text-[#5E60E8]">{tr('jadi langkah yang jelas.')}</em>
                </h2>
              </div>
              <p className="max-w-xs pb-1 text-sm leading-relaxed text-[#6B675F]">
                {tr('Bukan sekadar rangkuman. Susun ide, rapikan hubungan, lalu lanjutkan kapan saja.')}
              </p>
            </div>
          </ScrollReveal>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-12 lg:grid-rows-[230px_230px]">
            {BENEFITS.map(({ title, desc }, index) => (
              <ScrollReveal
                key={title}
                delayMs={index * 90}
                className={`h-full ${
                  [
                    'lg:col-span-5 lg:row-span-2',
                    'lg:col-span-4',
                    'lg:col-span-3',
                    'lg:col-span-7',
                  ][index]
                }`}
              >
                <article
                  className={`group relative flex h-full min-h-[230px] flex-col overflow-hidden rounded-[30px] border border-[#DAD6CC] p-6 transition duration-300 hover:-translate-y-1 hover:border-[#9B9BF4] hover:shadow-[0_20px_40px_-26px_rgba(43,42,39,0.35)] ${
                    ['bg-[#F9E8D8]', 'bg-[#E5E4FF]', 'bg-[#DDEBDD]', 'bg-[#F5E0EA]'][index]
                  } ${index === 0 ? 'min-h-[320px] flex-col p-6 sm:min-h-[410px] lg:min-h-0' : ''} ${
                    index === 3 ? 'sm:flex-row sm:items-center sm:gap-4' : ''
                  }`}
                >
                  <div
                    className={`relative ${
                      index === 0
                        ? 'min-h-[130px] flex-1'
                        : index === 3
                          ? 'h-36 shrink-0 sm:h-full sm:w-[42%]'
                          : 'h-[104px] w-full shrink-0'
                    }`}
                  >
                    <span className="absolute right-1 top-0 z-10 -rotate-6 font-mono text-xs text-[#6B675F]/70">
                      0{index + 1}
                    </span>
                    <div
                      className={`absolute inset-0 transition-transform duration-500 group-hover:rotate-2 group-hover:scale-105 ${
                        index === 0 ? 'scale-[1.08]' : ''
                      }`}
                    >
                      <BenefitArtwork index={index} />
                    </div>
                  </div>
                  <div className={`relative z-10 ${index === 0 ? 'pt-3' : 'pt-1'} ${index === 3 ? 'sm:flex-1 sm:pl-2' : ''}`}>
                    <h3
                      className={`font-hand relative z-10 font-semibold leading-[0.88] ${
                        index === 0 ? 'text-[clamp(3.8rem,6vw,5.5rem)]' : 'text-[2.6rem]'
                      }`}
                    >
                      {tr(title)}
                    </h3>
                    <p className={`mt-2 max-w-[32ch] text-[15px] leading-relaxed text-[#514F49] ${index === 0 ? 'text-base' : ''}`}>
                      {tr(desc)}
                    </p>
                    {index === 0 && (
                      <span className="font-hand mt-3 inline-block -rotate-3 border-b-2 border-[#5E60E8]/50 pb-1 text-[25px] font-semibold leading-none text-[#5E60E8]">
                        {tr('Satu ide, selangkah lebih dekat.')}
                      </span>
                    )}
                  </div>
                  {index === 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-8 -right-7 h-28 w-28 rounded-full border-[10px] border-dashed border-[#F2B84B]/65"
                    />
                  )}
                </article>
              </ScrollReveal>
            ))}
          </div>

          <ScrollReveal className="mt-12 flex justify-center sm:mt-14" delayMs={120}>
            <Link href="/create" className={`${UI_CLASSES.btnPrimary} shrink-0`}>
              {tr('Mulai buat mind map')}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </ScrollReveal>
        </section>
      </main>

      <footer className="mt-48 border-y border-[#DAD6CC] bg-[#E5E4FF]">
        <div className="mx-auto max-w-6xl">
          <div className="relative grid min-h-[260px] items-center gap-6 px-4 py-8 sm:px-6 sm:py-10 md:grid-cols-[1fr_0.85fr]">
            <div className="relative z-10">
              <div className="flex items-center gap-2">
                <Logo />
                <span className="font-serif text-xl">MindMap AI</span>
              </div>
              <h2 className="font-hand mt-6 max-w-lg text-[clamp(2.7rem,6vw,4.6rem)] font-semibold leading-[0.88] text-[#5E60E8]">
                {tr('Ide besar, langkah jelas.')}
              </h2>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#514F84]">
                {tr('Tempat untuk mengubah catatan yang berantakan menjadi arah yang mudah diikuti.')}
              </p>
            </div>

            <svg
              aria-hidden="true"
              viewBox="0 0 420 250"
              className="pointer-events-none mx-auto w-full max-w-[390px] md:col-start-2 md:row-start-1"
              fill="none"
            >
              <path
                d="M40 126C90 126 86 122 131 122C177 122 162 56 226 56H287M131 122C180 122 180 190 229 190H287M287 56C330 56 317 98 360 98M287 190C332 190 325 150 360 150"
                stroke="#6668E8"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray="1 1"
              />
              <path d="M41 121c28-2 53 4 89 0" stroke="#8F91F6" strokeWidth="2" strokeLinecap="round" />
              <g stroke="#2B2A27" strokeWidth="3" strokeLinejoin="round">
                <path d="m17 102 39-2 3 48-40 1z" fill="#F9E8D8" transform="rotate(-4 38 125)" />
                <path d="m202 32 48-3 2 50-48 2z" fill="#FFFCF1" transform="rotate(3 226 56)" />
                <path d="m266 99 48-2 1 50-49 2z" fill="#DDEBDD" transform="rotate(-3 290 124)" />
                <path d="m202 165 49-2 2 51-49 1z" fill="#F5E0EA" transform="rotate(2 226 190)" />
                <circle cx="367" cy="98" r="20" fill="#F9E8D8" />
                <circle cx="367" cy="150" r="20" fill="#F5E0EA" />
              </g>
              <path d="m333 36 7 17 18 7-18 7-7 18-7-18-18-7 18-7z" fill="#F2B84B" stroke="#2B2A27" strokeWidth="2.5" />
              <path d="m99 187 5 12 13 5-13 5-5 13-5-13-13-5 13-5z" fill="#F2B84B" stroke="#2B2A27" strokeWidth="2" />
              <circle cx="137" cy="57" r="5" fill="#5E60E8" />
              <circle cx="163" cy="190" r="4" fill="#5E60E8" />
            </svg>
          </div>

          <div className="flex flex-col gap-3 border-t border-dashed border-[#BDB9E8] px-4 py-4 text-xs text-[#6B675F] sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <span className="font-semibold tracking-[0.12em]">© 2026 MINDMAP AI</span>
            <nav aria-label={tr('Tautan informasi')} className="flex flex-wrap gap-x-5 gap-y-2">
              <button
                type="button"
                onClick={() => setInfoModal('privacy')}
                className="min-h-[36px] cursor-pointer underline decoration-[#AAA69C] underline-offset-4 transition hover:text-[#141414]"
              >
                {tr('Kebijakan privasi')}
              </button>
              <button
                type="button"
                onClick={() => setInfoModal('contact')}
                className="min-h-[36px] cursor-pointer underline decoration-[#AAA69C] underline-offset-4 transition hover:text-[#141414]"
              >
                {tr('Kontak')}
              </button>
            </nav>
          </div>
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
              {tr('Teks yang Anda masukkan dikirim ke layanan AI eksternal untuk disusun menjadi mind map. Kami tidak mempublikasikan catatan atau proyek Anda, dan log sistem tidak menyimpan isi teks sumber Anda. Hindari memasukkan data pribadi sensitif.')}
            </p>
          ) : (
            <p className="text-[#6B675F]">
              {tr('Ada pertanyaan atau masukan mengenai MindMap AI? Hubungi tim pengembang melalui repositori proyek tim Anda.')}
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
