import { ZodError } from 'zod';

export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'INPUT_TOO_LONG',
  'RATE_LIMITED',
  'LLM_TIMEOUT',
  'LLM_UNAVAILABLE',
  'LLM_INVALID_OUTPUT',
  'DB_ERROR',
  'INTERNAL_ERROR',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export const ERROR_STATUS_MAP: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INPUT_TOO_LONG: 413,
  RATE_LIMITED: 429,
  LLM_TIMEOUT: 504,
  LLM_UNAVAILABLE: 502,
  LLM_INVALID_OUTPUT: 502,
  DB_ERROR: 500,
  INTERNAL_ERROR: 500,
};

export const DEFAULT_ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_ERROR: 'Data permintaan tidak valid.',
  UNAUTHORIZED: 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.',
  FORBIDDEN: 'Anda tidak memiliki izin untuk mengakses sumber daya ini.',
  NOT_FOUND: 'Data yang diminta tidak ditemukan.',
  INPUT_TOO_LONG: 'Ukuran atau panjang input melebihi batas yang diizinkan.',
  RATE_LIMITED: 'Terlalu banyak permintaan. Silakan coba lagi beberapa saat lagi.',
  LLM_TIMEOUT: 'Layanan AI melebihi batas waktu pemrosesan. Silakan coba lagi.',
  LLM_UNAVAILABLE: 'Layanan AI sedang tidak tersedia. Silakan coba lagi nanti.',
  LLM_INVALID_OUTPUT: 'Layanan AI menghasilkan format yang tidak valid. Silakan coba lagi.',
  DB_ERROR: 'Terjadi kesalahan pada penyimpanan data. Silakan coba lagi.',
  INTERNAL_ERROR: 'Terjadi kesalahan internal pada server.',
};

export interface AppErrorOptions {
  details?: Record<string, unknown>;
  headers?: Record<string, string>;
  cause?: unknown;
}

/**
 * Error aplikasi terstandar dengan kode error, HTTP status, dan pesan bahasa Indonesia.
 */
export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details: Record<string, unknown>;
  public readonly headers?: Record<string, string>;

  constructor(code: ErrorCode, message?: string, options?: AppErrorOptions) {
    super(message ?? DEFAULT_ERROR_MESSAGES[code], { cause: options?.cause });
    this.name = 'AppError';
    this.code = code;
    this.statusCode = ERROR_STATUS_MAP[code];
    this.details = options?.details ?? {};
    this.headers = options?.headers;
  }
}

/**
 * Mengonversi error apa pun menjadi AppError terstandar tanpa membocorkan detail internal.
 */
export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) {
    return err;
  }

  if (err instanceof ZodError) {
    const issues = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
      code: issue.code,
    }));
    return new AppError('VALIDATION_ERROR', 'Validasi input gagal.', {
      details: { issues },
      cause: err,
    });
  }

  if (err instanceof SyntaxError) {
    return new AppError('VALIDATION_ERROR', 'Format JSON pada body permintaan tidak valid.', {
      cause: err,
    });
  }

  return new AppError('INTERNAL_ERROR', undefined, { cause: err });
}
