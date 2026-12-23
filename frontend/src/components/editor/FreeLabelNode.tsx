'use client';

import React, { memo, useEffect, useRef, useState } from 'react';
import type { Node as FlowNode, NodeProps } from '@xyflow/react';
import { Pencil, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { useTr } from '@/components/LangProvider';

export interface FreeLabelNodeData extends Record<string, unknown> {
  text: string;
  color: string;
  scale: number;
  isEditing: boolean;
  onStartEdit: (id: string) => void;
  onStopEdit: (id: string) => void;
  onChangeText: (id: string, text: string) => void;
  onChangeColor: (id: string, color: string) => void;
  onChangeScale: (id: string, scale: number) => void;
  onDelete: (id: string) => void;
}

export type FreeLabelFlowNode = FlowNode<FreeLabelNodeData, 'freeLabel'>;

const LABEL_COLORS = ['#141414', '#5E60E8', '#DB2777', '#0284C7', '#16A34A', '#D97706'] as const;
const MIN_SCALE = 0.5;
const MAX_SCALE = 2.5;
const SCALE_STEP = 0.15;

function FreeLabelNodeComponent({ id, data, selected }: NodeProps<FreeLabelFlowNode>) {
  const tr = useTr();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const scale = Number.isFinite(data.scale) ? data.scale : 1;
  const fontSize = Math.round(30 * scale);

  useEffect(() => {
    if (!contextMenu) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setContextMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setContextMenu(null);
    };

    window.addEventListener('pointerdown', closeOnOutsideClick);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('pointerdown', closeOnOutsideClick);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [contextMenu]);

  return (
    <div
      ref={rootRef}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const bounds = event.currentTarget.getBoundingClientRect();
        setContextMenu({ x: event.clientX - bounds.left, y: event.clientY - bounds.top });
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        data.onStartEdit(id);
      }}
      className={`relative rounded-xl px-2 py-1 transition ${
        selected
          ? 'ring-2 ring-[#5E60E8]/60 ring-offset-2 ring-offset-transparent'
          : 'cursor-grab hover:bg-black/[0.03] active:cursor-grabbing'
      }`}
    >
      {contextMenu && (
        <div
          role="menu"
          aria-label={tr('Opsi teks')}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onPointerDown={(event) => event.stopPropagation()}
          className="nodrag nopan absolute z-50 min-w-36 rounded-xl border border-[#DAD6CC] bg-white p-1.5 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              data.onDelete(id);
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
          >
            <Trash2 size={15} aria-hidden="true" />
            {tr('Hapus teks')}
          </button>
        </div>
      )}
      {data.isEditing ? (
        <input
          autoFocus
          defaultValue={data.text}
          aria-label={tr('Edit teks')}
          onFocus={(e) => e.currentTarget.select()}
          onPointerDown={(e) => e.stopPropagation()}
          onBlur={(e) => {
            data.onChangeText(id, e.target.value);
            data.onStopEdit(id);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
              e.currentTarget.value = data.text;
              e.currentTarget.blur();
            } else if (e.key === 'Enter') {
              e.currentTarget.blur();
            }
          }}
          className="nodrag nopan min-w-[140px] rounded-lg bg-white/85 px-2 py-0.5 font-serif font-semibold outline-none"
          style={{ color: data.color, fontSize }}
        />
      ) : (
        <span
          style={{ color: data.color, fontSize }}
          className="whitespace-nowrap font-serif font-semibold"
        >
          {data.text || tr('Klik dua kali untuk mengedit')}
        </span>
      )}

      {selected && (
        <div
          data-export-ignore="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="nodrag nopan absolute -bottom-11 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#DAD6CC] bg-white px-2 py-1 shadow-md"
        >
          <button
            type="button"
            aria-label={tr('Edit teks')}
            title={tr('Edit teks')}
            onClick={() => data.onStartEdit(id)}
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
          >
            <Pencil size={13} aria-hidden="true" />
          </button>
          <span className="mx-0.5 h-4 w-px bg-[#DAD6CC]" aria-hidden="true" />
          <button
            type="button"
            aria-label={tr('Perkecil teks')}
            title={tr('Perkecil teks')}
            disabled={scale <= MIN_SCALE}
            onClick={() => data.onChangeScale(id, Math.max(MIN_SCALE, scale - SCALE_STEP))}
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ZoomOut size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={tr('Perbesar teks')}
            title={tr('Perbesar teks')}
            disabled={scale >= MAX_SCALE}
            onClick={() => data.onChangeScale(id, Math.min(MAX_SCALE, scale + SCALE_STEP))}
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ZoomIn size={14} aria-hidden="true" />
          </button>
          <span className="mx-0.5 h-4 w-px bg-[#DAD6CC]" aria-hidden="true" />
          {LABEL_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={tr('Warna label {name}', { name: hex })}
              onClick={() => data.onChangeColor(id, hex)}
              style={{ backgroundColor: hex }}
              className={`h-4 w-4 cursor-pointer rounded-full transition-transform hover:scale-125 ${
                data.color === hex ? 'ring-2 ring-[#5E60E8] ring-offset-1' : ''
              }`}
            />
          ))}
          <span className="mx-0.5 h-4 w-px bg-[#DAD6CC]" aria-hidden="true" />
          <button
            type="button"
            aria-label={tr('Hapus label')}
            onClick={() => data.onDelete(id)}
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-red-600 hover:bg-red-50"
          >
            <Trash2 size={13} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

export const FreeLabelNode = memo(FreeLabelNodeComponent);
