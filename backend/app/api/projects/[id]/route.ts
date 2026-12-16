import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { AppError } from '@/lib/errors';
import { checkGeneralRateLimit } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/request';
import { fail, ok } from '@/lib/response';
import { UuidSchema } from '@/schemas/common';
import { parseRenameProjectInput, parseUpdateProjectGraphInput } from '@/schemas/project';
import {
  deleteProject,
  getProjectById,
  renameProject,
  saveProjectGraph,
} from '@/services/projects.service';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function parseProjectId(context: RouteContext): Promise<string> {
  const { id } = await context.params;
  const parsed = UuidSchema.safeParse(id);
  if (!parsed.success) {
    throw new AppError('VALIDATION_ERROR', 'Format ID proyek tidak valid.', {
      details: { field: 'id' },
    });
  }
  return parsed.data;
}

/**
 * GET /api/projects/[id] — Membuka detail proyek beserta pohon, node, dan edge.
 */
export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const auth = await requireAuth(req);
    await checkGeneralRateLimit(auth.userId);
    const projectId = await parseProjectId(context);

    const project = await getProjectById(auth.supabase, auth.userId, projectId);
    return ok(project);
  } catch (err) {
    return fail(err);
  }
}

/**
 * PUT /api/projects/[id] — Menyimpan seluruh perubahan editor (judul, node, edge, posisi) secara atomik.
 */
export async function PUT(req: NextRequest, context: RouteContext) {
  try {
    const auth = await requireAuth(req);
    await checkGeneralRateLimit(auth.userId);
    const projectId = await parseProjectId(context);

    const rawBody = await parseJsonBody(req);
    const input = parseUpdateProjectGraphInput(rawBody);
    const result = await saveProjectGraph(auth.supabase, auth.userId, projectId, input);

    return ok(result);
  } catch (err) {
    return fail(err);
  }
}

/**
 * PATCH /api/projects/[id] — Mengganti nama atau deskripsi proyek.
 */
export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const auth = await requireAuth(req);
    await checkGeneralRateLimit(auth.userId);
    const projectId = await parseProjectId(context);

    const rawBody = await parseJsonBody(req);
    const input = parseRenameProjectInput(rawBody);
    const updated = await renameProject(auth.supabase, auth.userId, projectId, input);

    return ok(updated);
  } catch (err) {
    return fail(err);
  }
}

/**
 * DELETE /api/projects/[id] — Menghapus proyek milik pengguna beserta seluruh node & edge.
 */
export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const auth = await requireAuth(req);
    await checkGeneralRateLimit(auth.userId);
    const projectId = await parseProjectId(context);

    const deleted = await deleteProject(auth.supabase, auth.userId, projectId);
    return ok(deleted);
  } catch (err) {
    return fail(err);
  }
}
