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

function renderComponentVisual(
  def: ComponentCatalogItem,
  params: Record<string, number | string | boolean>,
  designator: string,
  pitch: number,
  isSelected: boolean,
  telemetry?: PostSimComponentTelemetry,
) {
  const pkg = def.packageType;

  // 1. Axial Resistor & 2W Power Resistor
  if (pkg === 'axial-resistor' || pkg === 'power-resistor-2w') {
    const span = (pkg === 'power-resistor-2w' ? 5 : 4) * pitch;
    const ohms = Number(params.resistanceOhms ?? 1000);
    const bands = Number(params.bands ?? 4) === 5 ? 5 : 4;
    const tol = Number(params.tolerancePct ?? 5);
    const colors = getResistorColorBands(ohms, bands, tol);
    const bodyW = pkg === 'power-resistor-2w' ? span * 0.66 : span * 0.58;
    const bodyH = pkg === 'power-resistor-2w' ? pitch * 0.95 : pitch * 0.68;
    const bodyX = (span - bodyW) / 2;
    const bodyFill = pkg === 'power-resistor-2w' ? '#93B5CE' : '#E7CBA0';
    const bodyStroke = pkg === 'power-resistor-2w' ? '#476A87' : '#A67C52';

    return (
      <g>
        {/* Leads */}
        <line x1={0} y1={0} x2={span} y2={0} stroke="#8C96A2" strokeWidth={2.2} />
        <circle cx={0} cy={0} r={2.4} fill="#4E5968" />
        <circle cx={span} cy={0} r={2.4} fill="#4E5968" />
        {/* Body */}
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
        {/* Live 4/5 Color Bands */}
        {colors.map((c, idx) => {
          const bandX = bodyX + 4 + idx * ((bodyW - 10) / Math.max(1, colors.length - 1));
          return (
            <rect
              key={idx}
              x={bandX}
              y={-bodyH / 2 + 0.6}
              width={2.6}
              height={bodyH - 1.2}
              fill={c.hex}
            />
          );
        })}
        <text
          x={span / 2}
          y={-bodyH / 2 - 3}
          fontSize="8"
          fontWeight="600"
          fill="#191F28"
          textAnchor="middle"
        >
          {designator} · {formatResistance(ohms)}
        </text>
      </g>
    );
  }

  // 2. TO-92 BJT / JFET / MOSFET (2N3904, 2N3906, 2N5458, 2N7000)
  if (pkg === 'to-92') {
    const w = pitch * 2;
    return (
      <g>
        {def.pins.map((p) => (
          <g key={p.id}>
            <line
              x1={p.offset.x * pitch}
              y1={0}
              x2={p.offset.x * pitch}
              y2={-pitch * 0.75}
              stroke="#8C96A2"
              strokeWidth={1.8}
            />
            <circle cx={p.offset.x * pitch} cy={0} r={2.3} fill="#4E5968" />
            <text
              x={p.offset.x * pitch}
              y={8.5}
              fontSize="6.5"
              fontWeight="700"
              fill="#4E5968"
              textAnchor="middle"
            >
              {p.id}
            </text>
          </g>
        ))}
        {/* TO-92 Flat-front D-package */}
        <path
          d={`M ${-3} ${-pitch * 0.5} L ${w + 3} ${-pitch * 0.5} L ${w + 3} ${-pitch * 1.1} A ${(w + 6) / 2} ${pitch * 0.65} 0 0 0 ${-3} ${-pitch * 1.1} Z`}
          fill="#262C34"
          stroke={isSelected ? '#3182F6' : '#11161F'}
          strokeWidth={isSelected ? 1.8 : 1.1}
        />
        <text
          x={w / 2}
          y={-pitch * 0.85}
          fontSize="6.8"
          fontWeight="700"
          fill="#F5F6F8"
          textAnchor="middle"
        >
          {def.shortName}
        </text>
        <text
          x={w / 2}
          y={-pitch * 1.8}
          fontSize="7.5"
          fontWeight="600"
          fill="#191F28"
          textAnchor="middle"
        >
          {designator}
        </text>
      </g>
    );
  }

  // 3. TO-5 Metal Can (2N3053 Power BJT with orientation tab)
  if (pkg === 'to-5-can') {
    const cx = pitch;
    const cy = -pitch * 1.05;
    const r = pitch * 1.05;
    return (
      <g>
        {def.pins.map((p) => (
          <g key={p.id}>
            <line
              x1={p.offset.x * pitch}
              y1={0}
              x2={p.offset.x * pitch}
              y2={cy}
              stroke="#8C96A2"
              strokeWidth={1.9}
            />
            <circle cx={p.offset.x * pitch} cy={0} r={2.3} fill="#4E5968" />
            <text
              x={p.offset.x * pitch}
              y={8.5}
              fontSize="6.5"
              fontWeight="700"
              fill="#4E5968"
              textAnchor="middle"
            >
              {p.id}
            </text>
          </g>
        ))}
        {/* Bottom-left emitter orientation tab */}
        <rect
          x={cx - r - 3}
          y={cy + r * 0.25}
          width={6}
          height={4}
          rx={1}
          transform={`rotate(-35 ${cx - r} ${cy + r * 0.3})`}
          fill="#AEB7C2"
          stroke="#6B7684"
          strokeWidth={0.8}
        />
        {/* Metallic Silver Can */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="#D5DBE3"
          stroke={isSelected ? '#3182F6' : '#6B7684'}
          strokeWidth={isSelected ? 2 : 1.3}
        />
        <circle cx={cx} cy={cy} r={r * 0.78} fill="#E7ECF2" stroke="#AEB7C2" strokeWidth={0.8} />
        <text x={cx} y={cy + 2.5} fontSize="6.8" fontWeight="700" fill="#191F28" textAnchor="middle">
          2N3053
        </text>
        <text
          x={cx}
          y={cy - r - 3}
          fontSize="7.5"
          fontWeight="600"
          fill="#191F28"
          textAnchor="middle"
        >
          {designator}
        </text>
      </g>
    );
  }

  // 4. 8-Pin DIP IC (LM741C / LM358 / NE555 — straddles central trench y=0..3)
  if (pkg === 'dip-8') {
    const bodyX = -pitch * 0.35;
    const bodyY = pitch * 0.22;
    const bodyW = pitch * 3.7;
    const bodyH = pitch * 2.56;
    return (
      <g>
        {/* 8 Metallic DIP Pins */}
        {def.pins.map((p) => (
          <g key={p.id}>
            <rect
              x={p.offset.x * pitch - 2.1}
              y={p.offset.y === 0 ? -2.2 : pitch * 2.75}
              width={4.2}
              height={pitch * 0.45}
              rx={0.6}
              fill="#B0B8C4"
              stroke="#6B7684"
              strokeWidth={0.6}
            />
            <circle cx={p.offset.x * pitch} cy={p.offset.y * pitch} r={2} fill="#4E5968" />
          </g>
        ))}
        {/* Black Epoxy DIP Body */}
        <rect
          x={bodyX}
          y={bodyY}
          width={bodyW}
          height={bodyH}
          rx={3}
          fill="#1E232B"
          stroke={isSelected ? '#3182F6' : '#11161F'}
          strokeWidth={isSelected ? 2 : 1.2}
        />
        {/* Pin 1 Left Notch & Dot */}
        <path
          d={`M ${bodyX} ${bodyY + bodyH / 2 - 4} A 4 4 0 0 1 ${bodyX} ${bodyY + bodyH / 2 + 4}`}
          fill="#3E4754"
        />
        <circle cx={bodyX + 6} cy={bodyY + bodyH - 6} r={2} fill="#8B95A1" />
        <text
          x={bodyX + bodyW / 2}
          y={bodyY + bodyH / 2 + 1}
          fontSize="8"
          fontWeight="700"
          fill="#F5F6F8"
          textAnchor="middle"
        >
          {def.shortName}
        </text>
        <text
          x={bodyX + bodyW / 2}
          y={bodyY + bodyH / 2 + 10}
          fontSize="6.5"
          fontWeight="500"
          fill="#A0AAB8"
          textAnchor="middle"
        >
          {designator}
        </text>
      </g>
    );
  }

  // 5. Ceramic / Film Capacitor
  if (pkg === 'ceramic-cap') {
    const span = pitch * 2;
    const uF = Number(params.capacitanceUf ?? 0.1);
    return (
      <g>
        <line x1={0} y1={0} x2={0} y2={-pitch * 0.6} stroke="#8C96A2" strokeWidth={1.8} />
        <line x1={span} y1={0} x2={span} y2={-pitch * 0.6} stroke="#8C96A2" strokeWidth={1.8} />
        <circle cx={0} cy={0} r={2.2} fill="#4E5968" />
        <circle cx={span} cy={0} r={2.2} fill="#4E5968" />
        <ellipse
          cx={span / 2}
          cy={-pitch * 0.95}
          rx={pitch * 0.85}
          ry={pitch * 0.55}
          fill="#EA8C2E"
          stroke={isSelected ? '#3182F6' : '#B45309'}
          strokeWidth={isSelected ? 1.8 : 1.1}
        />
        <text
          x={span / 2}
          y={-pitch * 1.65}
          fontSize="7.5"
          fontWeight="600"
          fill="#191F28"
          textAnchor="middle"
        >
          {designator} · {formatCapacitance(uF)}
        </text>
      </g>
    );
  }

  // 6. Electrolytic Polarized Capacitor (+/-)
  if (pkg === 'electrolytic-cap') {
    const span = pitch * 2;
    const uF = Number(params.capacitanceUf ?? 10);
    const r = pitch * 0.9;
    return (
      <g>
        <line x1={0} y1={0} x2={span * 0.25} y2={-pitch * 0.5} stroke="#8C96A2" strokeWidth={1.8} />
        <line x1={span} y1={0} x2={span * 0.75} y2={-pitch * 0.5} stroke="#8C96A2" strokeWidth={1.8} />
        <circle cx={0} cy={0} r={2.2} fill="#4E5968" />
        <circle cx={span} cy={0} r={2.2} fill="#4E5968" />
        {/* Polarity indicators */}
        <text x={0} y={9} fontSize="8" fontWeight="700" fill="#E5484D" textAnchor="middle">
          +
        </text>
        <text x={span} y={9} fontSize="8" fontWeight="700" fill="#3182F6" textAnchor="middle">
          −
        </text>
        {/* Cylindrical body */}
        <circle
          cx={span / 2}
          cy={-pitch * 1.0}
          r={r}
          fill="#1D4ED8"
          stroke={isSelected ? '#3182F6' : '#1E3A8A'}
          strokeWidth={isSelected ? 2 : 1.2}
        />
        {/* Silver Cathode Stripe on right (-) side */}
        <path
          d={`M ${span / 2 + r * 0.35} ${-pitch - r * 0.92} A ${r} ${r} 0 0 1 ${span / 2 + r * 0.35} ${-pitch + r * 0.92} Z`}
          fill="#CBD5E1"
        />
        <text
          x={span / 2 - 2}
          y={-pitch + 2.5}
          fontSize="6.5"
          fontWeight="700"
          fill="#FFFFFF"
          textAnchor="middle"
        >
          {formatCapacitance(uF)}
        </text>
        <text
          x={span / 2}
          y={-pitch - r - 3}
          fontSize="7.5"
          fontWeight="600"
          fill="#191F28"
          textAnchor="middle"
        >
          {designator}
        </text>
      </g>
    );
  }

  // 7. LED (5mm Dome with live ngspice current-proportional glow & burnout visual)
  if (pkg === 'led-5mm') {
    const colorKey = String(params.color ?? 'red');
    const c = LED_COLOR_MAP[colorKey] ?? LED_COLOR_MAP.red;
    const cx = pitch * 0.5;
    const cy = -pitch * 0.95;
    const brightness = telemetry?.ledBrightness ?? 0;
    const burnedOut = Boolean(telemetry?.ledBurnedOut);
    return (
      <g>
        <line x1={0} y1={0} x2={0} y2={cy + 4} stroke="#8C96A2" strokeWidth={1.7} />
        <line x1={pitch} y1={0} x2={pitch} y2={cy + 4} stroke="#8C96A2" strokeWidth={1.7} />
        <circle cx={0} cy={0} r={2.2} fill="#4E5968" />
        <circle cx={pitch} cy={0} r={2.2} fill="#4E5968" />
        <text x={0} y={8.5} fontSize="7" fontWeight="700" fill="#E5484D" textAnchor="middle">
          +
        </text>
        <text x={pitch} y={8.5} fontSize="7" fontWeight="700" fill="#3182F6" textAnchor="middle">
          −
        </text>
        {/* Real current-proportional LED light halo */}
        {!burnedOut && brightness > 0.04 && (
          <circle
            cx={cx}
            cy={cy}
            r={pitch * (0.95 + brightness * 0.65)}
            fill={c.body}
            fillOpacity={0.18 + brightness * 0.42}
          />
        )}
        <circle
          cx={cx}
          cy={cy}
          r={pitch * 0.65}
          fill={burnedOut ? '#333B46' : c.body}
          fillOpacity={burnedOut ? 0.95 : 0.65 + brightness * 0.35}
          stroke={burnedOut ? '#E5484D' : isSelected ? '#3182F6' : c.rim}
          strokeWidth={burnedOut || isSelected ? 2 : 1.2}
        />
        {!burnedOut && (
          <circle cx={cx - 2} cy={cy - 2} r={2.2} fill="#FFFFFF" fillOpacity={0.55 + brightness * 0.4} />
        )}
        <text
          x={cx}
          y={cy - pitch * 0.85}
          fontSize="7.5"
          fontWeight="600"
          fill="#191F28"
          textAnchor="middle"
        >
          {designator}
        </text>
      </g>
    );
  }

  // 8. Speaker (8Ω / 16Ω)
  if (pkg === 'speaker') {
    const span = pitch * 2;
    const imp = Number(params.impedanceOhms ?? 8);
    return (
      <g>
        <line x1={0} y1={0} x2={0} y2={-pitch * 0.6} stroke="#E5484D" strokeWidth={1.8} />
        <line x1={span} y1={0} x2={span} y2={-pitch * 0.6} stroke="#1F242B" strokeWidth={1.8} />
        <circle cx={0} cy={0} r={2.2} fill="#4E5968" />
        <circle cx={span} cy={0} r={2.2} fill="#4E5968" />
        <circle
          cx={span / 2}
          cy={-pitch * 1.2}
          r={pitch * 1.15}
          fill="#2D3540"
          stroke={isSelected ? '#3182F6' : '#11161F'}
          strokeWidth={isSelected ? 2 : 1.4}
        />
        <circle cx={span / 2} cy={-pitch * 1.2} r={pitch * 0.72} fill="#4A5568" />
        <circle cx={span / 2} cy={-pitch * 1.2} r={pitch * 0.32} fill="#191F28" />
        <text
          x={span / 2}
          y={-pitch * 2.55}
          fontSize="7.5"
          fontWeight="600"
          fill="#191F28"
          textAnchor="middle"
        >
          {designator} ({imp}Ω)
        </text>
      </g>
    );
  }

  // 9. Axial Diode (1N4148 / 1N4007)
  if (pkg === 'diode-axial') {
    const span = pitch * 4;
    const bodyW = span * 0.5;
    const bodyH = pitch * 0.55;
    const bodyX = (span - bodyW) / 2;
    return (
      <g>
        <line x1={0} y1={0} x2={span} y2={0} stroke="#8C96A2" strokeWidth={2} />
        <circle cx={0} cy={0} r={2.2} fill="#4E5968" />
        <circle cx={span} cy={0} r={2.2} fill="#4E5968" />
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
        {/* Cathode Silver Band */}
        <rect x={bodyX + bodyW - 5} y={-bodyH / 2 + 0.5} width={3} height={bodyH - 1} fill="#D1D6DB" />
        <text x={span / 2} y={-bodyH / 2 - 3} fontSize="7.5" fontWeight="600" fill="#191F28" textAnchor="middle">
          {designator} · {def.shortName}
        </text>
      </g>
    );
  }

  // 10. Ground Symbol
  if (pkg === 'gnd-symbol') {
    return (
      <g>
        <circle cx={0} cy={0} r={3} fill={isSelected ? '#3182F6' : '#191F28'} />
        <g stroke={isSelected ? '#3182F6' : '#191F28'} strokeWidth={1.8} strokeLinecap="round">
          <line x1={0} y1={0} x2={0} y2={10} />
          <line x1={-8} y1={10} x2={8} y2={10} />
          <line x1={-5.5} y1={13.5} x2={5.5} y2={13.5} />
          <line x1={-2.5} y1={17} x2={2.5} y2={17} />
        </g>
      </g>
    );
  }

  // Generic crisp fallback for Potentiometer, Inductor, Battery, Tactile Switch, LDR
  const maxX = Math.max(...def.pins.map((p) => p.offset.x), 2) * pitch;
  return (
    <g>
      {def.pins.map((p) => (
        <g key={p.id}>
          <line x1={p.offset.x * pitch} y1={0} x2={p.offset.x * pitch} y2={-pitch * 0.5} stroke="#8C96A2" strokeWidth={1.8} />
          <circle cx={p.offset.x * pitch} cy={0} r={2.2} fill="#4E5968" />
        </g>
      ))}
      <rect
        x={-2}
        y={-pitch * 1.35}
        width={maxX + 4}
        height={pitch * 0.95}
        rx={4}
        fill="#FFFFFF"
        stroke={isSelected ? '#3182F6' : '#6B7684'}
        strokeWidth={isSelected ? 1.8 : 1.2}
      />
      <text
        x={maxX / 2}
        y={-pitch * 0.78}
        fontSize="7"
        fontWeight="700"
        fill="#191F28"
        textAnchor="middle"
      >
        {def.shortName}
      </text>
      <text
        x={maxX / 2}
        y={-pitch * 1.55}
        fontSize="7.2"
        fontWeight="600"
        fill="#4E5968"
        textAnchor="middle"
      >
        {designator}
      </text>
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

  const resolveAnchorSVG = (comp: PlacedComponent, def: ComponentCatalogItem): GridPoint => {
    // Prefer exact projected hole of first bound pin so component always aligns visually with board holes
    for (const pin of def.pins) {
      const boundHole = comp.pinBindings[pin.id];
      if (boundHole) {
        const board = boards.find((b) => b.id === boundHole.boardId);
        if (board) {
          const pinSvg = projectHoleToSVG(boundHole, board);
          const rotOff = rotateOffset(pin.offset, comp.rotation);
          return {
            x: pinSvg.x - rotOff.x * pitch,
            y: pinSvg.y - rotOff.y * pitch,
          };
        }
      }
    }
    return gridPointToSVG(comp.position, pitch);
  };

  const ghostDef = ghostComponent
    ? COMPONENT_CATALOG.find((c) => c.id === ghostComponent.catalogId) ?? null
    : null;

  return (
    <g>
      {components.map((comp) => {
        const def = COMPONENT_CATALOG.find((c) => c.id === comp.catalogId);
        if (!def) return null;
        const anchor = resolveAnchorSVG(comp, def);
        const isSelected = comp.id === selectedComponentId;
        const tel = telemetryMap?.[comp.id];
        const maxPinX = Math.max(2, ...def.pins.map((p) => p.offset.x)) * pitch;

        return (
          <g
            key={comp.id}
            transform={`translate(${anchor.x}, ${anchor.y}) rotate(${comp.rotation})`}
            onPointerDown={(e) => onPointerDownComponent(e, comp)}
            onContextMenu={(e) => onContextMenuComponent(e, comp)}
            style={{ cursor: 'grab' }}
            data-component-id={comp.id}
          >
            {/* Invisible expanded touch hit target */}
            <rect
              x={-8}
              y={-pitch * 1.9}
              width={Math.max(3, ...def.pins.map((p) => p.offset.x)) * pitch + 16}
              height={pitch * 3.8}
              fill="transparent"
            />
            {renderComponentVisual(def, comp.params, comp.designator, pitch, isSelected, tel)}

            {/* Live Thermal Overheat Warning Badge (P > Rated W) */}
            {tel?.overheated && (
              <g transform={`translate(${maxPinX / 2}, ${-pitch * 1.55})`} pointerEvents="none">
                <circle r={9.5} fill="#F5A623" fillOpacity={0.28} />
                <rect
                  x={-20}
                  y={-8}
                  width={40}
                  height={14}
                  rx={7}
                  fill="#E5484D"
                  stroke="#FFFFFF"
                  strokeWidth={1}
                />
                <text x={0} y={1.5} fontSize="7" fontWeight="700" fill="#FFFFFF" textAnchor="middle">
                  발열 {(tel.powerW ?? 0).toFixed(2)}W
                </text>
              </g>
            )}

            {/* Live Reverse Polarity Alert Badge (Electrolytic Cap) */}
            {tel?.reversePolarity && (
              <g transform={`translate(${maxPinX / 2}, ${-pitch * 2.15})`} pointerEvents="none">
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
                <text x={0} y={2} fontSize="7" fontWeight="700" fill="#FFFFFF" textAnchor="middle">
                  역극성!
                </text>
              </g>
            )}

            {/* Live LED Overcurrent Burnout Badge */}
            {tel?.ledBurnedOut && (
              <g transform={`translate(${pitch * 0.5}, ${-pitch * 2.15})`} pointerEvents="none">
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
                <text x={0} y={2} fontSize="7" fontWeight="700" fill="#FFFFFF" textAnchor="middle">
                  과전류!
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Live Placement Ghost Preview */}
      {ghostComponent && ghostDef && (
        <g
          transform={`translate(${ghostComponent.svgAnchor.x}, ${ghostComponent.svgAnchor.y}) rotate(${ghostComponent.rotation})`}
          opacity={0.62}
          pointerEvents="none"
        >
          {renderComponentVisual(ghostDef, ghostDef.defaultParams, ghostDef.shortName, pitch, true)}
        </g>
      )}
    </g>
  );
};
