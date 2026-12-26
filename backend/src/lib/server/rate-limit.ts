import 'server-only';
import type { User } from '@supabase/supabase-js';
import { getServerEnv } from './env';
import { API_ERROR_STATUS, ApiError } from './errors';
import { createAdminClient } from './supabase';

interface RateAuth {
  user: User | null;
}

interface LogWindow {
  count: number;
  oldestAt: string | undefined;
}

const inFlight = new Map<string, number>();
const projectWrites = new Map<string, number[]>();

// Kuota jendela waktu dibaca dari DB agar konsisten antar instans serverless;
// batas in-flight tetap lokal pada instans ini.
export async function checkAiRateLimit(auth: RateAuth, hashedClientKey: string): Promise<void> {
  const env = getServerEnv();
  const identityColumn = auth.user ? 'user_id' : 'client_key';
  const identity = auth.user?.id ?? hashedClientKey;
  const minuteLimit = auth.user ? env.RATE_AI_USER_PER_MIN : env.RATE_AI_GUEST_PER_MIN;
  const dayLimit = auth.user ? env.RATE_AI_USER_PER_DAY : env.RATE_AI_GUEST_PER_DAY;
  const now = Date.now();
  const minuteWindow = await readLogWindow(
    identityColumn,
    identity,
    new Date(now - 60 * 1000).toISOString(),
  );
  if (minuteWindow.count >= minuteLimit) {
    throw rateLimited(minuteWindow.oldestAt, now, 60_000);
  }

  const dailyWindow = await readLogWindow(
    identityColumn,
    identity,
    new Date(now - 24 * 60 * 60 * 1000).toISOString(),
  );
  if (dailyWindow.count >= dayLimit) {
    throw rateLimited(dailyWindow.oldestAt, now, 24 * 60 * 60 * 1000);
  }
}

export function acquireInFlight(key: string): () => void {
  const maximum = getServerEnv().RATE_AI_MAX_INFLIGHT;
  const active = inFlight.get(key) ?? 0;
  if (active >= maximum) {
    throw rateLimited(new Date(Date.now() + 1000).toISOString(), Date.now(), 0);
  }

  inFlight.set(key, active + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const remaining = (inFlight.get(key) ?? 1) - 1;
    if (remaining <= 0) inFlight.delete(key);
    else inFlight.set(key, remaining);
  };
}

export function checkProjectWriteLimit(userId: string): void {
  const limit = getServerEnv().RATE_PROJECT_WRITE_PER_MIN;
  const now = Date.now();
  for (const [key, timestamps] of projectWrites) {
    const active = timestamps.filter((timestamp) => timestamp > now - 60_000);
    if (active.length === 0) projectWrites.delete(key);
    else projectWrites.set(key, active);
  }

  const recent = (projectWrites.get(userId) ?? []).filter((timestamp) => timestamp > now - 60_000);
  if (recent.length >= limit) {
    throw rateLimited(new Date(recent[0]! + 60_000).toISOString(), now, 0);
  }
  recent.push(now);
  projectWrites.set(userId, recent);
}

export function __resetRateLimitsForTests(): void {
  inFlight.clear();
  projectWrites.clear();
}

function rateLimited(
  oldestAt: string | undefined,
  now: number,
  windowMs: number,
): ApiError {
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil(((oldestAt ? Date.parse(oldestAt) : now + 1000) + windowMs - now) / 1000),
  );
  return new ApiError(
    'RATE_LIMITED',
    API_ERROR_STATUS.RATE_LIMITED,
    'Batas penggunaan tercapai. Silakan coba lagi nanti.',
    true,
    { retryAfterSeconds },
  );
}

async function readLogWindow(
  identityColumn: 'user_id' | 'client_key',
  identity: string,
  since: string,
): Promise<LogWindow> {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from('generation_logs')
    .select('created_at', { count: 'exact', head: true })
    .eq(identityColumn, identity)
    .gte('created_at', since);
  if (error || count === null) {
    throw new ApiError(
      'INTERNAL_ERROR',
      API_ERROR_STATUS.INTERNAL_ERROR,
      'Batas penggunaan tidak dapat diperiksa. Silakan coba lagi.',
      true,
    );
  }
  if (count === 0) return { count, oldestAt: undefined };

  const { data, error: oldestError } = await admin
    .from('generation_logs')
    .select('created_at')
    .eq(identityColumn, identity)
    .gte('created_at', since)
    .order('created_at', { ascending: true })
    .limit(1);
  if (oldestError) {
    throw new ApiError(
      'INTERNAL_ERROR',
      API_ERROR_STATUS.INTERNAL_ERROR,
      'Batas penggunaan tidak dapat diperiksa. Silakan coba lagi.',
      true,
    );
  }
  return { count, oldestAt: data?.[0]?.created_at };
}
