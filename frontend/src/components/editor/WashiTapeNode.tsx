'use client';

import React, { memo } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import { useTr } from '@/components/LangProvider';
import type { WashiPattern } from '@/lib/storage';

export interface WashiTapeNodeData extends Record<string, unknown> {
  pattern: WashiPattern;
  rotation: number;
  width: number;
  onRotate: (id: string, rotation: number) => void;
  onDelete: (id: string) => void;
}

export type WashiTapeFlowNode = Node<WashiTapeNodeData, 'washiTape'>;

export const WASHI_STYLES: Record<WashiPattern, React.CSSProperties> = {
  polka: {
    backgroundColor: 'rgba(252, 231, 243, 0.82)',
    backgroundImage: 'radial-gradient(rgba(219, 39, 119, 0.45) 2.2px, transparent 2.2px)',
    backgroundSize: '12px 12px',
  },
  stripe: {
    backgroundColor: 'rgba(224, 242, 254, 0.82)',
    backgroundImage:
      'repeating-linear-gradient(135deg, rgba(14, 165, 233, 0.35) 0 6px, transparent 6px 12px)',
  },
  check: {
    backgroundColor: 'rgba(254, 243, 199, 0.85)',
    backgroundImage:
      'linear-gradient(rgba(245, 158, 11, 0.25) 1px, transparent 1px), linear-gradient(90deg, rgba(245, 158, 11, 0.25) 1px, transparent 1px)',
    backgroundSize: '10px 10px',
  },
  lavender: {
    backgroundColor: 'rgba(237, 233, 254, 0.82)',
    backgroundImage:
      'repeating-linear-gradient(90deg, rgba(124, 58, 237, 0.22) 0 8px, transparent 8px 16px)',
  },
};

function WashiTapeNodeComponent({ id, data, selected }: NodeProps<WashiTapeFlowNode>) {
  const tr = useTr();
  return (
    <div className="relative flex flex-col items-center">
      <div
        style={{
          ...WASHI_STYLES[data.pattern],
          width: data.width,
          transform: `rotate(${data.rotation}deg)`,
          clipPath:
            'polygon(0% 10%, 2% 0%, 98% 0%, 100% 12%, 97% 50%, 100% 88%, 98% 100%, 2% 100%, 0% 88%, 3% 50%)',
        }}
        className={`h-8 cursor-grab backdrop-blur-[1px] transition-shadow active:cursor-grabbing ${
          selected ? 'ring-2 ring-[#5E60E8]' : 'shadow-sm'
        }`}
      />

      {selected && (
        <div
          data-export-ignore="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="nodrag nopan absolute -bottom-10 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#DAD6CC] bg-white px-2 py-1 shadow-md"
        >
          <button
            type="button"
            aria-label={tr('Putar ke kiri')}
            onClick={() => data.onRotate(id, data.rotation - 15)}
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-[#ECE9E1]"
          >
            <RotateCcw size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={tr('Putar ke kanan')}
            onClick={() => data.onRotate(id, data.rotation + 15)}
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-[#ECE9E1]"
          >
            <RotateCw size={13} aria-hidden="true" />
          </button>
          <span className="mx-0.5 h-4 w-px bg-[#DAD6CC]" aria-hidden="true" />
          <button
            type="button"
            aria-label={tr('Hapus selotip dekoratif')}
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

export const WashiTapeNode = memo(WashiTapeNodeComponent);
