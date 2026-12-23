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
    if (!Number.isSafeInteger(declaredLength) || declaredLength < 0) {
      throw new AppError('VALIDATION_ERROR', 'Header Content-Length tidak valid.');
    }
    if (declaredLength > limits.maxRequestBodyBytes) {
      throw new AppError(
        'INPUT_TOO_LONG',
        `Ukuran body permintaan melebihi batas ${limits.maxRequestBodyBytes} byte. Kurangi ukuran data lalu coba lagi.`,
        { details: { maxBytes: limits.maxRequestBodyBytes } },
      );
    }
  }

  const reader = req.body?.getReader();
  if (!reader) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Body permintaan JSON tidak boleh kosong. Kirim payload JSON yang valid.',
    );
  }

  const chunks: Uint8Array[] = [];
  let actualBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    actualBytes += value.byteLength;
    if (actualBytes > limits.maxRequestBodyBytes) {
      try {
        await reader.cancel();
      } catch {
        // Request sudah ditolak; cancellation failure tidak mengubah respons.
      }
      throw new AppError(
        'INPUT_TOO_LONG',
        `Ukuran body permintaan melebihi batas ${limits.maxRequestBodyBytes} byte. Kurangi ukuran data lalu coba lagi.`,
        { details: { maxBytes: limits.maxRequestBodyBytes } },
      );
    }
    chunks.push(value);
  }
  reader.releaseLock();

  const bytes = new Uint8Array(actualBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let rawText: string;
  try {
    rawText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (err) {
    throw new AppError('VALIDATION_ERROR', 'Body permintaan harus menggunakan teks UTF-8 yang valid.', {
      cause: err,
    });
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
