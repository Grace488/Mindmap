import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/lib/errors';
import { sanitizeInlineText } from '@/lib/sanitize';
import type {
  ValidatedCreateProjectInput,
  ValidatedRenameProjectInput,
  ValidatedUpdateGraphInput,
} from '@/schemas/project';
import { EditorDecorationsSchema, type ValidatedEditorDecorations } from '@/schemas/decorations';
import { reassembleTreeFromNodes } from '@/services/graph/reassemble';
import { validateFlatGraph } from '@/services/graph/validate-tree';
import type {
  FlatMindMapNode,
  MapType,
  MindMapEdge,
  NodeType,
  PositionedMindMapTreeNode,
} from '@/types/mindmap';

export interface ProjectSummary {
  projectId: string;
  title: string;
  description: string;
  mapType: MapType;
  createdAt: string;
  updatedAt: string;
  nodeCount: number;
}

export interface ProjectDetail extends ProjectSummary {
  root: PositionedMindMapTreeNode;
  nodes: FlatMindMapNode[];
  edges: MindMapEdge[];
  decorations: ValidatedEditorDecorations | null;
}

interface ProjectRow {
  project_id: string;
  user_id: string;
  title: string;
  description: string;
  map_type: MapType;
  created_at: string;
  updated_at: string;
  decorations?: unknown;
  node_count?: { count: number }[];
}

interface NodeRow {
  node_id: string;
  parent_id: string | null;
  label: string;
  description: string;
  node_type: NodeType;
  position_x: number;
  position_y: number;
  order_index: number;
}

interface EdgeRow {
  edge_id: string;
  source_node_id: string;
  target_node_id: string;
  relation_label: string;
}

function mapSupabaseError(
  error: { code?: string; message?: string },
  fallbackMsg: string,
): AppError {
  if (error.code === '42501') {
    return new AppError('FORBIDDEN', 'Anda tidak memiliki izin untuk mengakses proyek ini.');
  }
  if (error.code === 'P0002' || error.code === 'PGRST116') {
    return new AppError('NOT_FOUND', 'Proyek tidak ditemukan atau Anda tidak memiliki akses.');
  }
  if (
    error.code === '23505' ||
    error.code === '23503' ||
    error.code === '23514' ||
    error.code === '22023'
  ) {
    return new AppError(
      'VALIDATION_ERROR',
      'Struktur data proyek tidak memenuhi aturan hierarki mind map.',
      { details: { dbCode: error.code } },
    );
  }
  return new AppError('DB_ERROR', fallbackMsg, { cause: error });
}

function toDbNodesPayload(nodes: FlatMindMapNode[]) {
  return nodes.map((node) => ({
    node_id: node.id,
    parent_id: node.parentId,
    label: node.label,
    description: node.description,
    node_type: node.nodeType,
    position_x: node.position.x,
    position_y: node.position.y,
    order_index: node.orderIndex,
  }));
}

function toDbEdgesPayload(edges: MindMapEdge[]) {
  return edges.map((edge) => ({
    edge_id: edge.id,
    source_node_id: edge.source,
    target_node_id: edge.target,
    relation_label: edge.relationLabel,
  }));
}

function toProjectSummary(row: ProjectRow): ProjectSummary {
  return {
    projectId: row.project_id,
    title: row.title,
    description: row.description,
    mapType: row.map_type,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    nodeCount: row.node_count?.[0]?.count ?? 0,
  };
}

/**
 * Mengambil daftar proyek milik pengguna, diurutkan dari waktu ubah terbaru.
 */
export async function listProjects(
  supabase: SupabaseClient,
  userId: string,
  searchQuery?: string,
): Promise<ProjectSummary[]> {
  let query = supabase
    .from('projects')
    .select(
      'project_id, user_id, title, description, map_type, created_at, updated_at, node_count:mindmap_nodes(count)',
    )
    .eq('user_id', userId);

  const cleanSearch = searchQuery ? sanitizeInlineText(searchQuery) : '';
  if (cleanSearch.length > 0) {
    const escaped = cleanSearch.replace(/[%_\\]/g, '\\$&');
    query = query.ilike('title', `%${escaped}%`);
  }

  const { data, error } = await query.order('updated_at', { ascending: false });
  if (error) {
    throw mapSupabaseError(error, 'Gagal memuat daftar proyek.');
  }

  return ((data ?? []) as ProjectRow[]).map(toProjectSummary);
}

/**
 * Membuat proyek baru beserta seluruh node & edge awal dalam satu transaksi atomik.
 */
export async function createProject(
  supabase: SupabaseClient,
  input: ValidatedCreateProjectInput,
): Promise<{ projectId: string; title: string; createdAt: string; updatedAt: string }> {
  const validated = validateFlatGraph(input.nodes, input.edges);

  const rpcName = input.decorations ? 'create_project_with_document' : 'create_project_with_graph';
  const { data, error } = await supabase.rpc(rpcName, {
    p_title: input.title,
    p_description: input.description,
    p_source_text: input.sourceText,
    p_map_type: input.mapType,
    p_nodes: toDbNodesPayload(validated.nodes),
    p_edges: toDbEdgesPayload(validated.edges),
    ...(input.decorations ? { p_decorations: input.decorations } : {}),
  });

  if (error) {
    throw mapSupabaseError(error, 'Gagal membuat dan menyimpan proyek baru.');
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    { project_id: string; created_at: string; updated_at: string } | undefined;

  if (!row?.project_id) {
    throw new AppError('DB_ERROR', 'Proyek gagal disimpan oleh database. Silakan coba lagi.');
  }

  return {
    projectId: row.project_id,
    title: input.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Mengambil detail proyek milik pengguna dan merakit kembali pohon node melalui parentId.
 */
export async function getProjectById(
  supabase: SupabaseClient,
  userId: string,
  projectId: string,
): Promise<ProjectDetail> {
  const { data: projectData, error: projectError } = await supabase
    .from('projects')
    .select(
      'project_id, user_id, title, description, map_type, created_at, updated_at, decorations',
    )
    .eq('project_id', projectId)
    .maybeSingle();

  if (projectError) {
    throw mapSupabaseError(projectError, 'Gagal membuka data proyek.');
  }

  const projectRow = projectData as ProjectRow | null;
  if (!projectRow) {
    throw new AppError('NOT_FOUND', 'Proyek tidak ditemukan atau Anda tidak memiliki akses.');
  }

  if (projectRow.user_id !== userId) {
    throw new AppError('FORBIDDEN', 'Anda tidak memiliki izin untuk mengakses proyek ini.');
  }

  const { data: nodeRows, error: nodeError } = await supabase
    .from('mindmap_nodes')
    .select(
      'node_id, parent_id, label, description, node_type, position_x, position_y, order_index',
    )
    .eq('project_id', projectId)
    .order('order_index', { ascending: true });

  if (nodeError) {
    throw mapSupabaseError(nodeError, 'Gagal memuat node proyek.');
  }

  const { data: edgeRows, error: edgeError } = await supabase
    .from('mindmap_edges')
    .select('edge_id, source_node_id, target_node_id, relation_label')
    .eq('project_id', projectId);

  if (edgeError) {
    throw mapSupabaseError(edgeError, 'Gagal memuat relasi edge proyek.');
  }

  const nodes: FlatMindMapNode[] = ((nodeRows ?? []) as NodeRow[]).map((row) => ({
    id: row.node_id,
    parentId: row.parent_id,
    label: row.label,
    description: row.description,
    nodeType: row.node_type,
    position: {
      x: row.position_x,
      y: row.position_y,
    },
    orderIndex: row.order_index,
  }));

  const edges: MindMapEdge[] = ((edgeRows ?? []) as EdgeRow[]).map((row) => ({
    id: row.edge_id,
    source: row.source_node_id,
    target: row.target_node_id,
    relationLabel: row.relation_label,
  }));

  let decorations: ValidatedEditorDecorations | null = null;
  if (projectRow.decorations !== null && projectRow.decorations !== undefined) {
    const parsedDecorations = EditorDecorationsSchema.safeParse(projectRow.decorations);
    if (!parsedDecorations.success) {
      throw new AppError('DB_ERROR', 'Dekorasi proyek tidak dapat dibaca.', {
        cause: parsedDecorations.error,
      });
    }
    decorations = parsedDecorations.data;
  }

  const root = reassembleTreeFromNodes(nodes);

  return {
    ...toProjectSummary(projectRow),
    nodeCount: nodes.length,
    root,
    nodes,
    edges,
    decorations,
  };
}

/**
 * Menyimpan perubahan editor (judul opsional, seluruh node, edge, posisi) dalam satu transaksi atomik.
 */
export async function saveProjectGraph(
  supabase: SupabaseClient,
  userId: string,
  projectId: string,
  input: ValidatedUpdateGraphInput,
): Promise<{ projectId: string; updatedAt: string }> {
  const validated = validateFlatGraph(input.nodes, input.edges);

  const { data: existing, error: lookupError } = await supabase
    .from('projects')
    .select('project_id, user_id')
    .eq('project_id', projectId)
    .maybeSingle();

  if (lookupError) {
    throw mapSupabaseError(lookupError, 'Gagal memeriksa kepemilikan proyek.');
  }

  const projectRow = existing as { project_id: string; user_id: string } | null;
  if (!projectRow) {
    throw new AppError('NOT_FOUND', 'Proyek tidak ditemukan atau Anda tidak memiliki akses.');
  }
  if (projectRow.user_id !== userId) {
    throw new AppError('FORBIDDEN', 'Anda tidak memiliki izin untuk mengubah proyek ini.');
  }

  const rpcName = input.decorations ? 'save_project_document' : 'save_project_graph';
  const { data: updatedAt, error: rpcError } = await supabase.rpc(rpcName, {
    p_project_id: projectId,
    p_nodes: toDbNodesPayload(validated.nodes),
    p_edges: toDbEdgesPayload(validated.edges),
    p_title: input.title ?? null,
    ...(input.decorations ? { p_decorations: input.decorations } : {}),
  });

  if (rpcError) {
    throw mapSupabaseError(
      rpcError,
      'Gagal menyimpan perubahan proyek. Data sebelumnya tetap aman.',
    );
  }

  return {
    projectId,
    updatedAt: String(updatedAt),
  };
}

/**
 * Mengganti nama dan/atau deskripsi proyek milik pengguna.
 */
export async function renameProject(
  supabase: SupabaseClient,
  userId: string,
  projectId: string,
  input: ValidatedRenameProjectInput,
): Promise<ProjectSummary> {
  const updates: Record<string, string> = {};
  if (input.title !== undefined) updates.title = input.title;
  if (input.description !== undefined) updates.description = input.description;

  const { data, error } = await supabase
    .from('projects')
    .update(updates)
    .eq('project_id', projectId)
    .eq('user_id', userId)
    .select(
      'project_id, user_id, title, description, map_type, created_at, updated_at, node_count:mindmap_nodes(count)',
    )
    .maybeSingle();

  if (error) {
    throw mapSupabaseError(error, 'Gagal mengganti nama proyek.');
  }

  const row = data as ProjectRow | null;
  if (!row) {
    throw new AppError('NOT_FOUND', 'Proyek tidak ditemukan atau Anda tidak memiliki akses.');
  }

  return toProjectSummary(row);
}

/**
 * Menghapus proyek beserta seluruh node dan edge terkait (ON DELETE CASCADE).
 */
export async function deleteProject(
  supabase: SupabaseClient,
  userId: string,
  projectId: string,
): Promise<{ projectId: string; deleted: true }> {
  const { data, error } = await supabase
    .from('projects')
    .delete()
    .eq('project_id', projectId)
    .eq('user_id', userId)
    .select('project_id')
    .maybeSingle();

  if (error) {
    throw mapSupabaseError(error, 'Gagal menghapus proyek.');
  }

  if (!data) {
    throw new AppError('NOT_FOUND', 'Proyek tidak ditemukan atau Anda tidak memiliki akses.');
  }

  return {
    projectId,
    deleted: true,
  };
}
