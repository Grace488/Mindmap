'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { sampleTexts } from '@mindmap-ai/ai-layer/fixtures';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  FileText,
  Lock,
  PlugZap,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { AuthModal } from '@/components/AuthModal';
import { LangSwitch, useLang, useTr } from '@/components/LangProvider';
import { Mascot } from '@/components/Mascot';
import { APP_LIMITS, UI_CLASSES } from '@/config/limits';
import {
  ApiClientError,
  generateMindMap,
  getApiErrorTranslationKey,
  getBackendHealth,
  type BackendHealth,
} from '@/lib/api';
import {
  buildHierarchyEdges,
  getDemoScenarios,
  getSampleSourceText,
  MAP_TYPE_OPTIONS,
} from '@/lib/mindmap-utils';
import { savePendingNewDraft } from '@/lib/storage';
import type { MapType } from '@/types/mindmap';

const LOADING_STEPS = ['Membaca teks', 'Menyusun cabang', 'Menata tampilan'];

type ErrorKind = 'ai' | 'offline' | 'quota' | 'auth';

export default function CreateMindMapPage() {
  const tr = useTr();
  const { lang } = useLang();
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [mapType, setMapType] = useState<MapType>('summary');
  const [stage, setStage] = useState<'form' | 'loading' | 'error'>('form');
  const [loadingStep, setLoadingStep] = useState(0);
  const [errorKind, setErrorKind] = useState<ErrorKind>('ai');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [validationMsg, setValidationMsg] = useState<'empty' | 'over' | null>(null);
  const [tries, setTries] = useState(0);
  const [authOpen, setAuthOpen] = useState(false);
  const [backendHealth, setBackendHealth] = useState<BackendHealth | null>(null);
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const isGeneratingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [textTouched, setTextTouched] = useState(false);

  useEffect(() => {
    let active = true;
    void getBackendHealth()
      .then((health) => {
        if (!active) return;
        setBackendHealth(health);
        setBackendUnavailable(false);
      })
      .catch(() => {
        if (!active) return;
        setBackendHealth(null);
        setBackendUnavailable(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const textLength = text.length;
  const trimmedLength = text.trim().length;
  const isOverLimit = textLength > APP_LIMITS.maxTextLength;
  const isNearLimit = textLength >= APP_LIMITS.warnTextLength && !isOverLimit;
  const isShort = trimmedLength > 0 && trimmedLength < APP_LIMITS.shortTextThreshold;
  const isBadInput = trimmedLength === 0 || isOverLimit;
  const hasBackendSetupIssue =
    backendUnavailable ||
    (backendHealth !== null &&
      (!backendHealth.configuration.supabase || !backendHealth.configuration.ai));

  useEffect(() => {
    if (stage !== 'loading') return;
    setLoadingStep(0);
    const interval = setInterval(() => {
      setLoadingStep((prev) => (prev < LOADING_STEPS.length - 1 ? prev + 1 : prev));
    }, 2500);
    return () => clearInterval(interval);
  }, [stage]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const deriveEffectiveTitle = (): string => {
    const clean = title.trim();
    if (clean.length > 0) return clean.slice(0, APP_LIMITS.maxTitleLength);
    const firstChunk = text
      .trim()
      .split(/[.\n]/)
      .find((part) => part.trim().length > 0)
      ?.trim();
    return (firstChunk || tr('Peta Pikiran Baru')).slice(0, APP_LIMITS.maxTitleLength);
  };

  const handleOpenSampleResult = () => {
    const scenarios = getDemoScenarios(lang);
    const fallbackScenario = scenarios[1] ?? scenarios[0]!;
    savePendingNewDraft({
      title: `Contoh: ${fallbackScenario.title}`,
      sourceText: fallbackScenario.sourceText,
      mapType: fallbackScenario.mapType,
      nodes: fallbackScenario.nodes,
      edges: buildHierarchyEdges(fallbackScenario.nodes),
      fromAi: true,
      createdAt: new Date().toISOString(),
    });
    router.push('/editor/new');
  };

  const handleGenerate = async () => {
    if (trimmedLength === 0) {
      setValidationMsg('empty');
      textareaRef.current?.focus();
      return;
    }
    if (isOverLimit) {
      setValidationMsg('over');
      return;
    }
    if (stage === 'loading' || isGeneratingRef.current) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorKind('offline');
      setErrorMessage('Periksa koneksi internet, lalu coba lagi.');
      setStage('error');
      return;
    }

    setValidationMsg(null);
    setErrorMessage(null);
    setTries((prev) => prev + 1);
    isGeneratingRef.current = true;
    setStage('loading');

    const controller = new AbortController();
    abortRef.current = controller;
    const effectiveTitle = deriveEffectiveTitle();

    try {
      const result = await generateMindMap(
        {
          title: effectiveTitle,
          text,
          mapType,
        },
        controller.signal,
      );

      savePendingNewDraft({
        title: effectiveTitle,
        sourceText: text,
        mapType,
        nodes: result.nodes,
        edges: result.edges,
        fromAi: true,
        createdAt: new Date().toISOString(),
      });

      router.push('/editor/new');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStage('form');
        return;
      }

      if (err instanceof ApiClientError) {
        if (err.code === 'UNAUTHORIZED') {
          setErrorKind('auth');
        } else if (err.code === 'RATE_LIMITED') {
          setErrorKind('quota');
        } else if (err.code === 'NETWORK_ERROR') {
          setErrorKind('offline');
        } else {
          setErrorKind('ai');
        }
        setErrorMessage(getApiErrorTranslationKey(err));
      } else {
        setErrorKind('ai');
        setErrorMessage('Isi form tetap utuh. Coba lagi atau kembali untuk mengubahnya.');
      }
      setStage('error');
    } finally {
      isGeneratingRef.current = false;
      abortRef.current = null;
    }
  };

  const handleCancelLoading = () => {
    abortRef.current?.abort();
    setStage('form');
  };

  const counterClass = isOverLimit
    ? 'bg-red-100 text-red-700'
    : isNearLimit
      ? 'bg-amber-100 text-amber-900'
      : 'text-[#6B675F]';

  const errorHeader = {
    ai: {
      title: tr('Gagal menyusun mind map. Teks Anda masih aman'),
      desc: errorMessage ?? tr('Isi form tetap utuh. Coba lagi atau kembali untuk mengubahnya.'),
    },
    offline: {
      title: tr('Koneksi terputus. Teks Anda tidak akan hilang'),
      desc: errorMessage ?? tr('Periksa koneksi internet, lalu coba lagi.'),
    },
    quota: {
      title: tr('Batas penggunaan tercapai. Coba lagi nanti'),
      desc:
        errorMessage ??
        tr('Teks Anda masih aman. Sambil menunggu, kamu bisa melihat hasil contoh.'),
    },
    auth: {
      title: tr('Sesi diperlukan untuk menyusun mind map'),
      desc: errorMessage ?? tr('Masuk terlebih dahulu atau lanjutkan dengan mode guest.'),
    },
  }[errorKind];

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:py-8">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link href="/dashboard" className={UI_CLASSES.btnSecondary}>
          <ArrowLeft size={18} aria-hidden="true" />
          {tr('Kembali')}
        </Link>
        <LangSwitch />
      </div>

      <main className="grid items-start gap-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-14">
        <section className="mm-create-intro relative pt-5 lg:sticky lg:top-10 lg:pt-12">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#6B675F]">
            {tr('DARI KUSUT JADI JELAS')}
          </p>
          <h1 className="mt-4 max-w-xl font-serif text-[clamp(3.2rem,7vw,5.5rem)] leading-[0.98] tracking-[-0.025em]">
            {tr('Satu ide besar.')}
            <br />
            <em className="mm-marker-underline text-[#5E60E8]">{tr('Peta yang jelas.')}</em>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-[#6B675F] sm:text-lg">
            {tr('Tuangkan catatanmu. Biar AI merapikan hubungan antaride, lalu kamu lanjutkan dengan caramu.')}
          </p>

          <div className="relative mt-8 hidden h-[270px] max-w-[500px] lg:mt-12 lg:block">
            <svg
              className="absolute inset-0 h-full w-full overflow-visible"
              viewBox="0 0 480 270"
              fill="none"
              aria-hidden="true"
            >
              <path className="mm-map-line" pathLength="1" d="M105 136C170 136 166 53 239 53" stroke="#8F91F6" strokeWidth="3" strokeLinecap="round" />
              <path className="mm-map-line" pathLength="1" d="M105 136H239" stroke="#E3A95B" strokeWidth="3" strokeLinecap="round" style={{ animationDelay: '460ms' }} />
              <path className="mm-map-line" pathLength="1" d="M105 136C170 136 166 220 239 220" stroke="#80A77D" strokeWidth="3" strokeLinecap="round" style={{ animationDelay: '620ms' }} />
              <path className="mm-map-line" pathLength="1" d="M315 53C363 53 354 88 405 88" stroke="#B5B1A5" strokeWidth="2" strokeLinecap="round" style={{ animationDelay: '820ms' }} />
              <path className="mm-map-line" pathLength="1" d="M315 220C363 220 354 185 405 185" stroke="#B5B1A5" strokeWidth="2" strokeLinecap="round" style={{ animationDelay: '980ms' }} />
            </svg>
            <div className="mm-map-node absolute left-[1%] top-[39%] z-10 rounded-2xl border-2 border-[#141414] bg-[#F7D5B3] px-4 py-3 font-semibold -rotate-2">
              {tr('Ide utama')}
            </div>
            <div className="mm-map-node absolute left-[43%] top-[7%] z-10 rounded-2xl border border-[#DAD6CC] bg-[#E5E4FF] px-4 py-3 text-sm font-semibold rotate-2">
              {tr('Tujuan')}
            </div>
            <div className="mm-map-node absolute left-[43%] top-[39%] z-10 rounded-2xl border border-[#DAD6CC] bg-white px-4 py-3 text-sm font-semibold -rotate-1">
              {tr('Langkah')}
            </div>
            <div className="mm-map-node absolute left-[43%] top-[72%] z-10 rounded-2xl border border-[#DAD6CC] bg-[#DDEBDD] px-4 py-3 text-sm font-semibold rotate-1">
              {tr('Risiko')}
            </div>
            <div className="mm-map-node absolute left-[83%] top-[24%] z-10 rounded-xl border border-[#DAD6CC] bg-white/90 px-3 py-2 text-xs font-semibold -rotate-2" style={{ animationDelay: '1s' }}>
              {tr('PIC')}
            </div>
            <div className="mm-map-node absolute left-[83%] top-[60%] z-10 rounded-xl border border-[#DAD6CC] bg-[#FFF2D6] px-3 py-2 text-xs font-semibold rotate-2" style={{ animationDelay: '1.12s' }}>
              {tr('Rencana cadangan')}
            </div>
            <div className="mm-sparkle absolute right-[4%] top-[18%] font-hand text-4xl text-[#E3A95B]" aria-hidden="true">✳</div>
            <div className="mm-sparkle absolute bottom-[2%] right-[8%] font-hand text-3xl text-[#5E60E8]" aria-hidden="true" style={{ animationDelay: '900ms' }}>✦</div>
            <span className="absolute bottom-0 left-1 font-hand -rotate-3 text-[26px] font-semibold text-[#5E60E8]">
              {tr('Tempel. Tata. Selesai.')}
            </span>
          </div>
        </section>

        <section className="min-w-0 lg:pt-8">

      {stage === 'loading' ? (
        <div className={`${UI_CLASSES.card} mm-form-card p-8 text-center`}>
          <Mascot className="mm-fl mx-auto w-36" />
          <p aria-live="polite" className="mt-3 text-xl font-semibold">
            {tr(LOADING_STEPS[loadingStep] ?? 'Membaca teks')}...
          </p>
          <div className="my-4 flex justify-center gap-2" aria-hidden="true">
            {LOADING_STEPS.map((label, idx) => (
              <i
                key={label}
                className={`h-3 w-3 rounded-[2px] ${
                  idx <= loadingStep ? 'bg-[#5E60E8]' : 'bg-[#D3CFC4]'
                }`}
              />
            ))}
          </div>
          <button type="button" onClick={handleCancelLoading} className={UI_CLASSES.btnSecondary}>
            {tr('Batalkan')}
          </button>
        </div>
      ) : stage === 'error' ? (
        <div role="alert" className="mm-form-card rounded-[28px] border-2 border-red-200 bg-red-50 p-6">
          <div className="flex items-center gap-2 text-lg font-semibold text-red-700">
            {errorKind === 'offline' ? (
              <WifiOff size={20} aria-hidden="true" />
            ) : (
              <AlertTriangle size={20} aria-hidden="true" />
            )}
            {errorHeader.title}
          </div>
          <p className="mt-1 font-semibold text-red-800">{tr(errorHeader.desc)}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {errorKind === 'auth' ? (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className={UI_CLASSES.btnPrimary}
              >
                {tr('Masuk')}
              </button>
            ) : errorKind === 'quota' ? (
              <>
                <button
                  type="button"
                  onClick={handleOpenSampleResult}
                  className={UI_CLASSES.btnPrimary}
                >
                  {tr('Lihat hasil contoh')}
                </button>
                <button
                  type="button"
                  onClick={() => setStage('form')}
                  className={UI_CLASSES.btnSecondary}
                >
                  {tr('Tutup')}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={tries >= APP_LIMITS.maxGenerateRetries}
                  onClick={() => void handleGenerate()}
                  className={UI_CLASSES.btnPrimary}
                >
                  {tr('Coba lagi')}
                </button>
                <button
                  type="button"
                  onClick={() => setStage('form')}
                  className={UI_CLASSES.btnSecondary}
                >
                  {tr('Kembali ke form')}
                </button>
              </>
            )}
          </div>
          {errorKind !== 'quota' &&
            errorKind !== 'auth' &&
            tries >= APP_LIMITS.maxGenerateRetries && (
              <p className="mt-2 text-sm font-semibold text-red-800">
                {tr('Batas percobaan tercapai. Ubah teks atau tunggu sebentar.')}
              </p>
            )}
        </div>
      ) : (
        <div className={`${UI_CLASSES.card} mm-form-card space-y-5 p-5 sm:p-7`}>
          <div
            role={hasBackendSetupIssue ? 'alert' : 'status'}
            className={`flex items-start gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold ${
              hasBackendSetupIssue
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : 'border-[#DAD6CC] bg-white/70 text-[#6B675F]'
            }`}
          >
            {backendUnavailable ? (
              <WifiOff size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
            ) : (
              <PlugZap size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {backendUnavailable
                ? tr('Backend belum terhubung. Jalankan backend di port 3001.')
                : !backendHealth
                  ? tr('Memeriksa koneksi backend...')
                  : !backendHealth.configuration.supabase
                    ? tr('Supabase belum dikonfigurasi di backend.')
                    : !backendHealth.configuration.ai
                      ? tr('Tambahkan API key {provider} di backend/.env.local untuk memakai AI.', {
                          provider: backendHealth.configuration.aiProvider,
                        })
                      : backendHealth.configuration.mocked
                        ? tr('Mode pengembangan aktif. Hasil contoh dibuat tanpa panggilan ke AI eksternal.')
                        : tr('Backend dan konfigurasi AI sudah siap.')}
            </span>
          </div>

          <div>
            <label htmlFor="create-title" className="font-semibold">
              {tr('Judul mind map')}
            </label>
            <input
              id="create-title"
              maxLength={APP_LIMITS.maxTitleLength}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tr('Judul mind map')}
              className={`${UI_CLASSES.input} mt-1`}
            />
            <p className="mt-1 text-sm font-semibold text-[#6B675F]">
              {tr('Boleh dikosongkan, otomatis diambil dari topik utama.')} {title.length}/
              {APP_LIMITS.maxTitleLength}
            </p>
          </div>

          <div>
            <label htmlFor="create-text" className="font-semibold">
              {tr('Teks')}
            </label>
            <textarea
              ref={textareaRef}
              id="create-text"
              rows={8}
              required
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setTries(0);
                setValidationMsg(null);
              }}
              aria-invalid={
                validationMsg === 'empty' || isOverLimit || (textTouched && trimmedLength === 0)
              }
              aria-describedby="create-text-msg"
              onBlur={() => setTextTouched(true)}
              placeholder={tr('Tempel catatan, paragraf, atau tulis topik')}
              className={`${UI_CLASSES.input} mt-1 resize-y`}
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const sampleType =
                      mapType === 'brainstorming'
                        ? 'brainstorm'
                        : mapType === 'planning'
                          ? 'plan'
                          : 'summary';
                    setText(lang === 'en' ? getSampleSourceText(lang) : sampleTexts[sampleType]);
                    setTries(0);
                    setValidationMsg(null);
                  }}
                  className={UI_CLASSES.btnSecondary}
                >
                  <FileText size={16} aria-hidden="true" />
                  {tr('Pakai contoh teks')}
                </button>
                {getDemoScenarios(lang).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setTitle(preset.title);
                      setText(preset.sourceText);
                      setMapType(preset.mapType);
                      setTries(0);
                      setValidationMsg(null);
                    }}
                    className="mm-button-motion min-h-[36px] cursor-pointer rounded-full border border-[#DAD6CC] bg-white/70 px-3 text-xs font-semibold text-[#2B2A27] transition hover:bg-white"
                  >
                    {preset.tabLabel}
                  </button>
                ))}
              </div>
              <p
                aria-live="polite"
                aria-label={tr('{n} dari {max} karakter', {
                  n: textLength.toLocaleString(lang === 'en' ? 'en-US' : 'id-ID'),
                  max: APP_LIMITS.maxTextLength.toLocaleString(lang === 'en' ? 'en-US' : 'id-ID'),
                })}
                title={tr('Jumlah karakter sekarang / batas maksimum')}
                className={`self-center rounded-full px-3 py-1 font-semibold ${counterClass}`}
              >
                {(isOverLimit || isNearLimit) && (
                  <AlertTriangle size={14} className="mr-1 inline" aria-hidden="true" />
                )}
                {textLength.toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')} /{' '}
                {APP_LIMITS.maxTextLength.toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')}{' '}
                <span className="font-normal">{tr('karakter')}</span>
                {isOverLimit
                  ? ` ${tr('— melebihi batas')}`
                  : isNearLimit
                    ? ` ${tr('— hampir penuh')}`
                    : ''}
              </p>
            </div>
            <div id="create-text-msg" className="mt-1 text-sm font-semibold">
              {trimmedLength === 0 && (textTouched || validationMsg === 'empty') && (
                <p role="alert" className="text-red-700">
                  {tr('Isi teks terlebih dahulu')}
                </p>
              )}
              {isOverLimit && (
                <p role="alert" className="text-red-700">
                  {tr('Teks melebihi batas. Ringkas atau bagi menjadi beberapa bagian.')}
                </p>
              )}
              {isShort && !isOverLimit && (
                <p className="text-amber-900">
                  {tr(
                    'Teks masih sangat pendek, hasilnya mungkin kecil. Tambah beberapa kalimat agar peta lebih kaya.',
                  )}
                </p>
              )}
              {!isOverLimit && !isShort && !(validationMsg === 'empty' && trimmedLength === 0) && (
                <p className="font-normal text-[#6B675F]">
                  {tr('Tip: tempel beberapa paragraf yang fokus pada satu topik untuk hasil terbaik.')}
                </p>
              )}
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 font-semibold">{tr('Tipe hasil')}</legend>
            <div role="radiogroup" className="grid gap-2 sm:grid-cols-3">
              {MAP_TYPE_OPTIONS.map((option) => {
                const selected = mapType === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setMapType(option.value)}
                    className={`mm-button-motion min-h-[44px] cursor-pointer rounded-2xl border-2 p-3 text-left transition ${
                      selected
                        ? 'mm-option-selected border-[#141414] bg-white'
                        : 'border-[#D3CFC4] bg-white hover:bg-[#F1EEE7]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-semibold">
                      {selected && <Check size={16} aria-hidden="true" />}
                      {tr(option.label)}
                    </span>
                    <span className="block text-sm font-semibold text-[#6B675F]">
                      {tr(option.description)}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <p className="flex items-start gap-1.5 text-sm font-semibold text-[#6B675F]">
            <Lock size={14} className="mt-1 shrink-0" aria-hidden="true" />
            {backendHealth?.configuration.mocked
              ? tr('Mode mock aktif: teks tidak dikirim ke penyedia AI eksternal.')
              : tr('Teks Anda diproses oleh layanan AI eksternal. Hindari data pribadi sensitif.')}
          </p>

          <button
            type="button"
            disabled={isBadInput}
            onClick={() => void handleGenerate()}
            className={`${UI_CLASSES.btnPrimary} w-full !min-h-[52px] text-lg ${
              isBadInput ? 'shadow-none' : ''
            }`}
          >
            <Sparkles size={18} aria-hidden="true" />
            {tr('Buat peta pikiran')}
          </button>
        </div>
      )}
        </section>
      </main>

      {authOpen && (
        <AuthModal
          onClose={() => setAuthOpen(false)}
          onAuthenticated={() => {
            setStage('form');
          }}
        />
      )}
    </div>
  );
}
