import { describe, expect, it } from 'vitest';
import { sanitizeDescription, sanitizeInlineText, sanitizeSourceText } from '@/lib/sanitize';
import { parseGenerateInput } from '@/schemas/generate';
import { flattenPositionedTree } from '@/services/graph/flatten';
import { applyTreeLayout } from '@/services/graph/layout';
import { reassembleTreeFromNodes } from '@/services/graph/reassemble';
import {
  deleteNodeWithDescendants,
  normalizeAndValidateLlmTree,
  validateFlatGraph,
} from '@/services/graph/validate-tree';
import type { FlatMindMapNode, MindMapEdge, MindMapTreeNode } from '@/types/mindmap';

describe('Sanitasi & Validasi Input', () => {
  it('membersihkan karakter kontrol, spasi berlebih, dan tag script/HTML berbahaya', () => {
    expect(sanitizeInlineText('  <script>alert(1)</script>Topik\t\nUtama   <b>AI</b>  ')).toBe(
      'Topik Utama AI',
    );
    expect(sanitizeDescription('Baris 1\u0000\u0007\n<img src=x onerror=alert(1)>Baris 2')).toBe(
      'Baris 1\nBaris 2',
    );
    expect(sanitizeSourceText('Halo\u0000   dunia\r\n\r\n\r\nCatatan   penting')).toBe(
      'Halo dunia\n\nCatatan penting',
    );
  });

  it('menolak input kosong dan input melebihi batas tanpa memanggil LLM', () => {
    expect(() => parseGenerateInput({ title: 'Judul', text: '   \n\t  ' })).toThrowError(
      /tidak boleh kosong/i,
    );

    expect(() => parseGenerateInput({ title: 'A'.repeat(101), text: 'Valid text' })).toThrowError(
      /100 karakter/,
    );

    expect(() => parseGenerateInput({ title: 'Judul', text: 'A'.repeat(8001) })).toThrowError(
      /8000 karakter/,
    );
  });
});

describe('Normalisasi, Pemangkasan, Layout, Flatten, & Reassemble Tree', () => {
  it('mengganti ID ganda dari LLM menjadi UUID unik dan menduplikasi label saudara', () => {
    const raw: MindMapTreeNode = {
      id: 'dup',
      label: 'Root Topic',
      description: 'desc',
      children: [
        { id: 'dup', label: 'Cabang A', description: '', children: [] },
        { id: 'dup', label: 'cabang a', description: 'duplikat beda huruf', children: [] },
        { id: 'n2', label: 'Cabang B', description: '', children: [] },
      ],
    };

    const normalized = normalizeAndValidateLlmTree(raw);
    expect(normalized.truncated).toBe(false);
    expect(normalized.root.children).toHaveLength(2);
    const ids = new Set([
      normalized.root.id,
      normalized.root.children[0]!.id,
      normalized.root.children[1]!.id,
    ]);
    expect(ids.size).toBe(3);
  });

  it('memangkas pohon secara deterministik saat melebihi kedalaman 4 atau 50 node dan memberi flag truncated', () => {
    const deepTree: MindMapTreeNode = {
      id: '1',
      label: 'Level 1',
      description: '',
      children: [
        {
          id: '2',
          label: 'Level 2',
          description: '',
          children: [
            {
              id: '3',
              label: 'Level 3',
              description: '',
              children: [
                {
                  id: '4',
                  label: 'Level 4',
                  description: '',
                  children: [
                    { id: '5', label: 'Level 5 Harus Dipangkas', description: '', children: [] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };

    const depthRes = normalizeAndValidateLlmTree(deepTree, { maxDepth: 4, maxNodes: 50 });
    expect(depthRes.truncated).toBe(true);
    expect(depthRes.maxDepthReached).toBe(4);
    expect(depthRes.totalNodes).toBe(4);

    const wideTree: MindMapTreeNode = {
      id: 'r',
      label: 'Root',
      description: '',
      children: Array.from({ length: 60 }, (_, idx) => ({
        id: `c-${idx}`,
        label: `Cabang ${idx + 1}`,
        description: '',
        children: [],
      })),
    };

    const wideRes = normalizeAndValidateLlmTree(wideTree, { maxDepth: 4, maxNodes: 50 });
    expect(wideRes.truncated).toBe(true);
    expect(wideRes.totalNodes).toBe(50);
  });

  it('menghitung layout non-overlapping, flatten, dan merakit ulang pohon via parentId', () => {
    const tree: MindMapTreeNode = {
      id: '11111111-1111-4111-8111-111111111111',
      label: 'Root',
      description: 'Utama',
      children: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          label: 'Anak 1',
          description: '',
          children: [],
        },
        {
          id: '33333333-3333-4333-8333-333333333333',
          label: 'Anak 2',
          description: '',
          children: [],
        },
      ],
    };

    const positioned = applyTreeLayout(tree);
    expect(positioned.position).toEqual({ x: 0, y: 0 });
    expect(positioned.children[0]!.position.y).not.toBe(positioned.children[1]!.position.y);

    const flattened = flattenPositionedTree(positioned);
    expect(flattened.nodes).toHaveLength(3);
    expect(flattened.edges).toHaveLength(2);

    const reassembled = reassembleTreeFromNodes(flattened.nodes);
    expect(reassembled.id).toBe(positioned.id);
    expect(reassembled.children.map((c) => c.label)).toEqual(['Anak 1', 'Anak 2']);
    expect(reassembled.children[0]!.position).toEqual(positioned.children[0]!.position);
  });
});

describe('Validasi Graph Datar (BR-02..BR-06)', () => {
  const rootId = '11111111-1111-4111-8111-111111111111';
  const childId = '22222222-2222-4222-8222-222222222222';
  const grandChildId = '33333333-3333-4333-8333-333333333333';

  const baseNodes: FlatMindMapNode[] = [
    {
      id: rootId,
      parentId: null,
      label: 'Root',
      description: '',
      nodeType: 'root',
      position: { x: 0, y: 0 },
      orderIndex: 0,
    },
    {
      id: childId,
      parentId: rootId,
      label: 'Branch',
      description: '',
      nodeType: 'branch',
      position: { x: 280, y: 0 },
      orderIndex: 0,
    },
    {
      id: grandChildId,
      parentId: childId,
      label: 'Leaf',
      description: '',
      nodeType: 'leaf',
      position: { x: 560, y: 0 },
      orderIndex: 0,
    },
  ];

  it('mendeteksi siklus dan menolak lebih dari satu root atau parent tidak valid', () => {
    const cycleNodes: FlatMindMapNode[] = [
      baseNodes[0]!,
      { ...baseNodes[1]!, parentId: grandChildId },
      baseNodes[2]!,
    ];
    expect(() => validateFlatGraph(cycleNodes, [])).toThrowError(/siklus|tidak terhubung/i);

    const twoRoots: FlatMindMapNode[] = [baseNodes[0]!, { ...baseNodes[1]!, parentId: null }];
    expect(() => validateFlatGraph(twoRoots, [])).toThrowError(/satu node root/i);

    const missingParent: FlatMindMapNode[] = [
      baseNodes[0]!,
      { ...baseNodes[1]!, parentId: '99999999-9999-4999-8999-999999999999' },
    ];
    expect(() => validateFlatGraph(missingParent, [])).toThrowError(/parentId/i);
  });

  it('TC-06: menghapus node induk ikut menghapus turunan; menghapus semua anak mengubah induk jadi leaf', () => {
    const edges: MindMapEdge[] = [
      { id: 'e1', source: rootId, target: childId, relationLabel: '' },
      { id: 'e2', source: childId, target: grandChildId, relationLabel: '' },
    ];

    // Hapus grandChild -> child menjadi leaf tanpa error
    const afterDeleteLeaf = deleteNodeWithDescendants(baseNodes, edges, grandChildId);
    expect(afterDeleteLeaf.nodes).toHaveLength(2);
    expect(afterDeleteLeaf.nodes.find((n) => n.id === childId)?.nodeType).toBe('leaf');

    // Hapus child (induk) -> grandChild ikut terhapus
    const afterDeleteParent = deleteNodeWithDescendants(baseNodes, edges, childId);
    expect(afterDeleteParent.nodes).toHaveLength(1);
    expect(afterDeleteParent.nodes[0]!.id).toBe(rootId);
    expect(afterDeleteParent.edges).toHaveLength(0);
  });
});
