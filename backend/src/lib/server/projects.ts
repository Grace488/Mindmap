import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { flatNodesToTree } from '@mindmap-ai/ai-layer';
import { API_ERROR_STATUS, ApiError } from './errors';
import { isUuid } from './auth';
import type { ProjectEdge, ProjectNode, ValidatedGraph } from './schemas';

interface ProjectRow {
  project_id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface ProjectSummary extends Omit<ProjectRow, 'user_id'> {
  node_count: number;
}

interface ProjectCursor {
  updated_at: string;
  project_id: string;
}

export async function listProjects(
  db: SupabaseClient,
  search: string | null,
  rawLimit: string | null,
  rawCursor: string | null,
): Promise<{ projects: ProjectSummary[]; next_cursor: string | null }> {
  const limitValue = rawLimit === null ? 20 : Number(rawLimit);
  if (!Number.isFinite(limitValue) || !Number.isInteger(limitValue)) {
    throw validationError('Parameter limit harus berupa bilangan bulat.');
  }
  const limit = Math.min(50, Math.max(1, limitValue));
  const cursor = rawCursor ? decodeProjectsCursor(rawCursor) : null;

  let query = db
    .from('projects')
    .select('project_id,title,created_at,updated_at,node_count:mindmap_nodes(count)')
    .order('updated_at', { ascending: false })
    .order('project_id', { ascending: true })
    .limit(limit + 1);
  if (search) {
    const escaped = escapeIlikeSearch(search);
    query = query.ilike('title', `%${escaped}%`);
  }
  if (cursor) {
    query = query.or(
      `updated_at.lt.${cursor.updated_at},and(updated_at.eq.${cursor.updated_at},project_id.gt.${cursor.project_id})`,
    );
  }

  const { data, error } = await query;
  if (error) throw databaseError(error);

  const rows = (data ?? []) as Array<
    Omit<ProjectSummary, 'node_count'> & { node_count: Array<{ count: number }> }
  >;
  const hasMore = rows.length > limit;
  const selected = rows.slice(0, limit).map((row) => ({
    project_id: row.project_id,
    title: row.title,
    created_at: row.created_at,
    updated_at: row.updated_at,
    node_count: row.node_count?.[0]?.count ?? 0,
  }));
  const last = selected.at(-1);

  return {
    projects: selected,
    next_cursor: hasMore && last ? encodeProjectsCursor(last) : null,
  };
}

export async function createProject(
  db: SupabaseClient,
  title: string,
  graph: ValidatedGraph,
): Promise<ProjectRow> {
  const { data, error } = await db.rpc('create_project_graph', {
    p_title: title,
    p_nodes: graph.nodes,
    p_edges: graph.edges,
  });
  if (error) throw databaseError(error);
  return data as ProjectRow;
}

export async function getProject(db: SupabaseClient, projectId: string) {
  const project = await getOwnedProjectRow(db, projectId);
  const [{ data: nodeRows, error: nodeError }, { data: edges, error: edgeError }] =
    await Promise.all([
      db
        .from('mindmap_nodes')
        .select('node_id,parent_id,label,description,node_type,order_index,position_x,position_y')
        .eq('project_id', projectId)
        .order('order_index', { ascending: true }),
      db
        .from('mindmap_edges')
        .select('edge_id,source_node_id,target_node_id,relation_label')
        .eq('project_id', projectId),
    ]);
  if (nodeError) throw databaseError(nodeError);
  if (edgeError) throw databaseError(edgeError);

  const nodes = (nodeRows ?? []) as ProjectNode[];
  const typedEdges = (edges ?? []) as ProjectEdge[];
  let tree;
  try {
    tree = flatNodesToTree(nodes);
  } catch {
    throw new ApiError(
      'INTERNAL_ERROR',
      API_ERROR_STATUS.INTERNAL_ERROR,
      'Data struktur proyek tidak dapat dibaca.',
      true,
    );
  }
  return { project: publicProject(project), nodes, edges: typedEdges, tree };
}

export async function saveProject(
  db: SupabaseClient,
  projectId: string,
  title: string | null,
  graph: ValidatedGraph,
  expectedUpdatedAt: string | null,
): Promise<Pick<ProjectRow, 'project_id' | 'title' | 'updated_at'>> {
  await getOwnedProjectRow(db, projectId);
  const { data, error } = await db.rpc('save_project_graph', {
    p_project_id: projectId,
    p_title: title,
    p_nodes: graph.nodes,
    p_edges: graph.edges,
    p_expected_updated_at: expectedUpdatedAt,
  });
  if (error) throw databaseError(error);
  const row = data as ProjectRow;
  return { project_id: row.project_id, title: row.title, updated_at: row.updated_at };
}

export async function renameProject(
  db: SupabaseClient,
  projectId: string,
  title: string,
): Promise<ProjectRow> {
  await getOwnedProjectRow(db, projectId);
  const { data, error } = await db
    .from('projects')
    .update({ title })
    .eq('project_id', projectId)
    .select('project_id,user_id,title,created_at,updated_at')
    .maybeSingle();
  if (error) throw databaseError(error);
  if (!data) throw notFound();
  return data as ProjectRow;
}

export async function deleteProject(db: SupabaseClient, projectId: string): Promise<{ deleted: true }> {
  await getOwnedProjectRow(db, projectId);
  const { data, error } = await db
    .from('projects')
    .delete()
    .eq('project_id', projectId)
    .select('project_id')
    .maybeSingle();
  if (error) throw databaseError(error);
  if (!data) throw notFound();
  return { deleted: true };
}

async function getOwnedProjectRow(db: SupabaseClient, projectId: string): Promise<ProjectRow> {
  if (!isUuid(projectId)) throw notFound();
  const { data, error } = await db
    .from('projects')
    .select('project_id,user_id,title,created_at,updated_at')
    .eq('project_id', projectId)
    .maybeSingle();
  if (error) throw databaseError(error);
  if (!data) throw notFound();
  return data as ProjectRow;
}

function publicProject(project: ProjectRow): Omit<ProjectRow, 'user_id'> {
  return {
    project_id: project.project_id,
    title: project.title,
    created_at: project.created_at,
    updated_at: project.updated_at,
  };
}

export function encodeProjectsCursor(
  row: Pick<ProjectRow, 'updated_at' | 'project_id'>,
): string {
  return Buffer.from(JSON.stringify(row)).toString('base64url');
}

export function decodeProjectsCursor(value: string): ProjectCursor {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'updated_at' in parsed &&
      'project_id' in parsed &&
      typeof parsed.updated_at === 'string' &&
      typeof parsed.project_id === 'string' &&
      Number.isFinite(Date.parse(parsed.updated_at)) &&
      isUuid(parsed.project_id)
    ) {
      return { updated_at: parsed.updated_at, project_id: parsed.project_id };
    }
  } catch {
    throw validationError('Cursor pagination tidak valid.');
  }
  throw validationError('Cursor pagination tidak valid.');
}

export function escapeIlikeSearch(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function databaseError(error: { code?: string; message?: string }): ApiError {
  const message = error.message ?? '';
  if (message.includes('NOT_FOUND') || error.code === 'P0002' || error.code === 'PGRST116') {
    return notFound();
  }
  if (message.includes('CONFLICT')) {
    return new ApiError(
      'CONFLICT',
      API_ERROR_STATUS.CONFLICT,
      'Proyek sudah berubah di tempat lain. Muat ulang sebelum menyimpan.',
      false,
    );
  }
  if (message.includes('VALIDATION_ERROR')) {
    return validationError('Struktur mind map tidak valid.');
  }
  return new ApiError(
    'INTERNAL_ERROR',
    API_ERROR_STATUS.INTERNAL_ERROR,
    'Operasi proyek gagal. Silakan coba lagi.',
    true,
  );
}

function notFound(): ApiError {
  return new ApiError(
    'NOT_FOUND',
    API_ERROR_STATUS.NOT_FOUND,
    'Proyek tidak ditemukan.',
    false,
  );
}

function validationError(message: string): ApiError {
  return new ApiError(
    'VALIDATION_ERROR',
    API_ERROR_STATUS.VALIDATION_ERROR,
    message,
    false,
  );
}
