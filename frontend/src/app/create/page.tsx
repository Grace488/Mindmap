'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Check, FileText, Lock, Sparkles } from 'lucide-react';
import { AuthModal } from '@/components/AuthModal';
import { Mascot } from '@/components/Mascot';
import { APP_LIMITS, UI_CLASSES } from '@/config/limits';
import { ApiClientError, generateMindMap } from '@/lib/api';
import { DEMO_SCENARIOS, MAP_TYPE_OPTIONS, SAMPLE_SOURCE_TEXT } from '@/lib/mindmap-utils';
import { savePendingNewDraft } from '@/lib/storage';
import type { MapType } from '@/types/mindmap';

const LOADING_STEPS = ['Membaca teks', 'Menyusun cabang', 'Menata tampilan'];

export default function CreateMindMapPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [mapType, setMapType] = useState<MapType>('summary');
  const [stage, setStage] = useState<'form' | 'loading' | 'error'>('form');
  const [loadingStep, setLoadingStep] = useState(0);
  const [errorInfo, setErrorInfo] = useState<{ code: string; message: string } | null>(null);
  const [emptyHint, setEmptyHint] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const textLength = text.length;
  const isOverLimit = textLength > APP_LIMITS.maxTextLength;
  const isNearLimit = textLength >= APP_LIMITS.warnTextLength && !isOverLimit;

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
    return (firstChunk || 'Mind Map Baru').slice(0, APP_LIMITS.maxTitleLength);
  };

  const handleGenerate = async () => {
    if (!text.trim()) {
      setEmptyHint(true);
      textareaRef.current?.focus();
      return;
    }
    if (isOverLimit || stage === 'loading') return;

    setEmptyHint(false);
    setErrorInfo(null);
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
        setErrorInfo({ code: err.code, message: err.message });
      } else {
        setErrorInfo({
          code: 'UNKNOWN_ERROR',
          message: 'Gagal menyusun mind map. Teks Anda masih aman.',
        });
      }
      setStage('error');
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancelLoading = () => {
    abortRef.current?.abort();
    setStage('form');
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-5">
      <Link href="/dashboard" className={`${UI_CLASSES.btnSecondary} mb-4`}>
        <ArrowLeft size={18} aria-hidden="true" />
        Kembali
      </Link>

      <h1 className="mb-4 text-3xl font-black">Buat mind map</h1>

      {stage === 'loading' ? (
        <div className={`${UI_CLASSES.card} p-8 text-center`}>
          <Mascot className="mx-auto w-28 animate-bounce" />
          <p aria-live="polite" className="mt-3 text-xl font-extrabold">
            {LOADING_STEPS[loadingStep]}...
          </p>
          <div className="my-4 flex justify-center gap-2" aria-hidden="true">
            {LOADING_STEPS.map((label, idx) => (
              <i
                key={label}
                className={`h-3 w-3 rounded-full ${
                  idx <= loadingStep ? 'bg-[#6B4FD8]' : 'bg-[#DDD6FE]'
                }`}
              />
            ))}
          </div>
          <button type="button" onClick={handleCancelLoading} className={UI_CLASSES.btnSecondary}>
            Batalkan
          </button>
        </div>
      ) : stage === 'error' ? (
        <div role="alert" className="rounded-3xl border-2 border-red-200 bg-red-50 p-6">
          <div className="flex items-center gap-2 text-lg font-extrabold text-red-700">
            <AlertTriangle size={20} aria-hidden="true" />
            Gagal menyusun mind map. Teks Anda masih aman
          </div>
          <p className="mt-1 font-semibold text-red-800">
            {errorInfo?.message ??
              'Isi form tetap utuh. Coba lagi atau kembali untuk mengubahnya.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {errorInfo?.code === 'UNAUTHORIZED' ? (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className={UI_CLASSES.btnPrimary}
              >
                Masuk
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleGenerate()}
                className={UI_CLASSES.btnPrimary}
              >
                Coba lagi
              </button>
            )}
            <button
              type="button"
              onClick={() => setStage('form')}
              className={UI_CLASSES.btnSecondary}
            >
              Kembali ke form
            </button>
          </div>
        </div>
      ) : (
        <div className={`${UI_CLASSES.card} space-y-5 p-5`}>
          <div>
            <label htmlFor="create-title" className="font-extrabold">
              Judul mind map
            </label>
            <input
              id="create-title"
              maxLength={APP_LIMITS.maxTitleLength}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Judul mind map"
              className={`${UI_CLASSES.input} mt-1`}
            />
            <p className="mt-1 text-sm font-semibold text-[#5B5488]">
              Boleh dikosongkan, otomatis diambil dari topik utama. {title.length}/
              {APP_LIMITS.maxTitleLength}
            </p>
          </div>

          <div>
            <label htmlFor="create-text" className="font-extrabold">
              Teks
            </label>
            <textarea
              ref={textareaRef}
              id="create-text"
              rows={8}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (e.target.value.trim()) setEmptyHint(false);
              }}
              placeholder="Tempel catatan, paragraf, atau tulis topik"
              className={`${UI_CLASSES.input} mt-1 resize-y`}
            />
            {emptyHint && (
              <p className="mt-1 text-sm font-bold text-red-600">Isi teks terlebih dahulu.</p>
            )}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setText(SAMPLE_SOURCE_TEXT);
                    setEmptyHint(false);
                  }}
                  className={UI_CLASSES.btnSecondary}
                >
                  <FileText size={16} aria-hidden="true" />
                  Pakai contoh teks
                </button>
                {DEMO_SCENARIOS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setTitle(preset.title);
                      setText(preset.sourceText);
                      setMapType(preset.mapType);
                      setEmptyHint(false);
                    }}
                    className="min-h-[36px] cursor-pointer rounded-full border border-[#E4E0FB] bg-[#FAFAFF] px-3 text-xs font-bold text-[#4C3BA8] transition hover:border-[#C4B5FD] hover:bg-[#EDE9FE]"
                  >
                    {preset.tabLabel}
                  </button>
                ))}
              </div>
              <p
                aria-live="polite"
                className={`self-center font-extrabold ${
                  isOverLimit
                    ? 'text-red-600'
                    : isNearLimit
                      ? 'text-amber-700'
                      : 'text-[#5B5488]'
                }`}
              >
                {(isOverLimit || isNearLimit) && (
                  <AlertTriangle size={14} className="mr-1 inline" aria-hidden="true" />
                )}
                {textLength.toLocaleString('id-ID')} /{' '}
                {APP_LIMITS.maxTextLength.toLocaleString('id-ID')}
                {isOverLimit
                  ? ' — melebihi batas, ringkas atau bagi menjadi beberapa bagian'
                  : isNearLimit
                    ? ' — hampir penuh'
                    : ''}
              </p>
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 font-extrabold">Tipe hasil</legend>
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
                    className={`min-h-[44px] cursor-pointer rounded-2xl border-2 p-3 text-left transition ${
                      selected
                        ? 'border-[#6B4FD8] bg-[#EDE9FE] shadow-[0_6px_16px_-8px_rgba(107,79,216,0.7)]'
                        : 'border-[#DDD6FE] bg-white hover:bg-[#F3F0FF]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-extrabold">
                      {selected && <Check size={16} aria-hidden="true" />}
                      {option.label}
                    </span>
                    <span className="block text-sm font-semibold text-[#5B5488]">
                      {option.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <p className="flex items-start gap-1.5 text-sm font-semibold text-[#5B5488]">
            <Lock size={14} className="mt-1 shrink-0" aria-hidden="true" />
            Teks Anda diproses oleh layanan AI eksternal. Hindari data pribadi sensitif.
          </p>

          <button
            type="button"
            disabled={!text.trim() || isOverLimit}
            onClick={() => void handleGenerate()}
            className={`${UI_CLASSES.btnPrimary} w-full !min-h-[52px] text-lg`}
          >
            <Sparkles size={18} aria-hidden="true" />
            Generate Mind Map
          </button>
        </div>
      )}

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
