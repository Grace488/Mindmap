'use client';

import React, { memo, useState } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { Trash2 } from 'lucide-react';

export interface FreeLabelNodeData extends Record<string, unknown> {
  text: string;
  color: string;
  size: 'sm' | 'md' | 'lg';
  onChangeText: (id: string, text: string) => void;
  onChangeColor: (id: string, color: string) => void;
  onChangeSize: (id: string, size: 'sm' | 'md' | 'lg') => void;
  onDelete: (id: string) => void;
}

export type FreeLabelFlowNode = Node<FreeLabelNodeData, 'freeLabel'>;

const LABEL_COLORS = ['#141414', '#5E60E8', '#DB2777', '#0284C7', '#16A34A', '#D97706'] as const;
const SIZE_CLASS: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'text-sm font-semibold',
  md: 'text-lg font-bold',
  lg: 'font-serif text-3xl font-semibold',
};

function FreeLabelNodeComponent({ id, data, selected }: NodeProps<FreeLabelFlowNode>) {
  const [editing, setEditing] = useState(false);

  return (
    <div
      onDoubleClick={(e) => {
        e.stopPropagation();
        setEditing(true);
      }}
      className={`relative rounded-xl px-2 py-1 transition ${
        selected
          ? 'ring-2 ring-[#5E60E8]/60 ring-offset-2 ring-offset-transparent'
          : 'cursor-grab hover:bg-black/[0.03] active:cursor-grabbing'
      }`}
    >
      {editing ? (
        <input
          autoFocus
          defaultValue={data.text}
          placeholder="Type label..."
          onPointerDown={(e) => e.stopPropagation()}
          onBlur={(e) => {
            data.onChangeText(id, e.target.value);
            setEditing(false);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
          }}
          style={{ color: data.color }}
          className={`nodrag nopan min-w-[140px] rounded-lg bg-white/85 px-2 py-0.5 outline-none ${SIZE_CLASS[data.size]}`}
        />
      ) : (
        <span
          style={{ color: data.color }}
          className={`whitespace-nowrap ${SIZE_CLASS[data.size]}`}
        >
          {data.text || 'Double-click to edit'}
        </span>
      )}

      {selected && (
        <div
          data-export-ignore="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="nodrag nopan absolute -bottom-11 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#DAD6CC] bg-white px-2 py-1 shadow-md"
        >
          {(['sm', 'md', 'lg'] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => data.onChangeSize(id, sz)}
              className={`h-6 w-6 cursor-pointer rounded-full text-[11px] font-bold uppercase transition ${
                data.size === sz
                  ? 'bg-[#5E60E8] text-white'
                  : 'text-[#2B2A27] hover:bg-[#ECE9E1]'
              }`}
            >
              {sz === 'sm' ? 'S' : sz === 'md' ? 'M' : 'L'}
            </button>
          ))}
          <span className="mx-0.5 h-4 w-px bg-[#DAD6CC]" aria-hidden="true" />
          {LABEL_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={`Label color ${hex}`}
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
            aria-label="Delete label"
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
