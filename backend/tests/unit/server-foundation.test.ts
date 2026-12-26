import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

vi.mock('server-only', () => ({}));

import { AiError, type AiErrorCode } from '@mindmap-ai/ai-layer';
import { API_ERROR_STATUS, ApiError, type ApiErrorCode } from '@/lib/server/errors';
import { getServerEnv, parseServerEnv } from '@/lib/server/env';
import { mapAiError, ok, toErrorResponse } from '@/lib/server/http';
import { readJson } from '@/lib/server/validate';
import { withApi } from '@/lib/server/with-api';

const supabaseEnvironment = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://project.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'public-key',
  SUPABASE_SERVICE_ROLE_KEY: 'server-key',
};

describe('server environment', () => {
  it('uses defaults and requires a hash salt in production', () => {
    const parsed = parseServerEnv(supabaseEnvironment);
    expect(parsed.ALLOW_GUEST_AI).toBe(false);
    expect(parsed.RATE_HASH_SALT).toBeUndefined();
    expect(() =>
      parseServerEnv({
        ...supabaseEnvironment,
        NODE_ENV: 'production',
      }),
    ).toThrow('RATE_HASH_SALT');
  });

  it('reports invalid variable names without their values', () => {
    expect(() =>
      parseServerEnv({
        ...supabaseEnvironment,
        SUPABASE_SERVICE_ROLE_KEY: 'never-print-this',
        NEXT_PUBLIC_SUPABASE_URL: 'not-a-url',
      }),
    ).toThrow('NEXT_PUBLIC_SUPABASE_URL');
  });

  it('parses the environment lazily and caches the result', () => {
    const original = process.env.ALLOW_GUEST_AI;
    const originalOrigins = process.env.ALLOWED_ORIGINS;
    process.env.NEXT_PUBLIC_SUPABASE_URL = supabaseEnvironment.NEXT_PUBLIC_SUPABASE_URL;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = supabaseEnvironment.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    process.env.SUPABASE_SERVICE_ROLE_KEY = supabaseEnvironment.SUPABASE_SERVICE_ROLE_KEY;
    process.env.ALLOW_GUEST_AI = 'true';
    process.env.ALLOWED_ORIGINS = 'https://frontend.example';
    const first = getServerEnv();
    process.env.ALLOW_GUEST_AI = 'false';
    const second = getServerEnv();
    expect(first).toBe(second);
    expect(second.ALLOW_GUEST_AI).toBe(true);

    if (original === undefined) delete process.env.ALLOW_GUEST_AI;
    else process.env.ALLOW_GUEST_AI = original;
    if (originalOrigins === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = originalOrigins;
  });
});

describe('API errors and response envelope', () => {
  it('uses the documented HTTP status for every API error code', async () => {
    for (const [code, status] of Object.entries(API_ERROR_STATUS) as [
      ApiErrorCode,
      number,
    ][]) {
      const response = toErrorResponse(
        new ApiError(code, status, 'Pesan aman.', false),
        'request-id',
      );
      const body = await response.json();
      expect(response.status).toBe(status);
      expect(body).toMatchObject({
        ok: false,
        error: { code, message: 'Pesan aman.', retryable: false },
      });
    }
  });

  it.each<AiErrorCode>([
    'INPUT_EMPTY',
    'INPUT_TOO_LONG',
    'TITLE_TOO_LONG',
    'EXPAND_INVALID_NODE',
    'AI_RATE_LIMIT',
    'AI_TIMEOUT',
    'AI_UNAVAILABLE',
    'AI_EMPTY_RESPONSE',
    'AI_INVALID_OUTPUT',
  ])('maps AI error %s without internal diagnostics', async (code) => {
    const error = new AiError(code, 'private internal detail');
    const mapped = mapAiError(error);
    const response = toErrorResponse(error, 'request-id');
    const body = await response.text();

    expect(mapped.status).toBe(API_ERROR_STATUS[code]);
    expect(body).not.toContain('private internal detail');
    expect(body).toContain(error.userMessage);
  });

  it('adds a request id to successful responses', () => {
    const response = ok({ status: 'ok' });
    expect(response.headers.get('X-Request-Id')).toBeTruthy();
  });

  it('returns safe validation fields and does not expose raw error messages', async () => {
    const schema = z.string().superRefine((value, context) => {
      context.addIssue({ code: 'custom', message: `Nilai rahasia: ${value}` });
    });
    const result = schema.safeParse('secret input');
    if (result.success) throw new Error('Test schema unexpectedly passed.');
    const response = toErrorResponse(result.error, 'request-id');
    const body = await response.json();

    expect(body.error.fields).toEqual([{ path: '', code: 'custom' }]);
    expect(JSON.stringify(body)).not.toContain('secret input');
    expect(JSON.stringify(body)).not.toContain('Nilai rahasia');
  });

  it('does not log the raw message or stack for unknown errors', async () => {
    const logger = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = toErrorResponse(new Error('secret prompt text'), 'request-id');

    expect(await response.text()).not.toContain('secret prompt text');
    expect(logger).toHaveBeenCalledWith(
      JSON.stringify({ requestId: 'request-id', errorName: 'Error' }),
    );
  });
});

describe('readJson', () => {
  it('parses valid JSON and rejects a body over the byte limit', async () => {
    const validRequest = new Request('https://local.test/api', {
      method: 'POST',
      body: JSON.stringify({ text: 'ok' }),
    });
    await expect(readJson(validRequest, 32)).resolves.toEqual({ text: 'ok' });

    const largeRequest = new Request('https://local.test/api', {
      method: 'POST',
      body: JSON.stringify({ text: 'too long' }),
    });
    await expect(readJson(largeRequest, 4)).rejects.toMatchObject({
      code: 'PAYLOAD_TOO_LARGE',
      status: 413,
    });
  });

  it('rejects malformed JSON with a validation error', async () => {
    const request = new Request('https://local.test/api', {
      method: 'POST',
      body: '{invalid',
    });
    await expect(readJson(request, 32)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });
  });
});

describe('withApi', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('adds a request id, disables caching, and omits query strings from logs', async () => {
    const logger = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const handler = withApi(() => ok({ status: 'ok' }));
    const response = await handler(
      new Request('https://local.test/api/health?text=secret-user-text'),
    );

    expect(response.headers.get('X-Request-Id')).toBeTruthy();
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(logger.mock.calls[0]?.[0]).not.toContain('secret-user-text');
  });
});
