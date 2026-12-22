'use client';

import React, { memo } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { useTr } from '@/components/LangProvider';
import { CrayonSticker } from '@/components/editor/CrayonStickers';
import { getStickerMeta } from '@/components/editor/decorations';
import type { StickerKind } from '@/lib/storage';

export interface StickerNodeData extends Record<string, unknown> {
  kind: StickerKind;
  scale: number;
  onChangeScale: (id: string, scale: number) => void;
  onDelete: (id: string) => void;
}

export type StickerFlowNode = Node<StickerNodeData, 'stickerNode'>;

const MIN_SCALE = 0.5;
const MAX_SCALE = 2.5;
const SCALE_STEP = 0.15;

function StickerNodeComponent({ id, data, selected }: NodeProps<StickerFlowNode>) {
  const tr = useTr();
  const meta = getStickerMeta(data.kind);
  const scale = data.scale || 1;
  const size = Math.round(56 * scale);

  return (
    <div className="relative flex flex-col items-center">
      <div
        role="button"
        tabIndex={0}
        aria-label={tr('Stiker {name}', { name: meta.label })}
        style={{
          width: size,
          height: size,
          backgroundColor: selected ? meta.bg : 'transparent',
          borderColor: selected ? '#5E60E8' : 'transparent',
        }}
        className={`flex cursor-grab select-none items-center justify-center rounded-2xl border-2 transition-transform duration-150 hover:scale-110 active:cursor-grabbing ${
          selected
            ? 'shadow-[0_10px_20px_-10px_rgba(20,20,20,0.35)] ring-4 ring-[#5E60E8]/25'
            : 'drop-shadow-[0_6px_8px_rgba(20,20,20,0.16)]'
        }`}
      >
        <CrayonSticker kind={data.kind} size={Math.round(size * 0.9)} />
      </div>

      {selected && (
        <div
          data-export-ignore="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="nodrag nopan absolute -bottom-10 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#DAD6CC] bg-white px-2 py-1 shadow-md"
        >
          <button
            type="button"
            aria-label={tr('Perkecil stiker')}
            title={tr('Perkecil stiker')}
            disabled={scale <= MIN_SCALE}
            onClick={() => data.onChangeScale(id, Math.max(MIN_SCALE, scale - SCALE_STEP))}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#2B2A27] transition hover:bg-[#ECE9E1] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ZoomOut size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={tr('Perbesar stiker')}
            title={tr('Perbesar stiker')}
            disabled={scale >= MAX_SCALE}
            onClick={() => data.onChangeScale(id, Math.min(MAX_SCALE, scale + SCALE_STEP))}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#2B2A27] transition hover:bg-[#ECE9E1] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ZoomIn size={15} aria-hidden="true" />
          </button>
          <span className="mx-0.5 h-4 w-px bg-[#DAD6CC]" aria-hidden="true" />
          <button
            type="button"
            aria-label={tr('Hapus stiker')}
            title={tr('Hapus stiker')}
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

export const StickerNode = memo(StickerNodeComponent);
