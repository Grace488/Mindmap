import { z } from 'zod';
import { limits } from '@/config/limits';
import { AppError } from '@/lib/errors';
import { sanitizeDescription, sanitizeInlineText } from '@/lib/sanitize';

const ExpandBodySchema = z.object({
  node: z.object({
    label: z.string({ error: 'Label node wajib diisi.' }).max(500),
    description: z.string().max(limits.maxNodeDescLength * 2).optional().default(''),
  }),
  parentContext: z
    .union([
      z.string().max(1000),
      z.array(z.string().max(limits.maxNodeLabelLength * 2)).max(limits.maxTreeDepth),
    ])
    .optional()
    .default(''),
  instruction: z.string().max(1000).optional().default(''),
  existingChildLabels: z
    .array(z.string().max(limits.maxNodeLabelLength * 2))
    .max(limits.maxNodesPerGeneration)
    .optional()
    .default([]),
  currentDepth: z.number().int().min(1).max(10).optional().default(1),
});

export interface ValidatedExpandInput {
  node: {
    label: string;
    description: string;
  };
  parentContext: string[];
  instruction: string;
  existingChildLabels: string[];
  currentDepth: number;
}

/**
 * Memvalidasi dan mensterilkan body request POST /api/expand.
 */
export function parseExpandInput(rawBody: unknown): ValidatedExpandInput {
  const parsed = ExpandBodySchema.parse(rawBody);

  const label = sanitizeInlineText(parsed.node.label);
  if (label.length === 0) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Label node yang akan dikembangkan tidak boleh kosong.',
      { details: { field: 'node.label' } },
    );
  }
  if (label.length > limits.maxNodeLabelLength) {
    throw new AppError(
      'INPUT_TOO_LONG',
      `Label node maksimal ${limits.maxNodeLabelLength} karakter.`,
      { details: { field: 'node.label', maxLength: limits.maxNodeLabelLength } },
    );
  }

  const description = sanitizeDescription(parsed.node.description);
  if (description.length > limits.maxNodeDescLength) {
    throw new AppError(
      'INPUT_TOO_LONG',
      `Deskripsi node maksimal ${limits.maxNodeDescLength} karakter.`,
      { details: { field: 'node.description', maxLength: limits.maxNodeDescLength } },
    );
  }

  if (parsed.currentDepth >= limits.maxTreeDepth) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Node sudah berada pada kedalaman maksimal (${limits.maxTreeDepth} tingkat) dan tidak dapat dikembangkan lagi.`,
      { details: { currentDepth: parsed.currentDepth, maxTreeDepth: limits.maxTreeDepth } },
    );
  }

  const rawParents = Array.isArray(parsed.parentContext)
    ? parsed.parentContext
    : parsed.parentContext
        .split('>')
        .map((item) => item.trim())
        .filter((item) => item.length > 0);

  const parentContext = rawParents
    .map(sanitizeInlineText)
    .filter((item) => item.length > 0)
    .slice(0, limits.maxTreeDepth);

  const instruction = sanitizeInlineText(parsed.instruction).slice(0, 500);

  const existingChildLabels = Array.from(
    new Set(
      parsed.existingChildLabels
        .map(sanitizeInlineText)
        .filter((item) => item.length > 0)
        .map((item) => item.slice(0, limits.maxNodeLabelLength)),
    ),
  );

  return {
    node: { label, description },
    parentContext,
    instruction,
    existingChildLabels,
    currentDepth: parsed.currentDepth,
  };
}
