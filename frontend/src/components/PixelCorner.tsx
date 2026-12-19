import { useMemo } from 'react';

const PIXEL_COLORS = ['#6B6CF0', '#8F91F6', '#B9BAFB', '#E3E4FD', '#F7F7FF'] as const;

function createRng(seedInput: number) {
  let a = seedInput;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PixelCornerProps {
  dots?: boolean;
  flip?: boolean;
  seed?: number;
  cols?: number;
  rows?: number;
  className?: string;
}

export function PixelCorner({
  dots = false,
  flip = false,
  seed = 3,
  cols = 16,
  rows = 11,
  className = '',
}: PixelCornerProps) {
  const cell = 30;
  const cells = useMemo(() => {
    const r = createRng(seed);
    const out: [number, number, string][] = [];
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const dd = Math.hypot(x / cols, ((rows - 1 - y) / rows) * 1.35);
        if (r() < 1.12 - dd * 1.05) {
          const color = PIXEL_COLORS[Math.floor(Math.pow(r(), 1.6) * PIXEL_COLORS.length)] ?? '#6B6CF0';
          out.push([x, y, color]);
        }
      }
    }
    return out;
  }, [seed, cols, rows]);

  return (
    <svg
      viewBox={`0 0 ${cols * cell} ${rows * cell}`}
      className={`${className}${flip ? ' -scale-x-100' : ''}`}
      aria-hidden="true"
    >
      {cells.map(([x, y, color], i) =>
        dots ? (
          <circle
            key={i}
            cx={x * cell + cell / 2}
            cy={y * cell + cell / 2}
            r={cell * 0.42}
            fill={color}
          />
        ) : (
          <rect key={i} x={x * cell} y={y * cell} width={cell - 1} height={cell - 1} fill={color} />
        ),
      )}
    </svg>
  );
}
