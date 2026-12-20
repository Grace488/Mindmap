'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Background,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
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
  HelpCircle,
  Lightbulb,
  Link2,
  Loader2,
  Maximize,
  Network,
  Plus,
  Redo2,
  Save,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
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
import { MindMapEdgeLine, type MindMapFlowEdge } from '@/components/editor/MindMapEdgeLine';
import { MindMapNodeCard, type MindMapFlowNode } from '@/components/editor/MindMapNodeCard';
import { NodeDetailPanel } from '@/components/editor/NodeDetailPanel';
import { StickerNode, type StickerFlowNode } from '@/components/editor/StickerNode';
import { StickyNoteNode, type StickyFlowNode } from '@/components/editor/StickyNoteNode';
import {
  STICKER_OPTIONS,
  STICKY_COLORS,
  getNodeCustomColor,
} from '@/components/editor/decorations';
import { APP_LIMITS, UI_CLASSES } from '@/config/limits';
import { ApiClientError, createProject, saveProjectGraph } from '@/lib/api';
import {
  BRANCH_STYLES,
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
  loadEditorDecorations,
  saveEditorBackup,
  saveEditorDecorations,
  saveProjectPreviewNodes,
  setGuestSaveAck,
  type EditorDecorations,
  type StickerKind,
  type StickyColorKey,
} from '@/lib/storage';
import { getCurrentUser } from '@/lib/supabase';
import type { FlatMindMapNode, MapType, MindMapEdge, SaveStatus } from '@/types/mindmap';

type CanvasFlowNode = MindMapFlowNode | StickyFlowNode | StickerFlowNode;

const NODE_TYPES = {
  mindmapNode: MindMapNodeCard,
  stickyNote: StickyNoteNode,
  stickerNode: StickerNode,
};
const EDGE_TYPES = { mindmapEdge: MindMapEdgeLine };

const SHORTCUTS: readonly [string, string][] = [
  ['Enter', 'Selesai edit'],
  ['Tab', 'Tambah anak'],
  ['Delete', 'Hapus node'],
  ['Ctrl+S', 'Simpan'],
  ['Ctrl+Z / Ctrl+Y', 'Undo / Redo'],
  ['F', 'Fit view'],
  ['Esc', 'Batal mode hubungkan'],
];

interface EditorWorkspaceProps {
  initialProjectId: string | null;
  initialTitle: string;
  initialMapType: MapType;
  initialSourceText: string | null;
  initialNodes: FlatMindMapNode[];
  initialEdges: MindMapEdge[];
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
  initialStatus,
  showAiBanner,
}: EditorWorkspaceProps) {
  const tr = useTr();
  const router = useRouter();
  const { showToast } = useToast();
  const { fitView, zoomIn, zoomOut } = useReactFlow();

  const [projectId, setProjectId] = useState<string | null>(initialProjectId);
  const [title, setTitle] = useState(initialTitle);
  const [titleEditing, setTitleEditing] = useState(false);
  const [nodes, setNodes] = useState<FlatMindMapNode[]>(initialNodes);
  const [edges, setEdges] = useState<MindMapEdge[]>(initialEdges);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [linkSourceId, setLinkSourceId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(initialStatus);
  const [bannerOpen, setBannerOpen] = useState(showAiBanner);
  const [stickyPopoverOpen, setStickyPopoverOpen] = useState(false);
  const [stickerPopoverOpen, setStickerPopoverOpen] = useState(false);
  const decorationKey = projectId ?? 'new';
  const [decorations, setDecorations] = useState<EditorDecorations>(() =>
    loadEditorDecorations(initialProjectId ?? 'new'),
  );

  useEffect(() => {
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

  const pastRef = useRef<FlatMindMapNode[][]>([]);
  const futureRef = useRef<FlatMindMapNode[][]>([]);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const titleRef = useRef(title);
  const saveStatusRef = useRef(saveStatus);
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);

  nodesRef.current = nodes;
  edgesRef.current = edges;
  titleRef.current = title;
  saveStatusRef.current = saveStatus;

  const backupKey = projectId ?? 'new';

  useEffect(() => {
    const existingBackup = loadEditorBackup(backupKey);
    if (existingBackup && existingBackup.nodes.length > 0 && initialProjectId) {
      setModalState({ type: 'restore-backup' });
    }
  }, [backupKey, initialProjectId]);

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
    pastRef.current.push(nodesRef.current);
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
    futureRef.current.push(nodesRef.current);
    commitGraph(prev);
  }, [commitGraph]);

  const redo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next) return;
    pastRef.current.push(nodesRef.current);
    commitGraph(next);
  }, [commitGraph]);

  const nodeMeta = useMemo(() => computeNodeMeta(nodes), [nodes]);
  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? null,
    [nodes, selectedId],
  );

  const handleStartEdit = useCallback((id: string) => {
    setSelectedId(id);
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
        showToast('info', 'Maksimum 4 tingkat. Node ini tidak bisa punya anak lagi.');
        return [];
      }

      const room = APP_LIMITS.maxNodesPerGeneration - current.length;
      if (room <= 0) {
        showToast('info', 'Maksimum 50 node tercapai. Hapus sebagian node untuk menambah.');
        return [];
      }

      let limitedItems = items;
      if (items.length > room) {
        limitedItems = items.slice(0, room);
        showToast('info', `Hanya ${room} node yang muat (maksimum 50).`);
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
    [commitGraph, pushHistory, showToast],
  );

  const handleAddSingleChild = useCallback(
    (parentId?: string) => {
      const root = nodesRef.current.find((n) => !n.parentId);
      const resolvedParent = parentId ?? root?.id;
      if (!resolvedParent) return;
      const [newId] = addChildrenToParent(resolvedParent, [{ label: 'Node baru' }]);
      if (newId) {
        setSelectedId(newId);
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
      setModalState(null);
    },
    [commitGraph, pushHistory],
  );

  const handleAskDelete = useCallback(
    (id: string) => {
      const target = nodesRef.current.find((n) => n.id === id);
      if (!target) return;
      if (!target.parentId) {
        showToast('info', 'Node akar tidak bisa dihapus');
        return;
      }
      const descendants = getDescendantIds(nodesRef.current, id);
      if (descendants.length > 0) {
        setModalState({ type: 'delete', id });
      } else {
        executeDeleteNode(id);
      }
    },
    [executeDeleteNode, showToast],
  );

  const performSave = useCallback(
    async (afterSave?: () => void): Promise<boolean> => {
      const cleanTitle = titleRef.current.trim() || 'Mind Map Tanpa Judul';
      const currentNodes = nodesRef.current;
      if (currentNodes.length === 0) {
        showToast('err', 'Tambahkan minimal satu node sebelum menyimpan.');
        return false;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSaveStatus('failed');
        showToast('err', 'Gagal menyimpan. Perubahan Anda masih ada di layar', {
          label: 'Coba lagi',
          onClick: () => void performSave(afterSave),
        });
        return false;
      }

      setSaveStatus('saving');
      try {
        const currentEdges = buildHierarchyEdges(currentNodes, edgesRef.current);

        if (!projectId) {
          const created = await createProject({
            title: cleanTitle,
            description: '',
            sourceText: initialSourceText,
            mapType: initialMapType,
            nodes: currentNodes,
            edges: currentEdges,
          });
          clearPendingNewDraft();
          clearEditorBackup('new');
          saveProjectPreviewNodes(created.projectId, currentNodes);
          setProjectId(created.projectId);
          setSaveStatus('saved');
          showToast('ok', 'Tersimpan');
          window.history.replaceState(null, '', `/editor/${created.projectId}`);
          afterSave?.();
          return true;
        }

        await saveProjectGraph(projectId, {
          title: cleanTitle,
          nodes: currentNodes,
          edges: currentEdges,
        });
        clearEditorBackup(projectId);
        saveProjectPreviewNodes(projectId, currentNodes);
        setSaveStatus('saved');
        showToast('ok', 'Tersimpan');
        afterSave?.();
        return true;
      } catch (err) {
        setSaveStatus('failed');
        if (err instanceof ApiClientError && err.code === 'UNAUTHORIZED') {
          setModalState({ type: 'expired', afterSave });
        } else if (err instanceof ApiClientError) {
          showToast('err', err.message, {
            label: 'Coba lagi',
            onClick: () => void performSave(afterSave),
          });
        } else {
          showToast('err', 'Gagal menyimpan. Perubahan Anda masih ada di layar', {
            label: 'Coba lagi',
            onClick: () => void performSave(afterSave),
          });
        }
        return false;
      }
    },
    [initialMapType, initialSourceText, projectId, showToast],
  );

  const handleSave = useCallback(
    async (afterSave?: () => void) => {
      const user = await getCurrentUser();
      const isGuestUser = !user || user.is_anonymous;
      if (isGuestUser && !getGuestSaveAck() && !projectId) {
        setModalState({ type: 'guest-save', afterSave });
        return;
      }
      await performSave(afterSave);
    },
    [performSave, projectId],
  );

  // Deteksi status offline / online (otomatis coba simpan lagi saat terhubung kembali)
  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => {
      setIsOffline(false);
      showToast('ok', 'Terhubung kembali');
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
  }, [performSave, showToast]);

  const handleExportPng = useCallback(async () => {
    const targetEl = canvasWrapperRef.current?.querySelector('.react-flow') as HTMLElement | null;
    if (!targetEl) {
      showToast('err', 'Gagal ekspor. Gambar gagal dibuat', {
        label: 'Coba lagi',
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
      showToast('ok', 'Gambar terunduh');
    } catch {
      showToast('err', 'Gagal ekspor. Gambar gagal dibuat', {
        label: 'Coba lagi',
        onClick: () => void handleExportPng(),
      });
    }
  }, [showToast]);

  const handleCompleteLink = useCallback(
    (targetId: string) => {
      const sourceId = linkSourceId;
      setLinkSourceId(null);
      if (!sourceId) return;

      const currentNodes = nodesRef.current;
      const sourceNode = currentNodes.find((n) => n.id === sourceId);
      const targetNode = currentNodes.find((n) => n.id === targetId);

      if (!sourceNode || !targetNode || sourceId === targetId) {
        showToast('info', 'Pilih node lain sebagai tujuan relasi');
        return;
      }
      if (targetNode.parentId === sourceId || sourceNode.parentId === targetId) {
        showToast('info', 'Node ini sudah terhubung sebagai induk-anak');
        return;
      }
      if (edgesRef.current.some((e) => e.source === sourceId && e.target === targetId)) {
        showToast('info', 'Relasi ini sudah ada');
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
      showToast('ok', 'Relasi ditambahkan');
    },
    [commitGraph, linkSourceId, pushHistory, showToast],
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
  }, [fitView, handleAskDelete, handleSave, linkSourceId, modalState, redo, selectedId, undo]);

  const handleToggleCollapse = useCallback(
    (id: string) => {
      setCollapsedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) {
          next.delete(id);
        } else {
          if (selectedId && getDescendantIds(nodesRef.current, id).includes(selectedId)) {
            setSelectedId(id);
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
    if (!selectedId || linkSourceId) return null;
    return new Set<string>([selectedId, ...getAncestorIds(nodes, selectedId)]);
  }, [linkSourceId, nodes, selectedId]);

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
            selected: node.id === selectedId,
            data: {
              label: node.label,
              description: node.description,
              depth: m.depth,
              groupIndex: m.groupIndex,
              isRoot: !node.parentId,
              isEditing: editingNodeId === node.id,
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
      selectedId,
    ],
  );

  const canvasNodes: CanvasFlowNode[] = useMemo(() => {
    const stickyNodes: StickyFlowNode[] = decorations.stickies.map((s) => ({
      id: s.id,
      type: 'stickyNote',
      position: s.position,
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
      data: {
        kind: st.kind,
        scale: st.scale,
        onChangeScale: handleUpdateStickerScale,
        onDelete: handleDeleteSticker,
      },
    }));
    return [...flowNodes, ...stickyNodes, ...stickerNodes];
  }, [
    decorations.stickers,
    decorations.stickies,
    flowNodes,
    handleDeleteSticker,
    handleDeleteSticky,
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
    const updatedMind = new Map<string, { x: number; y: number }>();
    const updatedStickies = new Map<string, { x: number; y: number }>();
    const updatedStickers = new Map<string, { x: number; y: number }>();

    for (const change of changes) {
      if (change.type === 'position' && change.position) {
        if (change.id.startsWith('sticky-')) {
          updatedStickies.set(change.id, change.position);
        } else if (change.id.startsWith('sticker-')) {
          updatedStickers.set(change.id, change.position);
        } else {
          updatedMind.set(change.id, change.position);
          mindMoved = true;
        }
      }
    }

    if (updatedStickies.size > 0 || updatedStickers.size > 0) {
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
  }, []);

  const handleSelectionChange = useCallback(
    (params: OnSelectionChangeParams) => {
      if (linkSourceId) return;
      const first = params.nodes[0];
      setSelectedId(first ? first.id : null);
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
      <header className="relative z-40 flex flex-wrap items-center gap-2 border-b-2 border-[#DAD6CC] bg-white px-3 py-2">
        <button type="button" onClick={handleBack} className={UI_CLASSES.btnSecondary}>
          <ArrowLeft size={18} aria-hidden="true" />
          {tr('Kembali')}
        </button>

        {titleEditing ? (
          <input
            autoFocus
            maxLength={APP_LIMITS.maxTitleLength}
            defaultValue={title}
            aria-label="Judul proyek"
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
            title="Klik untuk ganti judul"
            className="min-h-[44px] max-w-[180px] cursor-pointer truncate rounded-xl px-2 font-serif text-xl hover:bg-[#F1EEE7] sm:max-w-xs"
          >
            {title}
          </button>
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
            Coba lagi
          </button>
        )}

        <div className="flex-1" />

        <button
          type="button"
          aria-label="Undo (Ctrl+Z)"
          title="Undo (Ctrl+Z)"
          onClick={undo}
          className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
        >
          <Undo2 size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Redo (Ctrl+Y)"
          title="Redo (Ctrl+Y)"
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
              <p className="mb-1 font-semibold">Pintasan keyboard</p>
              <dl className="text-sm font-semibold">
                {SHORTCUTS.map(([keyLabel, desc]) => (
                  <div key={keyLabel} className="flex justify-between gap-2 py-0.5">
                    <dt className="font-semibold">{keyLabel}</dt>
                    <dd>{desc}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>

        <LangSwitch />

        <button
          type="button"
          onClick={() => void handleExportPng()}
          className={UI_CLASSES.btnSecondary}
        >
          <Download size={18} aria-hidden="true" />
          <span className="hidden sm:inline">Export PNG</span>
          <span className="sm:hidden">PNG</span>
        </button>

        <button
          type="button"
          disabled={saveStatus === 'saving'}
          onClick={() => void handleSave()}
          title="Save (Ctrl+S)"
          className={`${UI_CLASSES.btnPrimary} !px-6`}
        >
          <Save size={18} aria-hidden="true" />
          Save
        </button>
      </header>

      <div
        ref={canvasWrapperRef}
        className="relative flex flex-1 overflow-hidden"
        style={{ minHeight: 'calc(100vh - 66px)' }}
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
            onNodeDragStart={() => pushHistory()}
            onNodeClick={(_e, node) => {
              if (linkSourceId) {
                handleCompleteLink(node.id);
              }
            }}
            onSelectionChange={handleSelectionChange}
            onPaneClick={() => {
              setSelectedId(null);
              setEditingNodeId(null);
              setLinkSourceId(null);
              setHelpOpen(false);
              setStickyPopoverOpen(false);
              setStickerPopoverOpen(false);
            }}
            minZoom={0.25}
            maxZoom={2}
            fitView
            className="bg-[#F5F3EE]"
          >
            <Background
              variant={BackgroundVariant.Dots}
              color="#CFCABD"
              gap={24}
              size={1.5}
            />
            {nodes.length > 0 && (
              <MiniMap
                pannable
                zoomable
                className="!hidden !rounded-2xl !border !border-[#DAD6CC] !bg-white !shadow-sm md:!block"
                nodeColor={(n) => {
                  const depth = (n.data as { depth?: number } | undefined)?.depth ?? 0;
                  const gi = (n.data as { groupIndex?: number } | undefined)?.groupIndex ?? 0;
                  if (depth === 0) return '#5E60E8';
                  return (BRANCH_STYLES[Math.max(0, gi)] ?? BRANCH_STYLES[0]!).bd;
                }}
              />
            )}
          </ReactFlow>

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
                Koneksi terputus. Perubahan tidak akan hilang
              </div>
            )}
            {linkSourceId && (
              <div
                role="status"
                className="pointer-events-auto flex items-center gap-2 rounded-full bg-[#5E60E8] pl-4 pr-1 text-sm font-medium text-white"
              >
                <Link2 size={16} aria-hidden="true" />
                Pilih node tujuan relasi
                <button
                  type="button"
                  onClick={() => setLinkSourceId(null)}
                  className="min-h-[44px] cursor-pointer px-3 underline"
                >
                  Batal
                </button>
              </div>
            )}
            {bannerOpen && (
              <div
                role="status"
                className="pointer-events-auto flex items-center gap-2 rounded-full border-2 border-amber-200 bg-amber-50 pl-4 pr-1 text-sm font-medium text-amber-900"
              >
                <Sparkles size={16} aria-hidden="true" />
                Hasil AI perlu ditinjau
                <button
                  type="button"
                  aria-label="Tutup banner"
                  onClick={() => setBannerOpen(false)}
                  className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-full hover:bg-amber-100"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            )}
            {hintOpen && (
              <div className="pointer-events-auto flex items-center gap-2 rounded-full border-2 border-[#D3CFC4] bg-white pl-4 pr-1 text-sm font-medium text-[#2B2A27]">
                <Lightbulb size={16} aria-hidden="true" />
                Klik dua kali untuk mengubah, tarik untuk memindah
                <button
                  type="button"
                  aria-label="Tutup petunjuk"
                  onClick={() => setHintOpen(false)}
                  className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-full hover:bg-[#ECE9E1]"
                >
                  <X size={16} aria-hidden="true" />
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
              <p className="text-lg font-semibold">Kanvas masih kosong</p>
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
                Tambah node pertama
              </button>
            </div>
          )}

          {/* Toolbar Mengambang di Bawah Kanvas */}
          <div
            data-export-ignore="true"
            className={`${UI_CLASSES.card} absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center !rounded-full px-1`}
          >
            <button
              type="button"
              aria-label="Zoom in"
              title="Zoom in"
              onClick={() => void zoomIn({ duration: 200 })}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
            >
              <ZoomIn size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              title="Zoom out"
              onClick={() => void zoomOut({ duration: 200 })}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
            >
              <ZoomOut size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Fit view (F)"
              title="Fit view (F)"
              onClick={() => void fitView({ padding: 0.2, duration: 250 })}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
            >
              <Maximize size={18} aria-hidden="true" />
            </button>
            <span className="mx-1 h-6 w-px bg-[#DAD6CC]" aria-hidden="true" />
            <button
              type="button"
              aria-label="Tambah node"
              title="Tambah node"
              onClick={() => handleAddSingleChild(selectedId ?? undefined)}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
            >
              <Plus size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Hubungkan node"
              title="Hubungkan node"
              disabled={!selectedNode}
              onClick={() => selectedNode && setLinkSourceId(selectedNode.id)}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Link2 size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Hapus node"
              title="Hapus node (Delete)"
              disabled={!selectedNode}
              onClick={() => selectedNode && handleAskDelete(selectedNode.id)}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-red-600 hover:bg-[#ECE9E1] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 size={18} aria-hidden="true" />
            </button>
            <span className="mx-1 h-6 w-px bg-[#DAD6CC]" aria-hidden="true" />
            <div className="relative">
              <button
                type="button"
                aria-label="Add sticky note"
                title="Add sticky note"
                onClick={() => {
                  setStickyPopoverOpen((prev) => !prev);
                  setStickerPopoverOpen(false);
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
                      aria-label={`Add ${c.label} sticky note`}
                      title={c.label}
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
                aria-label="Add sticker or star"
                title="Add sticker"
                onClick={() => {
                  setStickerPopoverOpen((prev) => !prev);
                  setStickyPopoverOpen(false);
                }}
                className={`inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1] ${
                  stickerPopoverOpen ? 'bg-[#EDE9FE]' : ''
                }`}
              >
                <Star size={18} aria-hidden="true" />
              </button>
              {stickerPopoverOpen && (
                <div className="absolute bottom-14 left-1/2 z-40 grid w-[192px] -translate-x-1/2 grid-cols-4 gap-1.5 rounded-2xl border border-[#DAD6CC] bg-white p-2 shadow-lg">
                  {STICKER_OPTIONS.map((st) => (
                    <button
                      key={st.kind}
                      type="button"
                      aria-label={`Add ${st.label} sticker`}
                      title={st.label}
                      onClick={() => handleAddSticker(st.kind)}
                      style={{ backgroundColor: st.bg, borderColor: st.border }}
                      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border transition-transform hover:scale-110"
                    >
                      <CrayonSticker kind={st.kind} size={30} />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span className="mx-1 h-6 w-px bg-[#DAD6CC]" aria-hidden="true" />
            <button
              type="button"
              aria-label="Rapikan otomatis"
              title="Rapikan otomatis"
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
              title="Jumlah node / batas maksimum"
              className={`whitespace-nowrap px-2 text-sm font-semibold ${
                nodes.length >= 45 ? 'text-amber-800' : 'text-[#6B675F]'
              }`}
            >
              {nodes.length}/{APP_LIMITS.maxNodesPerGeneration} node
            </span>
          </div>
        </div>

        {/* Panel Detail Node */}
        {selectedNode && !linkSourceId && (
          <NodeDetailPanel
            key={selectedNode.id}
            node={selectedNode}
            allNodes={nodes}
            outgoingLinks={selectedOutgoingLinks}
            depth={nodeMeta[selectedNode.id]?.depth ?? 0}
            hasChildren={nodes.some((n) => n.parentId === selectedNode.id)}
            isCollapsed={collapsedIds.has(selectedNode.id)}
            hiddenChildCount={getDescendantIds(nodes, selectedNode.id).length}
            onClose={() => setSelectedId(null)}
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
                showToast('ok', 'Subtopik ditambahkan');
              }
            }}
            nodeColor={decorations.nodeColors[selectedNode.id]}
            onChangeNodeColor={handleChangeNodeColor}
          />
        )}
      </div>

      {/* Modal Konfirmasi Hapus Node Beranak */}
      {modalState?.type === 'delete' && (
        <Modal title="Hapus node?" onClose={() => setModalState(null)}>
          <p className="font-semibold text-[#6B675F]">
            Node {nodes.find((n) => n.id === modalState.id)?.label ?? ''} punya{' '}
            {getDescendantIds(nodes, modalState.id).length} subnode. Hapus node dan semua
            turunannya?
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalState(null)}
              className={UI_CLASSES.btnSecondary}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => executeDeleteNode(modalState.id)}
              className={UI_CLASSES.btnDanger}
            >
              Hapus semua
            </button>
          </div>
        </Modal>
      )}

      {/* Modal Konfirmasi Keluar Belum Tersimpan */}
      {modalState?.type === 'exit' && (
        <Modal title="Keluar tanpa menyimpan?" onClose={() => setModalState(null)}>
          <p className="font-semibold text-[#6B675F]">Ada perubahan yang belum tersimpan.</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalState(null)}
              className={UI_CLASSES.btnSecondary}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => {
                clearEditorBackup(backupKey);
                router.push('/dashboard');
              }}
              className={UI_CLASSES.btnDanger}
            >
              Keluar
            </button>
            <button
              type="button"
              onClick={() => {
                setModalState(null);
                void handleSave(() => router.push('/dashboard'));
              }}
              className={UI_CLASSES.btnPrimary}
            >
              Simpan &amp; keluar
            </button>
          </div>
        </Modal>
      )}

      {/* Modal Simpan Sebagai Tamu */}
      {modalState?.type === 'guest-save' && (
        <Modal title="Simpan proyek ini?" onClose={() => setModalState(null)}>
          <p className="font-semibold text-[#6B675F]">
            Masuk dengan satu langkah agar proyek tersimpan permanen di akunmu, atau simpan
            sementara di browser sebagai tamu.
          </p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalState(null)}
              className={UI_CLASSES.btnSecondary}
            >
              Batal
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
              Simpan sementara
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
              Masuk &amp; simpan
            </button>
          </div>
        </Modal>
      )}

      {/* Modal Sesi Berakhir */}
      {modalState?.type === 'expired' && (
        <Modal title="Sesi berakhir" onClose={() => setModalState(null)}>
          <p className="font-semibold text-[#6B675F]">
            Sesi berakhir. Masuk lagi untuk menyimpan. Perubahan di layar tetap aman.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalState(null)}
              className={UI_CLASSES.btnSecondary}
            >
              Nanti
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
              Masuk
            </button>
          </div>
        </Modal>
      )}

      {/* Modal Pulihkan Cadangan Lokal (jika koneksi putus sebelumnya) */}
      {modalState?.type === 'restore-backup' && (
        <Modal title="Pulihkan perubahan terakhir?" onClose={() => setModalState(null)}>
          <p className="font-semibold text-[#6B675F]">
            Ditemukan perubahan lokal yang belum sempat tersimpan ke server. Ingin memulihkannya?
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                clearEditorBackup(backupKey);
                setModalState(null);
              }}
              className={UI_CLASSES.btnSecondary}
            >
              Abaikan
            </button>
            <button
              type="button"
              onClick={() => {
                const backup = loadEditorBackup(backupKey);
                if (backup) {
                  setTitle(backup.title);
                  setNodes(backup.nodes);
                  setEdges(backup.edges);
                  setSaveStatus('unsaved');
                  showToast('info', 'Perubahan lokal dipulihkan');
                }
                setModalState(null);
              }}
              className={UI_CLASSES.btnPrimary}
            >
              Pulihkan
            </button>
          </div>
        </Modal>
      )}

      {authOpen && (
        <AuthModal
          onClose={() => setAuthOpen(false)}
          onAuthenticated={() => {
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
