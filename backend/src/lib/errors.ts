import { ZodError } from 'zod';

export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'INPUT_TOO_LONG',
  'RATE_LIMITED',
  'RATE_LIMIT_UNAVAILABLE',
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
  RATE_LIMIT_UNAVAILABLE: 503,
  LLM_TIMEOUT: 504,
  LLM_UNAVAILABLE: 502,
  LLM_INVALID_OUTPUT: 502,
  DB_ERROR: 500,
  INTERNAL_ERROR: 500,
};

export const DEFAULT_ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_ERROR: 'Data permintaan tidak valid. Periksa kembali isian Anda lalu coba lagi.',
  UNAUTHORIZED:
    'Sesi tidak ditemukan atau telah berakhir. Silakan masuk kembali untuk melanjutkan.',
  FORBIDDEN: 'Anda tidak memiliki izin untuk mengakses atau mengubah proyek ini.',
  NOT_FOUND: 'Data atau proyek yang diminta tidak ditemukan.',
  INPUT_TOO_LONG:
    'Panjang input melebihi batas maksimal yang diizinkan. Ringkas teks Anda lalu coba lagi.',
  RATE_LIMITED: 'Batas pemakaian sementara tercapai. Silakan tunggu beberapa saat lalu coba lagi.',
  RATE_LIMIT_UNAVAILABLE:
    'Layanan pembatasan permintaan sedang tidak tersedia. Silakan coba lagi sebentar lagi.',
  LLM_TIMEOUT: 'Layanan AI melebihi batas waktu pemrosesan. Silakan coba lagi.',
  LLM_UNAVAILABLE: 'Layanan AI sedang tidak tersedia. Silakan coba lagi beberapa saat lagi.',
  LLM_INVALID_OUTPUT:
    'Layanan AI menghasilkan format mind map yang tidak valid. Silakan coba lagi.',
  DB_ERROR: 'Gagal menyimpan atau mengambil data dari database. Silakan coba lagi.',
  INTERNAL_ERROR: 'Terjadi kesalahan internal pada server. Silakan coba lagi nanti.',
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
    const firstMessage = err.issues[0]?.message;
    const message = firstMessage
      ? `Validasi input gagal: ${firstMessage}`
      : 'Validasi input gagal. Periksa kembali data yang dikirim.';

    return new AppError('VALIDATION_ERROR', message, {
      details: { issues },
      cause: err,
    });
  }

  return new AppError('INTERNAL_ERROR', undefined, { cause: err });
}
