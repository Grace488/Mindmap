import { limits } from '@/config/limits';
import { AppError } from '@/lib/errors';

interface WindowCounter {
  count: number;
  resetAtMs: number;
}

const memoryBuckets = new Map<string, WindowCounter>();
const inFlightRequests = new Map<string, Promise<unknown>>();
const MAX_MEMORY_BUCKETS = 10_000;
let memoryRequestCount = 0;

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

function checkInMemoryWindow(key: string, maxRequests: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  memoryRequestCount += 1;
  if (memoryRequestCount % 128 === 0) {
    for (const [bucketKey, bucket] of memoryBuckets) {
      if (now >= bucket.resetAtMs) memoryBuckets.delete(bucketKey);
    }
  }
  if (!memoryBuckets.has(key) && memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
    throw new AppError(
      'RATE_LIMIT_UNAVAILABLE',
      'Penyimpanan batas permintaan lokal sedang penuh. Coba lagi sebentar lagi.',
    );
  }

  const existing = memoryBuckets.get(key);

  if (!existing || now >= existing.resetAtMs) {
    memoryBuckets.set(key, { count: 1, resetAtMs: now + windowMs });
    return {
      allowed: true,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000));
    return {
      allowed: false,
      limit: maxRequests,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000)),
  };
}

async function checkUpstashWindow(
  key: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<RateLimitResult | null> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!redisUrl || !redisToken) {
    if (process.env.NODE_ENV === 'production') {
      throw new AppError(
        'RATE_LIMIT_UNAVAILABLE',
        'Rate limiter terdistribusi wajib dikonfigurasi untuk production.',
      );
    }
    return null;
  }

  try {
    const pipelineResponse = await fetch(`${redisUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redisToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', key],
        ['EXPIRE', key, windowSeconds, 'NX'],
        ['TTL', key],
      ]),
      signal: AbortSignal.timeout(3000),
    });

    if (!pipelineResponse.ok) {
      throw new Error(`Upstash returned HTTP ${pipelineResponse.status}.`);
    }

    const results = (await pipelineResponse.json()) as Array<{ result?: number }>;
    const count = Number(results[0]?.result);
    const ttlValue = Number(results[2]?.result);
    if (!Number.isSafeInteger(count) || count < 1 || !Number.isFinite(ttlValue) || ttlValue < 0) {
      throw new Error('Upstash returned an invalid rate-limit response.');
    }
    const ttl = Math.max(1, ttlValue);

    return {
      allowed: count <= maxRequests,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - count),
      retryAfterSeconds: ttl,
    };
  } catch (err) {
    throw new AppError(
      'RATE_LIMIT_UNAVAILABLE',
      'Rate limiter terdistribusi sedang tidak tersedia. Coba lagi sebentar lagi.',
      { cause: err },
    );
  }
}

async function enforceWindow(
  key: string,
  maxRequests: number,
  windowSeconds: number,
  scopeLabel: string,
): Promise<void> {
  const upstashResult = await checkUpstashWindow(key, maxRequests, windowSeconds);
  const result = upstashResult ?? checkInMemoryWindow(key, maxRequests, windowSeconds * 1000);

  if (!result.allowed) {
    throw new AppError(
      'RATE_LIMITED',
      `Batas pemakaian ${scopeLabel} tercapai. Silakan tunggu ${result.retryAfterSeconds} detik lalu coba lagi.`,
      {
        headers: { 'Retry-After': String(result.retryAfterSeconds) },
        details: {
          limit: result.limit,
          retryAfterSeconds: result.retryAfterSeconds,
          scope: scopeLabel,
        },
      },
    );
  }
}

/**
 * Memeriksa batas pemakaian AI per pengguna (per menit dan kuota harian) untuk /api/generate dan /api/expand.
 */
export async function checkAiRateLimit(userId: string): Promise<void> {
  const minuteBucket = Math.floor(Date.now() / 60_000);
  const dayKey = new Date().toISOString().slice(0, 10);

  await enforceWindow(
    `rl:ai:min:${userId}:${minuteBucket}`,
    limits.rateLimitAiPerMinute,
    60,
    'AI per menit',
  );

  await enforceWindow(
    `rl:ai:day:${userId}:${dayKey}`,
    limits.rateLimitAiDaily,
    86_400,
    'kuota harian AI',
  );
}

/**
 * Memeriksa batas permintaan umum per pengguna untuk endpoint CRUD proyek.
 */
export async function checkGeneralRateLimit(userId: string): Promise<void> {
  const minuteBucket = Math.floor(Date.now() / 60_000);
  await enforceWindow(
    `rl:gen:min:${userId}:${minuteBucket}`,
    limits.rateLimitGeneralPerMinute,
    60,
    'permintaan per menit',
  );
}

/**
 * Mencegah permintaan ganda paralel ketika tombol Generate ditekan dua kali berturut-turut.
 */
export async function deduplicateInFlight<T>(key: string, work: () => Promise<T>): Promise<T> {
  const active = inFlightRequests.get(key) as Promise<T> | undefined;
  if (active) {
    return active;
  }

  const promise = work().finally(() => {
    inFlightRequests.delete(key);
  });

  inFlightRequests.set(key, promise);
  return promise;
}

/**
 * Helper khusus pengujian untuk mereset state rate limiter in-memory.
 */
export function __resetRateLimitForTests(): void {
  memoryBuckets.clear();
  inFlightRequests.clear();
  memoryRequestCount = 0;
}
