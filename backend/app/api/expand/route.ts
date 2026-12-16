import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { toAppError } from '@/lib/errors';
import { checkAiRateLimit } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/request';
import { fail, ok } from '@/lib/response';
import { parseExpandInput } from '@/schemas/expand';
import { getLLMProvider } from '@/services/llm';
import { expandMindMapNode } from '@/services/llm/mindmap-generator';
import { recordGenerationLog } from '@/services/logs.service';

export const dynamic = 'force-dynamic';

/**
 * POST /api/expand — Menghasilkan 3-6 node anak baru sebagai pratinjau tanpa menulis ke DB.
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let userId: string | null = null;
  let modelName = process.env.LLM_PROVIDER ?? 'openai';
  let authSupabase: Awaited<ReturnType<typeof requireAuth>>['supabase'] | null = null;
  let aiInvoked = false;

  try {
    const auth = await requireAuth(req);
    userId = auth.userId;
    authSupabase = auth.supabase;
    await checkAiRateLimit(auth.userId);

    const rawBody = await parseJsonBody(req);
    const input = parseExpandInput(rawBody);

    const provider = getLLMProvider();
    modelName = provider.modelName;

    aiInvoked = true;
    const result = await expandMindMapNode(input, provider);

    await recordGenerationLog(auth.supabase, {
      userId: auth.userId,
      operationType: 'expand',
      modelName: result.meta.model,
      status: result.logStatus,
      latencyMs: Date.now() - startedAt,
    });

    return ok({
      children: result.children,
      meta: result.meta,
    });
  } catch (err) {
    const appError = toAppError(err);

    if (aiInvoked && authSupabase && userId) {
      await recordGenerationLog(authSupabase, {
        userId,
        operationType: 'expand',
        modelName,
        status: 'failed',
        errorCode: appError.code,
        latencyMs: Date.now() - startedAt,
      });
    }

    return fail(appError);
  }
}
