'use client';

import React, { memo, useState } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { Trash2 } from 'lucide-react';
import { useTr } from '@/components/LangProvider';
import { STICKY_COLORS, getStickyTheme } from '@/components/editor/decorations';
import type { StickyColorKey } from '@/lib/storage';

export interface StickyNoteNodeData extends Record<string, unknown> {
  text: string;
  color: StickyColorKey;
  rotation: number;
  onChangeText: (id: string, text: string) => void;
  onChangeColor: (id: string, color: StickyColorKey) => void;
  onDelete: (id: string) => void;
}

export type StickyFlowNode = Node<StickyNoteNodeData, 'stickyNote'>;

function StickyNoteNodeComponent({ id, data, selected }: NodeProps<StickyFlowNode>) {
  const tr = useTr();
  const [editing, setEditing] = useState(false);
  const theme = getStickyTheme(data.color);

  return (
    <div
      style={{
        transform: `rotate(${selected ? 0 : data.rotation}deg)`,
        backgroundColor: theme.bg,
        borderColor: selected ? theme.border : 'rgba(20,20,20,0.12)',
        color: theme.text,
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        setEditing(true);
      }}
      className={`group relative flex min-h-[136px] w-[190px] flex-col rounded-2xl border-2 p-3 pt-4 shadow-[0_14px_26px_-14px_rgba(20,20,20,0.38)] transition-all duration-150 ${
        selected ? 'ring-4 ring-[#5E60E8]/30' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      {/* Translucent masking tape */}
      <span
        aria-hidden="true"
        style={{ backgroundColor: theme.tape }}
        className="pointer-events-none absolute -top-2.5 left-1/2 h-4 w-14 -translate-x-1/2 -rotate-1 rounded-sm backdrop-blur-[1px]"
      />

      {editing ? (
        <textarea
          autoFocus
          rows={4}
          defaultValue={data.text}
          placeholder={tr('Tulis catatan...')}
          onPointerDown={(e) => e.stopPropagation()}
          onBlur={(e) => {
            data.onChangeText(id, e.target.value);
            setEditing(false);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
              e.currentTarget.blur();
            }
          }}
          className="nodrag nopan w-full flex-1 resize-none rounded-lg bg-white/55 p-1.5 text-sm font-medium leading-snug outline-none placeholder:opacity-50"
          style={{ color: theme.text }}
        />
      ) : (
        <p className="min-h-[84px] whitespace-pre-wrap break-words text-sm font-medium leading-snug">
          {data.text || tr('Klik dua kali untuk menulis...')}
        </p>
      )}

      {/* Floating quick controls when selected */}
      {selected && (
        <div
          data-export-ignore="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="nodrag nopan absolute -bottom-11 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#DAD6CC] bg-white px-2 py-1 shadow-md"
        >
          {STICKY_COLORS.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-label={tr('Warna catatan tempel {name}', { name: c.label })}
              title={c.label}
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
            aria-label={tr('Hapus catatan tempel')}
            title={tr('Hapus catatan')}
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

export const StickyNoteNode = memo(StickyNoteNodeComponent);
