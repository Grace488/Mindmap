'use client';

import React, { memo } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { Trash2 } from 'lucide-react';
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

const SCALES = [0.85, 1, 1.35] as const;

function StickerNodeComponent({ id, data, selected }: NodeProps<StickerFlowNode>) {
  const meta = getStickerMeta(data.kind);
  const size = Math.round(56 * (data.scale || 1));

  return (
    <div className="relative flex flex-col items-center">
      <div
        role="button"
        tabIndex={0}
        aria-label={`Sticker ${meta.label}`}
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
          {(['S', 'M', 'L'] as const).map((lbl, idx) => {
            const val = SCALES[idx]!;
            const active = Math.abs((data.scale || 1) - val) < 0.05;
            return (
              <button
                key={lbl}
                type="button"
                onClick={() => data.onChangeScale(id, val)}
                className={`h-6 w-6 cursor-pointer rounded-full text-[11px] font-bold transition ${
                  active
                    ? 'bg-[#5E60E8] text-white'
                    : 'text-[#2B2A27] hover:bg-[#ECE9E1]'
                }`}
              >
                {lbl}
              </button>
            );
          })}
          <span className="mx-0.5 h-4 w-px bg-[#DAD6CC]" aria-hidden="true" />
          <button
            type="button"
            aria-label="Delete sticker"
            title="Delete sticker"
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
