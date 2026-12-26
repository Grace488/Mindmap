import 'server-only';
import { createHmac } from 'node:crypto';
import type { User } from '@supabase/supabase-js';
import { getServerEnv } from './env';
import { API_ERROR_STATUS, ApiError } from './errors';
import { createAdminClient } from './supabase';

interface RateAuth {
  user: User | null;
}

const inFlight = new Map<string, number>();

export async function checkAiRateLimit(auth: RateAuth, hashedClientKey: string): Promise<void> {
  const env = getServerEnv();
  const isUser = auth.user !== null;
  const identity = hashIdentity(
    isUser ? 'user' : 'guest',
    auth.user?.id ?? hashedClientKey,
  );
  const minuteLimit = isUser ? env.RATE_AI_USER_PER_MIN : env.RATE_AI_GUEST_PER_MIN;
  const dayLimit = isUser ? env.RATE_AI_USER_PER_DAY : env.RATE_AI_GUEST_PER_DAY;

  await consumeLimit(identity, 'ai_minute', minuteLimit, 60);
  await consumeLimit(identity, 'ai_day', dayLimit, 86400);
}

export function acquireInFlight(key: string): () => void {
  const maximum = getServerEnv().RATE_AI_MAX_INFLIGHT;
  const active = inFlight.get(key) ?? 0;
  if (active >= maximum) {
    throw rateLimited(1);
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

export async function checkProjectWriteLimit(userId: string): Promise<void> {
  const identity = hashIdentity('user', userId);
  await consumeLimit(
    identity,
    'project_write_minute',
    getServerEnv().RATE_PROJECT_WRITE_PER_MIN,
    60,
  );
}

export function __resetRateLimitsForTests(): void {
  inFlight.clear();
}

async function consumeLimit(
  identityHash: string,
  scope: 'ai_minute' | 'ai_day' | 'project_write_minute',
  maxRequests: number,
  windowSeconds: number,
): Promise<void> {
  const { data, error } = await createAdminClient().rpc('consume_api_rate_limit', {
    p_identity_hash: identityHash,
    p_scope: scope,
    p_max_requests: maxRequests,
    p_window_seconds: windowSeconds,
  });

  if (error) {
    throw new ApiError(
      'INTERNAL_ERROR',
      API_ERROR_STATUS.INTERNAL_ERROR,
      'Batas penggunaan tidak dapat diperiksa. Silakan coba lagi.',
      true,
    );
  }

  const result = Array.isArray(data) ? data[0] : data;
  if (
    typeof result !== 'object' ||
    result === null ||
    !('allowed' in result) ||
    typeof result.allowed !== 'boolean' ||
    !('retry_after_seconds' in result) ||
    typeof result.retry_after_seconds !== 'number'
  ) {
    throw new ApiError(
      'INTERNAL_ERROR',
      API_ERROR_STATUS.INTERNAL_ERROR,
      'Batas penggunaan tidak dapat diperiksa. Silakan coba lagi.',
      true,
    );
  }

  if (!result.allowed) {
    throw rateLimited(Math.max(1, Math.ceil(result.retry_after_seconds)));
  }
}

function hashIdentity(kind: 'user' | 'guest', identity: string): string {
  const salt = getServerEnv().RATE_HASH_SALT ?? 'mindmap-development-rate-limit';
  return createHmac('sha256', salt).update(`${kind}:${identity}`).digest('hex');
}

function rateLimited(retryAfterSeconds: number): ApiError {
  return new ApiError(
    'RATE_LIMITED',
    API_ERROR_STATUS.RATE_LIMITED,
    'Batas penggunaan tercapai. Silakan coba lagi nanti.',
    true,
    { retryAfterSeconds },
  );
}
