import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { parseLimits } from '@/config/limits';
import { AppError, ERROR_STATUS_MAP, toAppError } from '@/lib/errors';
import { getHealthConfiguration } from '@/lib/health';
import { fail, ok } from '@/lib/response';
import { GET as healthGET } from '../../app/api/health/route';

describe('Stage 1 Setup — limits, errors, response, health', () => {
  describe('parseLimits', () => {
    it('menggunakan nilai default saat ENV kosong', () => {
      const parsed = parseLimits({});
      expect(parsed.maxTitleLength).toBe(100);
      expect(parsed.maxTextLength).toBe(8000);
      expect(parsed.maxNodeLabelLength).toBe(120);
      expect(parsed.maxNodeDescLength).toBe(500);
      expect(parsed.maxNodesPerGeneration).toBe(50);
      expect(parsed.maxTreeDepth).toBe(4);
      expect(parsed.expandMinChildren).toBe(3);
      expect(parsed.expandMaxChildren).toBe(6);
      expect(parsed.llmTimeoutMs).toBe(30000);
      expect(parsed.llmMaxRepairAttempts).toBe(1);
      expect(parsed.llmFallbackEnabled).toBe(false);
      expect(parsed.allowedOrigins).toEqual(['http://localhost:3000']);
    });

    it('membaca override dari ENV dengan benar', () => {
      const parsed = parseLimits({
        MAX_TITLE_LENGTH: '80',
        MAX_TEXT_LENGTH: '5000',
        LLM_FALLBACK_ENABLED: 'true',
        ALLOWED_ORIGINS: 'http://localhost:3000, https://mindmap.example.com',
      });
      expect(parsed.maxTitleLength).toBe(80);
      expect(parsed.maxTextLength).toBe(5000);
      expect(parsed.llmFallbackEnabled).toBe(true);
      expect(parsed.allowedOrigins).toEqual([
        'http://localhost:3000',
        'https://mindmap.example.com',
      ]);
    });

    it('menolak nilai ENV yang tidak valid', () => {
      expect(() => parseLimits({ MAX_TEXT_LENGTH: 'bukan-angka' })).toThrow();
      expect(() => parseLimits({ EXPAND_MIN_CHILDREN: '8', EXPAND_MAX_CHILDREN: '3' })).toThrow();
      expect(() => parseLimits({ ALLOWED_ORIGINS: 'bukan-url-valid' })).toThrow();
    });
  });

  describe('AppError & toAppError', () => {
    it('memetakan semua kode error ke status HTTP yang tepat', () => {
      expect(ERROR_STATUS_MAP.VALIDATION_ERROR).toBe(400);
      expect(ERROR_STATUS_MAP.UNAUTHORIZED).toBe(401);
      expect(ERROR_STATUS_MAP.FORBIDDEN).toBe(403);
      expect(ERROR_STATUS_MAP.NOT_FOUND).toBe(404);
      expect(ERROR_STATUS_MAP.INPUT_TOO_LONG).toBe(413);
      expect(ERROR_STATUS_MAP.RATE_LIMITED).toBe(429);
      expect(ERROR_STATUS_MAP.RATE_LIMIT_UNAVAILABLE).toBe(503);
      expect(ERROR_STATUS_MAP.LLM_TIMEOUT).toBe(504);
      expect(ERROR_STATUS_MAP.LLM_UNAVAILABLE).toBe(502);
      expect(ERROR_STATUS_MAP.LLM_INVALID_OUTPUT).toBe(502);
      expect(ERROR_STATUS_MAP.DB_ERROR).toBe(500);
    });

    it('mengonversi ZodError menjadi VALIDATION_ERROR dengan details.issues', () => {
      const schema = z.object({ title: z.string().min(1) });
      const parsed = schema.safeParse({ title: '' });
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        const appErr = toAppError(parsed.error);
        expect(appErr.code).toBe('VALIDATION_ERROR');
        expect(appErr.statusCode).toBe(400);
        expect(Array.isArray(appErr.details.issues)).toBe(true);
      }
    });

    it('menyembunyikan detail error internal termasuk SyntaxError non-request', () => {
      const appErr = toAppError(new Error('secret database password'));
      expect(appErr.code).toBe('INTERNAL_ERROR');
      expect(appErr.statusCode).toBe(500);
      expect(appErr.message).not.toContain('secret');

      const syntaxErr = toAppError(new SyntaxError('Unexpected token in internal parser'));
      expect(syntaxErr.code).toBe('INTERNAL_ERROR');
      expect(syntaxErr.statusCode).toBe(500);
    });
  });

  describe('ok() & fail()', () => {
    it('mengembalikan format respons sukses terstandar', async () => {
      const res = ok({ hello: 'world' }, 201);
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body).toEqual({
        success: true,
        data: { hello: 'world' },
      });
    });

    it('mengembalikan format respons gagal terstandar beserta header', async () => {
      const err = new AppError('RATE_LIMITED', 'Batas permintaan tercapai.', {
        details: { retryAfterSeconds: 30 },
        headers: { 'Retry-After': '30' },
      });
      const res = fail(err);
      expect(res.status).toBe(429);
      expect(res.headers.get('Retry-After')).toBe('30');
      const body = await res.json();
      expect(body).toEqual({
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Batas permintaan tercapai.',
          details: { retryAfterSeconds: 30 },
        },
      });
    });
  });

  describe('GET /api/health', () => {
    it('mengembalikan status ok 200', async () => {
      const res = await healthGET(new Request('http://localhost/api/health'));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(body.data.status).toBe('ok');
      expect(body.data).toEqual({ status: 'ok' });
      expect(res.headers.get('X-Request-Id')).toBeTruthy();
    });

    it('melaporkan dependency yang sudah atau belum dikonfigurasi tanpa mengembalikan secret', () => {
      expect(
        getHealthConfiguration({
          NEXT_PUBLIC_SUPABASE_URL: 'https://project.supabase.co',
          NEXT_PUBLIC_SUPABASE_ANON_KEY: 'public-anon-key',
          LLM_PROVIDER: 'anthropic',
          ANTHROPIC_API_KEY: 'private-api-key',
        }),
      ).toEqual({ supabase: true, aiProvider: 'anthropic', ai: true, mocked: false });

      expect(
        getHealthConfiguration({
          NEXT_PUBLIC_SUPABASE_URL: 'https://your-project-id.supabase.co',
          NEXT_PUBLIC_SUPABASE_ANON_KEY: 'your-supabase-anon-key',
          LLM_PROVIDER: 'openai',
          OPENAI_API_KEY: '',
        }),
      ).toEqual({ supabase: false, aiProvider: 'openai', ai: false, mocked: false });

      expect(
        getHealthConfiguration({
          LLM_API_KEY: 'private-api-key',
        }),
      ).toMatchObject({ aiProvider: 'openai-compatible', ai: true, mocked: false });

      expect(getHealthConfiguration({ MOCK_AI: 'true' })).toMatchObject({
        aiProvider: 'mock',
        ai: true,
        mocked: true,
      });
    });
  });
});
