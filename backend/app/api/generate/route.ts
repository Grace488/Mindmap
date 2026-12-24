import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import { AiError, generateMindMap, isAiError } from '@mindmap-ai/ai-layer';
import { z } from 'zod';
import { requireAuth } from '@/lib/auth';
import { aiFailure, aiSuccess } from '@/lib/ai-response';
import { AppError } from '@/lib/errors';
import { checkAiRateLimit, deduplicateInFlight } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/request';
import { limits } from '@/config/limits';
import { recordGenerationLog } from '@/services/logs.service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const GenerateRequestSchema = z
  .object({
    title: z.string().optional(),
    text: z.string(),
    type: z.enum(['summary', 'brainstorm', 'plan']).optional(),
  })
  .strict();

/**
 * POST /api/generate — Mengubah judul & teks menjadi pohon mind map JSON tervalidasi.
 * Tidak menyimpan ke database proyek.
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let userId: string | null = null;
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
    const parsedInput = GenerateRequestSchema.safeParse(rawBody);
    if (!parsedInput.success) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Format permintaan Generate tidak valid. Kirim text dan tipe peta yang didukung.',
      );
    }
    const input = parsedInput.data;
    if (!input.text.trim()) throw new AiError('INPUT_EMPTY');
    if (input.text.length > limits.maxTextLength) throw new AiError('INPUT_TOO_LONG');
    if ((input.title?.length ?? 0) > limits.maxTitleLength) throw new AiError('TITLE_TOO_LONG');

    // 4-8. Deduplikasi klik ganda + susun prompt + panggil LLM + parse/repair + auto-layout
    const idempotencyKey = req.headers.get('idempotency-key')?.trim();
    const payloadHash = createHash('sha256')
      .update(`${input.type ?? 'summary'}:${input.title ?? ''}:${input.text}`)
      .digest('hex');
    const dedupKey = `gen:${auth.userId}:${idempotencyKey || payloadHash}`;

    aiInvoked = true;
    const result = await deduplicateInFlight(dedupKey, () => generateMindMap(input));

    // 9. Catat ke generation_logs (tanpa menyimpan teks sumber)
    await recordGenerationLog(auth.supabase, {
      userId: auth.userId,
      operationType: 'generate',
      modelName: result.meta.model,
      status: result.meta.repaired ? 'repaired' : 'success',
      latencyMs: result.meta.durationMs,
      repaired: result.meta.repaired,
      mocked: result.meta.mocked,
      nodeCount: result.meta.nodeCount,
      depth: result.meta.depth,
    });

    return aiSuccess(result);
  } catch (err) {
    if (aiInvoked && authSupabase && userId) {
      await recordGenerationLog(authSupabase, {
        userId,
        operationType: 'generate',
        modelName: process.env.MOCK_AI === 'true' ? 'mock' : process.env.LLM_MODEL ?? 'unknown',
        status: 'failed',
        errorCode: isAiError(err) ? err.code : 'AI_UNAVAILABLE',
        latencyMs: Date.now() - startedAt,
      });
    }

    return aiFailure(err);
  }
}
