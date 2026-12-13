import React from 'react';
import {
  STANDARD_PITCH,
  getBoardMetrics,
  gridPointToSVG,
  projectHoleToSVG,
} from '@/canvas/boardProjection';
import { WIRE_COLOR_HEX } from '@/store/useCircuitStore';
import type {
  BreadboardInstance,
  GridPoint,
  HoleRef,
  ProbeAttachment,
  WireColor,
  WireInstance,
  WireRoutingStyle,
} from '@/types/circuit';

interface WireLayerProps {
  boards: BreadboardInstance[];
  wires: WireInstance[];
  probes: ProbeAttachment[];
  selectedWireId: string | null;
  selectedProbeId: string | null;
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
  onSelectWire: (e: React.PointerEvent, wire: WireInstance) => void;
  onEndpointPointerDown?: (
    e: React.PointerEvent,
    wire: WireInstance,
    end: 'from' | 'to',
  ) => void;
  onDragWaypointStart: (e: React.PointerEvent, wire: WireInstance, waypointIdx: number) => void;
  onSelectProbe: (e: React.PointerEvent, probe: ProbeAttachment) => void;
}

function buildWirePath(
  start: GridPoint,
  end: GridPoint,
  waypoints: GridPoint[],
  style: WireRoutingStyle,
): string {
  const pts = [start, ...waypoints, end];

  if (style === 'straight') {
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  }

  if (style === 'bezier') {
    if (pts.length === 2) {
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const dist = Math.hypot(dx, dy);
      const lift = Math.min(48, Math.max(14, dist * 0.25));
      const c1x = start.x + dx * 0.25;
      const c1y = start.y + dy * 0.25 - lift;
      const c2x = start.x + dx * 0.75;
      const c2y = start.y + dy * 0.75 - lift;
      return `M ${start.x} ${start.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${end.x} ${end.y}`;
    }
    // Smooth quadratic chain through waypoints
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      d += ` Q ${pts[i].x} ${pts[i].y}, ${mx} ${my}`;
    }
    const last = pts[pts.length - 1];
    d += ` L ${last.x} ${last.y}`;
    return d;
  }

  // Manhattan orthogonal routing
  const ortho: GridPoint[] = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (Math.abs(a.x - b.x) > 1 && Math.abs(a.y - b.y) > 1) {
      const midX = (a.x + b.x) / 2;
      ortho.push({ x: midX, y: a.y });
      ortho.push({ x: midX, y: b.y });
    }
    ortho.push(b);
  }
  return ortho.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
}

export const WireLayer: React.FC<WireLayerProps> = ({
  boards,
  wires,
  probes,
  selectedWireId,
  selectedProbeId,
  draftWire,
  repluggingEndpoint,
  onSelectWire,
  onEndpointPointerDown,
  onDragWaypointStart,
  onSelectProbe,
}) => {
  const mainBoard = boards[0];
  const pitch = mainBoard ? getBoardMetrics(mainBoard).pitch : STANDARD_PITCH;

  const project = (hole: HoleRef): GridPoint | null => {
    const b = boards.find((item) => item.id === hole.boardId);
    if (!b) return null;
    return projectHoleToSVG(hole, b);
  };

  return (
    <g>
      {/* Placed Jumper Wires */}
      {wires.map((wire) => {
        const rawStart = project(wire.from);
        const rawEnd = project(wire.to);
        if (!rawStart || !rawEnd) return null;

        const isRepluggingThis = repluggingEndpoint?.wireId === wire.id;
        const start =
          isRepluggingThis && repluggingEndpoint.end === 'from'
            ? repluggingEndpoint.point
            : rawStart;
        const end =
          isRepluggingThis && repluggingEndpoint.end === 'to'
            ? repluggingEndpoint.point
            : rawEnd;

        const svgWaypoints = wire.waypoints.map((wp) => gridPointToSVG(wp, pitch));
        const d = buildWirePath(start, end, svgWaypoints, wire.routingStyle);
        const hex = WIRE_COLOR_HEX[wire.color];
        const isSelected = wire.id === selectedWireId;
        const isLightWire = wire.color === 'white' || wire.color === 'yellow';

        return (
          <g key={wire.id} data-wire-id={wire.id}>
            {/* Wide transparent click/touch hit path */}
            <path
              d={d}
              fill="none"
              stroke="transparent"
              strokeWidth={14}
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ cursor: 'pointer' }}
              onPointerDown={(e) => onSelectWire(e, wire)}
            />
            {/* Selection halo */}
            {(isSelected || isRepluggingThis) && (
              <path
                d={d}
                fill="none"
                stroke="#3182F6"
                strokeWidth={7.5}
                strokeOpacity={isRepluggingThis ? 0.45 : 0.32}
                strokeLinecap="round"
                strokeLinejoin="round"
                pointerEvents="none"
              />
            )}
            {/* Subtle drop shadow / outline */}
            <path
              d={d}
              fill="none"
              stroke={isLightWire ? '#94A3B8' : 'rgba(25,31,40,0.22)'}
              strokeWidth={4.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
            {/* Core insulated wire */}
            <path
              d={d}
              fill="none"
              stroke={hex}
              strokeWidth={2.8}
              strokeDasharray={isRepluggingThis ? '5 3' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />

            {/* Wire Endpoints (Press & Hold on any wire end, or direct drag when selected) */}
            {(
              [
                { end: 'from' as const, pt: start },
                { end: 'to' as const, pt: end },
              ] as const
            ).map(({ end: endKey, pt }) => {
              const isActiveEnd = isRepluggingThis && repluggingEndpoint.end === endKey;
              return (
                <g
                  key={endKey}
                  transform={`translate(${pt.x}, ${pt.y})`}
                  style={{ cursor: 'grab' }}
                  data-wire-endpoint={`${wire.id}:${endKey}`}
                  onPointerDown={
                    onEndpointPointerDown
                      ? (e) => onEndpointPointerDown(e, wire, endKey)
                      : undefined
                  }
                >
                  {/* Generous invisible hit circle for easy finger press-and-hold */}
                  <circle r={15} fill="transparent" />
                  {isActiveEnd && (
                    <circle r={9.5} fill="rgba(49,130,246,0.28)" stroke="#3182F6" strokeWidth={1.6} />
                  )}
                  {isSelected || isActiveEnd ? (
                    <>
                      <circle r={5.6} fill="#FFFFFF" stroke="#3182F6" strokeWidth={2} />
                      <circle r={2.5} fill={hex} />
                    </>
                  ) : (
                    <circle r={3.4} fill={hex} stroke="#191F28" strokeWidth={0.85} />
                  )}
                </g>
              );
            })}

            {/* Draggable Waypoint Handles when selected */}
            {isSelected &&
              svgWaypoints.map((wp, idx) => (
                <circle
                  key={`wp-${idx}`}
                  cx={wp.x}
                  cy={wp.y}
                  r={5.5}
                  fill="#FFFFFF"
                  stroke="#3182F6"
                  strokeWidth={2}
                  style={{ cursor: 'move' }}
                  onPointerDown={(e) => onDragWaypointStart(e, wire, idx)}
                />
              ))}
          </g>
        );
      })}

      {/* Active Draft Wire Rubber-band */}
      {draftWire &&
        (() => {
          const start = project(draftWire.from);
          if (!start) return null;
          const d = buildWirePath(start, draftWire.toPoint, [], draftWire.routingStyle);
          const hex = WIRE_COLOR_HEX[draftWire.color];
          return (
            <g pointerEvents="none" opacity={0.8}>
              <path
                d={d}
                fill="none"
                stroke={hex}
                strokeWidth={2.8}
                strokeDasharray="5 3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx={start.x} cy={start.y} r={4} fill="#3182F6" />
              <circle cx={draftWire.toPoint.x} cy={draftWire.toPoint.y} r={3.5} fill={hex} />
            </g>
          );
        })()}

      {/* Instrument Alligator Clips & Oscilloscope / DMM Probes */}
      {probes.map((probe) => {
        const pt = project(probe.hole);
        if (!pt) return null;
        const isSelected = probe.id === selectedProbeId;

        return (
          <g
            key={probe.id}
            transform={`translate(${pt.x}, ${pt.y})`}
            style={{ cursor: 'pointer' }}
            onPointerDown={(e) => onSelectProbe(e, probe)}
            data-probe-id={probe.id}
          >
            {/* Contact tip */}
            <circle
              cx={0}
              cy={0}
              r={isSelected ? 6.5 : 4.5}
              fill="none"
              stroke={isSelected ? '#3182F6' : probe.color}
              strokeWidth={1.6}
            />
            <circle cx={0} cy={0} r={2.4} fill="#D1D6DB" stroke="#191F28" strokeWidth={0.7} />

            {probe.style === 'scope-probe' ? (
              /* Oscilloscope 1X/10X Probe Body */
              <g transform="translate(3, -3)">
                <line x1={0} y1={0} x2={12} y2={-14} stroke="#8C96A2" strokeWidth={2} />
                <rect
                  x={10}
                  y={-28}
                  width={64}
                  height={16}
                  rx={5}
                  fill="#1E232B"
                  stroke={isSelected ? '#3182F6' : probe.color}
                  strokeWidth={1.6}
                />
                <rect x={13} y={-25} width={6} height={10} rx={2} fill={probe.color} />
                <text x={23} y={-17.5} fontSize="7.2" fontWeight="700" fill="#FFFFFF">
                  {probe.label} {probe.attenuation ?? '10X'}
                </text>
              </g>
            ) : (
              /* Alligator Clip or DMM Probe Tag */
              <g transform="translate(2, -2)">
                <polygon
                  points="0,0 10,-6 14,-2 4,3"
                  fill="#CBD5E1"
                  stroke="#475569"
                  strokeWidth={0.8}
                />
                <rect
                  x={10}
                  y={-18}
                  width={48}
                  height={15}
                  rx={4}
                  fill={probe.color}
                  stroke={isSelected ? '#3182F6' : '#191F28'}
                  strokeWidth={isSelected ? 1.8 : 0.9}
                />
                <text
                  x={34}
                  y={-8}
                  fontSize="7.2"
                  fontWeight="700"
                  fill={probe.color === '#EAB308' ? '#191F28' : '#FFFFFF'}
                  textAnchor="middle"
                >
                  {probe.label}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
};
