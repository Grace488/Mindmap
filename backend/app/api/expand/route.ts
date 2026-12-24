import { NextRequest } from 'next/server';
import { expandNode, isAiError } from '@mindmap-ai/ai-layer';
import { z } from 'zod';
import { requireAuth } from '@/lib/auth';
import { aiFailure, aiSuccess } from '@/lib/ai-response';
import { AppError } from '@/lib/errors';
import { checkAiRateLimit } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/request';
import { recordGenerationLog } from '@/services/logs.service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const ExpandRequestSchema = z
  .object({
    node: z
      .object({
        id: z.string(),
        label: z.string(),
        description: z.string(),
      })
      .strict(),
    ancestors: z.array(z.string()),
    existingChildren: z.array(z.string()),
    instruction: z.string().optional(),
    avoidLabels: z.array(z.string()).optional(),
    mapTitle: z.string().optional(),
  })
  .strict();

/**
 * POST /api/expand — Menghasilkan 3-6 node anak baru sebagai pratinjau tanpa menulis ke DB.
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let userId: string | null = null;
  let authSupabase: Awaited<ReturnType<typeof requireAuth>>['supabase'] | null = null;
  let aiInvoked = false;

  try {
    const auth = await requireAuth(req);
    userId = auth.userId;
    authSupabase = auth.supabase;
    await checkAiRateLimit(auth.userId);

    const rawBody = await parseJsonBody(req);
    const parsedInput = ExpandRequestSchema.safeParse(rawBody);
    if (!parsedInput.success) {
      throw new AppError('VALIDATION_ERROR', 'Format permintaan Expand tidak sesuai kontrak AI.');
    }
    const input = parsedInput.data;

    aiInvoked = true;
    const result = await expandNode(input);

    await recordGenerationLog(auth.supabase, {
      userId: auth.userId,
      operationType: 'expand',
      modelName: result.meta.model,
      status: result.meta.repaired ? 'repaired' : 'success',
      latencyMs: result.meta.durationMs,
      repaired: result.meta.repaired,
      mocked: result.meta.mocked,
    });

    return aiSuccess(result);
  } catch (err) {
    if (aiInvoked && authSupabase && userId) {
      await recordGenerationLog(authSupabase, {
        userId,
        operationType: 'expand',
        modelName: process.env.MOCK_AI === 'true' ? 'mock' : process.env.LLM_MODEL ?? 'unknown',
        status: 'failed',
        errorCode: isAiError(err) ? err.code : 'AI_UNAVAILABLE',
        latencyMs: Date.now() - startedAt,
      });
    }

    return aiFailure(err);
  }
}
