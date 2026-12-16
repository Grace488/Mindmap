import { z } from 'zod';
import { limits } from '@/config/limits';
import { sanitizeDescription, sanitizeInlineText } from '@/lib/sanitize';

export const MapTypeSchema = z.enum(['summary', 'brainstorming', 'planning']);

export const NodeTypeSchema = z.enum(['root', 'branch', 'leaf']);

export const UuidSchema = z.string().uuid('ID harus berupa UUID yang valid.');

export const PositionSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

export const SanitizedNodeLabelSchema = z
  .string()
  .transform(sanitizeInlineText)
  .pipe(
    z
      .string()
      .min(1, 'Label node tidak boleh kosong.')
      .max(limits.maxNodeLabelLength, `Label node maksimal ${limits.maxNodeLabelLength} karakter.`),
  );

export const SanitizedNodeDescriptionSchema = z
  .string()
  .transform(sanitizeDescription)
  .pipe(
    z
      .string()
      .max(
        limits.maxNodeDescLength,
        `Deskripsi node maksimal ${limits.maxNodeDescLength} karakter.`,
      ),
  );
