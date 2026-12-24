'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  useReactFlow,
  type NodeChange,
  type OnSelectionChangeParams,
} from '@xyflow/react';
import { toPng } from 'html-to-image';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Download,
  FileText,
  Frame,
  Grid2x2,
  HelpCircle,
  Link2,
  Loader2,
  Maximize,
  MousePointer2,
  Network,
  PenTool,
  Plus,
  Presentation,
  Redo2,
  Save,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  WifiOff,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AuthModal } from '@/components/AuthModal';
import { LangSwitch, useTr } from '@/components/LangProvider';
import { Mascot } from '@/components/Mascot';
import { Modal } from '@/components/Modal';
import { useToast } from '@/components/ToastProvider';
import { CrayonSticker } from '@/components/editor/CrayonStickers';
import { DrawingOverlay } from '@/components/editor/DrawingOverlay';
import { FreeLabelNode, type FreeLabelFlowNode } from '@/components/editor/FreeLabelNode';
import { MindMapEdgeLine, type MindMapFlowEdge } from '@/components/editor/MindMapEdgeLine';
import { MindMapNodeCard, type MindMapFlowNode } from '@/components/editor/MindMapNodeCard';
import { NodeDetailPanel } from '@/components/editor/NodeDetailPanel';
import { SectionFrameNode, type SectionFlowNode } from '@/components/editor/SectionFrameNode';
import { StickerNode, type StickerFlowNode } from '@/components/editor/StickerNode';
import { StickyNoteNode, type StickyFlowNode } from '@/components/editor/StickyNoteNode';
import {
  WASHI_STYLES,
  WashiTapeNode,
  type WashiTapeFlowNode,
} from '@/components/editor/WashiTapeNode';
import {
  STICKER_OPTIONS,
  STICKY_COLORS,
  getNodeCustomColor,
} from '@/components/editor/decorations';
import { APP_LIMITS, UI_CLASSES } from '@/config/limits';
import {
  ApiClientError,
  createProject,
  getApiErrorMessage,
  saveProjectGraph,
} from '@/lib/api';
import {
  buildHierarchyEdges,
  computeAutoLayout,
  computeNodeMeta,
  getAncestorIds,
  getDescendantIds,
  isCrossEdge,
  makeUuid,
  normalizeNodeTypes,
} from '@/lib/mindmap-utils';
import {
  clearEditorBackup,
  clearPendingNewDraft,
  getGuestSaveAck,
  loadEditorBackup,
  saveEditorBackup,
  saveEditorDecorations,
  saveProjectPreviewNodes,
  setGuestSaveAck,
  type CanvasBgTheme,
  type DrawingStroke,
  type EditorDecorations,
  type StickerKind,
  type StickyColorKey,
  type WashiPattern,
} from '@/lib/storage';
import { getCurrentUser } from '@/lib/supabase';
import type { FlatMindMapNode, MapType, MindMapEdge, SaveStatus } from '@/types/mindmap';

type CanvasFlowNode =
  | MindMapFlowNode
  | StickyFlowNode
  | StickerFlowNode
  | FreeLabelFlowNode
  | SectionFlowNode
  | WashiTapeFlowNode;

interface GraphSnapshot {
  nodes: FlatMindMapNode[];
  edges: MindMapEdge[];
}

const NODE_TYPES = {
  mindmapNode: MindMapNodeCard,
  stickyNote: StickyNoteNode,
  stickerNode: StickerNode,
  freeLabel: FreeLabelNode,
  sectionFrame: SectionFrameNode,
  washiTape: WashiTapeNode,
};
const EDGE_TYPES = { mindmapEdge: MindMapEdgeLine };

const PEN_COLORS = ['#5E60E8', '#EC4899', '#F59E0B', '#22C55E', '#0EA5E9', '#141414'] as const;
const BG_THEMES: readonly { key: CanvasBgTheme; label: string }[] = [
  { key: 'dots', label: 'Titik' },
  { key: 'grid', label: 'Kisi' },
  { key: 'lines', label: 'Garis' },
  { key: 'plain', label: 'Polos' },
] as const;
const WASHI_PATTERNS: readonly WashiPattern[] = ['polka', 'stripe', 'check', 'lavender'] as const;
const WASHI_PATTERN_LABEL: Record<WashiPattern, string> = {
  polka: 'Bintik',
  stripe: 'Garis',
  check: 'Kotak-kotak',
  lavender: 'Lavender',
};

const SHORTCUTS: readonly [string, string][] = [
  ['Enter', 'Selesai edit'],
  ['Tab', 'Tambah anak'],
  ['Delete', 'Hapus node'],
  ['Ctrl+S', 'Simpan'],
  ['Ctrl+Z / Ctrl+Y', 'Urungkan / ulangi'],
  ['Shift + drag', 'Pilih beberapa elemen'],
  ['F', 'Sesuaikan tampilan'],
  ['Esc', 'Batal mode hubungkan'],
];

interface EditorWorkspaceProps {
  initialProjectId: string | null;
  initialTitle: string;
  initialMapType: MapType;
  initialSourceText: string | null;
  initialNodes: FlatMindMapNode[];
  initialEdges: MindMapEdge[];
  initialDecorations: EditorDecorations;
  initialStatus: SaveStatus;
  showAiBanner: boolean;
}

function EditorWorkspaceInner({
  initialProjectId,
  initialTitle,
  initialMapType,
  initialSourceText,
  initialNodes,
  initialEdges,
  initialDecorations,
  initialStatus,
  showAiBanner,
}: EditorWorkspaceProps) {
  const tr = useTr();
  const router = useRouter();
  const { showToast } = useToast();
  const { fitView, zoomIn, zoomOut, screenToFlowPosition } = useReactFlow();

  const [projectId, setProjectId] = useState<string | null>(initialProjectId);
  const [title, setTitle] = useState(initialTitle);
  const [titleEditing, setTitleEditing] = useState(false);
  const [nodes, setNodes] = useState<FlatMindMapNode[]>(initialNodes);
  const [edges, setEdges] = useState<MindMapEdge[]>(initialEdges);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(() => new Set());
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [linkSourceId, setLinkSourceId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(initialStatus);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(false);
  const [bannerOpen, setBannerOpen] = useState(showAiBanner);
  const [stickyPopoverOpen, setStickyPopoverOpen] = useState(false);
  const [stickerPopoverOpen, setStickerPopoverOpen] = useState(false);
  const [penPopoverOpen, setPenPopoverOpen] = useState(false);
  const [themePopoverOpen, setThemePopoverOpen] = useState(false);
  const [tapePopoverOpen, setTapePopoverOpen] = useState(false);
  const [drawMode, setDrawMode] = useState(false);
  const [textMode, setTextMode] = useState(false);
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0]);
  const [penHighlighter, setPenHighlighter] = useState(false);
  const [stampKind, setStampKind] = useState<StickerKind | null>(null);
  const [presentMode, setPresentMode] = useState(false);
  const decorationKey = projectId ?? 'new';
  const [decorations, setDecorations] = useState<EditorDecorations>(initialDecorations);
  const [nodeMeasurements, setNodeMeasurements] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const decorationsRef = useRef(decorations);
  const persistedDecorationsRef = useRef(decorations);
  const isDraggingNodeRef = useRef(false);
  decorationsRef.current = decorations;

  useEffect(() => {
    if (persistedDecorationsRef.current !== decorations) {
      setSaveStatus((current) => (current === 'saving' ? current : 'unsaved'));
    }
  }, [decorations]);

  useEffect(() => {
    if (isDraggingNodeRef.current) return;
    saveEditorDecorations(decorationKey, decorations);
  }, [decorationKey, decorations]);

  const handleAddSticky = useCallback((color: StickyColorKey) => {
    const offset = Math.floor(Math.random() * 140) - 70;
    const rotation = Math.round((Math.random() * 6 - 3) * 10) / 10;
    const id = `sticky-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    setDecorations((prev) => ({
      ...prev,
      stickies: [
        ...prev.stickies,
        {
          id,
          text: '',
          color,
          position: { x: 240 + offset, y: 120 + offset },
          rotation,
        },
      ],
    }));
    setStickyPopoverOpen(false);
  }, []);
  const handleStartEditLabel = useCallback((id: string) => {
    setEditingLabelId(id);
  }, []);
  const handleStopEditLabel = useCallback((id: string) => {
    setEditingLabelId((current) => (current === id ? null : current));
  }, []);

  const handleAddSticker = useCallback((kind: StickerKind) => {
    const offset = Math.floor(Math.random() * 140) - 70;
    const id = `sticker-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    setDecorations((prev) => ({
      ...prev,
      stickers: [
        ...prev.stickers,
        {
          id,
          kind,
          position: { x: 300 + offset, y: 60 + offset },
          scale: 1,
        },
      ],
    }));
    setStickerPopoverOpen(false);
  }, []);

  const handleUpdateStickyText = useCallback((id: string, text: string) => {
    setDecorations((prev) => ({
      ...prev,
      stickies: prev.stickies.map((s) => (s.id === id ? { ...s, text } : s)),
    }));
  }, []);

  const handleUpdateStickyColor = useCallback((id: string, color: StickyColorKey) => {
    setDecorations((prev) => ({
      ...prev,
      stickies: prev.stickies.map((s) => (s.id === id ? { ...s, color } : s)),
    }));
  }, []);

  const handleDeleteSticky = useCallback((id: string) => {
    setDecorations((prev) => ({
      ...prev,
      stickies: prev.stickies.filter((s) => s.id !== id),
    }));
  }, []);

  const handleUpdateStickerScale = useCallback((id: string, scale: number) => {
    setDecorations((prev) => ({
      ...prev,
      stickers: prev.stickers.map((s) => (s.id === id ? { ...s, scale } : s)),
    }));
  }, []);

  const handleDeleteSticker = useCallback((id: string) => {
    setDecorations((prev) => ({
      ...prev,
      stickers: prev.stickers.filter((s) => s.id !== id),
    }));
  }, []);

  const handleChangeNodeColor = useCallback((id: string, colorKey: string | null) => {
    setDecorations((prev) => {
      const next = { ...prev.nodeColors };
      if (colorKey) {
        next[id] = colorKey;
      } else {
        delete next[id];
      }
      return { ...prev, nodeColors: next };
    });
  }, []);

  const closeAllPopovers = useCallback(() => {
    setStickyPopoverOpen(false);
    setStickerPopoverOpen(false);
    setPenPopoverOpen(false);
    setThemePopoverOpen(false);
    setTapePopoverOpen(false);
  }, []);

  const handleAddFreeLabel = useCallback((position: { x: number; y: number }) => {
    const id = `label-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    setDecorations((prev) => ({
      ...prev,
      labels: [
        ...prev.labels,
        {
          id,
          text: 'Section Title',
          color: '#141414',
          scale: 1,
          position,
        },
      ],
    }));
    return id;
  }, []);

  const handleAddSection = useCallback(() => {
    const id = `section-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    setDecorations((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          id,
          title: 'Priority Group',
          color: 'lavender',
          position: { x: 120, y: 20 },
          width: 340,
          height: 220,
        },
      ],
    }));
    closeAllPopovers();
  }, [closeAllPopovers]);

  const handleAddTape = useCallback(
    (pattern: WashiPattern) => {
      const id = `tape-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      setDecorations((prev) => ({
        ...prev,
        tapes: [
          ...prev.tapes,
          {
            id,
            pattern,
            position: { x: 220, y: 80 },
            rotation: -6,
            width: 140,
          },
        ],
      }));
      closeAllPopovers();
    },
    [closeAllPopovers],
  );

  const handleAddDrawing = useCallback((stroke: DrawingStroke) => {
    setDecorations((prev) => ({ ...prev, drawings: [...prev.drawings, stroke] }));
  }, []);

  const handleUndoDrawing = useCallback(() => {
    setDecorations((prev) => ({ ...prev, drawings: prev.drawings.slice(0, -1) }));
  }, []);

  const handleClearDrawings = useCallback(() => {
    setDecorations((prev) => ({ ...prev, drawings: [] }));
  }, []);

  const handleSetBgTheme = useCallback(
    (bgTheme: CanvasBgTheme) => {
      setDecorations((prev) => ({ ...prev, bgTheme }));
      closeAllPopovers();
    },
    [closeAllPopovers],
  );

  const handleExportMarkdown = useCallback(() => {
    const byParent = new Map<string | null, FlatMindMapNode[]>();
    for (const node of nodesRef.current) {
      const list = byParent.get(node.parentId) ?? [];
      list.push(node);
      byParent.set(node.parentId, list);
    }
    for (const list of byParent.values()) {
      list.sort((a, b) => a.orderIndex - b.orderIndex);
    }

    const lines: string[] = [`# ${title}`, ''];
    const walk = (parentId: string | null, depth: number) => {
      const children = byParent.get(parentId) ?? [];
      for (const child of children) {
        if (depth === 0) {
          lines.push(`## ${child.label}`);
          if (child.description.trim()) lines.push('', child.description.trim());
          lines.push('');
        } else {
          const indent = '  '.repeat(Math.max(0, depth - 1));
          const desc = child.description.trim() ? ` — ${child.description.trim()}` : '';
          lines.push(`${indent}- **${child.label}**${desc}`);
        }
        walk(child.id, depth + 1);
      }
    };
    walk(null, 0);

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mindmap'}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('ok', tr('Markdown outline downloaded'));
  }, [showToast, title, tr]);

  const handleUpdateLabelText = useCallback((id: string, text: string) => {
    setDecorations((prev) => ({
      ...prev,
      labels: prev.labels.map((l) => (l.id === id ? { ...l, text } : l)),
    }));
  }, []);
  const handleUpdateLabelColor = useCallback((id: string, color: string) => {
    setDecorations((prev) => ({
      ...prev,
      labels: prev.labels.map((l) => (l.id === id ? { ...l, color } : l)),
    }));
  }, []);
  const handleUpdateLabelScale = useCallback((id: string, scale: number) => {
    setDecorations((prev) => ({
      ...prev,
      labels: prev.labels.map((l) => (l.id === id ? { ...l, scale } : l)),
    }));
  }, []);
  const handleDeleteLabel = useCallback((id: string) => {
    setDecorations((prev) => ({ ...prev, labels: prev.labels.filter((l) => l.id !== id) }));
  }, []);

  const handleUpdateSectionTitle = useCallback((id: string, title: string) => {
    setDecorations((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === id ? { ...s, title } : s)),
    }));
  }, []);
  const handleUpdateSectionColor = useCallback((id: string, color: StickyColorKey) => {
    setDecorations((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === id ? { ...s, color } : s)),
    }));
  }, []);
  const handleResizeSection = useCallback((id: string, width: number, height: number) => {
    setDecorations((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === id ? { ...s, width, height } : s)),
    }));
  }, []);
  const handleDeleteSection = useCallback((id: string) => {
    setDecorations((prev) => ({ ...prev, sections: prev.sections.filter((s) => s.id !== id) }));
  }, []);

  const handleRotateTape = useCallback((id: string, rotation: number) => {
    setDecorations((prev) => ({
      ...prev,
      tapes: prev.tapes.map((t) => (t.id === id ? { ...t, rotation } : t)),
    }));
  }, []);
  const handleDeleteTape = useCallback((id: string) => {
    setDecorations((prev) => ({ ...prev, tapes: prev.tapes.filter((t) => t.id !== id) }));
  }, []);
  const [hintOpen, setHintOpen] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' && navigator.onLine === false,
  );
  const [modalState, setModalState] = useState<
    | { type: 'delete'; id: string }
    | { type: 'exit' }
    | { type: 'restore-backup' }
    | { type: 'guest-save'; afterSave?: () => void }
    | { type: 'expired'; afterSave?: () => void }
    | null
  >(null);
  const [authOpen, setAuthOpen] = useState(false);
  const pendingAfterAuthRef = useRef<(() => void) | null>(null);
  const recoveryBackupRef = useRef<ReturnType<typeof loadEditorBackup>>(null);

  const pastRef = useRef<GraphSnapshot[]>([]);
  const futureRef = useRef<GraphSnapshot[]>([]);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const titleRef = useRef(title);
  const saveStatusRef = useRef(saveStatus);
  const saveInFlightRef = useRef(false);
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);

  nodesRef.current = nodes;
  edgesRef.current = edges;
  titleRef.current = title;
  saveStatusRef.current = saveStatus;

  const backupKey = projectId ?? 'new';

  useEffect(() => {
    const existingBackup = loadEditorBackup(backupKey);
    if (existingBackup && existingBackup.nodes.length > 0) {
      recoveryBackupRef.current = existingBackup;
      setModalState({ type: 'restore-backup' });
    }
  }, [backupKey, initialProjectId]);

  useEffect(() => {
    let active = true;
    void getCurrentUser()
      .then((user) => {
        if (active) setAutoSaveEnabled(Boolean(user && !user.is_anonymous));
      })
      .catch(() => {
        if (active) {
          showToast('err', tr('Sesi akun tidak dapat diperiksa. Simpan proyek secara manual.'));
        }
      });
    return () => {
      active = false;
    };
  }, [showToast, tr]);

  useEffect(() => {
    const t1 = setTimeout(() => {
      void fitView({ padding: 0.2, duration: 250 });
    }, 80);
    const t2 = setTimeout(() => setHintOpen(false), 9000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [fitView]);

  // Simpan cadangan sementara di browser setiap kali ada perubahan yang belum tersimpan
  useEffect(() => {
    if (recoveryBackupRef.current) return;
    if (saveStatus === 'unsaved' || saveStatus === 'failed') {
      saveEditorBackup(backupKey, {
        title,
        nodes,
        edges,
        updatedAt: new Date().toISOString(),
      });
    }
  }, [backupKey, edges, nodes, saveStatus, title]);

  // Peringatan sebelum menutup atau refresh tab saat perubahan belum tersimpan
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveStatus === 'unsaved' || saveStatus === 'failed') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [saveStatus]);

  const pushHistory = useCallback(() => {
    // Undo/redo harus memulihkan graph lengkap; relasi tambahan tidak boleh tertinggal.
    pastRef.current.push({ nodes: nodesRef.current, edges: edgesRef.current });
    if (pastRef.current.length > 50) pastRef.current.shift();
    futureRef.current = [];
  }, []);

  const commitGraph = useCallback(
    (nextNodes: FlatMindMapNode[], nextEdgesInput?: MindMapEdge[]) => {
      const normalized = normalizeNodeTypes(nextNodes);
      const nextEdges = buildHierarchyEdges(normalized, nextEdgesInput ?? edgesRef.current);
      nodesRef.current = normalized;
      edgesRef.current = nextEdges;
      setNodes(normalized);
      setEdges(nextEdges);
      setSaveStatus('unsaved');
    },
    [],
  );

  const undo = useCallback(() => {
    const prev = pastRef.current.pop();
    if (!prev) return;
    futureRef.current.push({ nodes: nodesRef.current, edges: edgesRef.current });
    commitGraph(prev.nodes, prev.edges);
  }, [commitGraph]);

  const redo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next) return;
    pastRef.current.push({ nodes: nodesRef.current, edges: edgesRef.current });
    commitGraph(next.nodes, next.edges);
  }, [commitGraph]);

  const nodeMeta = useMemo(() => computeNodeMeta(nodes), [nodes]);
  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? null,
    [nodes, selectedId],
  );

  const handleStartEdit = useCallback((id: string) => {
    setSelectedId(id);
    setSelectedNodeIds(new Set([id]));
    setEditingNodeId(id);
  }, []);

  const handleCommitEdit = useCallback(
    (id: string, rawLabel: string) => {
      setEditingNodeId(null);
      const clean = rawLabel.trim();
      const target = nodesRef.current.find((n) => n.id === id);
      if (!target || !clean || clean === target.label) return;
      pushHistory();
      commitGraph(nodesRef.current.map((n) => (n.id === id ? { ...n, label: clean } : n)));
    },
    [commitGraph, pushHistory],
  );

  const addChildrenToParent = useCallback(
    (parentId: string, items: { label: string; description?: string }[]): string[] => {
      const current = nodesRef.current;
      const parent = current.find((n) => n.id === parentId);
      if (!parent) return [];

      const meta = computeNodeMeta(current);
      if ((meta[parentId]?.depth ?? 0) >= APP_LIMITS.maxTreeDepth - 1) {
        showToast('info', tr('Maksimum 4 tingkat. Node ini tidak bisa punya anak lagi.'));
        return [];
      }

      const room = APP_LIMITS.maxNodesPerGeneration - current.length;
      if (room <= 0) {
        showToast('info', tr('Maksimum 50 node tercapai. Hapus sebagian node untuk menambah.'));
        return [];
      }

      let limitedItems = items;
      if (items.length > room) {
        limitedItems = items.slice(0, room);
        showToast('info', tr('Hanya {n} node yang muat (maksimum 50).', { n: room }));
      }

      const siblings = current.filter((n) => n.parentId === parentId);
      const startY =
        siblings.length > 0
          ? Math.max(...siblings.map((s) => s.position.y)) + 74
          : parent.position.y - (limitedItems.length - 1) * 37;

      const created: FlatMindMapNode[] = limitedItems.map((item, idx) => ({
        id: makeUuid(),
        parentId,
        label: item.label.slice(0, APP_LIMITS.maxNodeLabelLength),
        description: (item.description ?? '').slice(0, APP_LIMITS.maxNodeDescLength),
        nodeType: 'leaf',
        position: {
          x: parent.position.x + 250,
          y: startY + idx * 74,
        },
        orderIndex: siblings.length + idx,
      }));

      pushHistory();
      commitGraph([...current, ...created]);
      setCollapsedIds((prev) => {
        if (!prev.has(parentId)) return prev;
        const next = new Set(prev);
        next.delete(parentId);
        return next;
      });
      return created.map((c) => c.id);
    },
    [commitGraph, pushHistory, showToast, tr],
  );

  const handleAddSingleChild = useCallback(
    (parentId?: string) => {
      const root = nodesRef.current.find((n) => !n.parentId);
      const resolvedParent = parentId ?? root?.id;
      if (!resolvedParent) return;
      const [newId] = addChildrenToParent(resolvedParent, [{ label: 'Node baru' }]);
      if (newId) {
        setSelectedId(newId);
        setSelectedNodeIds(new Set([newId]));
        setEditingNodeId(newId);
      }
    },
    [addChildrenToParent],
  );

  const executeDeleteNode = useCallback(
    (id: string) => {
      const toRemove = new Set([id, ...getDescendantIds(nodesRef.current, id)]);
      pushHistory();
      commitGraph(nodesRef.current.filter((n) => !toRemove.has(n.id)));
      setSelectedId(null);
      setSelectedNodeIds(new Set());
      setModalState(null);
    },
    [commitGraph, pushHistory],
  );

  const handleAskDelete = useCallback(
    (id: string) => {
      const target = nodesRef.current.find((n) => n.id === id);
      if (!target) return;
      if (!target.parentId) {
        showToast('info', tr('Node akar tidak bisa dihapus'));
        return;
      }
      const descendants = getDescendantIds(nodesRef.current, id);
      if (descendants.length > 0) {
        setModalState({ type: 'delete', id });
      } else {
        executeDeleteNode(id);
      }
    },
    [executeDeleteNode, showToast, tr],
  );

  const performSave = useCallback(
    async (afterSave?: () => void, silent = false): Promise<boolean> => {
      if (saveInFlightRef.current) return false;

      const cleanTitle = titleRef.current.trim() || 'Mind Map Tanpa Judul';
      const currentNodes = nodesRef.current;
      const currentEdgesSnapshot = edgesRef.current;
      const currentDecorationsSnapshot = decorationsRef.current;
      if (currentNodes.length === 0) {
        showToast('err', tr('Tambahkan minimal satu node sebelum menyimpan.'));
        return false;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSaveStatus('failed');
        showToast('err', tr('Gagal menyimpan. Perubahan Anda masih ada di layar'), {
          label: tr('Coba lagi'),
          onClick: () => void performSave(afterSave),
        });
        return false;
      }

      saveInFlightRef.current = true;
      setSaveStatus('saving');
      try {
        const currentEdges = buildHierarchyEdges(currentNodes, currentEdgesSnapshot);
        const hasChangesDuringSave = () =>
          nodesRef.current !== currentNodes ||
          edgesRef.current !== currentEdgesSnapshot ||
          decorationsRef.current !== currentDecorationsSnapshot ||
          (titleRef.current.trim() || 'Mind Map Tanpa Judul') !== cleanTitle;

        if (!projectId) {
          const created = await createProject({
            title: cleanTitle,
            description: '',
            sourceText: initialSourceText,
            mapType: initialMapType,
            nodes: currentNodes,
            edges: currentEdges,
            decorations: currentDecorationsSnapshot,
          });
          clearPendingNewDraft();
          clearEditorBackup('new');
          saveProjectPreviewNodes(created.projectId, currentNodes);
          persistedDecorationsRef.current = currentDecorationsSnapshot;
          setProjectId(created.projectId);
          const hasNewChanges = hasChangesDuringSave();
          setSaveStatus(hasNewChanges ? 'unsaved' : 'saved');
          if (!silent) {
            showToast(
              hasNewChanges ? 'info' : 'ok',
              hasNewChanges
                ? tr('Perubahan tersimpan. Ada edit baru yang belum tersimpan.')
                : tr('Tersimpan'),
            );
          }
          // Gunakan router Next agar URL, state route, dan data editor tetap sinkron.
          // `replace` mencegah halaman draft `/editor/new` kembali lewat tombol Back.
          router.replace(`/editor/${created.projectId}`);
          if (!hasNewChanges) afterSave?.();
          return !hasNewChanges;
        }

        await saveProjectGraph(projectId, {
          title: cleanTitle,
          nodes: currentNodes,
          edges: currentEdges,
          decorations: currentDecorationsSnapshot,
        });
        const hasNewChanges = hasChangesDuringSave();
        if (!hasNewChanges) clearEditorBackup(projectId);
        persistedDecorationsRef.current = currentDecorationsSnapshot;
        saveProjectPreviewNodes(projectId, currentNodes);
        setSaveStatus(hasNewChanges ? 'unsaved' : 'saved');
        if (!silent) {
          showToast(
            hasNewChanges ? 'info' : 'ok',
            hasNewChanges
              ? tr('Perubahan tersimpan. Ada edit baru yang belum tersimpan.')
              : tr('Tersimpan'),
          );
        }
        if (!hasNewChanges) afterSave?.();
        return !hasNewChanges;
      } catch (err) {
        setSaveStatus('failed');
        if (err instanceof ApiClientError && err.code === 'UNAUTHORIZED') {
          setModalState({ type: 'expired', afterSave });
        } else if (err instanceof ApiClientError) {
          showToast('err', getApiErrorMessage(err, tr), {
            label: tr('Coba lagi'),
            onClick: () => void performSave(afterSave),
          });
        } else {
          showToast('err', tr('Gagal menyimpan. Perubahan Anda masih ada di layar'), {
            label: tr('Coba lagi'),
            onClick: () => void performSave(afterSave),
          });
        }
        return false;
      } finally {
        saveInFlightRef.current = false;
      }
    },
    [initialMapType, initialSourceText, projectId, router, showToast, tr],
  );

  useEffect(() => {
    if (!projectId || !autoSaveEnabled || saveStatus !== 'unsaved') return;
    const timer = window.setTimeout(() => {
      void performSave(undefined, true);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [autoSaveEnabled, edges, nodes, performSave, projectId, saveStatus, title]);

  const handleSave = useCallback(
    async (afterSave?: () => void) => {
      try {
        const user = await getCurrentUser();
        const isGuestUser = !user || user.is_anonymous;
        if (!isGuestUser) setAutoSaveEnabled(true);
        if (isGuestUser && !getGuestSaveAck() && !projectId) {
          setModalState({ type: 'guest-save', afterSave });
          return;
        }
        await performSave(afterSave);
      } catch {
        setSaveStatus('failed');
        showToast(
          'err',
          tr('Sesi akun tidak dapat diperiksa. Perubahan Anda masih aman di browser.'),
        );
      }
    },
    [performSave, projectId, showToast, tr],
  );

  // Deteksi status offline / online (otomatis coba simpan lagi saat terhubung kembali)
  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => {
      setIsOffline(false);
      showToast('ok', tr('Terhubung kembali'));
      if (saveStatusRef.current === 'failed') {
        void performSave();
      }
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [performSave, showToast, tr]);

  const handleExportPng = useCallback(async () => {
    const targetEl = canvasWrapperRef.current?.querySelector('.react-flow') as HTMLElement | null;
    if (!targetEl) {
      showToast('err', tr('Gagal ekspor. Gambar gagal dibuat'), {
        label: tr('Coba lagi'),
        onClick: () => void handleExportPng(),
      });
      return;
    }
    try {
      const dataUrl = await toPng(targetEl, {
        backgroundColor: '#F5F3EE',
        pixelRatio: 2,
        filter: (domNode) => {
          if (!(domNode instanceof HTMLElement)) return true;
          if (domNode.dataset.exportIgnore === 'true') return false;
          if (domNode.classList.contains('react-flow__minimap')) return false;
          return true;
        },
      });
      const anchor = document.createElement('a');
      const slug =
        titleRef.current
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'mindmap';
      anchor.download = `${slug}.png`;
      anchor.href = dataUrl;
      anchor.click();
      showToast('ok', tr('Gambar terunduh'));
    } catch {
      showToast('err', tr('Gagal ekspor. Gambar gagal dibuat'), {
        label: tr('Coba lagi'),
        onClick: () => void handleExportPng(),
      });
    }
  }, [showToast, tr]);

  const handleCompleteLink = useCallback(
    (targetId: string) => {
      const sourceId = linkSourceId;
      setLinkSourceId(null);
      if (!sourceId) return;

      const currentNodes = nodesRef.current;
      const sourceNode = currentNodes.find((n) => n.id === sourceId);
      const targetNode = currentNodes.find((n) => n.id === targetId);

      if (!sourceNode || !targetNode || sourceId === targetId) {
        showToast('info', tr('Pilih node lain sebagai tujuan relasi'));
        return;
      }
      if (targetNode.parentId === sourceId || sourceNode.parentId === targetId) {
        showToast('info', tr('Node ini sudah terhubung sebagai induk-anak'));
        return;
      }
      if (edgesRef.current.some((e) => e.source === sourceId && e.target === targetId)) {
        showToast('info', tr('Relasi ini sudah ada'));
        return;
      }

      pushHistory();
      const newEdge: MindMapEdge = {
        id: makeUuid(),
        source: sourceId,
        target: targetId,
        relationLabel: 'berhubungan',
      };
      commitGraph(currentNodes, [...edgesRef.current, newEdge]);
      showToast('ok', tr('Relasi ditambahkan'));
    },
    [commitGraph, linkSourceId, pushHistory, showToast, tr],
  );

  // Pintasan keyboard editor
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target ? /INPUT|TEXTAREA|SELECT/.test(target.tagName) : false;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 's') {
        e.preventDefault();
        void handleSave();
        return;
      }
      if (mod && key === 'z' && !isTyping) {
        e.preventDefault();
        undo();
        return;
      }
      if (mod && key === 'y' && !isTyping) {
        e.preventDefault();
        redo();
        return;
      }
      if (key === 'escape' && linkSourceId) {
        setLinkSourceId(null);
        return;
      }
      if (key === 'escape' && textMode) {
        setTextMode(false);
        return;
      }
      if (isTyping || modalState || mod) return;

      if (key === 'f') {
        void fitView({ padding: 0.2, duration: 250 });
      } else if ((key === 'delete' || key === 'backspace') && selectedId) {
        e.preventDefault();
        handleAskDelete(selectedId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fitView, handleAskDelete, handleSave, linkSourceId, modalState, redo, selectedId, textMode, undo]);

  const handleToggleCollapse = useCallback(
    (id: string) => {
      setCollapsedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) {
          next.delete(id);
        } else {
          if (selectedId && getDescendantIds(nodesRef.current, id).includes(selectedId)) {
            setSelectedId(id);
            setSelectedNodeIds(new Set([id]));
          }
          next.add(id);
        }
        return next;
      });
    },
    [selectedId],
  );

  const hiddenNodeIds = useMemo(() => {
    const hidden = new Set<string>();
    collapsedIds.forEach((cid) => {
      getDescendantIds(nodes, cid).forEach((did) => hidden.add(did));
    });
    return hidden;
  }, [collapsedIds, nodes]);

  const highlightedPathIds = useMemo(() => {
    if (!selectedId || linkSourceId || selectedNodeIds.size > 1) return null;
    return new Set<string>([selectedId, ...getAncestorIds(nodes, selectedId)]);
  }, [linkSourceId, nodes, selectedId, selectedNodeIds.size]);

  const flowNodes: MindMapFlowNode[] = useMemo(
    () =>
      nodes
        .filter((node) => !hiddenNodeIds.has(node.id))
        .map((node) => {
          const m = nodeMeta[node.id] ?? { depth: 0, groupIndex: -1 };
          const descendants = getDescendantIds(nodes, node.id);
          const isHighlighted = highlightedPathIds ? highlightedPathIds.has(node.id) : false;
          const isDimmed = highlightedPathIds ? !highlightedPathIds.has(node.id) : false;
          return {
            id: node.id,
            type: 'mindmapNode',
            position: node.position,
            selected: selectedNodeIds.has(node.id),
            measured: nodeMeasurements[node.id],
            data: {
              label: node.label,
              description: node.description,
              depth: m.depth,
              groupIndex: m.groupIndex,
              isRoot: !node.parentId,
              isEditing: editingNodeId === node.id,
              showAddChild: selectedNodeIds.size === 1 && selectedNodeIds.has(node.id),
              hasChildren: descendants.length > 0,
              isCollapsed: collapsedIds.has(node.id),
              hiddenChildCount: descendants.length,
              isHighlighted,
              isDimmed,
              isLinkingTarget: Boolean(linkSourceId && linkSourceId !== node.id),
              customColor: getNodeCustomColor(decorations.nodeColors[node.id]),
              onStartEdit: handleStartEdit,
              onCommitEdit: handleCommitEdit,
              onAddChild: handleAddSingleChild,
              onToggleCollapse: handleToggleCollapse,
            },
          };
        }),
    [
      collapsedIds,
      decorations.nodeColors,
      editingNodeId,
      handleAddSingleChild,
      handleCommitEdit,
      handleStartEdit,
      handleToggleCollapse,
      hiddenNodeIds,
      highlightedPathIds,
      linkSourceId,
      nodeMeta,
      nodes,
      nodeMeasurements,
      selectedNodeIds,
    ],
  );

  const canvasNodes: CanvasFlowNode[] = useMemo(() => {
    const sectionNodes: SectionFlowNode[] = decorations.sections.map((sec) => ({
      id: sec.id,
      type: 'sectionFrame',
      position: sec.position,
      selected: selectedNodeIds.has(sec.id),
      measured: nodeMeasurements[sec.id],
      zIndex: -1,
      data: {
        title: sec.title,
        color: sec.color,
        width: sec.width,
        height: sec.height,
        onChangeTitle: handleUpdateSectionTitle,
        onChangeColor: handleUpdateSectionColor,
        onResize: handleResizeSection,
        onDelete: handleDeleteSection,
      },
    }));
    const stickyNodes: StickyFlowNode[] = decorations.stickies.map((s) => ({
      id: s.id,
      type: 'stickyNote',
      position: s.position,
      selected: selectedNodeIds.has(s.id),
      measured: nodeMeasurements[s.id],
      data: {
        text: s.text,
        color: s.color,
        rotation: s.rotation,
        onChangeText: handleUpdateStickyText,
        onChangeColor: handleUpdateStickyColor,
        onDelete: handleDeleteSticky,
      },
    }));
    const stickerNodes: StickerFlowNode[] = decorations.stickers.map((st) => ({
      id: st.id,
      type: 'stickerNode',
      position: st.position,
      selected: selectedNodeIds.has(st.id),
      measured: nodeMeasurements[st.id],
      data: {
        kind: st.kind,
        scale: st.scale,
        onChangeScale: handleUpdateStickerScale,
        onDelete: handleDeleteSticker,
      },
    }));
    const labelNodes: FreeLabelFlowNode[] = decorations.labels.map((l) => ({
      id: l.id,
      type: 'freeLabel',
      position: l.position,
      selected: selectedNodeIds.has(l.id),
      measured: nodeMeasurements[l.id],
      data: {
        text: l.text,
        color: l.color,
        scale: l.scale,
        isEditing: editingLabelId === l.id,
        onStartEdit: handleStartEditLabel,
        onStopEdit: handleStopEditLabel,
        onChangeText: handleUpdateLabelText,
        onChangeColor: handleUpdateLabelColor,
        onChangeScale: handleUpdateLabelScale,
        onDelete: handleDeleteLabel,
      },
    }));
    const tapeNodes: WashiTapeFlowNode[] = decorations.tapes.map((t) => ({
      id: t.id,
      type: 'washiTape',
      position: t.position,
      selected: selectedNodeIds.has(t.id),
      measured: nodeMeasurements[t.id],
      data: {
        pattern: t.pattern,
        rotation: t.rotation,
        width: t.width,
        onRotate: handleRotateTape,
        onDelete: handleDeleteTape,
      },
    }));
    return [...sectionNodes, ...flowNodes, ...stickyNodes, ...labelNodes, ...tapeNodes, ...stickerNodes];
  }, [
    decorations.labels,
    decorations.sections,
    decorations.stickers,
    decorations.stickies,
    decorations.tapes,
    editingLabelId,
    nodeMeasurements,
    selectedNodeIds,
    flowNodes,
    handleDeleteLabel,
    handleDeleteSection,
    handleDeleteSticker,
    handleDeleteSticky,
    handleDeleteTape,
    handleResizeSection,
    handleRotateTape,
    handleUpdateLabelColor,
    handleUpdateLabelScale,
    handleUpdateLabelText,
    handleStartEditLabel,
    handleStopEditLabel,
    handleUpdateSectionColor,
    handleUpdateSectionTitle,
    handleUpdateStickerScale,
    handleUpdateStickyColor,
    handleUpdateStickyText,
  ]);

  const flowEdges: MindMapFlowEdge[] = useMemo(
    () =>
      edges
        .filter((edge) => !hiddenNodeIds.has(edge.source) && !hiddenNodeIds.has(edge.target))
        .map((edge) => {
          const cross = isCrossEdge(nodes, edge);
          const targetMeta = nodeMeta[edge.target] ?? { depth: 1, groupIndex: 0 };
          const isHighlighted = highlightedPathIds
            ? highlightedPathIds.has(edge.source) && highlightedPathIds.has(edge.target)
            : false;
          const isDimmed = highlightedPathIds ? !isHighlighted : false;
          return {
            id: edge.id,
            type: 'mindmapEdge',
            source: edge.source,
            target: edge.target,
            data: {
              depth: targetMeta.depth,
              groupIndex: targetMeta.groupIndex,
              relationLabel: edge.relationLabel,
              isCross: cross,
              isHighlighted,
              isDimmed,
            },
          };
        }),
    [edges, hiddenNodeIds, highlightedPathIds, nodeMeta, nodes],
  );

  const handleNodesChange = useCallback((changes: NodeChange<CanvasFlowNode>[]) => {
    let mindMoved = false;
    const selectionChanges = changes.filter((change) => change.type === 'select');
    const dimensionChanges = changes.filter(
      (change) => change.type === 'dimensions' && change.dimensions,
    );
    const updatedMind = new Map<string, { x: number; y: number }>();
    const updatedStickies = new Map<string, { x: number; y: number }>();
    const updatedStickers = new Map<string, { x: number; y: number }>();
    const updatedLabels = new Map<string, { x: number; y: number }>();
    const updatedSections = new Map<string, { x: number; y: number }>();
    const updatedTapes = new Map<string, { x: number; y: number }>();

    for (const change of changes) {
      if (change.type === 'select' || change.type === 'dimensions') continue;
      if (change.type === 'position' && change.position) {
        if (change.id.startsWith('sticky-')) {
          updatedStickies.set(change.id, change.position);
        } else if (change.id.startsWith('sticker-')) {
          updatedStickers.set(change.id, change.position);
        } else if (change.id.startsWith('label-')) {
          updatedLabels.set(change.id, change.position);
        } else if (change.id.startsWith('section-')) {
          updatedSections.set(change.id, change.position);
        } else if (change.id.startsWith('tape-')) {
          updatedTapes.set(change.id, change.position);
        } else {
          updatedMind.set(change.id, change.position);
          mindMoved = true;
        }
      }
    }

    if (dimensionChanges.length > 0) {
      setNodeMeasurements((previous) => {
        let next = previous;
        for (const change of dimensionChanges) {
          if (change.type === 'dimensions' && change.dimensions) {
            const { width, height } = change.dimensions;
            const current = next[change.id];
            if (current?.width === width && current.height === height) continue;
            if (next === previous) next = { ...previous };
            next[change.id] = { width, height };
          }
        }
        return next;
      });
    }

    if (selectionChanges.length > 0) {
      const next = new Set(selectedNodeIds);
      for (const change of selectionChanges) {
        if (change.selected) {
          next.add(change.id);
        } else {
          next.delete(change.id);
        }
      }
      setSelectedNodeIds(next);
      const firstMindMapNode = nodesRef.current.find((node) => next.has(node.id));
      setSelectedId(firstMindMapNode?.id ?? null);
    }

    if (
      updatedStickies.size > 0 ||
      updatedStickers.size > 0 ||
      updatedLabels.size > 0 ||
      updatedSections.size > 0 ||
      updatedTapes.size > 0
    ) {
      setDecorations((prev) => ({
        ...prev,
        stickies: prev.stickies.map((s) => {
          const pos = updatedStickies.get(s.id);
          return pos ? { ...s, position: pos } : s;
        }),
        stickers: prev.stickers.map((st) => {
          const pos = updatedStickers.get(st.id);
          return pos ? { ...st, position: pos } : st;
        }),
        labels: prev.labels.map((l) => {
          const pos = updatedLabels.get(l.id);
          return pos ? { ...l, position: pos } : l;
        }),
        sections: prev.sections.map((sec) => {
          const pos = updatedSections.get(sec.id);
          return pos ? { ...sec, position: pos } : sec;
        }),
        tapes: prev.tapes.map((t) => {
          const pos = updatedTapes.get(t.id);
          return pos ? { ...t, position: pos } : t;
        }),
      }));
    }

    if (!mindMoved) return;
    const next = nodesRef.current.map((n) => {
      const pos = updatedMind.get(n.id);
      return pos ? { ...n, position: pos } : n;
    });
    nodesRef.current = next;
    setNodes(next);
    setSaveStatus('unsaved');
  }, [selectedNodeIds]);

  const handleSelectionChange = useCallback(
    (params: OnSelectionChangeParams) => {
      if (linkSourceId) return;
      setSelectedNodeIds(new Set(params.nodes.map((node) => node.id)));
      const firstMindMapNode = params.nodes.find((node) =>
        nodesRef.current.some((mindMapNode) => mindMapNode.id === node.id),
      );
      setSelectedId(firstMindMapNode?.id ?? null);
    },
    [linkSourceId],
  );

  const handleBack = () => {
    if (saveStatus === 'unsaved' || saveStatus === 'failed') {
      setModalState({ type: 'exit' });
    } else {
      router.push('/dashboard');
    }
  };

  const selectedOutgoingLinks = useMemo(
    () =>
      selectedNode
        ? edges.filter((e) => e.source === selectedNode.id && isCrossEdge(nodes, e))
        : [],
    [edges, nodes, selectedNode],
  );

  const statusBadge = {
    saved: { text: tr('Tersimpan'), Icon: Check, cls: 'bg-green-100 text-green-800' },
    unsaved: { text: tr('Belum tersimpan'), Icon: AlertTriangle, cls: 'bg-amber-100 text-amber-800' },
    saving: { text: tr('Menyimpan...'), Icon: Loader2, cls: 'bg-[#ECE9E1] text-[#2B2A27]' },
    failed: { text: tr('Gagal menyimpan'), Icon: AlertTriangle, cls: 'bg-red-100 text-red-700' },
  }[saveStatus];

  return (
    <div className="flex min-h-screen flex-col">
      {!presentMode && (
      <header className="relative z-40 flex flex-wrap items-center gap-1.5 border-b border-[#E5E1D8] bg-white/95 px-3 py-2 backdrop-blur-sm sm:gap-2 sm:px-4">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[#2B2A27] transition hover:bg-[#F1EEE7]"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span className="hidden sm:inline">{tr('Kembali')}</span>
        </button>

        <span className="h-5 w-px bg-[#E5E1D8]" aria-hidden="true" />

        {titleEditing ? (
          <input
            autoFocus
            maxLength={APP_LIMITS.maxTitleLength}
            defaultValue={title}
            aria-label={tr('Judul proyek')}
            onBlur={(e) => {
              const next = e.target.value.trim();
              if (next && next !== title) {
                setTitle(next);
                setSaveStatus('unsaved');
              }
              setTitleEditing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            className={`${UI_CLASSES.input} !w-48 sm:!w-64`}
          />
        ) : (
          <button
            type="button"
            onClick={() => setTitleEditing(true)}
            title={tr('Klik untuk ganti judul')}
            className="min-h-[44px] max-w-[180px] cursor-pointer truncate rounded-xl px-2 font-serif text-xl hover:bg-[#F1EEE7] sm:max-w-xs"
          >
            {title}
          </button>
        )}
        {textMode && (
          <div
            role="status"
            className="pointer-events-auto flex items-center gap-2 rounded-full bg-[#141414] pl-4 pr-1 text-sm font-medium text-white shadow-sm"
          >
            <Type size={15} aria-hidden="true" />
            {tr('Klik kanvas untuk menempatkan judul')}
            <button
              type="button"
              onClick={() => setTextMode(false)}
              className="min-h-[36px] cursor-pointer px-3 underline"
            >
              {tr('Batal')}
            </button>
          </div>
        )}

        <span
          aria-live="polite"
          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-sm font-semibold ${statusBadge.cls}`}
        >
          <statusBadge.Icon
            size={14}
            className={saveStatus === 'saving' ? 'animate-spin' : ''}
            aria-hidden="true"
          />
          {statusBadge.text}
        </span>

        {saveStatus === 'failed' && (
          <button
            type="button"
            onClick={() => void handleSave()}
            className={UI_CLASSES.btnSecondary}
          >
            {tr('Coba lagi')}
          </button>
        )}

        <div className="flex-1" />

        <button
          type="button"
          aria-label={tr('Urungkan (Ctrl+Z)')}
          title={tr('Urungkan (Ctrl+Z)')}
          onClick={undo}
          className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
        >
          <Undo2 size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={tr('Ulangi (Ctrl+Y)')}
          title={tr('Ulangi (Ctrl+Y)')}
          onClick={redo}
          className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
        >
          <Redo2 size={18} aria-hidden="true" />
        </button>

        <div className="relative">
          <button
            type="button"
            aria-label="Bantuan pintasan keyboard"
            title="Bantuan pintasan keyboard"
            onClick={() => setHelpOpen((prev) => !prev)}
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
          >
            <HelpCircle size={18} aria-hidden="true" />
          </button>
          {helpOpen && (
            <div className={`${UI_CLASSES.card} absolute right-0 top-12 z-50 w-64 p-3`}>
              <p className="mb-1 font-semibold">{tr('Pintasan keyboard')}</p>
              <dl className="text-sm font-semibold">
                {SHORTCUTS.map(([keyLabel, desc]) => (
                  <div key={keyLabel} className="flex justify-between gap-2 py-0.5">
                    <dt className="font-semibold">{keyLabel}</dt>
                    <dd>{tr(desc)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>

        <LangSwitch />

        <div className="flex items-center rounded-full border border-[#E5E1D8] bg-[#FAF9F6] p-0.5">
          <button
            type="button"
            onClick={() => {
              closeAllPopovers();
              setDrawMode(false);
              setStampKind(null);
              setSelectedId(null);
              setSelectedNodeIds(new Set());
              setPresentMode(true);
              setTimeout(() => void fitView({ padding: 0.16, duration: 250 }), 60);
            }}
            title={tr('Mode presentasi / fokus')}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[#2B2A27] transition hover:bg-white"
          >
            <Presentation size={16} aria-hidden="true" />
            <span className="hidden lg:inline">{tr('Presentasikan')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            title={tr('Ekspor kerangka Markdown')}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[#2B2A27] transition hover:bg-white"
          >
            <FileText size={16} aria-hidden="true" />
            <span className="hidden sm:inline">MD</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportPng()}
            title={tr('Ekspor PNG')}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[#2B2A27] transition hover:bg-white"
          >
            <Download size={16} aria-hidden="true" />
            <span className="hidden sm:inline">PNG</span>
          </button>
        </div>

        <button
          type="button"
          disabled={saveStatus === 'saving'}
          onClick={() => void handleSave()}
          title={tr('Simpan (Ctrl+S)')}
          className={`${UI_CLASSES.btnPrimary} !min-h-[40px] !px-5 text-sm`}
        >
          <Save size={16} aria-hidden="true" />
          {tr('Simpan')}
        </button>
      </header>
      )}

      {presentMode && (
        <button
          type="button"
          data-export-ignore="true"
          onClick={() => setPresentMode(false)}
          className="fixed right-4 top-4 z-50 inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-[#DAD6CC] bg-white/90 px-4 text-sm font-semibold text-[#141414] shadow-md backdrop-blur-sm transition hover:bg-white"
        >
          <X size={16} aria-hidden="true" />
          {tr('Keluar dari presentasi')}
        </button>
      )}

      <div
        ref={canvasWrapperRef}
        className="relative flex flex-1 overflow-hidden"
        style={{ minHeight: presentMode ? '100vh' : 'calc(100vh - 66px)' }}
      >
        <div className="relative flex-1">
          {/* Defs marker panah untuk relasi silang antar-node */}
          <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
            <defs>
              <marker
                id="mm-cross-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M0 0L10 5L0 10z" fill="#141414" />
              </marker>
            </defs>
          </svg>

          <ReactFlow
            nodes={canvasNodes}
            edges={flowEdges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            onNodesChange={handleNodesChange}
            selectionKeyCode="Shift"
            multiSelectionKeyCode={['Meta', 'Control']}
            selectionMode={SelectionMode.Partial}
            onNodeDragStart={() => {
              isDraggingNodeRef.current = true;
              pushHistory();
            }}
            onNodeDragStop={() => {
              isDraggingNodeRef.current = false;
              window.setTimeout(() => {
                saveEditorDecorations(decorationKey, decorationsRef.current);
              }, 0);
            }}
            onNodeClick={(_e, node) => {
              if (linkSourceId) {
                handleCompleteLink(node.id);
              }
            }}
            onSelectionChange={handleSelectionChange}
            onPaneClick={(e) => {
              if (stampKind) {
                const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
                const id = `sticker-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
                setDecorations((prev) => ({
                  ...prev,
                  stickers: [
                    ...prev.stickers,
                    { id, kind: stampKind, position: { x: pos.x - 28, y: pos.y - 28 }, scale: 1 },
                  ],
                }));
                return;
              }
              if (textMode) {
                const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
                const id = handleAddFreeLabel(position);
                setEditingLabelId(id);
                setTextMode(false);
                return;
              }
              setSelectedId(null);
              setSelectedNodeIds(new Set());
              setEditingNodeId(null);
              setLinkSourceId(null);
              setHelpOpen(false);
              closeAllPopovers();
            }}
            minZoom={0.25}
            maxZoom={2}
            fitView
            className="bg-[#F5F3EE]"
          >
            {decorations.bgTheme === 'dots' && (
              <Background
                variant={BackgroundVariant.Dots}
                color="#CFCABD"
                gap={24}
                size={1.5}
              />
            )}
            {decorations.bgTheme === 'grid' && (
              <Background
                variant={BackgroundVariant.Lines}
                color="#E5E1D8"
                gap={28}
                size={1}
              />
            )}
            {decorations.bgTheme === 'lines' && (
              <Background
                variant={BackgroundVariant.Lines}
                color="#E2DDD3"
                gap={[9999, 32]}
                size={1}
              />
            )}
          </ReactFlow>

          {/* Lapisan Corat-coret Crayon / Highlighter */}
          <DrawingOverlay
            strokes={decorations.drawings}
            active={drawMode}
            color={penColor}
            strokeWidth={penHighlighter ? 16 : 4}
            opacity={penHighlighter ? 0.35 : 0.92}
            onAddStroke={handleAddDrawing}
          />

          {/* Banner Offline, Mode Hubungkan, Hasil AI, & Petunjuk */}
          <div
            data-export-ignore="true"
            className="pointer-events-none absolute left-4 right-4 top-3 z-20 flex flex-col items-center gap-2"
          >
            {isOffline && (
              <div
                role="alert"
                className="pointer-events-auto flex min-h-[44px] items-center gap-2 rounded-full bg-[#2B2A27] px-4 text-sm font-medium text-[#F5F3EE]"
              >
                <WifiOff size={16} aria-hidden="true" />
                {tr('Koneksi terputus. Perubahan tidak akan hilang')}
              </div>
            )}
            {linkSourceId && (
              <div
                role="status"
                className="pointer-events-auto flex items-center gap-2 rounded-full bg-[#5E60E8] pl-4 pr-1 text-sm font-medium text-white"
              >
                <Link2 size={16} aria-hidden="true" />
                {tr('Pilih node tujuan relasi')}
                <button
                  type="button"
                  onClick={() => setLinkSourceId(null)}
                  className="min-h-[44px] cursor-pointer px-3 underline"
                >
                  {tr('Batal')}
                </button>
              </div>
            )}
            {drawMode && (
              <div
                role="status"
                className="pointer-events-auto flex items-center gap-2 rounded-full bg-[#141414] pl-4 pr-1 text-sm font-medium text-[#F5F3EE]"
              >
                <PenTool size={15} aria-hidden="true" />
                {penHighlighter ? tr('Mode stabilo') : tr('Mode menggambar dengan krayon')}
                <button
                  type="button"
                  onClick={() => setDrawMode(false)}
                  className="min-h-[36px] cursor-pointer px-3 underline"
                >
                  {tr('Selesai')}
                </button>
              </div>
            )}
            {stampKind && (
              <div
                role="status"
                className="pointer-events-auto flex items-center gap-2 rounded-full bg-[#6D28D9] pl-3 pr-1 text-sm font-medium text-white"
              >
                <CrayonSticker kind={stampKind} size={20} />
                {tr('Klik kanvas untuk membubuhkan cap')}
                <button
                  type="button"
                  onClick={() => setStampKind(null)}
                  className="min-h-[36px] cursor-pointer px-3 underline"
                >
                  {tr('Selesai')}
                </button>
              </div>
            )}
            {bannerOpen && (
              <div
                role="status"
                className="pointer-events-auto relative flex items-center gap-2.5 rounded-[18px] border-2 border-dashed border-[#D9C89F] bg-[#FFFEF8] px-3 py-2 text-[#2B2A27] shadow-[0_8px_18px_-14px_rgba(20,20,20,0.5)]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1.5 left-1/2 h-3 w-12 -translate-x-1/2 -rotate-2 rounded-sm border border-[#E9D5A5]/70 bg-[#FDE68A]/70"
                />
                <span className="shrink-0 -rotate-6">
                  <CrayonSticker kind="sparkle" size={30} />
                </span>
                <span className="min-w-0 border-b-2 border-dotted border-[#E6C76F] pb-0.5 text-sm font-semibold leading-tight">
                  {tr('Hasil AI perlu ditinjau')}
                </span>
                <button
                  type="button"
                  aria-label={tr('Tutup banner')}
                  onClick={() => setBannerOpen(false)}
                  className="ml-0.5 inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#777166] transition hover:bg-[#F3EEDC] hover:text-[#2B2A27]"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            )}
            {hintOpen && (
              <div className="pointer-events-auto absolute right-0 top-0 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-xl border-2 border-dashed border-[#D9C89F] bg-[#FFFEF8] px-2.5 py-1.5 text-[#2B2A27] shadow-[0_8px_18px_-14px_rgba(20,20,20,0.5)] sm:right-1">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1.5 right-10 h-3 w-10 -rotate-2 rounded-sm border border-[#E9D5A5]/70 bg-[#FDE68A]/70"
                />
                <span className="-rotate-6 shrink-0">
                  <CrayonSticker kind="lightbulb" size={25} />
                </span>
                <kbd className="shrink-0 rounded-md border border-[#DAD6CC] border-b-2 bg-white px-1.5 py-1 font-sans text-[10px] font-bold leading-none text-[#5E60E8]">
                  Shift + tarik
                </kbd>
                <span className="whitespace-nowrap text-xs font-semibold">
                  {tr('pilih banyak')}
                  <span className="mx-1.5 text-[#B8AD91]" aria-hidden="true">·</span>
                  {tr('tarik untuk pindah')}
                </span>
                <button
                  type="button"
                  aria-label={tr('Tutup petunjuk')}
                  onClick={() => setHintOpen(false)}
                  className="ml-0.5 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#777166] transition hover:bg-[#F3EEDC] hover:text-[#2B2A27]"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* Empty State Kanvas */}
          {nodes.length === 0 && (
            <div
              className={`${UI_CLASSES.card} absolute inset-x-6 top-1/3 z-20 mx-auto max-w-sm p-6 text-center`}
            >
              <Mascot className="mx-auto w-24" />
              <p className="text-lg font-semibold">{tr('Kanvas masih kosong')}</p>
              <button
                type="button"
                onClick={() => {
                  pushHistory();
                  commitGraph([
                    {
                      id: makeUuid(),
                      parentId: null,
                      label: title || 'Topik Utama',
                      description: '',
                      nodeType: 'root',
                      position: { x: 0, y: 0 },
                      orderIndex: 0,
                    },
                  ]);
                }}
                className={`${UI_CLASSES.btnPrimary} mt-3`}
              >
                {tr('Tambah node pertama')}
              </button>
            </div>
          )}

          {/* Toolbar Mengambang di Bawah Kanvas */}
          {!presentMode && (
          <div
            data-export-ignore="true"
            className={`${UI_CLASSES.card} absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center !rounded-full px-1`}
          >
            <button
              type="button"
              aria-label={tr('Perbesar')}
              title={tr('Perbesar')}
              onClick={() => void zoomIn({ duration: 200 })}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
            >
              <ZoomIn size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={tr('Perkecil')}
              title={tr('Perkecil')}
              onClick={() => void zoomOut({ duration: 200 })}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
            >
              <ZoomOut size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={tr('Sesuaikan tampilan (F)')}
              title={tr('Sesuaikan tampilan (F)')}
              onClick={() => void fitView({ padding: 0.2, duration: 250 })}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
            >
              <Maximize size={18} aria-hidden="true" />
            </button>
            <span className="mx-1 h-6 w-px bg-[#DAD6CC]" aria-hidden="true" />
            <button
              type="button"
              aria-label={tr('Tambah node')}
              title={tr('Tambah node')}
              onClick={() => handleAddSingleChild(selectedId ?? undefined)}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
            >
              <Plus size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={tr('Hubungkan node')}
              title={tr('Hubungkan node')}
              disabled={!selectedNode}
              onClick={() => selectedNode && setLinkSourceId(selectedNode.id)}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Link2 size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={tr('Hapus node')}
              title={tr('Hapus node (Delete)')}
              disabled={!selectedNode}
              onClick={() => selectedNode && handleAskDelete(selectedNode.id)}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-red-600 hover:bg-[#ECE9E1] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 size={18} aria-hidden="true" />
            </button>
            <span className="mx-1 h-6 w-px bg-[#DAD6CC]" aria-hidden="true" />
            <button
              type="button"
              aria-label={tr('Mode pilih / penunjuk')}
              title={tr('Mode pilih / geser (V)')}
              onClick={() => {
                setDrawMode(false);
                setStampKind(null);
                closeAllPopovers();
              }}
              className={`inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full transition ${
                !drawMode && !stampKind
                  ? 'bg-[#141414] text-[#F5F3EE]'
                  : 'text-[#2B2A27] hover:bg-[#ECE9E1]'
              }`}
            >
              <MousePointer2 size={18} aria-hidden="true" />
            </button>
            <div className="relative">
              <button
                type="button"
                aria-label={tr('Tambah catatan tempel')}
                title={tr('Tambah catatan tempel')}
                onClick={() => {
                  const next = !stickyPopoverOpen;
                  closeAllPopovers();
                  setStickyPopoverOpen(next);
                }}
                className={`inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1] ${
                  stickyPopoverOpen ? 'bg-[#FEF3C7]' : ''
                }`}
              >
                <StickyNote size={18} aria-hidden="true" />
              </button>
              {stickyPopoverOpen && (
                <div className="absolute bottom-14 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[#DAD6CC] bg-white px-3 py-2 shadow-lg">
                  {STICKY_COLORS.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      aria-label={tr('Tambah catatan tempel warna {name}', { name: tr(c.label) })}
                      title={tr(c.label)}
                      onClick={() => handleAddSticky(c.key)}
                      style={{ backgroundColor: c.bg, borderColor: c.border }}
                      className="h-7 w-7 cursor-pointer rounded-lg border-2 transition-transform hover:scale-110"
                    />
                  ))}
                </div>
              )}
            </div>
            <div className="relative">
              <button
                type="button"
                aria-label={tr('Tambah stiker atau cap')}
                title={tr('Stiker dan cap krayon')}
                onClick={() => {
                  const next = !stickerPopoverOpen;
                  closeAllPopovers();
                  setStickerPopoverOpen(next);
                }}
                className={`inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1] ${
                  stickerPopoverOpen || stampKind ? 'bg-[#EDE9FE]' : ''
                }`}
              >
                <Star size={18} aria-hidden="true" />
              </button>
              {stickerPopoverOpen && (
                <div className="absolute bottom-14 left-1/2 z-40 w-[208px] -translate-x-1/2 rounded-2xl border border-[#DAD6CC] bg-white p-2 shadow-lg">
                  <div className="grid grid-cols-4 gap-1.5">
                    {STICKER_OPTIONS.map((st) => (
                      <button
                        key={st.kind}
                        type="button"
                        aria-label={tr('Tambah stiker {name}', { name: tr(st.label) })}
                        title={tr(st.label)}
                        onClick={() => handleAddSticker(st.kind)}
                        style={{ backgroundColor: st.bg, borderColor: st.border }}
                        className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border transition-transform hover:scale-110"
                      >
                        <CrayonSticker kind={st.kind} size={30} />
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-[#ECE9E1] pt-2">
                    <span className="px-1 text-[11px] font-semibold text-[#6B675F]">
                      {tr('Cap:')}
                    </span>
                    {STICKER_OPTIONS.slice(0, 4).map((st) => (
                      <button
                        key={`stamp-${st.kind}`}
                        type="button"
                        title={tr('Cap {name}', { name: tr(st.label) })}
                        onClick={() => {
                          setDrawMode(false);
                          setStampKind(stampKind === st.kind ? null : st.kind);
                          closeAllPopovers();
                        }}
                        className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border transition hover:scale-110 ${
                          stampKind === st.kind
                            ? 'border-[#5E60E8] bg-[#EDE9FE]'
                            : 'border-[#DAD6CC] bg-[#F5F3EE]'
                        }`}
                      >
                        <CrayonSticker kind={st.kind} size={18} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="relative">
              <button
                type="button"
                aria-label={tr('Pena gambar krayon')}
                title={tr('Menggambar (krayon / stabilo)')}
                onClick={() => {
                  const next = !penPopoverOpen;
                  closeAllPopovers();
                  setPenPopoverOpen(next);
                  setStampKind(null);
                  if (next) setDrawMode(true);
                }}
                className={`inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1] ${
                  drawMode ? 'bg-[#141414] text-[#F5F3EE] hover:bg-[#2B2A27]' : ''
                }`}
              >
                <PenTool size={18} aria-hidden="true" />
              </button>
              {penPopoverOpen && (
                <div className="absolute bottom-14 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[#DAD6CC] bg-white px-3 py-2 shadow-lg">
                  {PEN_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={tr('Warna pena {name}', { name: hex })}
                      onClick={() => {
                        setPenColor(hex);
                        setDrawMode(true);
                      }}
                      style={{ backgroundColor: hex }}
                      className={`h-6 w-6 cursor-pointer rounded-full transition-transform hover:scale-110 ${
                        penColor === hex ? 'ring-2 ring-[#5E60E8] ring-offset-1' : ''
                      }`}
                    />
                  ))}
                  <span className="mx-0.5 h-5 w-px bg-[#DAD6CC]" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => setPenHighlighter((v) => !v)}
                    className={`cursor-pointer rounded-full px-2 py-1 text-xs font-semibold ${
                      penHighlighter ? 'bg-[#FEF3C7] text-[#92400E]' : 'hover:bg-[#ECE9E1]'
                    }`}
                  >
                    {penHighlighter ? tr('Stabilo') : tr('Krayon')}
                  </button>
                  <button
                    type="button"
                    aria-label={tr('Urungkan goresan')}
                    title={tr('Urungkan goresan')}
                    disabled={decorations.drawings.length === 0}
                    onClick={handleUndoDrawing}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full hover:bg-[#ECE9E1] disabled:opacity-40"
                  >
                    <Undo2 size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={tr('Hapus gambar')}
                    title={tr('Hapus semua gambar')}
                    disabled={decorations.drawings.length === 0}
                    onClick={handleClearDrawings}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-red-600 hover:bg-red-50 disabled:opacity-40"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              aria-label={tr('Alat teks')}
              title={tr('Teks: klik, lalu klik kanvas (Esc untuk membatalkan)')}
              aria-pressed={textMode}
              onClick={() => {
                const next = !textMode;
                closeAllPopovers();
                setDrawMode(false);
                setStampKind(null);
                setTextMode(next);
              }}
              className={`inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full transition ${
                textMode
                  ? 'bg-[#141414] text-white'
                  : 'text-[#2B2A27] hover:bg-[#ECE9E1]'
              }`}
            >
              <Type size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={tr('Tambah bingkai bagian')}
              title={tr('Tambah kelompok bagian')}
              onClick={handleAddSection}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
            >
              <Frame size={18} aria-hidden="true" />
            </button>
            <div className="relative">
              <button
                type="button"
                aria-label={tr('Tambah selotip dekoratif')}
                title={tr('Tambah selotip dekoratif')}
                onClick={() => {
                  const next = !tapePopoverOpen;
                  closeAllPopovers();
                  setTapePopoverOpen(next);
                }}
                className={`inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1] ${
                  tapePopoverOpen ? 'bg-[#FCE7F3]' : ''
                }`}
              >
                <Sparkles size={18} aria-hidden="true" />
              </button>
              {tapePopoverOpen && (
                <div className="absolute bottom-14 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#DAD6CC] bg-white px-3 py-2 shadow-lg">
                  {WASHI_PATTERNS.map((pat) => (
                    <button
                      key={pat}
                      type="button"
                      aria-label={tr('Tambah selotip pola {name}', { name: tr(WASHI_PATTERN_LABEL[pat]) })}
                      title={tr(WASHI_PATTERN_LABEL[pat])}
                      onClick={() => handleAddTape(pat)}
                      style={WASHI_STYLES[pat]}
                      className="h-6 w-12 cursor-pointer rounded-sm border border-black/10 transition-transform hover:scale-110"
                    />
                  ))}
                </div>
              )}
            </div>
            <div className="relative">
              <button
                type="button"
                aria-label={tr('Tema latar kanvas')}
                title={tr('Latar kanvas')}
                onClick={() => {
                  const next = !themePopoverOpen;
                  closeAllPopovers();
                  setThemePopoverOpen(next);
                }}
                className={`inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1] ${
                  themePopoverOpen ? 'bg-[#ECE9E1]' : ''
                }`}
              >
                <Grid2x2 size={18} aria-hidden="true" />
              </button>
              {themePopoverOpen && (
                <div className="absolute bottom-14 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#DAD6CC] bg-white px-2 py-1.5 shadow-lg">
                  {BG_THEMES.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => handleSetBgTheme(t.key)}
                      className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                        decorations.bgTheme === t.key
                          ? 'bg-[#141414] text-[#F5F3EE]'
                          : 'text-[#2B2A27] hover:bg-[#ECE9E1]'
                      }`}
                    >
                      {tr(t.label)}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span className="mx-1 h-6 w-px bg-[#DAD6CC]" aria-hidden="true" />
            <button
              type="button"
              aria-label={tr('Rapikan otomatis')}
              title={tr('Rapikan otomatis')}
              onClick={() => {
                pushHistory();
                commitGraph(computeAutoLayout(nodesRef.current));
                setTimeout(() => void fitView({ padding: 0.2, duration: 250 }), 40);
              }}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
            >
              <Network size={18} aria-hidden="true" />
            </button>
            <span
              title={tr('Jumlah node / batas maksimum')}
              className={`whitespace-nowrap px-2 text-sm font-semibold ${
                nodes.length >= 45 ? 'text-amber-800' : 'text-[#6B675F]'
              }`}
            >
              {nodes.length}/{APP_LIMITS.maxNodesPerGeneration} {tr('node')}
            </span>
          </div>
          )}
        </div>

        {/* Panel Detail Node */}
        {selectedNode && selectedNodeIds.size <= 1 && !linkSourceId && !presentMode && (
          <NodeDetailPanel
            key={selectedNode.id}
            node={selectedNode}
            allNodes={nodes}
            outgoingLinks={selectedOutgoingLinks}
            depth={nodeMeta[selectedNode.id]?.depth ?? 0}
            hasChildren={nodes.some((n) => n.parentId === selectedNode.id)}
            isCollapsed={collapsedIds.has(selectedNode.id)}
            hiddenChildCount={getDescendantIds(nodes, selectedNode.id).length}
            mapTitle={title}
            onClose={() => {
              setSelectedId(null);
              setSelectedNodeIds(new Set());
            }}
            onStartEdit={pushHistory}
            onUpdateNode={(id, patch) => {
              const next = nodesRef.current.map((n) => (n.id === id ? { ...n, ...patch } : n));
              nodesRef.current = next;
              setNodes(next);
              setSaveStatus('unsaved');
            }}
            onCommitLabelFallback={(id) => {
              const target = nodesRef.current.find((n) => n.id === id);
              if (target && !target.label.trim()) {
                commitGraph(
                  nodesRef.current.map((n) => (n.id === id ? { ...n, label: 'Node baru' } : n)),
                );
              }
            }}
            onAddChild={(pid) => handleAddSingleChild(pid)}
            onToggleCollapse={handleToggleCollapse}
            onStartLinkMode={(sourceId) => setLinkSourceId(sourceId)}
            onUpdateLinkLabel={(edgeId, relationLabel) => {
              const nextEdges = edgesRef.current.map((edge) =>
                edge.id === edgeId ? { ...edge, relationLabel } : edge,
              );
              edgesRef.current = nextEdges;
              setEdges(nextEdges);
              setSaveStatus('unsaved');
            }}
            onDeleteLink={(edgeId) => {
              pushHistory();
              const nextEdges = edgesRef.current.filter((edge) => edge.id !== edgeId);
              commitGraph(nodesRef.current, nextEdges);
            }}
            onAskDelete={handleAskDelete}
            onApplyExpansion={(pid, items) => {
              const ids = addChildrenToParent(pid, items);
              if (ids.length > 0) {
                showToast('ok', tr('Subtopik ditambahkan'));
              }
            }}
            nodeColor={decorations.nodeColors[selectedNode.id]}
            onChangeNodeColor={handleChangeNodeColor}
          />
        )}
      </div>

      {/* Modal Konfirmasi Hapus Node Beranak */}
      {modalState?.type === 'delete' && (
        <Modal title={tr('Hapus node?')} onClose={() => setModalState(null)}>
          <p className="font-semibold text-[#6B675F]">
            {tr('Node {name} punya {n} subnode. Hapus node dan semua turunannya?', {
              name: nodes.find((n) => n.id === modalState.id)?.label ?? '',
              n: getDescendantIds(nodes, modalState.id).length,
            })}
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalState(null)}
              className={UI_CLASSES.btnSecondary}
            >
              {tr('Batal')}
            </button>
            <button
              type="button"
              onClick={() => executeDeleteNode(modalState.id)}
              className={UI_CLASSES.btnDanger}
            >
              {tr('Hapus semua')}
            </button>
          </div>
        </Modal>
      )}

      {/* Modal Konfirmasi Keluar Belum Tersimpan */}
      {modalState?.type === 'exit' && (
        <Modal title={tr('Keluar tanpa menyimpan?')} onClose={() => setModalState(null)}>
          <p className="font-semibold text-[#6B675F]">{tr('Ada perubahan yang belum tersimpan.')}</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalState(null)}
              className={UI_CLASSES.btnSecondary}
            >
              {tr('Batal')}
            </button>
            <button
              type="button"
              onClick={() => {
                clearEditorBackup(backupKey);
                router.push('/dashboard');
              }}
              className={UI_CLASSES.btnDanger}
            >
              {tr('Keluar')}
            </button>
            <button
              type="button"
              onClick={() => {
                setModalState(null);
                void handleSave(() => router.push('/dashboard'));
              }}
              className={UI_CLASSES.btnPrimary}
            >
              {tr('Simpan & keluar')}
            </button>
          </div>
        </Modal>
      )}

      {/* Modal Simpan Sebagai Tamu */}
      {modalState?.type === 'guest-save' && (
        <Modal title={tr('Simpan proyek ini?')} onClose={() => setModalState(null)}>
          <p className="font-semibold text-[#6B675F]">
            {tr('Proyek guest tersimpan di sesi ini. Buat akun dari sesi ini untuk mempertahankan akses; masuk ke akun lain tidak memindahkan proyek.')}
          </p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalState(null)}
              className={UI_CLASSES.btnSecondary}
            >
              {tr('Batal')}
            </button>
            <button
              type="button"
              onClick={() => {
                const after = modalState.afterSave;
                setGuestSaveAck();
                setModalState(null);
                void performSave(after);
              }}
              className={UI_CLASSES.btnSecondary}
            >
              {tr('Simpan sementara')}
            </button>
            <button
              type="button"
              onClick={() => {
                pendingAfterAuthRef.current = modalState.afterSave ?? null;
                setModalState(null);
                setAuthOpen(true);
              }}
              className={UI_CLASSES.btnPrimary}
            >
              {tr('Masuk & simpan')}
            </button>
          </div>
        </Modal>
      )}

      {/* Modal Sesi Berakhir */}
      {modalState?.type === 'expired' && (
        <Modal title={tr('Sesi berakhir')} onClose={() => setModalState(null)}>
          <p className="font-semibold text-[#6B675F]">
            {tr('Sesi berakhir. Masuk lagi untuk menyimpan. Perubahan di layar tetap aman.')}
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalState(null)}
              className={UI_CLASSES.btnSecondary}
            >
              {tr('Nanti')}
            </button>
            <button
              type="button"
              onClick={() => {
                pendingAfterAuthRef.current = modalState.afterSave ?? null;
                setModalState(null);
                setAuthOpen(true);
              }}
              className={UI_CLASSES.btnPrimary}
            >
              {tr('Masuk')}
            </button>
          </div>
        </Modal>
      )}

      {/* Modal Pulihkan Cadangan Lokal (jika koneksi putus sebelumnya) */}
      {modalState?.type === 'restore-backup' && (
        <Modal
          title={tr('Pulihkan perubahan terakhir?')}
          onClose={() => {
            clearEditorBackup(backupKey);
            recoveryBackupRef.current = null;
            setModalState(null);
          }}
        >
          <p className="font-semibold text-[#6B675F]">
            {tr('Ditemukan perubahan lokal yang belum sempat tersimpan ke server. Ingin memulihkannya?')}
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                clearEditorBackup(backupKey);
                recoveryBackupRef.current = null;
                setModalState(null);
              }}
              className={UI_CLASSES.btnSecondary}
            >
              {tr('Abaikan')}
            </button>
            <button
              type="button"
              onClick={() => {
                const backup = recoveryBackupRef.current ?? loadEditorBackup(backupKey);
                recoveryBackupRef.current = null;
                if (backup) {
                  setTitle(backup.title);
                  setNodes(backup.nodes);
                  setEdges(backup.edges);
                  setSaveStatus('unsaved');
                  showToast('info', tr('Perubahan lokal dipulihkan'));
                }
                setModalState(null);
              }}
              className={UI_CLASSES.btnPrimary}
            >
              {tr('Pulihkan')}
            </button>
          </div>
        </Modal>
      )}

      {authOpen && (
        <AuthModal
          onClose={() => setAuthOpen(false)}
          onAuthenticated={() => {
            void getCurrentUser()
              .then((user) => setAutoSaveEnabled(Boolean(user && !user.is_anonymous)))
              .catch(() =>
                showToast(
                  'err',
                  tr('Sesi akun tidak dapat diperiksa. Simpan proyek secara manual.'),
                ),
              );
            const after = pendingAfterAuthRef.current ?? undefined;
            pendingAfterAuthRef.current = null;
            void performSave(after);
          }}
        />
      )}
    </div>
  );
}

export function EditorWorkspace(props: EditorWorkspaceProps) {
  return (
    <ReactFlowProvider>
      <EditorWorkspaceInner {...props} />
    </ReactFlowProvider>
  );
}
