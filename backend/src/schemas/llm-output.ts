import { z } from 'zod';
import type { MindMapTreeNode } from '@/types/mindmap';

interface LlmTreeNodeInput {
  id: string;
  label: string;
  description?: string;
  children?: LlmTreeNodeInput[];
}

/**
 * Skema tunggal keluaran terstruktur dari LLM:
 * { "root": { "id", "label", "description", "children": [...] } }
 */
export const LlmTreeNodeSchema: z.ZodType<MindMapTreeNode, z.ZodTypeDef, LlmTreeNodeInput> = z.lazy(
  () =>
    z.object({
      id: z.string().trim().min(1, 'ID node LLM wajib diisi.').max(128),
      label: z.string().trim().min(1, 'Label node LLM wajib diisi.'),
      description: z.string().optional().default(''),
      children: z.array(LlmTreeNodeSchema).optional().default([]),
    }),
);

export const LlmTreeOutputSchema = z.object({
  root: LlmTreeNodeSchema,
});

export type LlmTreeOutput = z.infer<typeof LlmTreeOutputSchema>;

/**
 * JSON Schema untuk dikirim ke provider LLM (structured output / JSON schema mode).
 */
export const LLM_MINDMAP_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['root'],
  properties: {
    root: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'label', 'description', 'children'],
      properties: {
        id: { type: 'string' },
        label: { type: 'string' },
        description: { type: 'string' },
        children: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'label', 'description', 'children'],
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              description: { type: 'string' },
              children: {
                type: 'array',
                items: { type: 'object' },
              },
            },
          },
        },
      },
    },
  },
} as const;
