'use client';

import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Link2,
  Loader2,
  Minus,
  Plus,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useTr } from '@/components/LangProvider';
import { NODE_CUSTOM_COLORS } from '@/components/editor/decorations';
import { APP_LIMITS, UI_CLASSES } from '@/config/limits';
import { ApiClientError, expandMindMapNode, getApiErrorMessage } from '@/lib/api';
import { getAncestorLabels } from '@/lib/mindmap-utils';
import type { FlatMindMapNode, MindMapEdge } from '@/types/mindmap';

interface SuggestionOption {
  label: string;
  description: string;
  checked: boolean;
}

interface NodeDetailPanelProps {
  node: FlatMindMapNode;
  allNodes: FlatMindMapNode[];
  outgoingLinks: MindMapEdge[];
  depth: number;
  hasChildren: boolean;
  isCollapsed: boolean;
  hiddenChildCount: number;
  mapTitle: string;
  onClose: () => void;
  onStartEdit: () => void;
  onUpdateNode: (id: string, patch: Partial<Pick<FlatMindMapNode, 'label' | 'description'>>) => void;
  onCommitLabelFallback: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onToggleCollapse: (id: string) => void;
  onStartLinkMode: (sourceId: string) => void;
  onUpdateLinkLabel: (edgeId: string, label: string) => void;
  onDeleteLink: (edgeId: string) => void;
  onAskDelete: (id: string) => void;
  onApplyExpansion: (parentId: string, items: { label: string; description: string }[]) => void;
  nodeColor?: string;
  onChangeNodeColor: (id: string, colorKey: string | null) => void;
}

export function NodeDetailPanel({
  node,
  allNodes,
  outgoingLinks,
  depth,
  hasChildren,
  isCollapsed,
  hiddenChildCount,
  mapTitle,
  onClose,
  onStartEdit,
  onUpdateNode,
  onCommitLabelFallback,
  onAddChild,
  onToggleCollapse,
  onStartLinkMode,
  onUpdateLinkLabel,
  onDeleteLink,
  onAskDelete,
  onApplyExpansion,
  nodeColor,
  onChangeNodeColor,
}: NodeDetailPanelProps) {
  const tr = useTr();
  const [aiOpen, setAiOpen] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiTries, setAiTries] = useState(0);
  const [suggestions, setSuggestions] = useState<SuggestionOption[]>([]);
  const aiRequestInFlightRef = useRef(false);

  const isMaxDepth = depth >= APP_LIMITS.maxTreeDepth - 1; // depth 0..3 -> tingkat 4 adalah depth === 3
  const triesExhausted = aiTries >= APP_LIMITS.maxExpandAttemptsPerNode;

  const fetchSuggestions = async (
    avoidPrevious = true,
    enforceAttemptLimit = true,
  ) => {
    if (
      aiRequestInFlightRef.current ||
      (enforceAttemptLimit && aiTries >= APP_LIMITS.maxExpandAttemptsPerNode)
    ) {
      return;
    }
    aiRequestInFlightRef.current = true;
    setAiLoading(true);
    setAiError(null);
    setAiTries((prev) => prev + 1);
    try {
      const existingChildLabels = allNodes
        .filter((n) => n.parentId === node.id)
        .map((n) => n.label);
      const parentContext = getAncestorLabels(allNodes, node.id);

      const res = await expandMindMapNode({
        node: {
          id: node.id,
          label: node.label.trim() || 'Topik',
          description: node.description,
        },
        ancestors: parentContext,
        instruction: instruction.trim() || undefined,
        existingChildren: existingChildLabels,
        avoidLabels:
          avoidPrevious && suggestions.length > 0
            ? suggestions.map((suggestion) => suggestion.label)
            : undefined,
        mapTitle,
      });

      setSuggestions(
        res.children.map((child) => ({
          label: child.label,
          description: child.description,
          checked: true,
        })),
      );
    } catch (err) {
      setAiError(
        err instanceof ApiClientError
          ? getApiErrorMessage(err, tr)
          : tr('Gagal membuat saran subtopik. Silakan coba lagi.'),
      );
    } finally {
      aiRequestInFlightRef.current = false;
      setAiLoading(false);
    }
  };

  const handleOpenAi = () => {
    setAiOpen(true);
    setInstruction('');
    setAiError(null);
    setAiTries(0);
    setSuggestions([]);
    void fetchSuggestions(false, false);
  };

  return (
    <aside
      aria-label={tr('Detail Node')}
      className="absolute inset-x-0 bottom-0 z-30 max-h-[70%] overflow-y-auto rounded-t-3xl border-t-2 border-[#DAD6CC] bg-white p-4 shadow-[0_-12px_40px_-12px_rgba(99,102,241,0.45)] md:inset-x-auto md:inset-y-0 md:right-0 md:max-h-none md:w-[340px] md:rounded-none md:border-l-2 md:border-t-0"
    >
      {!aiOpen ? (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-3xl">{tr('Detail Node')}</h2>
            <button
              type="button"
              aria-label={tr('Tutup panel')}
              title={tr('Tutup panel')}
              onClick={onClose}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <label htmlFor="node-label-input" className="font-semibold">
            {tr('Label')}{' '}
            <span className="text-red-600" aria-hidden="true">
              *
            </span>
          </label>
          <input
            id="node-label-input"
            maxLength={APP_LIMITS.maxNodeLabelLength}
            required
            aria-invalid={!node.label.trim()}
            value={node.label}
            onFocus={onStartEdit}
            onChange={(e) => onUpdateNode(node.id, { label: e.target.value })}
            onBlur={() => onCommitLabelFallback(node.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            className={`${UI_CLASSES.input} mt-1`}
          />
          <p
            className={`mt-1 text-sm font-semibold ${
              node.label.trim() ? 'text-[#6B675F]' : 'text-red-600'
            }`}
          >
            {node.label.trim()
              ? `${node.label.length}/${APP_LIMITS.maxNodeLabelLength}`
              : tr('Label wajib diisi')}
          </p>

          <label htmlFor="node-desc-input" className="mt-3 block font-semibold">
            {tr('Deskripsi')}
          </label>
          <textarea
            id="node-desc-input"
            rows={3}
            maxLength={APP_LIMITS.maxNodeDescLength}
            value={node.description}
            onFocus={onStartEdit}
            onChange={(e) => onUpdateNode(node.id, { description: e.target.value })}
            placeholder={tr('Opsional')}
            className={`${UI_CLASSES.input} mt-1`}
          />
          <p className="text-sm font-semibold text-[#6B675F]">
            {node.description.length}/{APP_LIMITS.maxNodeDescLength}
          </p>

          <div className="mt-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">{tr('Warna node')}</span>
              {nodeColor && (
                <button
                  type="button"
                  onClick={() => onChangeNodeColor(node.id, null)}
                  className="cursor-pointer text-xs font-semibold text-[#5E60E8] hover:underline"
                >
                  {tr('Reset')}
                </button>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {NODE_CUSTOM_COLORS.map((c) => {
                const active = nodeColor === c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    aria-label={tr('Warna node {name}', { name: c.label })}
                    title={c.label}
                    onClick={() => onChangeNodeColor(node.id, active ? null : c.key)}
                    style={{ backgroundColor: c.bg, borderColor: c.bd }}
                    className={`h-7 w-7 cursor-pointer rounded-full border-2 transition-transform hover:scale-110 ${
                      active ? 'scale-110 ring-2 ring-[#5E60E8] ring-offset-1' : ''
                    }`}
                  />
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={isMaxDepth}
            onClick={handleOpenAi}
            className={`${UI_CLASSES.btnPrimary} mt-4 w-full`}
          >
            <Wand2 size={18} aria-hidden="true" />
            {tr('Kembangkan node dengan AI')}
          </button>
          {isMaxDepth && (
            <p className="mt-1 text-sm font-semibold text-[#6B675F]">
              {tr('Kedalaman maksimum (tingkat 4) sudah tercapai.')}
            </p>
          )}

          <button
            type="button"
            disabled={isMaxDepth}
            onClick={() => onAddChild(node.id)}
            className={`${UI_CLASSES.btnSecondary} mt-2 w-full`}
          >
            <Plus size={18} aria-hidden="true" />
            {tr('Tambah anak')}
          </button>

          {hasChildren && (
            <button
              type="button"
              onClick={() => onToggleCollapse(node.id)}
              className={`${UI_CLASSES.btnSecondary} mt-2 w-full`}
            >
              {isCollapsed ? (
                <>
                  <Plus size={18} aria-hidden="true" />
                  {tr('Buka cabang ({n} tersembunyi)', { n: hiddenChildCount })}
                </>
              ) : (
                <>
                  <Minus size={18} aria-hidden="true" />
                  {tr('Ciutkan cabang')}
                </>
              )}
            </button>
          )}

          <div className="mt-4 border-t border-[#DAD6CC] pt-3">
            <p className="font-semibold">{tr('Relasi tambahan')}</p>
            {outgoingLinks.map((link) => {
              const targetLabel = allNodes.find((n) => n.id === link.target)?.label ?? 'Node';
              return (
                <div key={link.id} className="mt-2 flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-[#6B675F]">
                      {tr('Ke “{name}”', { name: targetLabel })}
                    </span>
                    <input
                      aria-label={tr('Label relasi')}
                      maxLength={APP_LIMITS.maxLinkLabelLength}
                      value={link.relationLabel}
                      onFocus={onStartEdit}
                      onChange={(e) => onUpdateLinkLabel(link.id, e.target.value)}
                      className={UI_CLASSES.input}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label={tr('Hapus relasi')}
                    title={tr('Hapus relasi')}
                    onClick={() => onDeleteLink(link.id)}
                    className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => onStartLinkMode(node.id)}
              className={`${UI_CLASSES.btnSecondary} mt-2 w-full`}
            >
              <Link2 size={18} aria-hidden="true" />
              {tr('Hubungkan ke node lain')}
            </button>
          </div>

          <button
            type="button"
            disabled={!node.parentId}
            onClick={() => onAskDelete(node.id)}
            className={`${UI_CLASSES.btnDanger} mt-6 w-full`}
          >
            <Trash2 size={18} aria-hidden="true" />
            {tr('Hapus')}
          </button>
          {!node.parentId && (
            <p className="mt-1 text-sm font-semibold text-[#6B675F]">
              {tr('Node akar tidak bisa dihapus.')}
            </p>
          )}
        </div>
      ) : (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-3xl">{tr('Saran AI')}</h2>
            <button
              type="button"
              aria-label={tr('Tutup saran')}
              title={tr('Tutup saran')}
              onClick={() => setAiOpen(false)}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <p className="mb-2 font-semibold text-[#6B675F]">
            {tr('Subtopik untuk “{name}”', { name: node.label })}
          </p>

          <label htmlFor="expand-instruction" className="font-semibold">
            {tr('Instruksi opsional')}
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="expand-instruction"
              maxLength={APP_LIMITS.maxExpandInstructionLength}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder={tr('fokus ke contoh praktis')}
              className={UI_CLASSES.input}
            />
            <button
              type="button"
              disabled={aiLoading || triesExhausted}
              onClick={() => void fetchSuggestions(true)}
              className={`${UI_CLASSES.btnSecondary} shrink-0`}
            >
              {tr('Buat saran')}
            </button>
          </div>
          <p className="text-sm font-semibold text-[#6B675F]">
            {instruction.length}/{APP_LIMITS.maxExpandInstructionLength}
          </p>

          {aiLoading ? (
            <p aria-live="polite" className="my-4 flex items-center gap-2 font-semibold">
              <Loader2 size={18} className="animate-spin" aria-hidden="true" />
              {tr('Menyusun saran...')}
            </p>
          ) : aiError ? (
            <div role="alert" className="my-3 rounded-2xl border-2 border-red-200 bg-red-50 p-3">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-red-700">
                <AlertTriangle size={16} aria-hidden="true" />
                {aiError}
              </p>
              <button
                type="button"
                disabled={triesExhausted}
                onClick={() => void fetchSuggestions(true)}
                className={`${UI_CLASSES.btnSecondary} mt-2 !min-h-[36px] text-sm`}
              >
                {tr('Coba lagi')}
              </button>
            </div>
          ) : (
            <ul className="my-3 space-y-2">
              {suggestions.map((item, idx) => (
                <li key={`${item.label}-${idx}`}>
                  <label
                    className={`${UI_CLASSES.card} flex min-h-[44px] cursor-pointer items-center gap-3 !rounded-2xl px-3 py-2 font-medium`}
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={() =>
                        setSuggestions((prev) =>
                          prev.map((x, j) => (j === idx ? { ...x, checked: !x.checked } : x)),
                        )
                      }
                      className="h-5 w-5 shrink-0 accent-[#5E60E8]"
                    />
                    <div className="min-w-0">
                      <span className="block">{item.label}</span>
                      {item.description && (
                        <span className="block text-xs font-semibold text-[#6B675F]">
                          {item.description}
                        </span>
                      )}
                    </div>
                  </label>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={aiLoading || !suggestions.some((s) => s.checked)}
              onClick={() => {
                onApplyExpansion(
                  node.id,
                  suggestions
                    .filter((s) => s.checked)
                    .map((s) => ({ label: s.label, description: s.description })),
                );
                setAiOpen(false);
              }}
              className={UI_CLASSES.btnPrimary}
            >
              {tr('Terapkan')}
            </button>
            <button
              type="button"
              disabled={aiLoading || triesExhausted}
              onClick={() => void fetchSuggestions(true)}
              className={UI_CLASSES.btnSecondary}
            >
              {tr('Buat ulang')}
            </button>
            <button
              type="button"
              onClick={() => setAiOpen(false)}
              className="min-h-[44px] cursor-pointer px-3 font-medium text-[#6B675F] underline"
            >
              {tr('Batal')}
            </button>
            <p className="w-full text-sm font-semibold text-[#6B675F]">
              {triesExhausted
                ? tr('Batas percobaan tercapai untuk node ini. Pilih saran yang ada atau batalkan.')
                : tr('Sisa percobaan: {a} dari {b}', {
                    a: APP_LIMITS.maxExpandAttemptsPerNode - aiTries,
                    b: APP_LIMITS.maxExpandAttemptsPerNode,
                  })}
            </p>
          </div>
        </div>
      )}
    </aside>
  );
}
