import { afterEach, describe, expect, it, vi } from 'vitest';
import { __resetRateLimitForTests, checkGeneralRateLimit } from '@/lib/rate-limit';

const originalRedisUrl = process.env.UPSTASH_REDIS_REST_URL;
const originalRedisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
const originalFetch = globalThis.fetch;

afterEach(() => {
  __resetRateLimitForTests();
  vi.unstubAllEnvs();
  if (originalRedisUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
  else process.env.UPSTASH_REDIS_REST_URL = originalRedisUrl;
  if (originalRedisToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
  else process.env.UPSTASH_REDIS_REST_TOKEN = originalRedisToken;
  globalThis.fetch = originalFetch;
  vi.useRealTimers();
});

describe('rate limiter', () => {
  it('gagal tertutup di production tanpa konfigurasi Upstash', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    await expect(checkGeneralRateLimit('user-1')).rejects.toMatchObject({
      code: 'RATE_LIMIT_UNAVAILABLE',
      statusCode: 503,
    });
  });

  it('tidak kembali diam-diam ke memory ketika Upstash gagal', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.test';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('network unavailable'));

    await expect(checkGeneralRateLimit('user-1')).rejects.toMatchObject({
      code: 'RATE_LIMIT_UNAVAILABLE',
      statusCode: 503,
    });
  });

  it('membersihkan bucket in-memory yang sudah kedaluwarsa sebelum menolak kapasitas', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    for (let index = 0; index < 10_000; index += 1) {
      await checkGeneralRateLimit(`user-${index}`);
    }

    vi.setSystemTime(new Date('2026-01-01T00:02:00.000Z'));
    let cleanedAndAllowed = false;
    for (let index = 0; index < 128 && !cleanedAndAllowed; index += 1) {
      try {
        await checkGeneralRateLimit(`new-user-${index}`);
        cleanedAndAllowed = true;
      } catch (error) {
        expect(error).toMatchObject({ code: 'RATE_LIMIT_UNAVAILABLE' });
      }
    }
    expect(cleanedAndAllowed).toBe(true);
  });
});
