import { z } from 'zod';
import { limits } from '@/config/limits';

const PositionSchema = z.object({
  x: z.number().finite().min(-1_000_000).max(1_000_000),
  y: z.number().finite().min(-1_000_000).max(1_000_000),
});

const StickyColorSchema = z.enum(['butter', 'peach', 'blush', 'mint', 'sky', 'lavender']);

export const EditorDecorationsSchema = z
  .object({
    stickies: z
      .array(
        z.object({
          id: z.string().min(1).max(128),
          text: z.string().max(2000),
          color: StickyColorSchema,
          position: PositionSchema,
          rotation: z.number().finite().min(-180).max(180),
        }),
      )
      .max(200)
      .default([]),
    stickers: z
      .array(
        z.object({
          id: z.string().min(1).max(128),
          kind: z.enum(['star', 'sparkle', 'heart', 'lightbulb', 'flag', 'check', 'pin', 'trophy']),
          position: PositionSchema,
          scale: z.number().finite().min(0.25).max(4),
        }),
      )
      .max(200)
      .default([]),
    nodeColors: z
      .record(
        z.string().uuid(),
        z.enum(['lavender', 'sky', 'mint', 'butter', 'peach', 'blush', 'ink']),
      )
      .default({}),
    bgTheme: z.enum(['dots', 'grid', 'lines', 'plain']).default('dots'),
    labels: z
      .array(
        z.object({
          id: z.string().min(1).max(128),
          text: z.string().max(500),
          color: z.enum(['#141414', '#5E60E8', '#DB2777', '#0284C7', '#16A34A', '#D97706']),
          scale: z.number().finite().min(0.5).max(2.5),
          position: PositionSchema,
        }),
      )
      .max(200)
      .default([]),
    sections: z
      .array(
        z.object({
          id: z.string().min(1).max(128),
          title: z.string().max(120),
          color: StickyColorSchema,
          position: PositionSchema,
          width: z.number().finite().min(220).max(1000),
          height: z.number().finite().min(160).max(1000),
        }),
      )
      .max(200)
      .default([]),
    tapes: z
      .array(
        z.object({
          id: z.string().min(1).max(128),
          pattern: z.enum(['polka', 'stripe', 'check', 'lavender']),
          position: PositionSchema,
          rotation: z.number().finite().min(-360).max(360),
          width: z.number().finite().min(50).max(500),
        }),
      )
      .max(200)
      .default([]),
    drawings: z
      .array(
        z.object({
          id: z.string().min(1).max(128),
          color: z.enum(['#5E60E8', '#EC4899', '#F59E0B', '#22C55E', '#0EA5E9', '#141414']),
          width: z.number().finite().min(1).max(32),
          opacity: z.number().finite().min(0).max(1),
          points: z.array(PositionSchema).min(1).max(2000),
        }),
      )
      .max(200)
      .default([]),
  })
  .strict();

export const EditorDecorationsRequestSchema = EditorDecorationsSchema.superRefine((decorations, ctx) => {
  const nodeColorEntries = Object.keys(decorations.nodeColors).length;
  if (nodeColorEntries > limits.maxNodesPerGeneration) {
    ctx.addIssue({
      code: 'custom',
      path: ['nodeColors'],
      message: `Warna node maksimal ${limits.maxNodesPerGeneration} entri.`,
    });
  }
});

export type ValidatedEditorDecorations = z.infer<typeof EditorDecorationsSchema>;
