import { NextRequest } from 'next/server';
import { limits } from '@/config/limits';
import { AppError } from './errors';

/**
 * Membaca dan mem-parsing JSON body request dengan pemeriksaan Content-Type dan batas ukuran (maks 1 MB).
 */
export async function parseJsonBody(req: NextRequest): Promise<unknown> {
  const contentType = req.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Header Content-Type harus application/json. Perbaiki header permintaan lalu coba lagi.',
    );
  }

  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > limits.maxRequestBodyBytes) {
      throw new AppError(
        'INPUT_TOO_LONG',
        `Ukuran body permintaan melebihi batas ${limits.maxRequestBodyBytes} byte. Kurangi ukuran data lalu coba lagi.`,
        { details: { maxBytes: limits.maxRequestBodyBytes } },
      );
    }
  }

  const rawText = await req.text();
  const actualBytes = new TextEncoder().encode(rawText).byteLength;

  if (actualBytes > limits.maxRequestBodyBytes) {
    throw new AppError(
      'INPUT_TOO_LONG',
      `Ukuran body permintaan melebihi batas ${limits.maxRequestBodyBytes} byte. Kurangi ukuran data lalu coba lagi.`,
      { details: { maxBytes: limits.maxRequestBodyBytes } },
    );
  }

  if (rawText.trim().length === 0) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Body permintaan JSON tidak boleh kosong. Kirim payload JSON yang valid.',
    );
  }

  try {
    return JSON.parse(rawText) as unknown;
  } catch (err) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Format JSON pada body permintaan tidak valid. Periksa sintaks JSON lalu coba lagi.',
      { cause: err },
    );
  }
}
