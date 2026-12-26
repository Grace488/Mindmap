import { generateMindMap, isAiError } from '@mindmap-ai/ai-layer';
import { z } from 'zod';
import { clientKey, requireUserOrGuest } from '@/lib/server/auth';
import { API_ERROR_STATUS, ApiError } from '@/lib/server/errors';
import { logOperation } from '@/lib/server/generation-log';
import { mapAiError, ok } from '@/lib/server/http';
import { acquireInFlight, checkAiRateLimit } from '@/lib/server/rate-limit';
import { readJson } from '@/lib/server/validate';
import { withApi } from '@/lib/server/with-api';

export const runtime = 'nodejs';
// Sesuaikan batas ini dengan batas durasi fungsi pada platform hosting.
export const maxDuration = 60;

const GenerateRequestSchema = z
  .object({
    title: z.string().optional(),
    text: z.string(),
    type: z.enum(['summary', 'brainstorm', 'plan']).optional(),
  })
  .strict();

export const POST = withApi(async (request) => {
  const auth = await requireUserOrGuest(request);
  const hashedClientKey = clientKey(request);
  const rateAuth = { user: auth.user?.is_anonymous ? null : auth.user };
  await checkAiRateLimit(rateAuth, hashedClientKey);

  const identityKey = auth.user && !auth.user.is_anonymous ? auth.user.id : hashedClientKey;
  const release = acquireInFlight(identityKey);
  try {
    const rawBody = await readJson(request, 64 * 1024);
    const input = GenerateRequestSchema.parse(rawBody);
    let result: Awaited<ReturnType<typeof generateMindMap>>;
    try {
      result = await generateMindMap(input);
    } catch (error) {
      await logOperation({
        operation: 'generate',
        status: 'error',
        errorCode: isAiError(error) ? error.code : 'INTERNAL_ERROR',
        userId: rateAuth.user?.id,
        clientKey: hashedClientKey,
      });
      if (isAiError(error)) throw mapAiError(error);
      throw new ApiError(
        'INTERNAL_ERROR',
        API_ERROR_STATUS.INTERNAL_ERROR,
        'Terjadi kesalahan internal. Silakan coba lagi nanti.',
        true,
      );
    }

    await logOperation({
      operation: 'generate',
      status: 'success',
      meta: result.meta,
      userId: rateAuth.user?.id,
      clientKey: hashedClientKey,
    });
    return ok(result);
  } finally {
    release();
  }
});
