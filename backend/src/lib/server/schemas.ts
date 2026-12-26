import { flatNodesToTree, TreeIntegrityError } from '@mindmap-ai/ai-layer';
import { z } from 'zod';
import { API_ERROR_STATUS, ApiError } from './errors';

const nodeSchema = z
  .object({
    node_id: z.string().min(1),
    parent_id: z.string().min(1).nullable(),
    label: z.string().min(1).max(120),
    description: z.string().max(500).default(''),
    node_type: z.enum(['root', 'branch', 'leaf']).optional(),
    order_index: z.number().int().nonnegative(),
    position_x: z.number().finite().min(-1_000_000).max(1_000_000),
    position_y: z.number().finite().min(-1_000_000).max(1_000_000),
  })
  .strip();

const edgeSchema = z
  .object({
    edge_id: z.string().min(1),
    source_node_id: z.string().min(1),
    target_node_id: z.string().min(1),
    relation_label: z.string().max(120).default(''),
  })
  .strip();

export const graphRequestSchema = z
  .object({
    title: z.string().min(1).max(100).optional(),
    nodes: z.array(nodeSchema).min(1).max(300),
    edges: z.array(edgeSchema).max(300).default([]),
  })
  .strip();

export type ProjectNode = z.infer<typeof nodeSchema> & {
  node_type: 'root' | 'branch' | 'leaf';
};
export type ProjectEdge = z.infer<typeof edgeSchema>;
export interface ValidatedGraph {
  nodes: ProjectNode[];
  edges: ProjectEdge[];
}

export function validateGraph(input: unknown): ValidatedGraph {
  const parsed = graphRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw new ApiError(
      'VALIDATION_ERROR',
      API_ERROR_STATUS.VALIDATION_ERROR,
      'Struktur mind map tidak valid.',
      false,
      {
        fields: parsed.error.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          code: issue.code,
        })),
      },
    );
  }

  const { nodes, edges } = parsed.data;
  ensureUnique(nodes.map((node) => node.node_id), 'node_id');
  ensureUnique(edges.map((edge) => edge.edge_id), 'edge_id');

  let tree;
  try {
    tree = flatNodesToTree(nodes);
  } catch (error) {
    if (!(error instanceof TreeIntegrityError)) throw error;
    throw new ApiError(
      'VALIDATION_ERROR',
      API_ERROR_STATUS.VALIDATION_ERROR,
      'Struktur mind map harus memiliki satu root tanpa node orphan atau siklus.',
      false,
    );
  }

  const parentIds = new Set<string>();
  const visit = (node: (typeof tree.root)) => {
    if (node.children.length > 0) parentIds.add(node.id);
    node.children.forEach(visit);
  };
  visit(tree.root);

  const nodeIds = new Set(nodes.map((node) => node.node_id));
  for (const edge of edges) {
    if (!nodeIds.has(edge.source_node_id) || !nodeIds.has(edge.target_node_id)) {
      throw validationError('Setiap edge harus menghubungkan node pada proyek yang sama.');
    }
  }

  return {
    nodes: nodes.map((node) => ({
      ...node,
      node_type:
        node.parent_id === null ? 'root' : parentIds.has(node.node_id) ? 'branch' : 'leaf',
    })),
    edges,
  };
}

export const createProjectSchema = z
  .object({
    title: z.string().trim().min(1).max(100),
    nodes: z.unknown(),
    edges: z.unknown().optional(),
  })
  .strip();

export const updateProjectSchema = z
  .object({
    title: z.string().trim().min(1).max(100).optional(),
    nodes: z.unknown(),
    edges: z.unknown().optional(),
    expected_updated_at: z.string().datetime({ offset: true }).optional(),
  })
  .strip();

export const renameProjectSchema = z
  .object({ title: z.string().trim().min(1).max(100) })
  .strip();

function ensureUnique(values: string[], field: string): void {
  if (new Set(values).size !== values.length) {
    throw validationError(`${field} harus unik.`);
  }
}

function validationError(message: string): ApiError {
  return new ApiError(
    'VALIDATION_ERROR',
    API_ERROR_STATUS.VALIDATION_ERROR,
    message,
    false,
  );
}
