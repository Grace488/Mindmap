'use client';

import React, { useState } from 'react';
import { AlertTriangle, Loader2, Plus, Trash2, Wand2, X } from 'lucide-react';
import { APP_LIMITS, UI_CLASSES } from '@/config/limits';
import { ApiClientError, expandMindMapNode } from '@/lib/api';
import { getAncestorLabels } from '@/lib/mindmap-utils';
import type { FlatMindMapNode } from '@/types/mindmap';

interface SuggestionOption {
  label: string;
  description: string;
  checked: boolean;
}

interface NodeDetailPanelProps {
  node: FlatMindMapNode;
  allNodes: FlatMindMapNode[];
  depth: number;
  onClose: () => void;
  onStartEdit: () => void;
  onUpdateNode: (id: string, patch: Partial<Pick<FlatMindMapNode, 'label' | 'description'>>) => void;
  onCommitLabelFallback: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onAskDelete: (id: string) => void;
  onApplyExpansion: (parentId: string, items: { label: string; description: string }[]) => void;
}

export function NodeDetailPanel({
  node,
  allNodes,
  depth,
  onClose,
  onStartEdit,
  onUpdateNode,
  onCommitLabelFallback,
  onAddChild,
  onAskDelete,
  onApplyExpansion,
}: NodeDetailPanelProps) {
  const [aiOpen, setAiOpen] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionOption[]>([]);

  const isMaxDepth = depth >= APP_LIMITS.maxTreeDepth - 1; // depth 0..3 -> tingkat 4 adalah depth === 3

  const fetchSuggestions = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const existingChildLabels = allNodes
        .filter((n) => n.parentId === node.id)
        .map((n) => n.label);
      const parentContext = getAncestorLabels(allNodes, node.id);

      const res = await expandMindMapNode({
        node: {
          label: node.label.trim() || 'Topik',
          description: node.description,
        },
        parentContext,
        instruction: instruction.trim(),
        existingChildLabels,
        currentDepth: depth + 1,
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
          ? err.message
          : 'Gagal membuat saran subtopik. Silakan coba lagi.',
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleOpenAi = () => {
    setAiOpen(true);
    setInstruction('');
    setAiError(null);
    setSuggestions([]);
    void fetchSuggestions();
  };

  return (
    <aside
      aria-label="Detail Node"
      className="absolute inset-x-0 bottom-0 z-30 max-h-[70%] overflow-y-auto rounded-t-3xl border-t-2 border-[#E4E0FB] bg-white p-4 shadow-[0_-12px_40px_-12px_rgba(99,102,241,0.45)] md:inset-x-auto md:inset-y-0 md:right-0 md:max-h-none md:w-[340px] md:rounded-none md:border-l-2 md:border-t-0"
    >
      {!aiOpen ? (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xl font-black">Detail Node</h2>
            <button
              type="button"
              aria-label="Tutup panel"
              title="Tutup panel"
              onClick={onClose}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#4C3BA8] hover:bg-[#EDE9FE]"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <label htmlFor="node-label-input" className="font-extrabold">
            Label{' '}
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
              node.label.trim() ? 'text-[#5B5488]' : 'text-red-600'
            }`}
          >
            {node.label.trim()
              ? `${node.label.length}/${APP_LIMITS.maxNodeLabelLength}`
              : 'Label wajib diisi'}
          </p>

          <label htmlFor="node-desc-input" className="mt-3 block font-extrabold">
            Deskripsi
          </label>
          <textarea
            id="node-desc-input"
            rows={3}
            maxLength={APP_LIMITS.maxNodeDescLength}
            value={node.description}
            onFocus={onStartEdit}
            onChange={(e) => onUpdateNode(node.id, { description: e.target.value })}
            placeholder="Opsional"
            className={`${UI_CLASSES.input} mt-1`}
          />
          <p className="text-sm font-semibold text-[#5B5488]">
            {node.description.length}/{APP_LIMITS.maxNodeDescLength}
          </p>

          <button
            type="button"
            disabled={isMaxDepth}
            onClick={handleOpenAi}
            className={`${UI_CLASSES.btnPrimary} mt-4 w-full`}
          >
            <Wand2 size={18} aria-hidden="true" />
            Expand with AI
          </button>
          {isMaxDepth && (
            <p className="mt-1 text-sm font-semibold text-[#5B5488]">
              Kedalaman maksimum (tingkat 4) sudah tercapai.
            </p>
          )}

          <button
            type="button"
            onClick={() => onAddChild(node.id)}
            className={`${UI_CLASSES.btnSecondary} mt-2 w-full`}
          >
            <Plus size={18} aria-hidden="true" />
            Tambah anak
          </button>

          <button
            type="button"
            disabled={!node.parentId}
            onClick={() => onAskDelete(node.id)}
            className={`${UI_CLASSES.btnDanger} mt-6 w-full`}
          >
            <Trash2 size={18} aria-hidden="true" />
            Hapus
          </button>
          {!node.parentId && (
            <p className="mt-1 text-sm font-semibold text-[#5B5488]">
              Node akar tidak bisa dihapus.
            </p>
          )}
        </div>
      ) : (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xl font-black">Saran AI</h2>
            <button
              type="button"
              aria-label="Tutup saran"
              title="Tutup saran"
              onClick={() => setAiOpen(false)}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#4C3BA8] hover:bg-[#EDE9FE]"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <p className="mb-2 font-semibold text-[#5B5488]">Subtopik untuk “{node.label}”</p>

          <label htmlFor="expand-instruction" className="font-extrabold">
            Instruksi opsional
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="expand-instruction"
              maxLength={APP_LIMITS.maxExpandInstructionLength}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="fokus ke contoh praktis"
              className={UI_CLASSES.input}
            />
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void fetchSuggestions()}
              className={`${UI_CLASSES.btnSecondary} shrink-0`}
            >
              Buat saran
            </button>
          </div>
          <p className="text-sm font-semibold text-[#5B5488]">
            {instruction.length}/{APP_LIMITS.maxExpandInstructionLength}
          </p>

          {aiLoading ? (
            <p aria-live="polite" className="my-4 flex items-center gap-2 font-extrabold">
              <Loader2 size={18} className="animate-spin" aria-hidden="true" />
              Menyusun saran...
            </p>
          ) : aiError ? (
            <div role="alert" className="my-3 rounded-2xl border-2 border-red-200 bg-red-50 p-3">
              <p className="flex items-center gap-1.5 text-sm font-extrabold text-red-700">
                <AlertTriangle size={16} aria-hidden="true" />
                {aiError}
              </p>
              <button
                type="button"
                onClick={() => void fetchSuggestions()}
                className={`${UI_CLASSES.btnSecondary} mt-2 !min-h-[36px] text-sm`}
              >
                Coba lagi
              </button>
            </div>
          ) : (
            <ul className="my-3 space-y-2">
              {suggestions.map((item, idx) => (
                <li key={`${item.label}-${idx}`}>
                  <label
                    className={`${UI_CLASSES.card} flex min-h-[44px] cursor-pointer items-center gap-3 !rounded-2xl px-3 py-2 font-bold`}
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={() =>
                        setSuggestions((prev) =>
                          prev.map((x, j) => (j === idx ? { ...x, checked: !x.checked } : x)),
                        )
                      }
                      className="h-5 w-5 shrink-0 accent-[#6B4FD8]"
                    />
                    <div className="min-w-0">
                      <span className="block">{item.label}</span>
                      {item.description && (
                        <span className="block text-xs font-semibold text-[#5B5488]">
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
              Apply
            </button>
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void fetchSuggestions()}
              className={UI_CLASSES.btnSecondary}
            >
              Regenerate
            </button>
            <button
              type="button"
              onClick={() => setAiOpen(false)}
              className="min-h-[44px] cursor-pointer px-3 font-bold text-[#5B5488] underline"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
