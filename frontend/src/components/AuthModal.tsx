'use client';

import React, { useState } from 'react';
import { Loader2, Lock, X } from 'lucide-react';
import { useTr } from '@/components/LangProvider';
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isSupabaseConfigured()) {
      setErrorMsg('Konfigurasi Supabase di frontend/.env.local belum diisi.');
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) return;

    setBusy(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) {
          setErrorMsg('Email atau kata sandi salah. Periksa kembali lalu coba lagi.');
          return;
        }
        showToast('ok', 'Berhasil masuk');
      } else {
        const { error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) {
          setErrorMsg(error.message || 'Gagal mendaftar. Periksa email dan kata sandi Anda.');
          return;
        }
        showToast('ok', 'Akun dibuat! Cek email bila verifikasi diaktifkan.');
      }

      onAuthenticated?.();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleGuest = async () => {
    setErrorMsg(null);
    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMsg('Konfigurasi Supabase di frontend/.env.local belum diisi.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) {
        setErrorMsg('Mode guest gagal dimulai. Pastikan Anonymous Sign-Ins aktif di Supabase.');
        return;
      }
      showToast('info', 'Masuk sebagai tamu (guest)');
      onAuthenticated?.();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={mode === 'login' ? tr('Masuk') : tr('Buat Akun Baru')} onClose={onClose}>
      <div className="mb-4 flex items-center justify-between">
        <div className="inline-flex rounded-full border border-[#DAD6CC] bg-[#F5F3EE] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
            }}
            className={`min-h-[36px] cursor-pointer rounded-full px-4 text-sm font-semibold transition ${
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
            }}
            className={`min-h-[36px] cursor-pointer rounded-full px-4 text-sm font-semibold transition ${
              mode === 'register' ? 'bg-[#141414] text-[#F5F3EE]' : 'text-[#2B2A27]'
            }`}
          >
            {tr('Daftar')}
          </button>
        </div>
        <button
          type="button"
          aria-label={tr('Tutup modal masuk')}
          onClick={onClose}
          className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
        >
          <X size={18} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="auth-email" className="font-semibold">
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
          <label htmlFor="auth-password" className="font-semibold">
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
            {errorMsg}
          </p>
        )}

        <button type="submit" disabled={busy} className={`${UI_CLASSES.btnPrimary} w-full`}>
          {busy && <Loader2 size={18} className="animate-spin" />}
          {mode === 'login' ? tr('Masuk') : tr('Daftar Sekarang')}
        </button>
      </form>

      <div className="mt-4 border-t border-[#DAD6CC] pt-4">
        <button
          type="button"
          disabled={busy}
          onClick={handleGuest}
          className={`${UI_CLASSES.btnSecondary} w-full`}
        >
          {tr('Lanjut tanpa daftar (Mode Guest)')}
        </button>
        <p className="mt-2 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#6B675F]">
          <Lock size={12} aria-hidden="true" />
          {tr('Mode guest menyimpan proyek sementara di sesi browser Anda saat ini.')}
        </p>
      </div>
    </Modal>
  );
}
