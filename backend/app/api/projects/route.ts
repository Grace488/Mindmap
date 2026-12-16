import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { checkGeneralRateLimit } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/request';
import { fail, ok } from '@/lib/response';
import { parseCreateProjectInput } from '@/schemas/project';
import { createProject, listProjects } from '@/services/projects.service';

export const dynamic = 'force-dynamic';

/**
 * GET /api/projects — Mengambil daftar proyek milik pengguna yang sedang masuk.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    await checkGeneralRateLimit(auth.userId);

    const search = req.nextUrl.searchParams.get('q') ?? undefined;
    const projects = await listProjects(auth.supabase, auth.userId, search);

    return ok({ projects });
  } catch (err) {
    return fail(err);
  }
}

/**
 * POST /api/projects — Membuat proyek baru beserta graph awal secara atomik.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    await checkGeneralRateLimit(auth.userId);

    const rawBody = await parseJsonBody(req);
    const input = parseCreateProjectInput(rawBody);
    const created = await createProject(auth.supabase, input);

    return ok(created, 201);
  } catch (err) {
    return fail(err);
  }
}
