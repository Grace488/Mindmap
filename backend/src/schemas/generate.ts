import { z } from 'zod';
import { limits } from '@/config/limits';
import { AppError } from '@/lib/errors';
import { sanitizeInlineText, sanitizeSourceText } from '@/lib/sanitize';
import { MapTypeSchema } from './common';
import type { MapType } from '@/types/mindmap';

const GenerateBodyShapeSchema = z.object({
  title: z.string({ error: 'Judul wajib diisi.' }).max(400),
  text: z.string({ error: 'Teks sumber wajib diisi.' }).max(limits.maxTextLength * 4),
  mapType: MapTypeSchema.optional().default('summary'),
});

export interface ValidatedGenerateInput {
  title: string;
  text: string;
  mapType: MapType;
}

/**
 * Memvalidasi dan mensterilkan body request POST /api/generate sebelum memanggil LLM.
 * Memisahkan error kosong (400 VALIDATION_ERROR) dan melebihi batas (413 INPUT_TOO_LONG).
 */
export function parseGenerateInput(rawBody: unknown): ValidatedGenerateInput {
  const parsed = GenerateBodyShapeSchema.parse(rawBody);

  const title = sanitizeInlineText(parsed.title);
  if (title.length === 0) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Judul mind map tidak boleh kosong. Masukkan judul lalu coba lagi.',
      { details: { field: 'title' } },
    );
  }
  if (title.length > limits.maxTitleLength) {
    throw new AppError(
      'INPUT_TOO_LONG',
      `Judul melebihi batas maksimal ${limits.maxTitleLength} karakter. Persingkat judul lalu coba lagi.`,
      { details: { field: 'title', maxLength: limits.maxTitleLength, actualLength: title.length } },
    );
  }

  const text = sanitizeSourceText(parsed.text);
  if (text.length === 0) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Teks sumber tidak boleh kosong. Masukkan teks atau catatan yang ingin diubah menjadi mind map.',
      { details: { field: 'text' } },
    );
  }
  if (text.length > limits.maxTextLength) {
    throw new AppError(
      'INPUT_TOO_LONG',
      `Teks sumber melebihi batas maksimal ${limits.maxTextLength} karakter. Ringkas teks Anda lalu coba lagi.`,
      { details: { field: 'text', maxLength: limits.maxTextLength, actualLength: text.length } },
    );
  }

  return {
    title,
    text,
    mapType: parsed.mapType,
  };
}
