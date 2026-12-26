import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  env: {
    RATE_HASH_SALT: 'test-rate-limit-salt',
    RATE_AI_USER_PER_MIN: 2,
    RATE_AI_USER_PER_DAY: 3,
    RATE_AI_GUEST_PER_MIN: 1,
    RATE_AI_GUEST_PER_DAY: 2,
    RATE_AI_MAX_INFLIGHT: 2,
    RATE_PROJECT_WRITE_PER_MIN: 2,
  },
  counters: new Map<string, number>(),
  inserted: [] as Array<Record<string, unknown>>,
  rpcError: null as { message: string } | null,
  throwOnAdmin: false,
}));

const adminClient = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/server/env', () => ({
  getServerEnv: () => state.env,
}));
vi.mock('@/lib/server/supabase', () => ({
  createAdminClient: () => {
    if (state.throwOnAdmin) throw new Error('secret admin error');
    return adminClient;
  },
}));

import { logOperation } from '@/lib/server/generation-log';
import { ApiError } from '@/lib/server/errors';
import {
  __resetRateLimitsForTests,
  acquireInFlight,
  checkAiRateLimit,
  checkProjectWriteLimit,
} from '@/lib/server/rate-limit';

describe('server rate limits and generation log', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'));
    state.env.RATE_AI_GUEST_PER_MIN = 1;
    state.counters.clear();
    state.inserted = [];
    state.rpcError = null;
    state.throwOnAdmin = false;
    adminClient.rpc.mockReset().mockImplementation(
      async (
        _functionName: string,
        args: {
          p_identity_hash: string;
          p_scope: string;
          p_max_requests: number;
          p_window_seconds: number;
        },
      ) => {
        const bucket = Math.floor(Date.now() / (args.p_window_seconds * 1000));
        const counterKey = `${args.p_identity_hash}:${args.p_scope}:${bucket}`;
        const count = (state.counters.get(counterKey) ?? 0) + 1;
        state.counters.set(counterKey, count);
        return {
          data: [{
            allowed: count <= args.p_max_requests,
            retry_after_seconds: Math.max(
              1,
              Math.ceil(
                ((bucket + 1) * args.p_window_seconds * 1000 - Date.now()) / 1000,
              ),
            ),
          }],
          error: state.rpcError,
        };
      },
    );
    adminClient.from.mockImplementation(() => ({
      insert: vi.fn((entry: Record<string, unknown>) => {
        state.inserted.push(entry);
        return Promise.resolve({ error: null });
      }),
    }));
    __resetRateLimitsForTests();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('uses atomic RPC windows and hashes account and guest identities', async () => {
    const user = { id: 'private-user-id' } as never;
    await checkAiRateLimit({ user }, 'guest-client-hash');
    await checkAiRateLimit({ user }, 'guest-client-hash');

    await expect(checkAiRateLimit({ user }, 'guest-client-hash')).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      extra: { retryAfterSeconds: 60 },
    });
    await checkAiRateLimit({ user: null }, 'guest-client-hash');

    const calls = adminClient.rpc.mock.calls;
    expect(calls).toHaveLength(7);
    expect(calls[0]?.[0]).toBe('consume_api_rate_limit');
    expect(calls[0]?.[1]).toMatchObject({
      p_scope: 'ai_minute',
      p_max_requests: 2,
      p_window_seconds: 60,
    });
    expect(calls[0]?.[1].p_identity_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(calls[0]?.[1].p_identity_hash).not.toContain('private-user-id');
    expect(calls[5]?.[1].p_identity_hash).not.toBe(calls[0]?.[1].p_identity_hash);
    expect(calls[5]?.[1].p_identity_hash).not.toContain('guest-client-hash');
  });

  it('enforces guest daily limits with the stored retry interval', async () => {
    state.env.RATE_AI_GUEST_PER_MIN = 10;
    const guest = { user: null };
    await checkAiRateLimit(guest, 'guest-hash');
    await checkAiRateLimit(guest, 'guest-hash');

    await expect(checkAiRateLimit(guest, 'guest-hash')).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      extra: { retryAfterSeconds: 43200 },
    });
  });

  it('limits project writes across calls and fails closed on RPC errors', async () => {
    await checkProjectWriteLimit('user-4');
    await checkProjectWriteLimit('user-4');
    await expect(checkProjectWriteLimit('user-4')).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      extra: { retryAfterSeconds: 60 },
    });

    state.rpcError = { message: 'database internals must stay private' };
    await expect(checkProjectWriteLimit('user-5')).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
      status: 500,
    });
  });

  it('limits in-flight work and always permits release only once', () => {
    const releaseOne = acquireInFlight('user-3');
    const releaseTwo = acquireInFlight('user-3');
    expect(() => acquireInFlight('user-3')).toThrow(ApiError);
    releaseOne();
    releaseOne();
    expect(() => acquireInFlight('user-3')).not.toThrow();
    releaseTwo();
  });

  it('writes only whitelisted log fields, ignoring text and prompt properties', async () => {
    const inputWithUntrustedFields = {
      operation: 'generate',
      status: 'success',
      userId: 'user-5',
      meta: { model: 'mock', durationMs: 12, nodeCount: 3 },
      text: 'private user text',
      prompt: 'private prompt',
    } as const;
    await logOperation(inputWithUntrustedFields);

    expect(state.inserted).toHaveLength(1);
    expect(state.inserted[0]).not.toHaveProperty('text');
    expect(state.inserted[0]).not.toHaveProperty('prompt');
    expect(state.inserted[0]).toMatchObject({
      operation_type: 'generate',
      model_name: 'mock',
      duration_ms: 12,
      node_count: 3,
    });
  });

  it('does not fail the request when log storage throws and logs only a request id', async () => {
    state.throwOnAdmin = true;
    const logger = vi.mocked(console.warn);

    await expect(
      logOperation({ operation: 'expand', status: 'error', errorCode: 'AI_TIMEOUT' }),
    ).resolves.toBeUndefined();

    expect(logger).toHaveBeenCalledTimes(1);
    expect(String(logger.mock.calls[0]?.[0])).not.toContain('secret admin error');
  });
});
