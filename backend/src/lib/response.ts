import { NextResponse } from 'next/server';
import { AppError, ErrorCode, toAppError } from './errors';

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiErrorPayload {
  code: ErrorCode;
  message: string;
  details: Record<string, unknown>;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorPayload;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

/**
 * Membuat respons JSON sukses terstandar.
 */
export function ok<T>(data: T, init?: number | ResponseInit): NextResponse<ApiSuccessResponse<T>> {
  const responseInit: ResponseInit =
    typeof init === 'number' ? { status: init } : (init ?? { status: 200 });

  return NextResponse.json(
    {
      success: true,
      data,
    },
    responseInit,
  );
}

/**
 * Membuat respons JSON gagal terstandar dari AppError atau error tak terduga.
 */
export function fail(error: unknown, init?: ResponseInit): NextResponse<ApiErrorResponse> {
  const appError: AppError = toAppError(error);
  const mergedHeaders = new Headers(init?.headers);

  if (appError.headers) {
    for (const [key, value] of Object.entries(appError.headers)) {
      mergedHeaders.set(key, value);
    }
  }

  return NextResponse.json(
    {
      success: false,
      error: {
        code: appError.code,
        message: appError.message,
        details: appError.details,
      },
    },
    {
      ...init,
      status: appError.statusCode,
      headers: mergedHeaders,
    },
  );
}
