'use client';

import React, { memo } from 'react';
import { getBezierPath, type Edge, type EdgeProps } from '@xyflow/react';
import { BRANCH_STYLES } from '@/lib/mindmap-utils';

export interface MindMapEdgeData extends Record<string, unknown> {
  depth: number;
  groupIndex: number;
  relationLabel?: string;
  isCross?: boolean;
  isHighlighted?: boolean;
  isDimmed?: boolean;
}

export type MindMapFlowEdge = Edge<MindMapEdgeData, 'mindmapEdge'>;

function MindMapEdgeLineComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<MindMapFlowEdge>) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  if (data?.isCross) {
    return (
      <g>
        <path
          id={id}
          d={edgePath}
          fill="none"
          stroke="#141414"
          strokeWidth={1.5}
          strokeDasharray="5 4"
          markerEnd="url(#mm-cross-arrow)"
          opacity={data.isDimmed ? 0.3 : 0.9}
        />
        {data.relationLabel && (
          <text
            x={labelX}
            y={labelY - 6}
            textAnchor="middle"
            fontSize={14}
            fontWeight={600}
            fill="#141414"
            stroke="#F5F3EE"
            strokeWidth={5}
            paintOrder="stroke"
          >
            {data.relationLabel}
          </text>
        )}
      </g>
    );
  }

  const depth = data?.depth ?? 1;
  const groupIndex = data?.groupIndex ?? 0;
  const style = BRANCH_STYLES[Math.max(groupIndex, 0)] ?? BRANCH_STYLES[0]!;
  const isHighlighted = data?.isHighlighted ?? false;
  const isDimmed = data?.isDimmed ?? false;

  return (
    <path
      id={id}
      d={edgePath}
      fill="none"
      stroke={style.bd}
      strokeWidth={isHighlighted ? (depth === 1 ? 5 : 3.5) : depth === 1 ? 4 : 2.5}
      strokeDasharray={style.dashArray}
      strokeLinecap="round"
      opacity={isDimmed ? 0.25 : isHighlighted ? 1 : 0.85}
      style={{ transition: 'opacity 180ms ease, stroke-width 180ms ease' }}
    />
  );
}

export const MindMapEdgeLine = memo(MindMapEdgeLineComponent);
