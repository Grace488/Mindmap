import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { AppError } from './errors';
import { createSupabaseServerClient } from './supabase/server';

export interface AuthContext {
  userId: string;
  isAnonymous: boolean;
  supabase: SupabaseClient;
}

/**
 * Memeriksa apakah permintaan memiliki sesi Supabase yang valid (akun terdaftar atau guest anonymous sign-in).
 * Mengembalikan 401 UNAUTHORIZED bila tidak ada sesi atau sesi telah berakhir.
 */
export async function requireAuth(req: NextRequest): Promise<AuthContext> {
  const supabase = await createSupabaseServerClient(req);
  const hasBearer = Boolean(req.headers.get('authorization')?.trim());

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) {
    const isExpired =
      error.message.toLowerCase().includes('expired') ||
      error.message.toLowerCase().includes('jwt') ||
      error.status === 401;

    throw new AppError(
      'UNAUTHORIZED',
      isExpired
        ? 'Sesi Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.'
        : 'Autentikasi gagal diverifikasi. Silakan masuk kembali.',
      { cause: error },
    );
  }

  if (!user) {
    throw new AppError(
      'UNAUTHORIZED',
      hasBearer
        ? 'Sesi Anda telah berakhir atau token tidak valid. Silakan masuk kembali.'
        : 'Autentikasi diperlukan. Silakan masuk atau gunakan mode guest terlebih dahulu.',
    );
  }

  return {
    userId: user.id,
    isAnonymous: Boolean(user.is_anonymous),
    supabase,
  };
}
