import type { FlatMindMapNode, MapType, MindMapEdge } from '@/types/mindmap';

export interface BranchVisualStyle {
  bg: string;
  bd: string;
  borderStyle: 'solid' | 'dashed' | 'dotted' | 'double';
  width: number;
  glyph: string;
  dashArray: string;
}

export const BRANCH_STYLES: readonly BranchVisualStyle[] = [
  { bg: '#E4E4FD', bd: '#5E60E8', borderStyle: 'solid', width: 3, glyph: '●', dashArray: '' },
  { bg: '#E1ECF8', bd: '#2F6FB8', borderStyle: 'dashed', width: 2, glyph: '■', dashArray: '9 6' },
  { bg: '#F8E4DC', bd: '#C2573A', borderStyle: 'dotted', width: 3, glyph: '▲', dashArray: '2 6' },
  {
    bg: '#E6EDDA',
    bd: '#4E7A2C',
    borderStyle: 'double',
    width: 4,
    glyph: '◆',
    dashArray: '14 4 3 4',
  },
];

// [lebar, tinggi, font px] sesuai kedalaman 0..3+
const NODE_DIMENSIONS: readonly [number, number, number][] = [
  [200, 64, 18],
  [180, 56, 16],
  [160, 48, 14],
  [150, 44, 14],
];

export function getNodeDimensions(depth: number): [number, number, number] {
  const index = Math.min(Math.max(depth, 0), NODE_DIMENSIONS.length - 1);
  return NODE_DIMENSIONS[index] ?? [150, 44, 14];
}

export interface NodeMeta {
  depth: number;
  groupIndex: number;
}

export function computeNodeMeta(nodes: FlatMindMapNode[]): Record<string, NodeMeta> {
  const byId = new Map<string, FlatMindMapNode>();
  nodes.forEach((n) => byId.set(n.id, n));

  const root = nodes.find((n) => !n.parentId);
  const topBranches = root
    ? nodes
        .filter((n) => n.parentId === root.id)
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((n) => n.id)
    : [];

  const result: Record<string, NodeMeta> = {};
  for (const node of nodes) {
    let depth = 0;
    let cursor = node;
    let branchId = node.id;
    const visited = new Set<string>([node.id]);

    while (cursor.parentId && byId.has(cursor.parentId)) {
      if (visited.has(cursor.parentId)) break;
      visited.add(cursor.parentId);
      branchId = cursor.id;
      cursor = byId.get(cursor.parentId)!;
      depth += 1;
    }

    const groupIndex = depth > 0 ? Math.max(0, topBranches.indexOf(branchId)) % BRANCH_STYLES.length : -1;
    result[node.id] = { depth, groupIndex };
  }

  return result;
}

export function normalizeNodeTypes(nodes: FlatMindMapNode[]): FlatMindMapNode[] {
  return nodes.map((node) => {
    if (!node.parentId) {
      return { ...node, nodeType: 'root' };
    }
    const hasChild = nodes.some((candidate) => candidate.parentId === node.id);
    return { ...node, nodeType: hasChild ? 'branch' : 'leaf' };
  });
}

export function getDescendantIds(nodes: FlatMindMapNode[], targetId: string): string[] {
  const children = nodes.filter((n) => n.parentId === targetId).map((n) => n.id);
  return children.reduce<string[]>(
    (acc, childId) => acc.concat(getDescendantIds(nodes, childId)),
    children,
  );
}

export function computeAutoLayout(nodes: FlatMindMapNode[]): FlatMindMapNode[] {
  const byParent = (parentId: string | null) =>
    nodes.filter((n) => n.parentId === parentId).sort((a, b) => a.orderIndex - b.orderIndex);

  let row = 0;
  const positions: Record<string, { x: number; y: number }> = {};

  const walk = (id: string, depth: number): number => {
    const kids = byParent(id);
    if (kids.length === 0) {
      positions[id] = { x: depth * 250, y: row * 74 };
      row += 1;
      return positions[id].y;
    }
    const childYs = kids.map((child) => walk(child.id, depth + 1));
    const first = childYs[0] ?? 0;
    const last = childYs[childYs.length - 1] ?? 0;
    positions[id] = { x: depth * 250, y: (first + last) / 2 };
    return positions[id].y;
  };

  const root = nodes.find((n) => !n.parentId);
  if (root) {
    walk(root.id, 0);
  }

  return nodes.map((n) => ({ ...n, position: positions[n.id] ?? n.position }));
}

export function buildHierarchyEdges(
  nodes: FlatMindMapNode[],
  existingEdges: MindMapEdge[] = [],
): MindMapEdge[] {
  const validNodeIds = new Set(nodes.map((n) => n.id));
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const existingMap = new Map<string, MindMapEdge>();
  const crossEdges: MindMapEdge[] = [];

  for (const edge of existingEdges) {
    existingMap.set(`${edge.source}:${edge.target}`, edge);
    const targetNode = nodeById.get(edge.target);
    if (
      validNodeIds.has(edge.source) &&
      validNodeIds.has(edge.target) &&
      edge.source !== edge.target &&
      targetNode &&
      targetNode.parentId !== edge.source
    ) {
      crossEdges.push(edge);
    }
  }

  const hierarchyEdges = nodes
    .filter((n) => n.parentId !== null && validNodeIds.has(n.parentId))
    .map((n) => {
      const key = `${n.parentId}:${n.id}`;
      const prev = existingMap.get(key);
      return {
        id: prev?.id ?? makeUuid(),
        source: n.parentId as string,
        target: n.id,
        relationLabel: prev?.relationLabel ?? '',
      };
    });

  return [...hierarchyEdges, ...crossEdges];
}

export function isCrossEdge(nodes: FlatMindMapNode[], edge: MindMapEdge): boolean {
  const target = nodes.find((n) => n.id === edge.target);
  return target ? target.parentId !== edge.source : false;
}

export function getAncestorLabels(nodes: FlatMindMapNode[], nodeId: string): string[] {
  const byId = new Map<string, FlatMindMapNode>();
  nodes.forEach((n) => byId.set(n.id, n));
  const labels: string[] = [];
  let current = byId.get(nodeId);
  const visited = new Set<string>();

  while (current?.parentId && byId.has(current.parentId)) {
    if (visited.has(current.parentId)) break;
    visited.add(current.parentId);
    const parent = byId.get(current.parentId)!;
    labels.unshift(parent.label);
    current = parent;
  }

  return labels;
}

export function getAncestorIds(nodes: FlatMindMapNode[], nodeId: string): string[] {
  const byId = new Map<string, FlatMindMapNode>();
  nodes.forEach((n) => byId.set(n.id, n));
  const ids: string[] = [];
  let current = byId.get(nodeId);
  const visited = new Set<string>();

  while (current?.parentId && byId.has(current.parentId)) {
    if (visited.has(current.parentId)) break;
    visited.add(current.parentId);
    ids.push(current.parentId);
    current = byId.get(current.parentId)!;
  }

  return ids;
}

export function computeBoundingBox(
  nodes: FlatMindMapNode[],
  metaMap: Record<string, NodeMeta>,
): { x0: number; y0: number; x1: number; y1: number } {
  if (nodes.length === 0) {
    return { x0: 0, y0: 0, x1: 200, y1: 64 };
  }
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;

  for (const n of nodes) {
    const [w, h] = getNodeDimensions(metaMap[n.id]?.depth ?? 0);
    x0 = Math.min(x0, n.position.x);
    y0 = Math.min(y0, n.position.y);
    x1 = Math.max(x1, n.position.x + w);
    y1 = Math.max(y1, n.position.y + h);
  }

  return { x0, y0, x1, y1 };
}

export function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function formatRelativeTime(isoDate: string, locale: 'id-ID' | 'en-US' = 'id-ID'): string {
  const relativeTime = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const timestamp = new Date(isoDate).getTime();
  if (Number.isNaN(timestamp)) {
    return locale === 'en-US' ? 'just now' : 'baru saja';
  }
  const diffMs = Date.now() - timestamp;
  const diffMinutes = Math.floor(diffMs / 60000);
  if (diffMinutes < 1) return locale === 'en-US' ? 'just now' : 'baru saja';
  if (diffMinutes < 60) return relativeTime.format(-diffMinutes, 'minute');
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return relativeTime.format(-diffHours, 'hour');
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return relativeTime.format(-diffDays, 'day');
  return new Date(isoDate).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const SAMPLE_SOURCE_TEXT =
  'Rapat kickoff aplikasi catatan. Tujuan: rilis versi beta bulan depan dengan 1.000 pengguna awal. Langkah: riset pengguna, desain wireframe, uji kebergunaan, lalu rilis. Risiko: anggaran terbatas, jadwal ketat, tim kecil, dan pasar yang ramai. Jadwal minggu 1 untuk riset, minggu 2 untuk desain.';

export const MAP_TYPE_OPTIONS: { value: MapType; label: string; description: string }[] = [
  { value: 'summary', label: 'Ringkasan', description: 'Rangkum teks jadi poin utama.' },
  { value: 'brainstorming', label: 'Brainstorming', description: 'Kembangkan ide ke segala arah.' },
  { value: 'planning', label: 'Perencanaan', description: 'Susun tujuan, langkah, dan risiko.' },
];

type TreeSeed = string | [string, TreeSeed[]];

const LAUNCH_TREE: TreeSeed = [
  'Peluncuran Produk',
  [
    ['Tujuan', ['Target 1.000 pengguna', 'Ukuran sukses']],
    ['Langkah', ['Riset', ['Desain', [['Wireframe', ['Uji kebergunaan']]]], 'Rilis']],
    ['Risiko', ['Anggaran', 'Jadwal', 'Tim', 'Pasar']],
    ['Jadwal', ['Minggu 1', 'Minggu 2']],
  ],
];

function deterministicUuid(index: number): string {
  const hex = index.toString(16).padStart(12, '0');
  return `10000000-0000-4000-8000-${hex}`;
}

function buildTreeNodes(tree: TreeSeed, seedOffset = 0): FlatMindMapNode[] {
  let counter = seedOffset;
  const raw: FlatMindMapNode[] = [];

  const walk = (item: TreeSeed, parentId: string | null, orderIndex: number, depth: number) => {
    const [label, children = []] = typeof item === 'string' ? [item] : item;
    counter += 1;
    const id = deterministicUuid(counter);
    raw.push({
      id,
      parentId,
      label,
      description: '',
      nodeType: depth === 0 ? 'root' : children.length > 0 ? 'branch' : 'leaf',
      position: { x: 0, y: 0 },
      orderIndex,
    });
    children.forEach((child, idx) => walk(child, id, idx, depth + 1));
  };

  walk(tree, null, 0, 0);
  return computeAutoLayout(raw);
}

export function buildDemoNodes(): FlatMindMapNode[] {
  return buildTreeNodes(LAUNCH_TREE, 0);
}

export interface DemoScenario {
  id: 'meeting' | 'lecture' | 'idea';
  tabLabel: string;
  title: string;
  mapType: MapType;
  sourceText: string;
  nodes: FlatMindMapNode[];
}

const LAUNCH_TREE_EN: TreeSeed = [
  'Product Launch',
  [
    ['Goals', ['Reach 1,000 users', 'Success metrics']],
    ['Steps', ['Research', ['Design', [['Wireframe', ['Usability test']]]], 'Release']],
    ['Risks', ['Budget', 'Schedule', 'Team', 'Market']],
    ['Schedule', ['Week 1', 'Week 2']],
  ],
];

const SAMPLE_SOURCE_TEXT_EN =
  'Kickoff meeting for a note-taking app. Goal: release the beta next month with 1,000 early users. Steps: user research, wireframe design, usability testing, then release. Risks: limited budget, tight schedule, small team, and a crowded market. Week 1 for research, week 2 for design.';

export function getSampleSourceText(lang: 'id' | 'en'): string {
  return lang === 'en' ? SAMPLE_SOURCE_TEXT_EN : SAMPLE_SOURCE_TEXT;
}

export function getDemoScenarios(lang: 'id' | 'en'): DemoScenario[] {
  if (lang === 'en') {
    return [
      {
        id: 'meeting',
        tabLabel: 'Meeting Notes',
        title: 'Product Launch',
        mapType: 'planning',
        sourceText: SAMPLE_SOURCE_TEXT_EN,
        nodes: buildTreeNodes(LAUNCH_TREE_EN, 0),
      },
      {
        id: 'lecture',
        tabLabel: 'Lecture Notes',
        title: 'Effective Study Strategy',
        mapType: 'summary',
        sourceText:
          'Studying feels much clearer when time, method, and environment work together. Build a realistic schedule with short focus blocks and rest breaks. Avoid passive rereading—use active recall, spaced repetition, and practice quizzes to check understanding. Set up a quiet, well-lit desk and review progress every week.',
        nodes: buildTreeNodes(
          [
            'Study Strategy',
            [
              ['Time Management', ['Realistic schedule', 'Focus blocks + breaks']],
              ['Active Methods', ['Active recall', 'Spaced repetition', 'Practice quizzes']],
              ['Environment', ['Minimal distractions', 'Weekly review']],
            ],
          ],
          100,
        ),
      },
      {
        id: 'idea',
        tabLabel: 'Business Idea',
        title: 'Neighborhood Coffee Shop',
        mapType: 'brainstorming',
        sourceText:
          'A small coffee shop can start with a simple, testable concept. Build a focused core menu with signature coffee, non-coffee drinks, and light snacks. Understand nearby customers: commuters want quick service, students need a cozy study spot, and locals enjoy a friendly vibe. Promote via local social media and track inventory and hours weekly.',
        nodes: buildTreeNodes(
          [
            'Local Coffee Shop',
            [
              ['Core Menu', ['Signature coffee', 'Non-coffee', 'Light snacks']],
              ['Customer Segments', ['Commuters', 'Students', 'Locals']],
              ['Promotion', ['Local social media', 'Community events']],
              ['Operations', ['Opening hours', 'Track inventory']],
            ],
          ],
          200,
        ),
      },
    ];
  }
  return DEMO_SCENARIOS;
}

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'meeting',
    tabLabel: 'Notulen Rapat',
    title: 'Peluncuran Produk',
    mapType: 'planning',
    sourceText: SAMPLE_SOURCE_TEXT,
    nodes: buildTreeNodes(LAUNCH_TREE, 0),
  },
  {
    id: 'lecture',
    tabLabel: 'Catatan Kuliah',
    title: 'Strategi Belajar Efektif',
    mapType: 'summary',
    sourceText:
      'Belajar akan terasa lebih terarah jika waktu, metode, dan lingkungan diperhatikan bersama. Buat jadwal realistis dengan sesi fokus singkat lalu sisipkan jeda istirahat. Saat belajar materi baru, hindari hanya membaca ulang catatan—pakai active recall dan spaced repetition secara terjadwal, ditambah latihan soal untuk mengecek pemahaman. Siapkan meja yang tenang, cukup terang, dan evaluasi progres tiap minggu.',
    nodes: buildTreeNodes(
      [
        'Strategi Belajar',
        [
          ['Manajemen Waktu', ['Jadwal realistis', 'Sesi fokus + jeda']],
          ['Metode Aktif', ['Active recall', 'Spaced repetition', 'Latihan soal']],
          ['Lingkungan', ['Minim gangguan', 'Evaluasi mingguan']],
        ],
      ],
      100,
    ),
  },
  {
    id: 'idea',
    tabLabel: 'Ide Usaha',
    title: 'Kedai Kopi Lingkungan',
    mapType: 'brainstorming',
    sourceText:
      'Sebuah kedai kopi kecil bisa dimulai dari konsep ringkas yang mudah diuji. Susun menu inti berisi kopi andalan, minuman nonkopi, dan camilan ringan. Pahami karakter pengunjung sekitar: pekerja mengutamakan cepat saji, mahasiswa butuh tempat nyaman untuk belajar, warga sekitar suka suasana akrab. Promosi awal lewat media sosial lokal dan pantau stok bahan serta jam operasional tiap minggu.',
    nodes: buildTreeNodes(
      [
        'Kedai Kopi Lokal',
        [
          ['Menu Inti', ['Kopi andalan', 'Nonkopi', 'Camilan ringan']],
          ['Segmen Pengunjung', ['Pekerja cepat saji', 'Mahasiswa belajar', 'Warga sekitar']],
          ['Promosi', ['Media sosial lokal', 'Komunitas sekitar']],
          ['Operasional', ['Jam buka efektif', 'Pantau stok bahan']],
        ],
      ],
      200,
    ),
  },
];
