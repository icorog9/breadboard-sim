import React from 'react';
import { formatHoleLabel } from '@/engine/breadboardGeometry';
import type { BreadboardInstance, GridPoint, HoleRef } from '@/types/circuit';
import { BreadboardSVG } from '@/components/canvas/BreadboardSVG';

interface TouchLoupeProps {
  visible: boolean;
  screenPos: { x: number; y: number };
  svgFocus: GridPoint;
  board: BreadboardInstance;
  hoveredHole: HoleRef | null;
  highlightedHoleKeys: Set<string>;
  hoveredHoleKey: string | null;
  activeWireStartKey: string | null;
}

/**
 * Magnifier Loupe popover positioned above the user's touch/pointer so
 * fingers never obscure target breadboard holes on mobile & tablet screens.
 */
export const TouchLoupe: React.FC<TouchLoupeProps> = ({
  visible,
  screenPos,
  svgFocus,
  board,
  hoveredHole,
  highlightedHoleKeys,
  hoveredHoleKey,
  activeWireStartKey,
}) => {
  if (!visible) return null;

  const size = 116;
  const viewSpan = 74;
  const vx = svgFocus.x - viewSpan / 2;
  const vy = svgFocus.y - viewSpan / 2;

  const left = Math.max(12, screenPos.x - size / 2);
  const top = Math.max(54, screenPos.y - size - 36);

  return (
    <div
      className="pointer-events-none absolute z-40 flex flex-col items-center"
      style={{ left, top }}
    >
      <div
        className="overflow-hidden rounded-full border-2 border-[var(--color-primary)] bg-[var(--bg-main)] shadow-[var(--shadow-md)]"
        style={{ width: size, height: size }}
      >
        <svg viewBox={`${vx} ${vy} ${viewSpan} ${viewSpan}`} width={size} height={size}>
          <BreadboardSVG
            board={board}
            highlightedHoleKeys={highlightedHoleKeys}
            hoveredHoleKey={hoveredHoleKey}
            activeWireStartKey={activeWireStartKey}
          />
          {/* Precision center crosshair */}
          <line
            x1={svgFocus.x - 10}
            y1={svgFocus.y}
            x2={svgFocus.x + 10}
            y2={svgFocus.y}
            stroke="#3182F6"
            strokeWidth={0.8}
            strokeDasharray="2 1.5"
          />
          <line
            x1={svgFocus.x}
            y1={svgFocus.y - 10}
            x2={svgFocus.x}
            y2={svgFocus.y + 10}
            stroke="#3182F6"
            strokeWidth={0.8}
            strokeDasharray="2 1.5"
          />
        </svg>
      </div>
      <div className="mt-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--color-primary)] shadow-[var(--shadow-sm)]">
        {hoveredHole ? formatHoleLabel(hoveredHole) : '홀 탐색 중'}
      </div>
    </div>
  );
};
