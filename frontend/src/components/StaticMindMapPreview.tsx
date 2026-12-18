import {
  BRANCH_STYLES,
  computeBoundingBox,
  computeNodeMeta,
  getNodeDimensions,
} from '@/lib/mindmap-utils';
import type { FlatMindMapNode } from '@/types/mindmap';

interface StaticMindMapPreviewProps {
  nodes: FlatMindMapNode[];
  scale: number;
}

export function StaticMindMapPreview({ nodes, scale }: StaticMindMapPreviewProps) {
  const metaMap = computeNodeMeta(nodes);
  const box = computeBoundingBox(nodes, metaMap);
  const byId = new Map<string, FlatMindMapNode>();
  nodes.forEach((n) => byId.set(n.id, n));

  return (
    <div
      className="pointer-events-none relative"
      style={{
        width: (box.x1 - box.x0) * scale,
        height: (box.y1 - box.y0) * scale,
      }}
    >
      <div
        className="absolute left-0 top-0"
        style={{
          transform: `scale(${scale}) translate(${-box.x0}px, ${-box.y0}px)`,
          transformOrigin: '0 0',
        }}
      >
        <svg
          className="pointer-events-none absolute left-0 top-0 overflow-visible"
          width="1"
          height="1"
          aria-hidden="true"
        >
          {nodes
            .filter((n) => n.parentId && byId.has(n.parentId))
            .map((n) => {
              const parent = byId.get(n.parentId!)!;
              const parentMeta = metaMap[parent.id] ?? { depth: 0, groupIndex: -1 };
              const childMeta = metaMap[n.id] ?? { depth: 1, groupIndex: 0 };
              const [pw, ph] = getNodeDimensions(parentMeta.depth);
              const [, ch] = getNodeDimensions(childMeta.depth);
              const x1 = parent.position.x + pw;
              const y1 = parent.position.y + ph / 2;
              const x2 = n.position.x;
              const y2 = n.position.y + ch / 2;
              const dx = (x2 - x1) / 2;
              const style = BRANCH_STYLES[Math.max(childMeta.groupIndex, 0)] ?? BRANCH_STYLES[0]!;

              return (
                <path
                  key={n.id}
                  d={`M${x1} ${y1}C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`}
                  fill="none"
                  stroke={style.bd}
                  strokeWidth={childMeta.depth === 1 ? 4 : 2.5}
                  strokeDasharray={style.dashArray}
                  strokeLinecap="round"
                  opacity=".85"
                />
              );
            })}
        </svg>

        {nodes.map((node) => {
          const m = metaMap[node.id] ?? { depth: 0, groupIndex: -1 };
          const [w, h, fontSize] = getNodeDimensions(m.depth);
          const isRoot = m.depth === 0;
          const style = BRANCH_STYLES[Math.max(m.groupIndex, 0)] ?? BRANCH_STYLES[0]!;
          const cardStyle = isRoot
            ? {
                background: 'linear-gradient(135deg,#6B4FD8,#8B7CF6)',
                color: '#fff',
                border: '3px solid #fff',
              }
            : {
                background: style.bg,
                color: '#1E1B4B',
                border: `${m.depth === 1 ? style.width : 2}px ${style.borderStyle} ${style.bd}`,
              };

          return (
            <div
              key={node.id}
              className="absolute flex items-center gap-1.5 rounded-2xl px-3 shadow-[0_6px_16px_-6px_rgba(99,102,241,0.5)] select-none"
              style={{
                left: node.position.x,
                top: node.position.y,
                width: w,
                height: h,
                fontSize,
                fontWeight: isRoot ? 900 : m.depth === 1 ? 800 : 700,
                ...cardStyle,
              }}
            >
              {!isRoot && (
                <span aria-hidden="true" className="shrink-0 text-[11px]" style={{ color: style.bd }}>
                  {style.glyph}
                </span>
              )}
              <span className="truncate">{node.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
