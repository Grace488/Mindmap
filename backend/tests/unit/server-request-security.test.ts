import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  allowedOrigins: ['https://frontend.example'],
}));

vi.mock('@/lib/server/env', () => ({
  getServerEnv: () => ({ ALLOWED_ORIGINS: state.allowedOrigins }),
}));

import { withApi } from '@/lib/server/with-api';

describe('request security middleware', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects an unapproved cookie Origin and accepts same/allow-listed origins', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const handler = withApi(() => new Response('ok'));
    const blocked = await handler(
      new Request('https://api.example/api/projects', {
        method: 'POST',
        headers: {
          Origin: 'https://attacker.example',
          'Content-Type': 'application/json',
        },
        body: '{}',
      }),
    );
    expect(blocked.status).toBe(403);
    expect((await blocked.json()).error.code).toBe('FORBIDDEN');

    const allowed = await handler(
      new Request('https://api.example/api/projects', {
        method: 'POST',
        headers: {
          Origin: 'https://frontend.example',
          'Content-Type': 'application/json',
        },
        body: '{}',
      }),
    );
    expect(allowed.status).toBe(200);

    const sameOrigin = await handler(
      new Request('https://api.example/api/projects', {
        method: 'DELETE',
        headers: { Origin: 'https://api.example' },
      }),
    );
    expect(sameOrigin.status).toBe(200);
  });

  it('allows a foreign Origin with Bearer auth, but still requires JSON content type', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const handler = withApi(() => new Response('ok'));
    const bearerRequest = await handler(
      new Request('https://api.example/api/projects', {
        method: 'POST',
        headers: {
          Origin: 'https://attacker.example',
          Authorization: 'Bearer access-token',
          'Content-Type': 'application/json; charset=utf-8',
        },
        body: '{}',
      }),
    );
    expect(bearerRequest.status).toBe(200);

    const wrongContentType = await handler(
      new Request('https://api.example/api/projects', {
        method: 'PATCH',
        headers: {
          Authorization: 'Bearer access-token',
          'Content-Type': 'text/plain',
        },
        body: '{}',
      }),
    );
    expect(wrongContentType.status).toBe(400);
    expect((await wrongContentType.json()).error.code).toBe('VALIDATION_ERROR');
  });
});
