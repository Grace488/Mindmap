'use client';

import React, { memo, useState } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { Trash2 } from 'lucide-react';
import { useTr } from '@/components/LangProvider';
import { STICKY_COLORS, getStickyTheme } from '@/components/editor/decorations';
import type { StickyColorKey } from '@/lib/storage';

export interface SectionFrameNodeData extends Record<string, unknown> {
  title: string;
  color: StickyColorKey;
  width: number;
  height: number;
  onChangeTitle: (id: string, title: string) => void;
  onChangeColor: (id: string, color: StickyColorKey) => void;
  onResize: (id: string, width: number, height: number) => void;
  onDelete: (id: string) => void;
}

export type SectionFlowNode = Node<SectionFrameNodeData, 'sectionFrame'>;

function SectionFrameNodeComponent({ id, data, selected }: NodeProps<SectionFlowNode>) {
  const tr = useTr();
  const [editing, setEditing] = useState(false);
  const theme = getStickyTheme(data.color);

  return (
    <div
      style={{
        width: data.width,
        height: data.height,
        backgroundColor: `${theme.bg}66`,
        borderColor: selected ? '#5E60E8' : theme.border,
      }}
      className={`relative rounded-[24px] border-2 border-dashed p-3 transition-shadow ${
        selected ? 'ring-4 ring-[#5E60E8]/20' : ''
      }`}
    >
      {/* Header pill */}
      <div
        onDoubleClick={(e) => {
          e.stopPropagation();
          setEditing(true);
        }}
        style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }}
        className="inline-flex cursor-grab items-center rounded-full border px-3 py-1 text-xs font-bold tracking-wide active:cursor-grabbing"
      >
        {editing ? (
          <input
            autoFocus
            defaultValue={data.title}
            onPointerDown={(e) => e.stopPropagation()}
            onBlur={(e) => {
              data.onChangeTitle(id, e.target.value.trim() || tr('Bagian'));
              setEditing(false);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
            }}
            className="nodrag nopan w-32 bg-transparent outline-none"
          />
        ) : (
          <span>{data.title || tr('Bagian')}</span>
        )}
      </div>

      {/* Quick toolbar when selected */}
      {selected && (
        <div
          data-export-ignore="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="nodrag nopan absolute -top-11 left-0 z-30 flex items-center gap-1 rounded-full border border-[#DAD6CC] bg-white px-2 py-1 shadow-md"
        >
          {STICKY_COLORS.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-label={tr('Warna section {name}', { name: c.label })}
              onClick={() => data.onChangeColor(id, c.key)}
              style={{ backgroundColor: c.bg, borderColor: c.border }}
              className={`h-5 w-5 cursor-pointer rounded-full border-2 transition-transform hover:scale-110 ${
                data.color === c.key ? 'scale-110 ring-2 ring-[#5E60E8]' : ''
              }`}
            />
          ))}
          <span className="mx-0.5 h-4 w-px bg-[#DAD6CC]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => data.onResize(id, Math.max(220, data.width - 60), data.height)}
            className="cursor-pointer rounded-full px-1.5 text-xs font-bold hover:bg-[#ECE9E1]"
            title={tr('Lebih sempit')}
          >
            −W
          </button>
          <button
            type="button"
            onClick={() => data.onResize(id, data.width + 60, data.height)}
            className="cursor-pointer rounded-full px-1.5 text-xs font-bold hover:bg-[#ECE9E1]"
            title={tr('Lebih lebar')}
          >
            +W
          </button>
          <button
            type="button"
            onClick={() => data.onResize(id, data.width, Math.max(160, data.height - 50))}
            className="cursor-pointer rounded-full px-1.5 text-xs font-bold hover:bg-[#ECE9E1]"
            title={tr('Lebih pendek')}
          >
            −H
          </button>
          <button
            type="button"
            onClick={() => data.onResize(id, data.width, data.height + 50)}
            className="cursor-pointer rounded-full px-1.5 text-xs font-bold hover:bg-[#ECE9E1]"
            title={tr('Lebih tinggi')}
          >
            +H
          </button>
          <span className="mx-0.5 h-4 w-px bg-[#DAD6CC]" aria-hidden="true" />
          <button
            type="button"
            aria-label={tr('Hapus section')}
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

export const SectionFrameNode = memo(SectionFrameNodeComponent);
