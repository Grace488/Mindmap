import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isAiError, type AiError } from '@mindmap-ai/ai-layer';
import { ZodError } from 'zod';
import { API_ERROR_STATUS, ApiError, type ApiErrorCode } from './errors';

interface ApiSuccess<T> {
  ok: true;
  data: T;
}

interface ApiFailure {
  ok: false;
  error: {
    code: ApiErrorCode;
    message: string;
    retryable: boolean;
    fields?: Array<{ path: string; code?: string }>;
    retryAfterSeconds?: number;
  };
}

export function requestId(): string {
  return randomUUID();
}

function responseHeaders(init?: ResponseInit): Headers {
  const headers = new Headers(init?.headers);
  headers.set('X-Request-Id', headers.get('X-Request-Id') ?? requestId());
  return headers;
}

export function ok<T>(data: T, init?: ResponseInit): NextResponse<ApiSuccess<T>> {
  return NextResponse.json(
    { ok: true, data },
    { ...init, headers: responseHeaders(init) },
  );
}

export function mapAiError(error: AiError): ApiError {
  const status = API_ERROR_STATUS[error.code];
  return new ApiError(error.code, status, error.userMessage, error.retryable);
}

export function toErrorResponse(error: unknown, id = requestId()): NextResponse<ApiFailure> {
  let apiError: ApiError;
  let fields: ApiFailure['error']['fields'];

  if (error instanceof ApiError) {
    apiError = error;
    fields = error.extra.fields;
  } else if (isAiError(error)) {
    apiError = mapAiError(error);
  } else if (error instanceof ZodError) {
    fields = error.issues.map((issue) => ({
      path: issue.path.map(String).join('.'),
      code: issue.code,
    }));
    apiError = new ApiError(
      'VALIDATION_ERROR',
      API_ERROR_STATUS.VALIDATION_ERROR,
      'Data permintaan tidak valid. Periksa kembali isian Anda.',
      false,
    );
  } else {
    const errorName = error instanceof Error ? error.name : typeof error;
    console.error(JSON.stringify({ requestId: id, errorName }));
    apiError = new ApiError(
      'INTERNAL_ERROR',
      API_ERROR_STATUS.INTERNAL_ERROR,
      'Terjadi kesalahan internal. Silakan coba lagi nanti.',
      true,
    );
  }

  const headers = new Headers({
    'X-Request-Id': id,
    'Cache-Control': 'no-store',
  });
  if (apiError.extra.retryAfterSeconds !== undefined) {
    headers.set('Retry-After', String(apiError.extra.retryAfterSeconds));
  }

  return NextResponse.json(
    {
      ok: false,
      error: {
        code: apiError.code,
        message: apiError.message,
        retryable: apiError.retryable,
        ...(fields ? { fields } : {}),
        ...(apiError.extra.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: apiError.extra.retryAfterSeconds }
          : {}),
      },
    },
    { status: apiError.status, headers },
  );
}
