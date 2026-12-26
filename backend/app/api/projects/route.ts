import { requireUser } from '@/lib/server/auth';
import { createProject, listProjects } from '@/lib/server/projects';
import { ok } from '@/lib/server/http';
import { checkProjectWriteLimit } from '@/lib/server/rate-limit';
import { createProjectSchema, validateGraph } from '@/lib/server/schemas';
import { readJson } from '@/lib/server/validate';
import { withApi } from '@/lib/server/with-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withApi(async (request) => {
  const { db } = await requireUser(request);
  const url = new URL(request.url);
  return ok(
    await listProjects(
      db,
      url.searchParams.get('q'),
      url.searchParams.get('limit'),
      url.searchParams.get('cursor'),
    ),
  );
});

export const POST = withApi(async (request) => {
  const { db, user } = await requireUser(request);
  await checkProjectWriteLimit(user.id);
  const raw = await readJson(request, 1024 * 1024);
  const input = createProjectSchema.parse(raw);
  const graph = validateGraph({ nodes: input.nodes, edges: input.edges ?? [] });
  const project = await createProject(db, input.title, graph);
  return ok(
    {
      project: {
        project_id: project.project_id,
        title: project.title,
        created_at: project.created_at,
        updated_at: project.updated_at,
      },
    },
    { status: 201 },
  );
});
