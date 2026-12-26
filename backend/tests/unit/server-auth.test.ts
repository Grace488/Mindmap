import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

const testState = vi.hoisted(() => ({
  env: {
    ALLOW_GUEST_AI: false,
    RATE_HASH_SALT: 'test-salt',
  },
  cookieClient: { auth: { getUser: vi.fn() } },
  bearerClient: { auth: { getUser: vi.fn() } },
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/server/env', () => ({
  getServerEnv: () => testState.env,
}));
vi.mock('@/lib/server/supabase', () => ({
  createBearerClient: vi.fn(() => testState.bearerClient),
  createCookieClient: vi.fn(async () => testState.cookieClient),
}));

import { createBearerClient, createCookieClient } from '@/lib/server/supabase';
import {
  clientKey,
  getAuth,
  getOwnedProject,
  isUuid,
  requireUser,
  requireUserOrGuest,
} from '@/lib/server/auth';

const request = (headers?: HeadersInit) =>
  new Request('https://local.test/api/projects', { headers });

describe('server auth helpers', () => {
  beforeEach(() => {
    testState.env.ALLOW_GUEST_AI = false;
    testState.env.RATE_HASH_SALT = 'test-salt';
    testState.cookieClient.auth.getUser.mockReset().mockResolvedValue({
      data: { user: null },
      error: null,
    });
    testState.bearerClient.auth.getUser.mockReset().mockResolvedValue({
      data: { user: null },
      error: null,
    });
    vi.mocked(createBearerClient).mockClear();
    vi.mocked(createCookieClient).mockClear();
  });

  it('uses a bearer client before attempting cookie authentication', async () => {
    await getAuth(request({ authorization: 'Bearer access-token-value' }));

    expect(createBearerClient).toHaveBeenCalledWith('access-token-value');
    expect(createCookieClient).not.toHaveBeenCalled();
  });

  it('returns a null user without credentials and requires login for projects', async () => {
    await expect(getAuth(request())).resolves.toMatchObject({ user: null });
    await expect(requireUser(request())).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      status: 401,
    });
  });

  it('does not treat a rejected bearer token as an anonymous guest', async () => {
    testState.bearerClient.auth.getUser.mockResolvedValue({
      data: { user: null },
      error: { message: 'private auth diagnostics' },
    });

    await expect(
      requireUserOrGuest(request({ authorization: 'Bearer invalid-token' })),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });
  });

  it('allows guests only when configured', async () => {
    await expect(requireUserOrGuest(request())).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });

    testState.env.ALLOW_GUEST_AI = true;
    await expect(requireUserOrGuest(request())).resolves.toMatchObject({ user: null });
  });

  it('hashes client addresses consistently without exposing the address', () => {
    const sameIp1 = clientKey(request({ 'x-forwarded-for': '203.0.113.4, 10.0.0.1' }));
    const sameIp2 = clientKey(request({ 'x-forwarded-for': '203.0.113.4' }));
    const otherIp = clientKey(request({ 'x-forwarded-for': '203.0.113.5' }));

    expect(sameIp1).toBe(sameIp2);
    expect(sameIp1).not.toBe(otherIp);
    expect(sameIp1).not.toContain('203.0.113.4');
  });

  it('returns NOT_FOUND for malformed and RLS-hidden project ids', async () => {
    const database = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          })),
        })),
      })),
    } as unknown as SupabaseClient;

    await expect(getOwnedProject(database, 'not-a-uuid')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });
    expect(database.from).not.toHaveBeenCalled();
    await expect(
      getOwnedProject(database, '00000000-0000-4000-8000-000000000000'),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
  });

  it('recognizes only UUID project identifiers', () => {
    expect(isUuid('00000000-0000-4000-8000-000000000000')).toBe(true);
    expect(isUuid('not-a-uuid')).toBe(false);
  });
});
