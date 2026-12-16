import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { getSupabasePublicConfig } from './config';

/**
 * Membuat Supabase client terikat ke sesi pengguna saat ini (via Bearer token atau cookie SSR),
 * sehingga seluruh query database tunduk pada Row Level Security (RLS).
 */
export async function createSupabaseServerClient(req?: NextRequest): Promise<SupabaseClient> {
  const { url, anonKey } = getSupabasePublicConfig();
  const authHeader = req?.headers.get('authorization')?.trim();

  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return createClient(url, anonKey, {
      global: {
        headers: {
          Authorization: authHeader,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Route Handler / Server Component read-only context: aman diabaikan
        }
      },
    },
  });
}
