import React from 'react';
import { COMPONENT_CATALOG } from '@/catalog/componentCatalog';
import {
  formatCapacitance,
  formatResistance,
  getResistorColorBands,
} from '@/catalog/resistorCodes';
import {
  STANDARD_PITCH,
  getBoardMetrics,
  gridPointToSVG,
  projectHoleToSVG,
} from '@/canvas/boardProjection';
import { rotateOffset } from '@/engine/breadboardGeometry';
import type { PostSimComponentTelemetry } from '@/simulation/ercChecker';
import type {
  BreadboardInstance,
  ComponentCatalogItem,
  GridPoint,
  PlacedComponent,
  RotationDeg,
} from '@/types/circuit';

interface ComponentLayerProps {
  boards: BreadboardInstance[];
  components: PlacedComponent[];
  selectedComponentId: string | null;
  telemetryMap?: Record<string, PostSimComponentTelemetry>;
  ghostComponent?: {
    catalogId: string;
    svgAnchor: GridPoint;
    rotation: RotationDeg;
  } | null;
  onPointerDownComponent: (e: React.PointerEvent, component: PlacedComponent) => void;
  onContextMenuComponent: (e: React.MouseEvent, component: PlacedComponent) => void;
}

const LED_COLOR_MAP: Record<string, { body: string; rim: string }> = {
  red: { body: '#EF4444', rim: '#991B1B' },
  green: { body: '#22C55E', rim: '#166534' },
  yellow: { body: '#FACC15', rim: '#A16207' },
  blue: { body: '#3B82F6', rim: '#1E40AF' },
  white: { body: '#F8FAFC', rim: '#94A3B8' },
};

/**
 * Renders a 2-pin component directly between its two exact projected SVG pin coordinates (p1 -> p2).
 * Works cleanly on 400, 830, AND vertical 2390-3T5D boards at any span or orientation!
 */
function renderTwoPinVisual(
  def: ComponentCatalogItem,
  params: Record<string, number | string | boolean>,
  designator: string,
  p1: GridPoint,
  p2: GridPoint,
  pitch: number,
  isSelected: boolean,
  telemetry?: PostSimComponentTelemetry,
) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const span = Math.max(pitch, Math.hypot(dx, dy));
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const midX = (p1.x + p2.x) / 2;
  const midY = (p1.y + p2.y) / 2;
  // Keep text readable upright (never upside-down)
  const labelAngle = angleDeg > 90 || angleDeg < -90 ? angleDeg + 180 : angleDeg;
  const pkg = def.packageType;

  return (
    <g>
      {/* Rotated Body & Leads spanning exact p1 -> p2 */}
      <g transform={`translate(${p1.x}, ${p1.y}) rotate(${angleDeg})`}>
        {/* Invisible expanded touch hit target */}
        <rect x={-6} y={-pitch * 1.1} width={span + 12} height={pitch * 2.2} fill="transparent" />

        {/* Metallic Leads */}
        <line x1={0} y1={0} x2={span} y2={0} stroke="#8C96A2" strokeWidth={2.0} />
        <circle cx={0} cy={0} r={2.2} fill="#4E5968" />
        <circle cx={span} cy={0} r={2.2} fill="#4E5968" />

        {/* 1. Axial Resistor & 2W Power Resistor */}
        {(pkg === 'axial-resistor' || pkg === 'power-resistor-2w') &&
          (() => {
            const ohms = Number(params.resistanceOhms ?? 1000);
            const bands = Number(params.bands ?? 4) === 5 ? 5 : 4;
            const tol = Number(params.tolerancePct ?? 5);
            const colors = getResistorColorBands(ohms, bands, tol);
            const bodyW = Math.min(span * 0.72, pitch * (pkg === 'power-resistor-2w' ? 3.2 : 2.5));
            const bodyH = pitch * (pkg === 'power-resistor-2w' ? 0.92 : 0.68);
            const bodyX = (span - bodyW) / 2;
            const bodyFill = pkg === 'power-resistor-2w' ? '#93B5CE' : '#E7CBA0';
            const bodyStroke = pkg === 'power-resistor-2w' ? '#476A87' : '#A67C52';
            return (
              <>
                <rect
                  x={bodyX}
                  y={-bodyH / 2}
                  width={bodyW}
                  height={bodyH}
                  rx={bodyH * 0.35}
                  fill={bodyFill}
                  stroke={isSelected ? '#3182F6' : bodyStroke}
                  strokeWidth={isSelected ? 1.8 : 1.1}
                />
                {colors.map((c, idx) => {
                  const bandX = bodyX + 3 + idx * ((bodyW - 8) / Math.max(1, colors.length - 1));
                  return (
                    <rect
                      key={idx}
                      x={bandX}
                      y={-bodyH / 2 + 0.5}
                      width={2.2}
                      height={bodyH - 1}
                      fill={c.hex}
                    />
                  );
                })}
              </>
            );
          })()}

        {/* 2. Ceramic Capacitor */}
        {pkg === 'ceramic-cap' && (
          <ellipse
            cx={span / 2}
            cy={0}
            rx={Math.min(span * 0.36, pitch * 0.85)}
            ry={pitch * 0.55}
            fill="#EA8C2E"
            stroke={isSelected ? '#3182F6' : '#B45309'}
            strokeWidth={isSelected ? 1.8 : 1.1}
          />
        )}

        {/* 3. Electrolytic Polarized Capacitor (+/-) */}
        {pkg === 'electrolytic-cap' &&
          (() => {
            const r = Math.min(span * 0.36, pitch * 0.85);
            return (
              <>
                <circle
                  cx={span / 2}
                  cy={0}
                  r={r}
                  fill="#1D4ED8"
                  stroke={isSelected ? '#3182F6' : '#1E3A8A'}
                  strokeWidth={isSelected ? 2 : 1.2}
                />
                {/* Silver cathode stripe toward pin 2 (-) */}
                <path
                  d={`M ${span / 2 + r * 0.35} ${-r * 0.92} A ${r} ${r} 0 0 1 ${span / 2 + r * 0.35} ${r * 0.92} Z`}
                  fill="#CBD5E1"
                />
                <text x={5} y={-4} fontSize="7.5" fontWeight="700" fill="#E5484D" textAnchor="middle">
                  +
                </text>
                <text
                  x={span - 5}
                  y={-4}
                  fontSize="7.5"
                  fontWeight="700"
                  fill="#3182F6"
                  textAnchor="middle"
                >
                  −
                </text>
              </>
            );
          })()}

        {/* 4. LED 5mm Dome with live current glow & burnout */}
        {pkg === 'led-5mm' &&
          (() => {
            const colorKey = String(params.color ?? 'red');
            const c = LED_COLOR_MAP[colorKey] ?? LED_COLOR_MAP.red;
            const brightness = telemetry?.ledBrightness ?? 0;
            const burnedOut = Boolean(telemetry?.ledBurnedOut);
            const r = Math.min(span * 0.4, pitch * 0.68);
            return (
              <>
                {!burnedOut && brightness > 0.04 && (
                  <circle
                    cx={span / 2}
                    cy={0}
                    r={r * (1.45 + brightness * 0.9)}
                    fill={c.body}
                    fillOpacity={0.18 + brightness * 0.42}
                  />
                )}
                <circle
                  cx={span / 2}
                  cy={0}
                  r={r}
                  fill={burnedOut ? '#333B46' : c.body}
                  fillOpacity={burnedOut ? 0.95 : 0.65 + brightness * 0.35}
                  stroke={burnedOut ? '#E5484D' : isSelected ? '#3182F6' : c.rim}
                  strokeWidth={burnedOut || isSelected ? 2 : 1.2}
                />
                {!burnedOut && (
                  <circle
                    cx={span / 2 - r * 0.25}
                    cy={-r * 0.25}
                    r={r * 0.26}
                    fill="#FFFFFF"
                    fillOpacity={0.55 + brightness * 0.4}
                  />
                )}
              </>
            );
          })()}

        {/* 5. Speaker */}
        {pkg === 'speaker' &&
          (() => {
            const r = Math.min(span * 0.42, pitch * 1.05);
            return (
              <>
                <circle
                  cx={span / 2}
                  cy={0}
                  r={r}
                  fill="#2D3540"
                  stroke={isSelected ? '#3182F6' : '#11161F'}
                  strokeWidth={isSelected ? 2 : 1.3}
                />
                <circle cx={span / 2} cy={0} r={r * 0.62} fill="#4A5568" />
                <circle cx={span / 2} cy={0} r={r * 0.28} fill="#191F28" />
              </>
            );
          })()}

        {/* 6. Axial Diode */}
        {pkg === 'diode-axial' &&
          (() => {
            const bodyW = Math.min(span * 0.55, pitch * 2.2);
            const bodyH = pitch * 0.54;
            const bodyX = (span - bodyW) / 2;
            return (
              <>
                <rect
                  x={bodyX}
                  y={-bodyH / 2}
                  width={bodyW}
                  height={bodyH}
                  rx={2}
                  fill="#1E232B"
                  stroke={isSelected ? '#3182F6' : '#11161F'}
                  strokeWidth={isSelected ? 1.8 : 1}
                />
                <rect
                  x={bodyX + bodyW - 4.5}
                  y={-bodyH / 2 + 0.5}
                  width={2.8}
                  height={bodyH - 1}
                  fill="#D1D6DB"
                />
              </>
            );
          })()}

        {/* 7. Other 2-pin parts (Inductor, Battery, Tactile Switch, LDR) */}
        {pkg !== 'axial-resistor' &&
          pkg !== 'power-resistor-2w' &&
          pkg !== 'ceramic-cap' &&
          pkg !== 'electrolytic-cap' &&
          pkg !== 'led-5mm' &&
          pkg !== 'speaker' &&
          pkg !== 'diode-axial' && (
            <rect
              x={span * 0.22}
              y={-pitch * 0.45}
              width={span * 0.56}
              height={pitch * 0.9}
              rx={3.5}
              fill="#FFFFFF"
              stroke={isSelected ? '#3182F6' : '#6B7684'}
              strokeWidth={isSelected ? 1.8 : 1.1}
            />
          )}
      </g>

      {/* Upright Readable Label */}
      <g
        transform={`translate(${midX}, ${midY}) rotate(${labelAngle}) translate(0, ${-pitch * 0.72})`}
        pointerEvents="none"
      >
        <text fontSize="6.8" fontWeight="600" fill="#191F28" textAnchor="middle">
          {pkg === 'axial-resistor' || pkg === 'power-resistor-2w'
            ? `${designator} · ${formatResistance(Number(params.resistanceOhms ?? 1000))}`
            : pkg === 'ceramic-cap' || pkg === 'electrolytic-cap'
              ? `${designator} · ${formatCapacitance(Number(params.capacitanceUf ?? 0.1))}`
              : pkg === 'speaker'
                ? `${designator} (${Number(params.impedanceOhms ?? 8)}Ω)`
                : designator}
        </text>
      </g>
    </g>
  );
}

/**
 * Renders 3-pin semiconductors (TO-92: 2N3904/2N3906/2N5458/2N7000, TO-5: 2N3053)
 * and Potentiometers directly from their 3 actual projected pin hole positions.
 */
function renderThreePinVisual(
  def: ComponentCatalogItem,
  designator: string,
  pinPts: { id: string; pt: GridPoint }[],
  pitch: number,
  isSelected: boolean,
) {
  const p0 = pinPts[0].pt;
  const p2 = pinPts[2].pt;
  const dx = p2.x - p0.x;
  const dy = p2.y - p0.y;
  const span = Math.max(pitch * 1.4, Math.hypot(dx, dy));
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const rad = (angleDeg * Math.PI) / 180;
  // Normal vector pointing "above" the pin line
  const nx = Math.sin(rad);
  const ny = -Math.cos(rad);
  const midX = (p0.x + p2.x) / 2;
  const midY = (p0.y + p2.y) / 2;
  const bodyCenterX = midX + nx * pitch * 0.95;
  const bodyCenterY = midY + ny * pitch * 0.95;
  const labelAngle = angleDeg > 90 || angleDeg < -90 ? angleDeg + 180 : angleDeg;

  const isTo5 = def.packageType === 'to-5-can';
  const isPot = def.packageType === 'potentiometer';

  return (
    <g>
      {/* Expanded hit target */}
      <circle cx={bodyCenterX} cy={bodyCenterY} r={pitch * 1.5} fill="transparent" />

      {/* Metallic leads from each true projected hole to body */}
      {pinPts.map(({ id, pt }) => (
        <g key={id}>
          <line
            x1={pt.x}
            y1={pt.y}
            x2={bodyCenterX}
            y2={bodyCenterY}
            stroke="#8C96A2"
            strokeWidth={1.7}
          />
          <circle cx={pt.x} cy={pt.y} r={2.2} fill="#4E5968" />
        </g>
      ))}

      {isTo5 ? (
        /* TO-5 Metallic Silver Can (2N3053) */
        <g transform={`translate(${bodyCenterX}, ${bodyCenterY}) rotate(${labelAngle})`}>
          <rect
            x={-pitch * 1.15}
            y={pitch * 0.1}
            width={5}
            height={3.5}
            rx={0.8}
            fill="#AEB7C2"
            stroke="#6B7684"
            strokeWidth={0.7}
          />
          <circle
            r={pitch * 0.95}
            fill="#D5DBE3"
            stroke={isSelected ? '#3182F6' : '#6B7684'}
            strokeWidth={isSelected ? 2 : 1.2}
          />
          <circle r={pitch * 0.74} fill="#E7ECF2" stroke="#AEB7C2" strokeWidth={0.7} />
          <text y={2.2} fontSize="5.8" fontWeight="700" fill="#191F28" textAnchor="middle">
            2N3053
          </text>
        </g>
      ) : isPot ? (
        <g transform={`translate(${bodyCenterX}, ${bodyCenterY})`}>
          <circle
            r={pitch * 0.9}
            fill="#FFFFFF"
            stroke={isSelected ? '#3182F6' : '#4E5968'}
            strokeWidth={isSelected ? 2 : 1.2}
          />
          <line x1={0} y1={0} x2={0} y2={-pitch * 0.65} stroke="#3182F6" strokeWidth={2} />
        </g>
      ) : (
        /* TO-92 D-shaped body (2N3904, 2N3906, 2N5458, 2N7000) */
        <g transform={`translate(${midX}, ${midY}) rotate(${angleDeg})`}>
          <path
            d={`M ${-span / 2 - 2} ${-pitch * 0.42} L ${span / 2 + 2} ${-pitch * 0.42} L ${span / 2 + 2} ${-pitch * 0.95} A ${(span + 4) / 2} ${pitch * 0.58} 0 0 0 ${-span / 2 - 2} ${-pitch * 0.95} Z`}
            fill="#262C34"
            stroke={isSelected ? '#3182F6' : '#11161F'}
            strokeWidth={isSelected ? 1.8 : 1.1}
          />
          <g transform={`translate(0, ${-pitch * 0.8}) rotate(${labelAngle - angleDeg})`}>
            <text y={2} fontSize="5.8" fontWeight="700" fill="#F5F6F8" textAnchor="middle">
              {def.shortName}
            </text>
          </g>
        </g>
      )}

      {/* Designator label */}
      <text
        x={bodyCenterX + nx * pitch * 0.95}
        y={bodyCenterY + ny * pitch * 0.95 + 2}
        fontSize="6.8"
        fontWeight="600"
        fill="#191F28"
        textAnchor="middle"
        pointerEvents="none"
      >
        {designator}
      </text>
    </g>
  );
}

/**
 * Renders 8-pin DIP ICs (LM741C, LM358, NE555) directly from their 8 projected pin holes!
 * Automatically aligns horizontally on 400/830 boards AND vertically across the E|F trench on 2390-3T5D!
 */
function renderDip8Visual(
  def: ComponentCatalogItem,
  designator: string,
  pinMap: Record<string, GridPoint>,
  pitch: number,
  isSelected: boolean,
) {
  const p1 = pinMap['1'];
  const p4 = pinMap['4'];
  const p5 = pinMap['5'];
  const p8 = pinMap['8'];
  if (!p1 || !p4 || !p5 || !p8) return null;

  // Axis along IC length: p8 -> p5 (or p1 -> p4)
  const lenDx = p5.x - p8.x;
  const lenDy = p5.y - p8.y;
  const lenSpan = Math.max(pitch * 2.5, Math.hypot(lenDx, lenDy));
  const angleDeg = (Math.atan2(lenDy, lenDx) * 180) / Math.PI;

  // Axis across trench: p8 -> p1
  const crossSpan = Math.max(pitch * 2, Math.hypot(p1.x - p8.x, p1.y - p8.y));
  const cx = (p1.x + p4.x + p5.x + p8.x) / 4;
  const cy = (p1.y + p4.y + p5.y + p8.y) / 4;

  const bodyW = lenSpan + pitch * 0.7;
  const bodyH = crossSpan - pitch * 0.45;
  const labelAngle = angleDeg > 90 || angleDeg < -90 ? angleDeg + 180 : angleDeg;

  return (
    <g>
      {/* Metallic legs at all 8 exact projected holes */}
      {Object.entries(pinMap).map(([pinId, pt]) => (
        <g key={pinId}>
          <line x1={pt.x} y1={pt.y} x2={cx} y2={cy} stroke="#B0B8C4" strokeWidth={2.4} />
          <circle cx={pt.x} cy={pt.y} r={2.1} fill="#4E5968" />
        </g>
      ))}

      {/* Black Epoxy DIP-8 Body centered exactly over the trench */}
      <g transform={`translate(${cx}, ${cy}) rotate(${angleDeg})`}>
        <rect
          x={-bodyW / 2}
          y={-bodyH / 2}
          width={bodyW}
          height={bodyH}
          rx={3}
          fill="#1E232B"
          stroke={isSelected ? '#3182F6' : '#11161F'}
          strokeWidth={isSelected ? 2 : 1.2}
        />
        {/* Pin-1 Side Notch */}
        <path
          d={`M ${-bodyW / 2} -4 A 4 4 0 0 1 ${-bodyW / 2} 4`}
          fill="#3E4754"
        />
        <g transform={`rotate(${labelAngle - angleDeg})`}>
          <text y={-1} fontSize="7.2" fontWeight="700" fill="#F5F6F8" textAnchor="middle">
            {def.shortName}
          </text>
          <text y={8} fontSize="6" fontWeight="500" fill="#A0AAB8" textAnchor="middle">
            {designator}
          </text>
        </g>
      </g>
    </g>
  );
}

/** Ground symbol anchored directly at its single projected pin */
function renderGndVisual(pt: GridPoint, isSelected: boolean) {
  return (
    <g transform={`translate(${pt.x}, ${pt.y})`}>
      <circle r={11} fill="transparent" />
      <circle cx={0} cy={0} r={2.8} fill={isSelected ? '#3182F6' : '#191F28'} />
      <g stroke={isSelected ? '#3182F6' : '#191F28'} strokeWidth={1.7} strokeLinecap="round">
        <line x1={0} y1={0} x2={0} y2={9} />
        <line x1={-7} y1={9} x2={7} y2={9} />
        <line x1={-4.8} y1={12.2} x2={4.8} y2={12.2} />
        <line x1={-2.2} y1={15.2} x2={2.2} y2={15.2} />
      </g>
    </g>
  );
}

export const ComponentLayer: React.FC<ComponentLayerProps> = ({
  boards,
  components,
  selectedComponentId,
  telemetryMap,
  ghostComponent,
  onPointerDownComponent,
  onContextMenuComponent,
}) => {
  const mainBoard = boards[0];
  const pitch = mainBoard ? getBoardMetrics(mainBoard).pitch : STANDARD_PITCH;

  /** Resolves EVERY pin of a component to its exact projected SVG coordinate */
  const resolveAllPinCoords = (
    comp: PlacedComponent,
    def: ComponentCatalogItem,
  ): Record<string, GridPoint> => {
    const out: Record<string, GridPoint> = {};
    let fallbackAnchor: GridPoint | null = null;

    // First pass: project all bound pins directly to their exact board holes
    for (const pin of def.pins) {
      const boundHole = comp.pinBindings[pin.id];
      if (boundHole) {
        const board = boards.find((b) => b.id === boundHole.boardId);
        if (board) {
          const pt = projectHoleToSVG(boundHole, board);
          out[pin.id] = pt;
          if (!fallbackAnchor) {
            const rOff = rotateOffset(pin.offset, comp.rotation);
            fallbackAnchor = { x: pt.x - rOff.x * pitch, y: pt.y - rOff.y * pitch };
          }
        }
      }
    }

    // Second pass: place any unbound pins relative to fallback anchor
    const anchor = fallbackAnchor ?? gridPointToSVG(comp.position, pitch);
    for (const pin of def.pins) {
      if (!out[pin.id]) {
        const rOff = rotateOffset(pin.offset, comp.rotation);
        out[pin.id] = { x: anchor.x + rOff.x * pitch, y: anchor.y + rOff.y * pitch };
      }
    }
    return out;
  };

  const renderByPinCoords = (
    def: ComponentCatalogItem,
    params: Record<string, number | string | boolean>,
    designator: string,
    pinCoords: Record<string, GridPoint>,
    isSelected: boolean,
    telemetry?: PostSimComponentTelemetry,
  ) => {
    if (def.packageType === 'gnd-symbol') {
      const pt = pinCoords[def.pins[0]?.id ?? 'gnd'];
      return pt ? renderGndVisual(pt, isSelected) : null;
    }

    if (def.packageType === 'dip-8') {
      return renderDip8Visual(def, designator, pinCoords, pitch, isSelected);
    }

    if (def.pins.length === 2) {
      const p1 = pinCoords[def.pins[0].id];
      const p2 = pinCoords[def.pins[1].id];
      if (p1 && p2) {
        return renderTwoPinVisual(def, params, designator, p1, p2, pitch, isSelected, telemetry);
      }
    }

    if (def.pins.length === 3) {
      const pts = def.pins.map((p) => ({ id: p.id, pt: pinCoords[p.id] })).filter((x) => Boolean(x.pt));
      if (pts.length === 3) {
        return renderThreePinVisual(def, designator, pts, pitch, isSelected);
      }
    }

    return null;
  };

  const ghostDef = ghostComponent
    ? COMPONENT_CATALOG.find((c) => c.id === ghostComponent.catalogId) ?? null
    : null;

  const ghostPinCoords: Record<string, GridPoint> | null = (() => {
    if (!ghostComponent || !ghostDef) return null;
    const out: Record<string, GridPoint> = {};
    for (const pin of ghostDef.pins) {
      const rOff = rotateOffset(pin.offset, ghostComponent.rotation);
      out[pin.id] = {
        x: ghostComponent.svgAnchor.x + rOff.x * pitch,
        y: ghostComponent.svgAnchor.y + rOff.y * pitch,
      };
    }
    return out;
  })();

  return (
    <g>
      {components.map((comp) => {
        const def = COMPONENT_CATALOG.find((c) => c.id === comp.catalogId);
        if (!def) return null;
        const pinCoords = resolveAllPinCoords(comp, def);
        const allPts = Object.values(pinCoords);
        if (allPts.length === 0) return null;

        const avgX = allPts.reduce((s, p) => s + p.x, 0) / allPts.length;
        const avgY = allPts.reduce((s, p) => s + p.y, 0) / allPts.length;
        const isSelected = comp.id === selectedComponentId;
        const tel = telemetryMap?.[comp.id];

        return (
          <g
            key={comp.id}
            onPointerDown={(e) => onPointerDownComponent(e, comp)}
            onContextMenu={(e) => onContextMenuComponent(e, comp)}
            style={{ cursor: 'grab' }}
            data-component-id={comp.id}
          >
            {renderByPinCoords(def, comp.params, comp.designator, pinCoords, isSelected, tel)}

            {/* Live Thermal Overheat Warning Badge (P > Rated W) */}
            {tel?.overheated && (
              <g transform={`translate(${avgX}, ${avgY - pitch * 1.45})`} pointerEvents="none">
                <circle r={9.5} fill="#F5A623" fillOpacity={0.28} />
                <rect
                  x={-22}
                  y={-8}
                  width={44}
                  height={14}
                  rx={7}
                  fill="#E5484D"
                  stroke="#FFFFFF"
                  strokeWidth={1}
                />
                <text x={0} y={1.5} fontSize="6.8" fontWeight="700" fill="#FFFFFF" textAnchor="middle">
                  발열 {(tel.powerW ?? 0).toFixed(2)}W
                </text>
              </g>
            )}

            {/* Live Reverse Polarity Alert Badge */}
            {tel?.reversePolarity && (
              <g transform={`translate(${avgX}, ${avgY - pitch * 1.65})`} pointerEvents="none">
                <rect
                  x={-18}
                  y={-7}
                  width={36}
                  height={13}
                  rx={6.5}
                  fill="#E5484D"
                  stroke="#FFFFFF"
                  strokeWidth={1}
                />
                <text x={0} y={2} fontSize="6.8" fontWeight="700" fill="#FFFFFF" textAnchor="middle">
                  역극성!
                </text>
              </g>
            )}

            {/* Live LED Overcurrent Burnout Badge */}
            {tel?.ledBurnedOut && (
              <g transform={`translate(${avgX}, ${avgY - pitch * 1.65})`} pointerEvents="none">
                <rect
                  x={-18}
                  y={-7}
                  width={36}
                  height={13}
                  rx={6.5}
                  fill="#E5484D"
                  stroke="#FFFFFF"
                  strokeWidth={1}
                />
                <text x={0} y={2} fontSize="6.8" fontWeight="700" fill="#FFFFFF" textAnchor="middle">
                  과전류!
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Live Placement Ghost Preview */}
      {ghostComponent && ghostDef && ghostPinCoords && (
        <g opacity={0.62} pointerEvents="none">
          {renderByPinCoords(
            ghostDef,
            ghostDef.defaultParams,
            ghostDef.shortName,
            ghostPinCoords,
            true,
          )}
        </g>
      )}
    </g>
  );
};
