import 'server-only';
import { createHash } from 'node:crypto';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { getServerEnv } from './env';
import { API_ERROR_STATUS, ApiError } from './errors';
import { createBearerClient, createCookieClient } from './supabase';

export interface AuthContext {
  user: User | null;
  db: SupabaseClient;
}

export async function getAuth(request: Request): Promise<AuthContext> {
  const authorization = request.headers.get('authorization');
  const bearer = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const db = bearer ? createBearerClient(bearer) : await createCookieClient();
  const { data, error } = await db.auth.getUser();

  if (error) {
    throw unauthorized();
  }
  return { user: data.user, db };
}

export async function requireUser(request: Request): Promise<AuthContext & { user: User }> {
  const auth = await getAuth(request);
  if (!auth.user || auth.user.is_anonymous) {
    throw unauthorized();
  }
  return { ...auth, user: auth.user };
}

export async function requireUserOrGuest(request: Request): Promise<AuthContext> {
  const auth = await getAuth(request);
  if (!auth.user && !getServerEnv().ALLOW_GUEST_AI) {
    throw unauthorized();
  }
  return auth;
}

export function clientKey(request: Request): string {
  const salt = getServerEnv().RATE_HASH_SALT;
  if (!salt) {
    throw new Error('RATE_HASH_SALT belum dikonfigurasi.');
  }
  const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const address = forwardedFor || request.headers.get('x-real-ip')?.trim() || 'unknown';
  return createHash('sha256').update(`${salt}:${address}`).digest('hex');
}

export async function getOwnedProject(
  db: SupabaseClient,
  projectId: string,
): Promise<{ project_id: string; user_id: string; title: string; created_at: string; updated_at: string }> {
  if (!isUuid(projectId)) {
    throw notFound();
  }

  const { data, error } = await db
    .from('projects')
    .select('project_id,user_id,title,created_at,updated_at')
    .eq('project_id', projectId)
    .maybeSingle();
  if (error) {
    throw new Error('Gagal memeriksa kepemilikan proyek.', { cause: error });
  }
  if (!data) {
    throw notFound();
  }
  return data;
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function unauthorized(): ApiError {
  return new ApiError(
    'UNAUTHORIZED',
    API_ERROR_STATUS.UNAUTHORIZED,
    'Silakan masuk untuk melanjutkan.',
    false,
  );
}

function notFound(): ApiError {
  return new ApiError(
    'NOT_FOUND',
    API_ERROR_STATUS.NOT_FOUND,
    'Proyek tidak ditemukan.',
    false,
  );
}
