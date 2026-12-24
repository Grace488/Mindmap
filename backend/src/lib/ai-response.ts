import { NextResponse } from 'next/server';
import { isAiError, type AiErrorCode } from '@mindmap-ai/ai-layer';
import { AppError } from '@/lib/errors';

const AI_ERROR_STATUS: Record<AiErrorCode, number> = {
  INPUT_EMPTY: 400,
  INPUT_TOO_LONG: 413,
  TITLE_TOO_LONG: 400,
  AI_RATE_LIMIT: 429,
  AI_TIMEOUT: 504,
  AI_UNAVAILABLE: 502,
  AI_EMPTY_RESPONSE: 502,
  AI_INVALID_OUTPUT: 502,
  EXPAND_INVALID_NODE: 400,
};

interface AiApiError {
  code: string;
  message: string;
  retryable: boolean;
}

function normalizeAiError(error: unknown): { payload: AiApiError; status: number } {
  if (isAiError(error)) {
    return {
      payload: {
        code: error.code,
        message: error.userMessage,
        retryable: error.retryable,
      },
      status: AI_ERROR_STATUS[error.code],
    };
  }

  if (error instanceof AppError) {
    if (error.code === 'RATE_LIMITED') {
      return {
        payload: { code: 'AI_RATE_LIMIT', message: error.message, retryable: true },
        status: 429,
      };
    }
    if (error.code === 'RATE_LIMIT_UNAVAILABLE') {
      return {
        payload: {
          code: 'AI_UNAVAILABLE',
          message: error.message,
          retryable: true,
        },
        status: 503,
      };
    }
    if (error.code === 'UNAUTHORIZED') {
      return {
        payload: { code: 'UNAUTHORIZED', message: error.message, retryable: false },
        status: 401,
      };
    }
    if (error.code === 'INPUT_TOO_LONG') {
      return {
        payload: { code: error.code, message: error.message, retryable: false },
        status: 400,
      };
    }
    if (error.code === 'VALIDATION_ERROR') {
      return {
        payload: { code: error.code, message: error.message, retryable: false },
        status: 400,
      };
    }
    return {
      payload: {
        code: error.code,
        message: error.message,
        retryable: error.statusCode >= 500,
      },
      status: error.statusCode,
    };
  }

  console.error('[ai-api] Unexpected AI route failure.');
  return {
    payload: {
      code: 'AI_UNAVAILABLE',
      message: 'Terjadi kesalahan. Silakan coba lagi.',
      retryable: true,
    },
    status: 500,
  };
}

export function aiFailure(error: unknown): NextResponse {
  const { payload, status } = normalizeAiError(error);
  const headers = error instanceof AppError ? error.headers : undefined;
  return NextResponse.json({ ok: false, error: payload }, { status, headers });
}

export function aiSuccess<T>(data: T): NextResponse {
  return NextResponse.json({ ok: true, data });
}
