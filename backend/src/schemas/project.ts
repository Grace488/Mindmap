import { z } from 'zod';
import { limits } from '@/config/limits';
import { AppError } from '@/lib/errors';
import { sanitizeDescription, sanitizeInlineText, sanitizeSourceText } from '@/lib/sanitize';
import { EditorDecorationsRequestSchema } from './decorations';
import { MapTypeSchema, NodeTypeSchema, PositionSchema, UuidSchema } from './common';
import type { FlatMindMapNode, MapType, MindMapEdge, NodeType } from '@/types/mindmap';

export const ProjectNodeInputSchema = z.object({
  id: UuidSchema,
  parentId: UuidSchema.nullable(),
  label: z.string({ error: 'Label node wajib diisi.' }).max(500),
  description: z.string().optional().default(''),
  nodeType: NodeTypeSchema.optional(),
  position: PositionSchema,
  orderIndex: z.number().int().min(0).optional().default(0),
});

export const ProjectEdgeInputSchema = z.object({
  id: UuidSchema.optional(),
  source: UuidSchema,
  target: UuidSchema,
  relationLabel: z.string().optional().default(''),
});

const CreateProjectRawSchema = z.object({
  title: z.string({ error: 'Judul proyek wajib diisi.' }).max(400),
  description: z.string().optional().default(''),
  sourceText: z.string().optional().nullable().default(null),
  mapType: MapTypeSchema.optional().default('summary'),
  nodes: z
    .array(ProjectNodeInputSchema)
    .min(1, 'Proyek wajib memiliki minimal satu node root.')
    .max(limits.maxNodesPerGeneration),
  edges: z.array(ProjectEdgeInputSchema).max(1225).optional().default([]),
  decorations: EditorDecorationsRequestSchema.optional(),
});

const UpdateProjectGraphRawSchema = z.object({
  title: z.string().max(400).optional(),
  nodes: z
    .array(ProjectNodeInputSchema)
    .min(1, 'Daftar node tidak boleh kosong.')
    .max(limits.maxNodesPerGeneration),
  edges: z.array(ProjectEdgeInputSchema).max(1225).optional().default([]),
  decorations: EditorDecorationsRequestSchema.optional(),
});

const RenameProjectRawSchema = z.object({
  title: z.string().max(400).optional(),
  description: z.string().max(limits.maxNodeDescLength * 2).optional(),
});

export interface ValidatedProjectNode {
  id: string;
  parentId: string | null;
  label: string;
  description: string;
  nodeType: NodeType;
  position: { x: number; y: number };
  orderIndex: number;
}

export interface ValidatedProjectEdge {
  id?: string;
  source: string;
  target: string;
  relationLabel: string;
}

export interface ValidatedCreateProjectInput {
  title: string;
  description: string;
  sourceText: string | null;
  mapType: MapType;
  nodes: FlatMindMapNode[];
  edges: MindMapEdge[];
  decorations?: z.infer<typeof EditorDecorationsRequestSchema>;
}

export interface ValidatedUpdateGraphInput {
  title?: string;
  nodes: FlatMindMapNode[];
  edges: MindMapEdge[];
  decorations?: z.infer<typeof EditorDecorationsRequestSchema>;
}

export interface ValidatedRenameProjectInput {
  title?: string;
  description?: string;
}

function sanitizeTitleOrThrow(rawTitle: string): string {
  const title = sanitizeInlineText(rawTitle);
  if (title.length === 0) {
    throw new AppError('VALIDATION_ERROR', 'Judul proyek tidak boleh kosong.', {
      details: { field: 'title' },
    });
  }
  if (title.length > limits.maxTitleLength) {
    throw new AppError(
      'INPUT_TOO_LONG',
      `Judul proyek melebihi batas maksimal ${limits.maxTitleLength} karakter.`,
      { details: { field: 'title', maxLength: limits.maxTitleLength } },
    );
  }
  return title;
}

function sanitizeNodesAndEdges(
  rawNodes: z.infer<typeof ProjectNodeInputSchema>[],
  rawEdges: z.infer<typeof ProjectEdgeInputSchema>[],
): { nodes: FlatMindMapNode[]; edges: MindMapEdge[] } {
  const nodes: FlatMindMapNode[] = rawNodes.map((node) => {
    const label = sanitizeInlineText(node.label);
    if (label.length === 0) {
      throw new AppError('VALIDATION_ERROR', 'Label node tidak boleh kosong.', {
        details: { nodeId: node.id },
      });
    }
    if (label.length > limits.maxNodeLabelLength) {
      throw new AppError(
        'INPUT_TOO_LONG',
        `Label node "${label.slice(0, 20)}..." melebihi batas ${limits.maxNodeLabelLength} karakter.`,
        { details: { nodeId: node.id, maxLength: limits.maxNodeLabelLength } },
      );
    }

    const description = sanitizeDescription(node.description);
    if (description.length > limits.maxNodeDescLength) {
      throw new AppError(
        'INPUT_TOO_LONG',
        `Deskripsi node melebihi batas ${limits.maxNodeDescLength} karakter.`,
        { details: { nodeId: node.id, maxLength: limits.maxNodeDescLength } },
      );
    }

    return {
      id: node.id,
      parentId: node.parentId,
      label,
      description,
      nodeType: node.nodeType ?? (node.parentId === null ? 'root' : 'branch'),
      position: node.position,
      orderIndex: node.orderIndex,
    };
  });

  const edges: MindMapEdge[] = rawEdges.map((edge) => {
    const relationLabel = sanitizeInlineText(edge.relationLabel);
    if (relationLabel.length > limits.maxNodeLabelLength) {
      throw new AppError(
        'INPUT_TOO_LONG',
        `Label relasi edge maksimal ${limits.maxNodeLabelLength} karakter.`,
      );
    }
    return {
      id: edge.id ?? crypto.randomUUID(),
      source: edge.source,
      target: edge.target,
      relationLabel,
    };
  });

  return { nodes, edges };
}

export function parseCreateProjectInput(rawBody: unknown): ValidatedCreateProjectInput {
  const parsed = CreateProjectRawSchema.parse(rawBody);
  const title = sanitizeTitleOrThrow(parsed.title);
  const description = sanitizeDescription(parsed.description);
  if (description.length > limits.maxNodeDescLength) {
    throw new AppError(
      'INPUT_TOO_LONG',
      `Deskripsi proyek maksimal ${limits.maxNodeDescLength} karakter.`,
    );
  }

  let sourceText: string | null = null;
  if (parsed.sourceText !== null && parsed.sourceText !== undefined) {
    const sanitized = sanitizeSourceText(parsed.sourceText);
    if (sanitized.length > limits.maxTextLength) {
      throw new AppError(
        'INPUT_TOO_LONG',
        `Teks sumber maksimal ${limits.maxTextLength} karakter.`,
      );
    }
    sourceText = sanitized.length > 0 ? sanitized : null;
  }

  const { nodes, edges } = sanitizeNodesAndEdges(parsed.nodes, parsed.edges);

  return {
    title,
    description,
    sourceText,
    mapType: parsed.mapType,
    nodes,
    edges,
    decorations: parsed.decorations,
  };
}

export function parseUpdateProjectGraphInput(rawBody: unknown): ValidatedUpdateGraphInput {
  const parsed = UpdateProjectGraphRawSchema.parse(rawBody);
  const title = parsed.title !== undefined ? sanitizeTitleOrThrow(parsed.title) : undefined;
  const { nodes, edges } = sanitizeNodesAndEdges(parsed.nodes, parsed.edges);

  return {
    title,
    nodes,
    edges,
    decorations: parsed.decorations,
  };
}

export function parseRenameProjectInput(rawBody: unknown): ValidatedRenameProjectInput {
  const parsed = RenameProjectRawSchema.parse(rawBody);
  const result: ValidatedRenameProjectInput = {};

  if (parsed.title !== undefined) {
    result.title = sanitizeTitleOrThrow(parsed.title);
  }

  if (parsed.description !== undefined) {
    const description = sanitizeDescription(parsed.description);
    if (description.length > limits.maxNodeDescLength) {
      throw new AppError(
        'INPUT_TOO_LONG',
        `Deskripsi proyek maksimal ${limits.maxNodeDescLength} karakter.`,
      );
    }
    result.description = description;
  }

  if (result.title === undefined && result.description === undefined) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Minimal kirim judul atau deskripsi baru untuk memperbarui proyek.',
    );
  }

  return result;
}
