'use client';

import React, { memo, useRef } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { Plus } from 'lucide-react';
import { useTr } from '@/components/LangProvider';
import { APP_LIMITS } from '@/config/limits';
import { BRANCH_STYLES, getNodeDimensions } from '@/lib/mindmap-utils';

export interface MindMapNodeData extends Record<string, unknown> {
  label: string;
  description: string;
  depth: number;
  groupIndex: number;
  isRoot: boolean;
  isEditing: boolean;
  showAddChild: boolean;
  hasChildren: boolean;
  isCollapsed: boolean;
  hiddenChildCount: number;
  isHighlighted: boolean;
  isDimmed: boolean;
  isLinkingTarget: boolean;
  customColor?: { bg: string; bd: string; text: string };
  onStartEdit: (id: string) => void;
  onCommitEdit: (id: string, nextLabel: string) => void;
  onAddChild: (id: string) => void;
  onToggleCollapse: (id: string) => void;
}

export type MindMapFlowNode = Node<MindMapNodeData, 'mindmapNode'>;

function MindMapNodeCardComponent({ id, data, selected }: NodeProps<MindMapFlowNode>) {
  const tr = useTr();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [baseWidth, minHeight, fontSize] = getNodeDimensions(data.depth);
  const branchStyle = BRANCH_STYLES[Math.max(data.groupIndex, 0)] ?? BRANCH_STYLES[0]!;
  const canAddChild = data.depth < APP_LIMITS.maxTreeDepth - 1;

  const cardStyle = data.customColor
    ? {
        background: data.customColor.bg,
        color: data.customColor.text,
        border: `2px solid ${data.customColor.bd}`,
      }
    : data.isRoot
      ? {
          background: '#141414',
          color: '#F5F3EE',
          border: '2px solid #141414',
        }
      : {
          background: branchStyle.bg,
          color: '#141414',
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
        aria-label={tr('Node {name}{root}', {
          name: data.label,
          root: data.isRoot ? ` ${tr('(akar)')}` : '',
        })}
        data-node={id}
        onDoubleClick={(e) => {
          e.stopPropagation();
          data.onStartEdit(id);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.target === e.currentTarget) {
            e.preventDefault();
            data.onStartEdit(id);
          } else if (e.key === 'Tab' && e.target === e.currentTarget && canAddChild) {
            e.preventDefault();
            data.onAddChild(id);
          }
        }}
        className={`flex select-none items-center gap-1.5 rounded-[14px] px-3 py-2 shadow-[0_10px_20px_-12px_rgba(20,20,20,0.45)] transition-shadow ${
          selected
            ? 'ring-4 ring-[#5E60E8]/40'
            : data.isLinkingTarget
              ? 'ring-2 ring-[#5E60E8]/50 hover:ring-4'
              : data.isHighlighted
                ? 'ring-2 ring-[#5E60E8]/30'
                : ''
        } ${
          data.isEditing
            ? 'cursor-text'
            : data.isLinkingTarget
              ? 'cursor-crosshair'
              : 'cursor-grab active:cursor-grabbing'
        }`}
        style={{
          minWidth: baseWidth,
          maxWidth: baseWidth + 56,
          minHeight,
          fontSize,
          fontWeight: data.isRoot ? 700 : data.depth === 1 ? 700 : 600,
          ...cardStyle,
        }}
      >
        {!data.isRoot && (
          <span
            aria-hidden="true"
            className="shrink-0 text-[11px]"
            style={{ color: data.customColor?.bd ?? branchStyle.bd }}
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
            aria-label={tr('Ubah label')}
            className="nodrag nopan w-full rounded-lg bg-white/90 px-1 text-[#141414] outline-none"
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
            aria-label={tr(data.isCollapsed ? 'Buka cabang {name}' : 'Ciutkan cabang {name}', {
              name: data.label,
            })}
            title={tr(data.isCollapsed ? 'Buka cabang' : 'Ciutkan cabang')}
            data-export-ignore="true"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              data.onToggleCollapse(id);
            }}
            className="nodrag nopan absolute -right-3 top-1/2 z-10 inline-flex h-6 min-w-[24px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#141414] bg-white px-1 text-[11px] font-semibold text-[#141414] before:absolute before:-inset-[10px] before:content-['']"
          >
            {data.isCollapsed ? `+${data.hiddenChildCount}` : '−'}
          </button>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        isConnectable={false}
        className="!pointer-events-none !h-2 !w-2 !border-0 !bg-transparent !opacity-0"
      />

      {selected && data.showAddChild && !data.isEditing && canAddChild && !data.isLinkingTarget && (
        <button
          type="button"
          aria-label={tr('Tambah anak')}
          title={tr('Tambah anak (Tab)')}
          data-export-ignore="true"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            data.onAddChild(id);
          }}
          className="nodrag nopan absolute -right-[68px] top-1/2 inline-flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-[#5E60E8] text-white shadow-lg transition hover:bg-[#4E50D4]"
        >
          <Plus size={22} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export const MindMapNodeCard = memo(MindMapNodeCardComponent);
