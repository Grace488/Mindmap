import { describe, expect, it } from 'vitest';
import {
  decodeProjectsCursor,
  encodeProjectsCursor,
  escapeIlikeSearch,
} from '@/lib/server/projects';
import { validateGraph } from '@/lib/server/schemas';

function node(
  node_id: string,
  parent_id: string | null,
  order_index = 0,
  extra: Record<string, unknown> = {},
) {
  return {
    node_id,
    parent_id,
    label: node_id,
    description: '',
    node_type: 'leaf',
    order_index,
    position_x: 0,
    position_y: 0,
    ...extra,
  };
}

describe('validateGraph', () => {
  it('requires one connected root and rejects orphan and cyclic nodes', () => {
    expect(() => validateGraph({ nodes: [node('root', null), node('r2', null)] })).toThrow(
      expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    );
    expect(() => validateGraph({ nodes: [node('root', null), node('orphan', 'missing')] })).toThrow(
      expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    );
    expect(() =>
      validateGraph({
        nodes: [node('root', null), node('a', 'b'), node('b', 'a')],
      }),
    ).toThrow(expect.objectContaining({ code: 'VALIDATION_ERROR' }));
  });

  it('rejects repeated IDs, excess nodes, dangling edges, and invalid positions or labels', () => {
    expect(() => validateGraph({ nodes: [node('root', null), node('root', 'root')] })).toThrow();
    expect(() =>
      validateGraph({ nodes: [node('root', null), ...Array.from({ length: 300 }, (_, i) => node(`n${i}`, 'root'))] }),
    ).toThrow();
    expect(() =>
      validateGraph({
        nodes: [node('root', null)],
        edges: [{ edge_id: 'e1', source_node_id: 'root', target_node_id: 'missing' }],
      }),
    ).toThrow();
    expect(() => validateGraph({ nodes: [node('root', null, 0, { position_x: Number.NaN })] })).toThrow();
    expect(() => validateGraph({ nodes: [node('root', null, 0, { label: 'x'.repeat(121) })] })).toThrow();
  });

  it('drops unknown fields, recalculates node types, and preserves sibling order', () => {
    const graph = validateGraph({
      nodes: [
        node('root', null, 0, { unexpected: 'drop me' }),
        node('later', 'root', 2, { node_type: 'root' }),
        node('first', 'root', 1),
        node('grandchild', 'first', 0),
      ],
    });

    expect(graph.nodes[0]).not.toHaveProperty('unexpected');
    expect(graph.nodes.map((item) => item.node_type)).toEqual(['root', 'leaf', 'branch', 'leaf']);
    expect(graph.edges).toEqual([]);
  });
});

describe('project cursors and search escaping', () => {
  it('round-trips valid cursor data and rejects malformed cursors', () => {
    const cursor = {
      updated_at: '2026-01-01T00:00:00.000Z',
      project_id: '00000000-0000-4000-8000-000000000001',
    };
    expect(decodeProjectsCursor(encodeProjectsCursor(cursor))).toEqual(cursor);
    expect(() => decodeProjectsCursor('not-base64-json')).toThrow(
      expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    );
  });

  it('escapes PostgREST ilike wildcard characters', () => {
    expect(escapeIlikeSearch('50%_done\\')).toBe('50\\%\\_done\\\\');
  });
});
