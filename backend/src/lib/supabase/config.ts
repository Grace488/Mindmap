import 'server-only';
import { AppError } from '@/lib/errors';

export interface SupabaseEnvConfig {
  url: string;
  anonKey: string;
}

/**
 * Mengambil konfigurasi publik Supabase yang tervalidasi dari ENV.
 */
export function getSupabasePublicConfig(): SupabaseEnvConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    throw new AppError(
      'DB_ERROR',
      'Konfigurasi database belum lengkap di server. Hubungi administrator.',
    );
  }

  return { url, anonKey };
}

/**
 * Mengambil Supabase Service Role Key (khusus server, tidak pernah diekspos ke client).
 */
export function getSupabaseServiceRoleKey(): string {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceRoleKey) {
    throw new AppError(
      'DB_ERROR',
      'Kredensial layanan database belum lengkap di server. Hubungi administrator.',
    );
  }
  return serviceRoleKey;
}
