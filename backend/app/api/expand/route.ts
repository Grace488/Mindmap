import { expandNode, isAiError } from '@mindmap-ai/ai-layer';
import { z } from 'zod';
import {
  clientKey,
  getOwnedProject,
  isUuid,
  requireUserOrGuest,
} from '@/lib/server/auth';
import { API_ERROR_STATUS, ApiError } from '@/lib/server/errors';
import { logOperation } from '@/lib/server/generation-log';
import { mapAiError, ok } from '@/lib/server/http';
import { acquireInFlight, checkAiRateLimit } from '@/lib/server/rate-limit';
import { readJson } from '@/lib/server/validate';
import { withApi } from '@/lib/server/with-api';

export const runtime = 'nodejs';
// Sesuaikan batas ini dengan batas durasi fungsi pada platform hosting.
export const maxDuration = 60;

const ShortText = z.string().max(300);
const ExpandRequestSchema = z
  .object({
    node: z
      .object({
        id: ShortText,
        label: ShortText,
        description: ShortText,
      })
      .strict(),
    ancestors: z.array(ShortText).max(10),
    existingChildren: z.array(ShortText).max(100),
    instruction: ShortText.optional(),
    avoidLabels: z.array(ShortText).max(20).optional(),
    mapTitle: ShortText.optional(),
    projectId: z.string().uuid().optional(),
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
    const { projectId, ...input } = ExpandRequestSchema.parse(rawBody);
    let ownedProjectId: string | undefined;
    if (rateAuth.user && projectId && isUuid(projectId)) {
      try {
        await getOwnedProject(auth.db, projectId);
        ownedProjectId = projectId;
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'NOT_FOUND') throw error;
      }
    }

    let result: Awaited<ReturnType<typeof expandNode>>;
    try {
      result = await expandNode(input);
    } catch (error) {
      await logOperation({
        operation: 'expand',
        status: 'error',
        errorCode: isAiError(error) ? error.code : 'INTERNAL_ERROR',
        userId: rateAuth.user?.id,
        clientKey: hashedClientKey,
        projectId: ownedProjectId,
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
      operation: 'expand',
      status: 'success',
      meta: result.meta,
      userId: rateAuth.user?.id,
      clientKey: hashedClientKey,
      projectId: ownedProjectId,
    });
    return ok(result);
  } finally {
    release();
  }
});
