import { requireUser } from '@/lib/server/auth';
import { ok } from '@/lib/server/http';
import {
  deleteProject,
  getProject,
  renameProject,
  saveProject,
} from '@/lib/server/projects';
import { checkProjectWriteLimit } from '@/lib/server/rate-limit';
import {
  renameProjectSchema,
  updateProjectSchema,
  validateGraph,
} from '@/lib/server/schemas';
import { readJson } from '@/lib/server/validate';
import { withApi } from '@/lib/server/with-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function projectIdFromRequest(request: Request): string {
  return new URL(request.url).pathname.split('/').at(-1) ?? '';
}

export const GET = withApi(async (request) => {
  const { db } = await requireUser(request);
  return ok(await getProject(db, projectIdFromRequest(request)));
});

export const PUT = withApi(async (request) => {
  const { db, user } = await requireUser(request);
  await checkProjectWriteLimit(user.id);
  const projectId = projectIdFromRequest(request);
  const raw = await readJson(request, 1024 * 1024);
  const input = updateProjectSchema.parse(raw);
  const graph = validateGraph({ nodes: input.nodes, edges: input.edges ?? [] });
  return ok({
    project: await saveProject(
      db,
      projectId,
      input.title ?? null,
      graph,
      input.expected_updated_at ?? null,
    ),
  });
});

export const PATCH = withApi(async (request) => {
  const { db, user } = await requireUser(request);
  await checkProjectWriteLimit(user.id);
  const raw = await readJson(request, 1024 * 1024);
  const input = renameProjectSchema.parse(raw);
  const updated = await renameProject(
    db,
    projectIdFromRequest(request),
    input.title,
  );
  return ok({
    project: {
      project_id: updated.project_id,
      title: updated.title,
      created_at: updated.created_at,
      updated_at: updated.updated_at,
    },
  });
});

export const DELETE = withApi(async (request) => {
  const { db, user } = await requireUser(request);
  await checkProjectWriteLimit(user.id);
  const deleted = await deleteProject(db, projectIdFromRequest(request));
  return ok(deleted);
});
