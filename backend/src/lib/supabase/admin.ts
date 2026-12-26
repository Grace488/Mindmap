import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getSupabasePublicConfig, getSupabaseServiceRoleKey } from './config';

/**
 * Membuat Supabase Admin client (bypass RLS) khusus untuk operasi server internal.
 * Jangan pernah digunakan di client atau untuk melewati otorisasi kepemilikan pengguna.
 */
export function createSupabaseAdminClient(): SupabaseClient {
  const { url } = getSupabasePublicConfig();
  const serviceRoleKey = getSupabaseServiceRoleKey();

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
