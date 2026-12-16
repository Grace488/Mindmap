import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { toAppError } from '@/lib/errors';
import { checkAiRateLimit, deduplicateInFlight } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/request';
import { fail, ok } from '@/lib/response';
import { parseGenerateInput } from '@/schemas/generate';
import { getLLMProvider } from '@/services/llm';
import { generateMindMap } from '@/services/llm/mindmap-generator';
import { recordGenerationLog } from '@/services/logs.service';

export const dynamic = 'force-dynamic';

/**
 * POST /api/generate — Mengubah judul & teks menjadi pohon mind map JSON tervalidasi.
 * Tidak menyimpan ke database proyek.
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let userId: string | null = null;
  let modelName = process.env.LLM_PROVIDER ?? 'openai';
  let authSupabase: Awaited<ReturnType<typeof requireAuth>>['supabase'] | null = null;
  let aiInvoked = false;

  try {
    // 1. Cek sesi pengguna (akun atau guest) & batas pemakaian
    const auth = await requireAuth(req);
    userId = auth.userId;
    authSupabase = auth.supabase;
    await checkAiRateLimit(auth.userId);

    // 2 & 3. Validasi input & bersihkan teks (gagal -> error TANPA memanggil LLM)
    const rawBody = await parseJsonBody(req);
    const input = parseGenerateInput(rawBody);

    // 4-8. Deduplikasi klik ganda + susun prompt + panggil LLM + parse/repair + auto-layout
    const idempotencyKey = req.headers.get('idempotency-key')?.trim();
    const payloadHash = createHash('sha256')
      .update(`${input.mapType}:${input.title}:${input.text}`)
      .digest('hex');
    const dedupKey = `gen:${auth.userId}:${idempotencyKey || payloadHash}`;

    aiInvoked = true;
    const result = await deduplicateInFlight(dedupKey, () =>
      generateMindMap(input, () => {
        const provider = getLLMProvider();
        modelName = provider.modelName;
        return provider;
      }),
    );

    // 9. Catat ke generation_logs (tanpa menyimpan teks sumber)
    await recordGenerationLog(auth.supabase, {
      userId: auth.userId,
      operationType: 'generate',
      modelName: result.meta.model,
      status: result.logStatus,
      latencyMs: Date.now() - startedAt,
    });

    return ok({
      root: result.root,
      nodes: result.nodes,
      edges: result.edges,
      meta: result.meta,
    });
  } catch (err) {
    const appError = toAppError(err);

    if (aiInvoked && authSupabase && userId) {
      await recordGenerationLog(authSupabase, {
        userId,
        operationType: 'generate',
        modelName,
        status: 'failed',
        errorCode: appError.code,
        latencyMs: Date.now() - startedAt,
      });
    }

    return fail(appError);
  }
}
