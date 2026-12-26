import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  env: {
    RATE_AI_USER_PER_MIN: 2,
    RATE_AI_USER_PER_DAY: 3,
    RATE_AI_GUEST_PER_MIN: 1,
    RATE_AI_GUEST_PER_DAY: 2,
    RATE_AI_MAX_INFLIGHT: 2,
    RATE_PROJECT_WRITE_PER_MIN: 2,
  },
  logs: [] as Array<{ user_id?: string; client_key?: string; created_at: string }>,
  inserted: [] as Array<Record<string, unknown>>,
  insertError: null as { message: string } | null,
  throwOnAdmin: false,
}));

const adminClient = vi.hoisted(() => ({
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

function createDatabaseQuery() {
  const filters: Record<string, string> = {};
  let headOnly = false;
  let rowLimit = Number.POSITIVE_INFINITY;
  const query: {
    select: ReturnType<typeof vi.fn>;
    eq: ReturnType<typeof vi.fn>;
    gte: ReturnType<typeof vi.fn>;
    order: ReturnType<typeof vi.fn>;
    limit: ReturnType<typeof vi.fn>;
    insert: ReturnType<typeof vi.fn>;
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => unknown;
  } = {
    select: vi.fn((_columns: string, options?: { head?: boolean }) => {
      headOnly = options?.head === true;
      return query;
    }),
    eq: vi.fn((column: string, value: string) => {
      filters[column] = value;
      return query;
    }),
    gte: vi.fn((column: string, value: string) => {
      filters[column] = value;
      return query;
    }),
    order: vi.fn(() => query),
    limit: vi.fn((value: number) => {
      rowLimit = value;
      return query;
    }),
    insert: vi.fn((value: Record<string, unknown>) => {
      state.inserted.push(value);
      return Promise.resolve({ error: state.insertError });
    }),
    then: (resolve, reject) => {
      const rows = state.logs.filter((row) => {
          const createdAfter = filters.created_at ? Date.parse(filters.created_at) : -Infinity;
          const identityColumn = filters.user_id ? 'user_id' : 'client_key';
          return (
            Date.parse(row.created_at) >= createdAfter &&
            (!filters[identityColumn] || row[identityColumn] === filters[identityColumn])
          );
      });
      return Promise.resolve({
        data: headOnly ? null : rows.slice(0, rowLimit),
        count: rows.length,
        error: null,
      }).then(resolve, reject);
    },
  };
  return query;
}

describe('server rate limits and generation log', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'));
    state.logs = [];
    state.inserted = [];
    state.insertError = null;
    state.throwOnAdmin = false;
    adminClient.from.mockReset().mockImplementation(() => createDatabaseQuery());
    __resetRateLimitsForTests();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('counts failed operations for user and guest limits and returns window retry time', async () => {
    const now = Date.now();
    state.logs = [
      { user_id: 'user-1', created_at: new Date(now - 30_000).toISOString() },
      { user_id: 'user-1', created_at: new Date(now - 10_000).toISOString() },
      { user_id: 'user-1', created_at: new Date(now - 5 * 60 * 60_000).toISOString() },
    ];

    await expect(
      checkAiRateLimit({ user: { id: 'user-1' } as never }, 'guest-hash'),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED', extra: { retryAfterSeconds: 30 } });

    state.logs = [
      { client_key: 'guest-hash', created_at: new Date(now - 5_000).toISOString() },
      { client_key: 'guest-hash', created_at: new Date(now - 2 * 60 * 60_000).toISOString() },
    ];
    await expect(checkAiRateLimit({ user: null }, 'guest-hash')).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      extra: { retryAfterSeconds: 55 },
    });
  });

  it('applies the daily limit with a 24-hour retry interval', async () => {
    const now = Date.now();
    state.logs = [
      { user_id: 'user-2', created_at: new Date(now - 22 * 60 * 60_000).toISOString() },
      { user_id: 'user-2', created_at: new Date(now - 5 * 60 * 60_000).toISOString() },
      { user_id: 'user-2', created_at: new Date(now - 4 * 60 * 60_000).toISOString() },
    ];

    await expect(
      checkAiRateLimit({ user: { id: 'user-2' } as never }, 'unused'),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED', extra: { retryAfterSeconds: 7200 } });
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

  it('limits project writes per user in a rolling minute', () => {
    checkProjectWriteLimit('user-4');
    checkProjectWriteLimit('user-4');
    expect(() => checkProjectWriteLimit('user-4')).toThrow(
      expect.objectContaining({ code: 'RATE_LIMITED' }),
    );
    vi.advanceTimersByTime(60_001);
    expect(() => checkProjectWriteLimit('user-4')).not.toThrow();
  });

  it('writes only whitelisted log fields, ignoring text and prompt properties', async () => {
    const inputWithUntrustedFields = {
      operation: 'generate' as const,
      status: 'success' as const,
      userId: 'user-5',
      meta: { model: 'mock', durationMs: 12, nodeCount: 3 },
      text: 'private user text',
      prompt: 'private prompt',
    };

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
