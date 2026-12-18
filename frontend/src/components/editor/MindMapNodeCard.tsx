'use client';

import React, { memo, useRef } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { ChevronRight, Plus } from 'lucide-react';
import { APP_LIMITS } from '@/config/limits';
import { BRANCH_STYLES, getNodeDimensions } from '@/lib/mindmap-utils';

export interface MindMapNodeData extends Record<string, unknown> {
  label: string;
  description: string;
  depth: number;
  groupIndex: number;
  isRoot: boolean;
  isEditing: boolean;
  hasChildren: boolean;
  isCollapsed: boolean;
  hiddenChildCount: number;
  isHighlighted: boolean;
  isDimmed: boolean;
  onStartEdit: (id: string) => void;
  onCommitEdit: (id: string, nextLabel: string) => void;
  onAddChild: (id: string) => void;
  onToggleCollapse: (id: string) => void;
}

export type MindMapFlowNode = Node<MindMapNodeData, 'mindmapNode'>;

function MindMapNodeCardComponent({ id, data, selected }: NodeProps<MindMapFlowNode>) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [baseWidth, minHeight, fontSize] = getNodeDimensions(data.depth);
  const branchStyle = BRANCH_STYLES[Math.max(data.groupIndex, 0)] ?? BRANCH_STYLES[0]!;

  const cardStyle = data.isRoot
    ? {
        background: 'linear-gradient(135deg,#6B4FD8,#8B7CF6)',
        color: '#fff',
        border: '3px solid #fff',
      }
    : {
        background: branchStyle.bg,
        color: '#1E1B4B',
        border: `${data.depth === 1 ? branchStyle.width : 2}px ${branchStyle.borderStyle} ${branchStyle.bd}`,
      };

  return (
    <div
      className={`relative transition-opacity duration-200 ${
        data.isDimmed ? 'opacity-45' : 'opacity-100'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className="!pointer-events-none !h-2 !w-2 !border-0 !bg-transparent !opacity-0"
      />

      <div
        role="button"
        tabIndex={0}
        aria-label={`Node ${data.label}${data.isRoot ? ' (akar)' : ''}`}
        data-node={id}
        onDoubleClick={(e) => {
          e.stopPropagation();
          data.onStartEdit(id);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.target === e.currentTarget) {
            e.preventDefault();
            data.onStartEdit(id);
          } else if (e.key === 'Tab' && e.target === e.currentTarget) {
            e.preventDefault();
            data.onAddChild(id);
          }
        }}
        className={`flex select-none items-center gap-1.5 rounded-2xl px-3 py-2 shadow-[0_6px_16px_-6px_rgba(99,102,241,0.45)] transition-shadow ${
          selected
            ? 'ring-4 ring-[#6B4FD8]/40'
            : data.isHighlighted
              ? 'ring-2 ring-[#6B4FD8]/30'
              : ''
        } ${data.isEditing ? 'cursor-text' : 'cursor-grab active:cursor-grabbing'}`}
        style={{
          minWidth: baseWidth,
          maxWidth: baseWidth + 56,
          minHeight,
          fontSize,
          fontWeight: data.isRoot ? 900 : data.depth === 1 ? 800 : 700,
          ...cardStyle,
        }}
      >
        {!data.isRoot && (
          <span
            aria-hidden="true"
            className="shrink-0 text-[11px]"
            style={{ color: branchStyle.bd }}
          >
            {branchStyle.glyph}
          </span>
        )}

        {data.isEditing ? (
          <input
            ref={inputRef}
            autoFocus
            defaultValue={data.label}
            maxLength={APP_LIMITS.maxNodeLabelLength}
            aria-label="Ubah label"
            className="nodrag nopan w-full rounded-lg bg-white/90 px-1 text-[#1E1B4B] outline-none"
            onPointerDown={(e) => e.stopPropagation()}
            onFocus={(e) => e.target.select()}
            onBlur={(e) => data.onCommitEdit(id, e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                e.currentTarget.value = data.label;
                e.currentTarget.blur();
              }
            }}
          />
        ) : (
          <span className="line-clamp-2 leading-snug" title={data.label}>
            {data.label}
          </span>
        )}

        {data.hasChildren && !data.isRoot && !data.isEditing && (
          <button
            type="button"
            aria-label={data.isCollapsed ? 'Buka cabang' : 'Lipat cabang'}
            title={data.isCollapsed ? 'Buka cabang' : 'Lipat cabang'}
            data-export-ignore="true"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              data.onToggleCollapse(id);
            }}
            className="nodrag nopan ml-auto inline-flex h-6 shrink-0 cursor-pointer items-center gap-0.5 rounded-full bg-white/80 px-1.5 text-[11px] font-extrabold text-[#4C3BA8] hover:bg-white"
          >
            <ChevronRight
              size={12}
              className={`transition-transform ${data.isCollapsed ? 'rotate-0' : 'rotate-90'}`}
              aria-hidden="true"
            />
            {data.isCollapsed && <span>{data.hiddenChildCount}</span>}
          </button>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        isConnectable={false}
        className="!pointer-events-none !h-2 !w-2 !border-0 !bg-transparent !opacity-0"
      />

      {selected && !data.isEditing && (
        <button
          type="button"
          aria-label="Tambah anak"
          title="Tambah anak (Tab)"
          data-export-ignore="true"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            data.onAddChild(id);
          }}
          className="nodrag nopan absolute -right-13 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-[#6B4FD8] text-white shadow-lg transition hover:bg-[#5A3FC4]"
        >
          <Plus size={22} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export const MindMapNodeCard = memo(MindMapNodeCardComponent);
