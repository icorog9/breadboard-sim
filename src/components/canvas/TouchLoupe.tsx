import React from 'react';
import { formatHoleLabel } from '@/engine/breadboardGeometry';
import type { PostSimComponentTelemetry } from '@/simulation/ercChecker';
import type {
  BreadboardInstance,
  GridPoint,
  HoleRef,
  PlacedComponent,
  ProbeAttachment,
  RotationDeg,
  WireColor,
  WireInstance,
  WireRoutingStyle,
} from '@/types/circuit';
import { BreadboardSVG } from '@/components/canvas/BreadboardSVG';
import { ComponentLayer } from '@/components/canvas/ComponentLayer';
import { WireLayer } from '@/components/canvas/WireLayer';

interface TouchLoupeProps {
  visible: boolean;
  screenPos: { x: number; y: number };
  svgFocus: GridPoint;
  boards: BreadboardInstance[];
  components: PlacedComponent[];
  wires: WireInstance[];
  probes: ProbeAttachment[];
  selectedComponentId: string | null;
  selectedWireId: string | null;
  selectedProbeId: string | null;
  telemetryMap?: Record<string, PostSimComponentTelemetry>;
  ghostComponent?: {
    catalogId: string;
    svgAnchor: GridPoint;
    rotation: RotationDeg;
  } | null;
  draftWire?: {
    from: HoleRef;
    toPoint: GridPoint;
    color: WireColor;
    routingStyle: WireRoutingStyle;
  } | null;
  repluggingEndpoint?: {
    wireId: string;
    end: 'from' | 'to';
    point: GridPoint;
  } | null;
  movingProbe?: {
    probeId: string;
    point: GridPoint;
  } | null;
  hoveredHole: HoleRef | null;
  highlightedHoleKeys: Set<string>;
  hoveredHoleKey: string | null;
  activeWireStartKey: string | null;
  rotateVertical?: boolean;
}

const NOOP = () => {};

/**
 * Magnifier Loupe popover positioned above the user's touch/pointer.
 * Renders the complete breadboard scene (boards + placed components + wires + probes)
 * zoomed in and oriented identically to the main canvas.
 */
export const TouchLoupe: React.FC<TouchLoupeProps> = ({
  visible,
  screenPos,
  svgFocus,
  boards,
  components,
  wires,
  probes,
  selectedComponentId,
  selectedWireId,
  selectedProbeId,
  telemetryMap,
  ghostComponent,
  draftWire,
  repluggingEndpoint,
  movingProbe,
  hoveredHole,
  highlightedHoleKeys,
  hoveredHoleKey,
  activeWireStartKey,
  rotateVertical = false,
}) => {
  if (!visible || boards.length === 0) return null;

  const size = 128;
  const viewSpan = 88;
  const vx = svgFocus.x - viewSpan / 2;
  const vy = svgFocus.y - viewSpan / 2;

  const left = Math.max(12, screenPos.x - size / 2);
  const top = Math.max(54, screenPos.y - size - 36);

  return (
    <div
      className="pointer-events-none absolute z-40 flex flex-col items-center"
      style={{ left, top }}
      data-testid="touch-loupe"
    >
      <div
        className="overflow-hidden rounded-full border-2 border-[var(--color-primary)] bg-[var(--bg-canvas)] shadow-[var(--shadow-md)]"
        style={{ width: size, height: size }}
      >
        <svg viewBox={`${vx} ${vy} ${viewSpan} ${viewSpan}`} width={size} height={size}>
          <g
            transform={
              rotateVertical ? `rotate(90 ${svgFocus.x} ${svgFocus.y})` : undefined
            }
            pointerEvents="none"
          >
            {/* Layer 1: Breadboard(s) & live Net Highlight */}
            {boards.map((board) => (
              <BreadboardSVG
                key={board.id}
                board={board}
                highlightedHoleKeys={highlightedHoleKeys}
                hoveredHoleKey={hoveredHoleKey}
                activeWireStartKey={activeWireStartKey}
              />
            ))}

            {/* Layer 2: Placed Components & Ghost */}
            <ComponentLayer
              boards={boards}
              components={components}
              selectedComponentId={selectedComponentId}
              telemetryMap={telemetryMap}
              ghostComponent={ghostComponent}
              onPointerDownComponent={NOOP}
              onContextMenuComponent={NOOP}
            />

            {/* Layer 3: Jumper Wires, Draft Wire & Probes */}
            <WireLayer
              boards={boards}
              wires={wires}
              probes={probes}
              selectedWireId={selectedWireId}
              selectedProbeId={selectedProbeId}
              repluggingEndpoint={repluggingEndpoint}
              movingProbe={movingProbe}
              draftWire={draftWire}
              onSelectWire={NOOP}
              onDragWaypointStart={NOOP}
              onSelectProbe={NOOP}
            />
          </g>

          {/* Precision center crosshair */}
          <line
            x1={svgFocus.x - 10}
            y1={svgFocus.y}
            x2={svgFocus.x + 10}
            y2={svgFocus.y}
            stroke="#3182F6"
            strokeWidth={0.85}
            strokeDasharray="2 1.5"
          />
          <line
            x1={svgFocus.x}
            y1={svgFocus.y - 10}
            x2={svgFocus.x}
            y2={svgFocus.y + 10}
            stroke="#3182F6"
            strokeWidth={0.85}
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
