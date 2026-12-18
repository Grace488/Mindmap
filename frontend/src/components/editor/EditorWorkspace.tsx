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
  Loader2,
  Maximize,
  Network,
  Plus,
  Redo2,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AuthModal } from '@/components/AuthModal';
import { Mascot } from '@/components/Mascot';
import { Modal } from '@/components/Modal';
import { useToast } from '@/components/ToastProvider';
import { MindMapEdgeLine, type MindMapFlowEdge } from '@/components/editor/MindMapEdgeLine';
import { MindMapNodeCard, type MindMapFlowNode } from '@/components/editor/MindMapNodeCard';
import { NodeDetailPanel } from '@/components/editor/NodeDetailPanel';
import { APP_LIMITS, UI_CLASSES } from '@/config/limits';
import { ApiClientError, createProject, saveProjectGraph } from '@/lib/api';
import {
  BRANCH_STYLES,
  buildHierarchyEdges,
  computeAutoLayout,
  computeNodeMeta,
  getAncestorIds,
  getDescendantIds,
  makeUuid,
  normalizeNodeTypes,
} from '@/lib/mindmap-utils';
import {
  clearEditorBackup,
  clearPendingNewDraft,
  loadEditorBackup,
  saveEditorBackup,
  saveProjectPreviewNodes,
} from '@/lib/storage';
import type { FlatMindMapNode, MapType, MindMapEdge, SaveStatus } from '@/types/mindmap';

const NODE_TYPES = { mindmapNode: MindMapNodeCard };
const EDGE_TYPES = { mindmapEdge: MindMapEdgeLine };

const SHORTCUTS: readonly [string, string][] = [
  ['Enter', 'Edit / simpan label'],
  ['Tab', 'Tambah anak'],
  ['Delete', 'Hapus node'],
  ['Ctrl+S', 'Simpan proyek'],
  ['Ctrl+Z / Ctrl+Y', 'Undo / Redo'],
  ['F', 'Fit view'],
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
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(initialStatus);
  const [bannerOpen, setBannerOpen] = useState(showAiBanner);
  const [hintOpen, setHintOpen] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const [modalState, setModalState] = useState<
    { type: 'delete'; id: string } | { type: 'exit' } | { type: 'restore-backup' } | null
  >(null);
  const [authOpen, setAuthOpen] = useState(false);

  const pastRef = useRef<FlatMindMapNode[][]>([]);
  const futureRef = useRef<FlatMindMapNode[][]>([]);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const titleRef = useRef(title);
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);

  nodesRef.current = nodes;
  edgesRef.current = edges;
  titleRef.current = title;

  const backupKey = projectId ?? 'new';

  // Periksa cadangan lokal jika pernah gagal simpan/koneksi putus sebelumnya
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

  const commitGraph = useCallback((nextNodes: FlatMindMapNode[]) => {
    const normalized = normalizeNodeTypes(nextNodes);
    const nextEdges = buildHierarchyEdges(normalized, edgesRef.current);
    nodesRef.current = normalized;
    edgesRef.current = nextEdges;
    setNodes(normalized);
    setEdges(nextEdges);
    setSaveStatus('unsaved');
  }, []);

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
      commitGraph(
        nodesRef.current.map((n) => (n.id === id ? { ...n, label: clean } : n)),
      );
    },
    [commitGraph, pushHistory],
  );

  const addChildrenToParent = useCallback(
    (parentId: string, items: { label: string; description?: string }[]): string[] => {
      const current = nodesRef.current;
      const parent = current.find((n) => n.id === parentId);
      if (!parent) return [];

      const siblings = current.filter((n) => n.parentId === parentId);
      const startY =
        siblings.length > 0
          ? Math.max(...siblings.map((s) => s.position.y)) + 74
          : parent.position.y - ((items.length - 1) * 37);

      const created: FlatMindMapNode[] = items.map((item, idx) => ({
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
      return created.map((c) => c.id);
    },
    [commitGraph, pushHistory],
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

  const handleSave = useCallback(async (): Promise<boolean> => {
    const cleanTitle = titleRef.current.trim() || 'Mind Map Tanpa Judul';
    const currentNodes = nodesRef.current;
    if (currentNodes.length === 0) {
      showToast('err', 'Tambahkan minimal satu node sebelum menyimpan.');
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
      return true;
    } catch (err) {
      setSaveStatus('failed');
      if (err instanceof ApiClientError && err.code === 'UNAUTHORIZED') {
        showToast('err', 'Sesi berakhir. Masuk lagi untuk menyimpan.');
        setAuthOpen(true);
      } else if (err instanceof ApiClientError) {
        showToast('err', err.message);
      } else {
        showToast('err', 'Gagal menyimpan. Perubahan Anda masih ada di layar.');
      }
      return false;
    }
  }, [initialMapType, initialSourceText, projectId, showToast]);

  const handleExportPng = useCallback(async () => {
    const targetEl = canvasWrapperRef.current?.querySelector('.react-flow') as HTMLElement | null;
    if (!targetEl) {
      showToast('err', 'Gagal ekspor');
      return;
    }
    try {
      const dataUrl = await toPng(targetEl, {
        backgroundColor: '#FAFAFF',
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
      showToast('err', 'Gagal ekspor');
    }
  }, [showToast]);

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
  }, [fitView, handleAskDelete, handleSave, modalState, redo, selectedId, undo]);

  const handleToggleCollapse = useCallback((id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const hiddenNodeIds = useMemo(() => {
    const hidden = new Set<string>();
    collapsedIds.forEach((cid) => {
      getDescendantIds(nodes, cid).forEach((did) => hidden.add(did));
    });
    return hidden;
  }, [collapsedIds, nodes]);

  const highlightedPathIds = useMemo(() => {
    if (!selectedId) return null;
    return new Set<string>([selectedId, ...getAncestorIds(nodes, selectedId)]);
  }, [nodes, selectedId]);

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
              onStartEdit: handleStartEdit,
              onCommitEdit: handleCommitEdit,
              onAddChild: handleAddSingleChild,
              onToggleCollapse: handleToggleCollapse,
            },
          };
        }),
    [
      collapsedIds,
      editingNodeId,
      handleAddSingleChild,
      handleCommitEdit,
      handleStartEdit,
      handleToggleCollapse,
      hiddenNodeIds,
      highlightedPathIds,
      nodeMeta,
      nodes,
      selectedId,
    ],
  );

  const flowEdges: MindMapFlowEdge[] = useMemo(
    () =>
      edges
        .filter((edge) => !hiddenNodeIds.has(edge.source) && !hiddenNodeIds.has(edge.target))
        .map((edge) => {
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
              isHighlighted,
              isDimmed,
            },
          };
        }),
    [edges, hiddenNodeIds, highlightedPathIds, nodeMeta],
  );

  const handleNodesChange = useCallback(
    (changes: NodeChange<MindMapFlowNode>[]) => {
      let moved = false;
      let startedDrag = false;
      const updated = new Map<string, { x: number; y: number }>();

      for (const change of changes) {
        if (change.type === 'position' && change.position) {
          if (change.dragging) startedDrag = true;
          updated.set(change.id, change.position);
          moved = true;
        }
      }

      if (!moved) return;
      if (startedDrag && pastRef.current[pastRef.current.length - 1] !== nodesRef.current) {
        // Simpan titik sebelum drag dimulai hanya sekali
      }
      const next = nodesRef.current.map((n) => {
        const pos = updated.get(n.id);
        return pos ? { ...n, position: pos } : n;
      });
      nodesRef.current = next;
      setNodes(next);
      setSaveStatus('unsaved');
    },
    [],
  );

  const handleSelectionChange = useCallback((params: OnSelectionChangeParams) => {
    const first = params.nodes[0];
    setSelectedId(first ? first.id : null);
  }, []);

  const handleBack = () => {
    if (saveStatus === 'unsaved' || saveStatus === 'failed') {
      setModalState({ type: 'exit' });
    } else {
      router.push('/dashboard');
    }
  };

  const statusBadge = {
    saved: { text: 'Tersimpan', Icon: Check, cls: 'bg-green-100 text-green-800' },
    unsaved: { text: 'Belum tersimpan', Icon: AlertTriangle, cls: 'bg-amber-100 text-amber-800' },
    saving: { text: 'Menyimpan...', Icon: Loader2, cls: 'bg-[#EDE9FE] text-[#4C3BA8]' },
    failed: { text: 'Gagal menyimpan', Icon: AlertTriangle, cls: 'bg-red-100 text-red-700' },
  }[saveStatus];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="relative z-40 flex flex-wrap items-center gap-2 border-b-2 border-[#E4E0FB] bg-white px-3 py-2">
        <button type="button" onClick={handleBack} className={UI_CLASSES.btnSecondary}>
          <ArrowLeft size={18} aria-hidden="true" />
          Kembali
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
            className="min-h-[44px] max-w-[180px] cursor-pointer truncate rounded-xl px-2 text-lg font-black hover:bg-[#F3F0FF] sm:max-w-xs"
          >
            {title}
          </button>
        )}

        <span
          aria-live="polite"
          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-sm font-extrabold ${statusBadge.cls}`}
        >
          <statusBadge.Icon
            size={14}
            className={saveStatus === 'saving' ? 'animate-spin' : ''}
            aria-hidden="true"
          />
          {statusBadge.text}
          {saveStatus === 'failed' && (
            <button
              type="button"
              onClick={() => void handleSave()}
              className="ml-1 min-h-[28px] cursor-pointer underline"
            >
              Coba lagi
            </button>
          )}
        </span>

        <div className="flex-1" />

        <button
          type="button"
          aria-label="Undo (Ctrl+Z)"
          title="Undo (Ctrl+Z)"
          onClick={undo}
          className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#4C3BA8] hover:bg-[#EDE9FE]"
        >
          <Undo2 size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Redo (Ctrl+Y)"
          title="Redo (Ctrl+Y)"
          onClick={redo}
          className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#4C3BA8] hover:bg-[#EDE9FE]"
        >
          <Redo2 size={18} aria-hidden="true" />
        </button>

        <div className="relative">
          <button
            type="button"
            aria-label="Bantuan pintasan keyboard"
            title="Bantuan pintasan keyboard"
            onClick={() => setHelpOpen((prev) => !prev)}
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#4C3BA8] hover:bg-[#EDE9FE]"
          >
            <HelpCircle size={18} aria-hidden="true" />
          </button>
          {helpOpen && (
            <div className={`${UI_CLASSES.card} absolute right-0 top-12 z-50 w-64 p-3`}>
              <p className="mb-1 font-extrabold">Pintasan keyboard</p>
              <dl className="text-sm font-semibold">
                {SHORTCUTS.map(([keyLabel, desc]) => (
                  <div key={keyLabel} className="flex justify-between gap-2 py-0.5">
                    <dt className="font-extrabold">{keyLabel}</dt>
                    <dd>{desc}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>

        <button type="button" onClick={() => void handleExportPng()} className={UI_CLASSES.btnSecondary}>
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
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            onNodesChange={handleNodesChange}
            onNodeDragStart={() => pushHistory()}
            onSelectionChange={handleSelectionChange}
            onPaneClick={() => {
              setSelectedId(null);
              setEditingNodeId(null);
              setHelpOpen(false);
            }}
            minZoom={0.25}
            maxZoom={2}
            fitView
            className="bg-[#FAFAFF]"
          >
            <Background
              variant={BackgroundVariant.Dots}
              color="#D9D4F7"
              gap={24}
              size={1.5}
            />
            {nodes.length > 0 && (
              <MiniMap
                pannable
                zoomable
                className="!hidden !rounded-2xl !border-2 !border-[#E4E0FB] !bg-white !shadow-[0_10px_30px_-12px_rgba(99,102,241,0.35)] md:!block"
                nodeColor={(n) => {
                  const depth = (n.data as { depth?: number } | undefined)?.depth ?? 0;
                  const gi = (n.data as { groupIndex?: number } | undefined)?.groupIndex ?? 0;
                  if (depth === 0) return '#6B4FD8';
                  return (BRANCH_STYLES[Math.max(0, gi)] ?? BRANCH_STYLES[0]!).bd;
                }}
              />
            )}
          </ReactFlow>

          {/* Banner & Petunjuk */}
          <div
            data-export-ignore="true"
            className="pointer-events-none absolute left-4 right-4 top-3 z-20 flex flex-col items-center gap-2"
          >
            {bannerOpen && (
              <div
                role="status"
                className="pointer-events-auto flex items-center gap-2 rounded-full border-2 border-amber-200 bg-amber-50 pl-4 pr-1 text-sm font-bold text-amber-900"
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
              <div className="pointer-events-auto flex items-center gap-2 rounded-full border-2 border-[#DDD6FE] bg-white pl-4 pr-1 text-sm font-bold text-[#4C3BA8]">
                <Lightbulb size={16} aria-hidden="true" />
                Klik dua kali untuk mengubah, tarik untuk memindah
                <button
                  type="button"
                  aria-label="Tutup petunjuk"
                  onClick={() => setHintOpen(false)}
                  className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-full hover:bg-[#EDE9FE]"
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
              <p className="text-lg font-extrabold">Kanvas masih kosong</p>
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
            className={`${UI_CLASSES.card} absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center overflow-x-auto !rounded-full px-1`}
          >
            <button
              type="button"
              aria-label="Zoom in"
              title="Zoom in"
              onClick={() => void zoomIn({ duration: 200 })}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#4C3BA8] hover:bg-[#EDE9FE]"
            >
              <ZoomIn size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              title="Zoom out"
              onClick={() => void zoomOut({ duration: 200 })}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#4C3BA8] hover:bg-[#EDE9FE]"
            >
              <ZoomOut size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Fit view (F)"
              title="Fit view (F)"
              onClick={() => void fitView({ padding: 0.2, duration: 250 })}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#4C3BA8] hover:bg-[#EDE9FE]"
            >
              <Maximize size={18} aria-hidden="true" />
            </button>
            <span className="mx-1 h-6 w-px bg-[#E4E0FB]" aria-hidden="true" />
            <button
              type="button"
              aria-label="Tambah node"
              title="Tambah node"
              onClick={() => handleAddSingleChild(selectedId ?? undefined)}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#4C3BA8] hover:bg-[#EDE9FE]"
            >
              <Plus size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Hapus node"
              title="Hapus node (Delete)"
              disabled={!selectedNode}
              onClick={() => selectedNode && handleAskDelete(selectedNode.id)}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-red-600 hover:bg-[#EDE9FE] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 size={18} aria-hidden="true" />
            </button>
            <span className="mx-1 h-6 w-px bg-[#E4E0FB]" aria-hidden="true" />
            <button
              type="button"
              aria-label="Rapikan otomatis"
              title="Rapikan otomatis"
              onClick={() => {
                pushHistory();
                commitGraph(computeAutoLayout(nodesRef.current));
                setTimeout(() => void fitView({ padding: 0.2, duration: 250 }), 40);
              }}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#4C3BA8] hover:bg-[#EDE9FE]"
            >
              <Network size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Panel Detail Node */}
        {selectedNode && (
          <NodeDetailPanel
            key={selectedNode.id}
            node={selectedNode}
            allNodes={nodes}
            depth={nodeMeta[selectedNode.id]?.depth ?? 0}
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
            onAskDelete={handleAskDelete}
            onApplyExpansion={(pid, items) => {
              addChildrenToParent(pid, items);
              showToast('ok', 'Subtopik ditambahkan');
            }}
          />
        )}
      </div>

      {/* Modal Konfirmasi Hapus Node Beranak */}
      {modalState?.type === 'delete' && (
        <Modal title="Hapus node?" onClose={() => setModalState(null)}>
          <p className="font-semibold text-[#5B5488]">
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
          <p className="font-semibold text-[#5B5488]">Ada perubahan yang belum tersimpan.</p>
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
              onClick={async () => {
                const ok = await handleSave();
                if (ok) router.push('/dashboard');
              }}
              className={UI_CLASSES.btnPrimary}
            >
              Simpan &amp; keluar
            </button>
          </div>
        </Modal>
      )}

      {/* Modal Pulihkan Cadangan Lokal (jika koneksi putus sebelumnya) */}
      {modalState?.type === 'restore-backup' && (
        <Modal title="Pulihkan perubahan terakhir?" onClose={() => setModalState(null)}>
          <p className="font-semibold text-[#5B5488]">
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
            void handleSave();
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
