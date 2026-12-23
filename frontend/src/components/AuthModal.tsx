'use client';

import React, { useState } from 'react';
import { Loader2, Lock, X } from 'lucide-react';
import { useTr } from '@/components/LangProvider';
import { Logo } from '@/components/Logo';
import { Mascot } from '@/components/Mascot';
import { Modal } from '@/components/Modal';
import { useToast } from '@/components/ToastProvider';
import { UI_CLASSES } from '@/config/limits';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

interface AuthModalProps {
  onClose: () => void;
  onAuthenticated?: () => void;
}

export function AuthModal({ onClose, onAuthenticated }: AuthModalProps) {
  const tr = useTr();
  const { showToast } = useToast();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sessionSwitchWarning, setSessionSwitchWarning] = useState<string | null>(null);
  const [pendingSessionAction, setPendingSessionAction] = useState<'login' | 'guest' | null>(null);

  const submitCredentials = async (allowSessionSwitch = false) => {
    setErrorMsg(null);
    setSessionSwitchWarning(null);

    if (!isSupabaseConfigured()) {
      setErrorMsg('Konfigurasi Supabase di frontend/.env.local belum diisi.');
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) return;

    setBusy(true);
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      const currentUser = userData.user;

      const switchingAwayFromCurrentSession =
        mode === 'login' &&
        currentUser &&
        (currentUser.is_anonymous || currentUser.email?.toLowerCase() !== email.trim().toLowerCase());
      if (switchingAwayFromCurrentSession && !allowSessionSwitch) {
        setPendingSessionAction('login');
        setSessionSwitchWarning(
          currentUser.is_anonymous
            ? 'Masuk ke akun lain akan mengganti sesi guest. Proyek guest tetap di sesi lama dan tidak dipindahkan.'
            : 'Masuk ke akun lain akan mengganti akun aktif. Proyek akun saat ini tidak dipindahkan.',
        );
        return;
      }

      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) {
          setErrorMsg('Email atau kata sandi salah. Periksa kembali lalu coba lagi.');
          return;
        }
        showToast('ok', tr('Berhasil masuk'));
      } else {
        const { error } = currentUser?.is_anonymous
          ? await supabase.auth.updateUser({ email: email.trim(), password })
          : await supabase.auth.signUp({ email: email.trim(), password });
        if (error) {
          setErrorMsg(
            currentUser?.is_anonymous
              ? 'Gagal menghubungkan akun. Proyek tetap ada di sesi guest saat ini; periksa email atau gunakan alamat lain.'
              : 'Gagal mendaftar. Periksa email dan kata sandi Anda.',
          );
          return;
        }
        showToast(
          'ok',
          currentUser?.is_anonymous
            ? tr('Akun ditautkan ke sesi guest. Proyek tetap terjaga; verifikasi email bila diminta.')
            : tr('Akun dibuat! Cek email bila verifikasi diaktifkan.'),
        );
      }

      onAuthenticated?.();
      onClose();
    } catch {
      setErrorMsg('Autentikasi gagal karena koneksi bermasalah. Periksa koneksi lalu coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitCredentials();
  };

  const handleGuest = async (allowSessionSwitch = false) => {
    setErrorMsg(null);
    setSessionSwitchWarning(null);
    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMsg('Konfigurasi Supabase di frontend/.env.local belum diisi.');
      return;
    }
    setBusy(true);
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (userData.user?.is_anonymous) {
        showToast('info', tr('Anda sudah berada di sesi guest ini.'));
        onAuthenticated?.();
        onClose();
        return;
      }
      if (userData.user && !userData.user.is_anonymous && !allowSessionSwitch) {
        setPendingSessionAction('guest');
        setSessionSwitchWarning(
          'Beralih ke sesi guest akan mengganti akun aktif. Proyek akun saat ini tidak dipindahkan.',
        );
        return;
      }
      const { error } = await supabase.auth.signInAnonymously();
      if (error) {
        setErrorMsg('Mode guest gagal dimulai. Pastikan Anonymous Sign-Ins aktif di Supabase.');
        return;
      }
      showToast('info', tr('Masuk sebagai tamu (guest)'));
      onAuthenticated?.();
      onClose();
    } catch {
      setErrorMsg('Mode guest gagal karena koneksi bermasalah. Periksa koneksi lalu coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={mode === 'login' ? tr('Masuk') : tr('Buat Akun Baru')}
      onClose={onClose}
      size="wide"
      hideTitle
    >
      <div className="grid md:grid-cols-[0.92fr_1.08fr]">
        <aside className="relative flex min-h-[142px] flex-col overflow-hidden bg-[#E5E4FF] p-5 sm:min-h-[180px] sm:p-7 md:min-h-[540px]">
          <div className="absolute inset-0 opacity-60 [background-image:radial-gradient(#9B9CF6_1px,transparent_1px)] [background-size:22px_22px]" />
          <div className="relative z-10 flex items-center gap-2 font-serif text-lg font-semibold">
            <Logo />
            <span>MindMap AI</span>
          </div>
          <div className="pointer-events-none absolute -left-10 top-12 h-32 w-32 rounded-full bg-[#F5E0EA]/70 blur-2xl md:left-[-50px] md:top-24 md:h-56 md:w-56" />
          <div className="relative z-10 flex flex-1 items-center justify-center md:py-4">
            <Mascot className="w-[110px] drop-shadow-[0_18px_24px_rgba(91,84,224,0.16)] sm:w-[140px] md:w-full md:max-w-[350px]" />
          </div>
          <p className="font-hand relative z-10 hidden -rotate-2 text-center text-3xl font-semibold text-[#5E60E8] md:block">
            {tr('Ide jadi lebih jelas.')}
          </p>
        </aside>

        <div className="p-5 sm:p-8 md:p-10">
          <div className="mb-6 flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6B675F]">
                {tr('Selamat datang kembali')}
              </p>
              <h2 className="mt-1 font-serif text-3xl sm:text-4xl">
                {mode === 'login' ? tr('Masuk') : tr('Buat Akun Baru')}
              </h2>
              <p className="mt-1 text-sm text-[#6B675F]">{tr('Lanjutkan merapikan ide-ide besarmu.')}</p>
            </div>
            <button
              type="button"
              aria-label={tr('Tutup modal masuk')}
              onClick={onClose}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] transition hover:bg-[#ECE9E1]"
            >
              <X size={18} />
            </button>
          </div>

          <div className="mb-6 inline-flex rounded-full border border-[#DAD6CC] bg-[#F5F3EE] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
                setSessionSwitchWarning(null);
              }}
              className={`min-h-[38px] cursor-pointer rounded-full px-5 text-sm font-semibold transition ${
                mode === 'login' ? 'bg-[#141414] text-[#F5F3EE]' : 'text-[#2B2A27]'
              }`}
            >
              {tr('Masuk')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
                setSessionSwitchWarning(null);
              }}
              className={`min-h-[38px] cursor-pointer rounded-full px-5 text-sm font-semibold transition ${
                mode === 'register' ? 'bg-[#141414] text-[#F5F3EE]' : 'text-[#2B2A27]'
              }`}
            >
              {tr('Daftar')}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="auth-email" className="text-sm font-semibold">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className={`${UI_CLASSES.input} mt-1`}
              />
            </div>
            <div>
              <label htmlFor="auth-password" className="text-sm font-semibold">
                {tr('Kata sandi')}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={tr('Minimal 6 karakter')}
                className={`${UI_CLASSES.input} mt-1`}
              />
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="rounded-2xl border-2 border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700"
              >
                {tr(errorMsg)}
              </p>
            )}

            {sessionSwitchWarning && (
              <div
                role="alert"
                className="rounded-2xl border-2 border-amber-300 bg-amber-50 px-3 py-3 text-sm font-semibold text-amber-950"
              >
                <p>{tr(sessionSwitchWarning)}</p>
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSessionSwitchWarning(null);
                      setPendingSessionAction(null);
                    }}
                    className={UI_CLASSES.btnSecondary}
                  >
                    {tr('Tetap di sesi ini')}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const action = pendingSessionAction;
                      setSessionSwitchWarning(null);
                      setPendingSessionAction(null);
                      if (action === 'guest') {
                        void handleGuest(true);
                      } else if (action === 'login') {
                        void submitCredentials(true);
                      }
                    }}
                    className={UI_CLASSES.btnPrimary}
                  >
                    {tr('Lanjutkan dan ganti sesi')}
                  </button>
                </div>
              </div>
            )}

            <button type="submit" disabled={busy} className={`${UI_CLASSES.btnPrimary} w-full`}>
              {busy && <Loader2 size={18} className="animate-spin" />}
              {mode === 'login' ? tr('Masuk') : tr('Daftar Sekarang')}
            </button>
          </form>

          <div className="mt-5 border-t border-[#DAD6CC] pt-4">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGuest()}
              className={`${UI_CLASSES.btnSecondary} w-full`}
            >
              {tr('Lanjut tanpa daftar (Mode Guest)')}
            </button>
            <p className="mt-2 flex items-start justify-center gap-1.5 text-center text-xs leading-relaxed text-[#6B675F]">
              <Lock size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
              {tr('Mode guest menyimpan proyek di akun guest yang terkait sesi browser ini. Buat akun dari sesi ini agar akses proyek tetap terjaga.')}
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
