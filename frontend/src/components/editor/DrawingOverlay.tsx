'use client';

import React, { useCallback, useRef, useState } from 'react';
import { useReactFlow, useViewport } from '@xyflow/react';
import type { DrawingStroke } from '@/lib/storage';

export interface DrawingOverlayProps {
  strokes: DrawingStroke[];
  active: boolean;
  color: string;
  strokeWidth: number;
  opacity: number;
  onAddStroke: (stroke: DrawingStroke) => void;
}

function toPathD(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0]!;
    return `M ${p.x} ${p.y} L ${p.x + 0.1} ${p.y + 0.1}`;
  }
  let d = `M ${points[0]!.x} ${points[0]!.y}`;
  for (let i = 1; i < points.length; i++) {
    const p = points[i]!;
    d += ` L ${p.x} ${p.y}`;
  }
  return d;
}

export function DrawingOverlay({
  strokes,
  active,
  color,
  strokeWidth,
  opacity,
  onAddStroke,
}: DrawingOverlayProps) {
  const { screenToFlowPosition } = useReactFlow();
  const { x, y, zoom } = useViewport();
  const [draft, setDraft] = useState<{ x: number; y: number }[] | null>(null);
  const drawingRef = useRef(false);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!active || e.button !== 0) return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      drawingRef.current = true;
      const pt = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      setDraft([pt]);
    },
    [active, screenToFlowPosition],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!active || !drawingRef.current) return;
      e.stopPropagation();
      const pt = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      setDraft((prev) => {
        if (!prev) return [pt];
        return prev.length < 2000 ? [...prev, pt] : prev;
      });
    },
    [active, screenToFlowPosition],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!drawingRef.current) return;
      e.stopPropagation();
      drawingRef.current = false;
      setDraft((prev) => {
        if (prev && prev.length > 0) {
          onAddStroke({
            id: `draw-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            color,
            width: strokeWidth,
            opacity,
            points: prev,
          });
        }
        return null;
      });
    },
    [color, onAddStroke, opacity, strokeWidth],
  );

  return (
    <svg
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`absolute inset-0 z-10 h-full w-full overflow-visible ${
        active ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
      }`}
      aria-hidden={!active}
    >
      <g transform={`translate(${x}, ${y}) scale(${zoom})`}>
        {strokes.map((s) => (
          <path
            key={s.id}
            d={toPathD(s.points)}
            fill="none"
            stroke={s.color}
            strokeWidth={s.width}
            strokeOpacity={s.opacity}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {draft && draft.length > 0 && (
          <path
            d={toPathD(draft)}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeOpacity={opacity}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </g>
    </svg>
  );
}
