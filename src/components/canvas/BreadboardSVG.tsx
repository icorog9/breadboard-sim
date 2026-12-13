import React, { useMemo } from 'react';
import type { BreadboardInstance, HoleRef, RailId } from '@/types/circuit';
import {
  BOT_TERMINAL_COLS,
  TOP_TERMINAL_COLS,
  holeKey,
} from '@/engine/breadboardGeometry';
import {
  STANDARD_PITCH,
  buildGroupedRailOffsets,
  getBoardMetrics,
  projectHoleToSVG,
} from '@/canvas/boardProjection';

interface BreadboardSVGProps {
  board: BreadboardInstance;
  highlightedHoleKeys: Set<string>;
  hoveredHoleKey: string | null;
  activeWireStartKey: string | null;
}

const renderSplitOrSolidLine = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  split: boolean,
  strokeWidth = 1.5,
) => {
  if (!split) {
    return (
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    );
  }
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const isHoriz = Math.abs(y2 - y1) < 1;
  return (
    <>
      <line
        x1={x1}
        y1={y1}
        x2={isHoriz ? mx - 9 : mx}
        y2={isHoriz ? my : my - 9}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <line
        x1={isHoriz ? mx + 9 : mx}
        y1={isHoriz ? my : my + 9}
        x2={x2}
        y2={y2}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </>
  );
};

export const BreadboardSVG: React.FC<BreadboardSVGProps> = React.memo(
  ({ board, highlightedHoleKeys, hoveredHoleKey, activeWireStartKey }) => {
    const metrics = getBoardMetrics(board);
    const ox = board.origin.x * STANDARD_PITCH;
    const oy = board.origin.y * STANDARD_PITCH;

    const holeStyle = (key: string) => {
      if (key === activeWireStartKey) {
        return { outer: '#3182F6', inner: '#1B64DA', glow: true };
      }
      if (key === hoveredHoleKey) {
        return { outer: '#3182F6', inner: '#3182F6', glow: true };
      }
      if (highlightedHoleKeys.has(key)) {
        return { outer: 'rgba(49,130,246,0.45)', inner: '#3182F6', glow: false };
      }
      return { outer: '#CBD2D9', inner: '#272E37', glow: false };
    };

    // 2390-3T5D Full-Array Lab Board
    if (board.type === '2390-3t5d') {
      const startX = 36;
      const railW = 38;
      const termW = 138;
      const stripTopY = 152;
      const rowPitch = 9.5;
      const stripH = 62 * rowPitch + 24;

      const railXs = [
        startX,
        startX + railW + termW,
        startX + (railW + termW) * 2,
        startX + (railW + termW) * 3,
      ];
      const termXs = [
        startX + railW,
        startX + railW * 2 + termW,
        startX + railW * 3 + termW * 2,
      ];

      const bindingPosts = [
        { post: 'Va' as const, x: 286, ring: '#E5484D', inner: '#B91C1C' },
        { post: 'Vb' as const, x: 378, ring: '#00B894', inner: '#047857' },
        { post: 'Vc' as const, x: 470, ring: '#3182F6', inner: '#1D4ED8' },
        { post: 'GND' as const, x: 562, ring: '#4E5968', inner: '#191F28' },
      ];

      const vertRailIds: [RailId, RailId][] = [
        ['v1-neg', 'v1-pos'],
        ['v2-neg', 'v2-pos'],
        ['v3-neg', 'v3-pos'],
        ['v4-neg', 'v4-pos'],
      ];

      return (
        <g transform={`translate(${ox}, ${oy})`}>
          {/* Baseplate */}
          <rect
            x={0}
            y={0}
            width={metrics.width}
            height={metrics.height}
            rx={14}
            fill="#1E232B"
            stroke="#11161F"
            strokeWidth={2}
          />

          {/* Nameplate */}
          <rect
            x={36}
            y={22}
            width={180}
            height={68}
            rx={6}
            fill="#151920"
            stroke="#6B7684"
            strokeWidth={1}
          />
          <text x={126} y={48} fontSize="13.5" fontWeight="700" fill="#E5E8EB" textAnchor="middle">
            BREADBOARD LAB
          </text>
          <line x1={48} y1={56} x2={204} y2={56} stroke="#4E5968" strokeWidth={0.9} />
          <text x={126} y={76} fontSize="11" fontWeight="600" fill="#A0AAB8" textAnchor="middle">
            3T5D · 2390-HOLE FULL
          </text>

          {/* 4 Binding Posts (Interactive terminals) */}
          {bindingPosts.map((bp) => {
            const ref: HoleRef = { boardId: board.id, section: 'binding-post', post: bp.post };
            const k = holeKey(ref);
            const st = holeStyle(k);
            return (
              <g key={bp.post} transform={`translate(${bp.x}, 54)`}>
                {(st.glow || highlightedHoleKeys.has(k)) && (
                  <circle r={22} fill="rgba(49,130,246,0.28)" stroke="#3182F6" strokeWidth={1.8} />
                )}
                <circle r={17} fill={bp.ring} stroke="#11161F" strokeWidth={1.5} />
                <circle r={11} fill={bp.inner} />
                <circle r={5.5} fill="#D1D6DB" />
                <circle r={2.5} fill="#1E232B" />
                {bp.post === 'GND' ? (
                  <g transform="translate(0, 30)" stroke="#D1D6DB" strokeWidth={1.4}>
                    <line x1={0} y1={-6} x2={0} y2={2} />
                    <line x1={-9} y1={2} x2={9} y2={2} />
                    <line x1={-6} y1={5.5} x2={6} y2={5.5} />
                    <line x1={-3} y1={9} x2={3} y2={9} />
                  </g>
                ) : (
                  <text
                    x={0}
                    y={36}
                    fontSize="13"
                    fontWeight="600"
                    fill="#E5E8EB"
                    textAnchor="middle"
                  >
                    {bp.post}
                  </text>
                )}
              </g>
            );
          })}

          {/* Top Horizontal Distribution Rail */}
          <rect
            x={startX - 8}
            y={108}
            width={566 + 16}
            height={36}
            rx={3}
            fill="#FAFBFD"
            stroke="#CBD2D9"
            strokeWidth={1}
          />
          {renderSplitOrSolidLine(
            startX + 4,
            114,
            startX + 562,
            114,
            '#E5484D',
            board.splitPowerRails,
            1.4,
          )}
          {renderSplitOrSolidLine(
            startX + 4,
            138,
            startX + 562,
            138,
            '#3182F6',
            board.splitPowerRails,
            1.4,
          )}
          {(['h-top-pos', 'h-top-neg'] as RailId[]).map((rail) =>
            Array.from({ length: 50 }, (_, idx) => {
              const ref: HoleRef = { boardId: board.id, section: 'rail', rail, index: idx };
              const k = holeKey(ref);
              const pt = projectHoleToSVG(ref, board);
              const st = holeStyle(k);
              return (
                <g key={k} transform={`translate(${pt.x - ox}, ${pt.y - oy})`}>
                  {highlightedHoleKeys.has(k) && (
                    <circle r={4.4} fill="rgba(49,130,246,0.22)" />
                  )}
                  <rect
                    x={-2.2}
                    y={-2.2}
                    width={4.4}
                    height={4.4}
                    rx={0.9}
                    fill={st.inner}
                    stroke={st.outer}
                    strokeWidth={0.5}
                  />
                </g>
              );
            }),
          )}

          {/* 4 Vertical Distribution Rails */}
          {railXs.map((rx, railIdx) => {
            const [negRail, posRail] = vertRailIds[railIdx];
            return (
              <g key={`vrail-${railIdx}`}>
                <rect
                  x={rx}
                  y={stripTopY}
                  width={railW}
                  height={stripH}
                  rx={2}
                  fill="#FAFBFD"
                  stroke="#D1D6DB"
                  strokeWidth={0.9}
                />
                {renderSplitOrSolidLine(
                  rx + 6,
                  stripTopY + 8,
                  rx + 6,
                  stripTopY + stripH - 8,
                  '#3182F6',
                  board.splitPowerRails,
                  1.3,
                )}
                {renderSplitOrSolidLine(
                  rx + railW - 6,
                  stripTopY + 8,
                  rx + railW - 6,
                  stripTopY + stripH - 8,
                  '#E5484D',
                  board.splitPowerRails,
                  1.3,
                )}
                {[negRail, posRail].map((rail) =>
                  Array.from({ length: 50 }, (_, idx) => {
                    const ref: HoleRef = { boardId: board.id, section: 'rail', rail, index: idx };
                    const k = holeKey(ref);
                    const pt = projectHoleToSVG(ref, board);
                    const st = holeStyle(k);
                    return (
                      <g key={k} transform={`translate(${pt.x - ox}, ${pt.y - oy})`}>
                        {highlightedHoleKeys.has(k) && (
                          <circle r={4.2} fill="rgba(49,130,246,0.22)" />
                        )}
                        <rect
                          x={-2.1}
                          y={-2.1}
                          width={4.2}
                          height={4.2}
                          rx={0.8}
                          fill={st.inner}
                          stroke={st.outer}
                          strokeWidth={0.5}
                        />
                      </g>
                    );
                  }),
                )}
              </g>
            );
          })}

          {/* 3 Terminal Strips */}
          {termXs.map((tx, stripIdx) => (
            <g key={`term-${stripIdx}`}>
              <rect
                x={tx}
                y={stripTopY}
                width={termW}
                height={stripH}
                rx={2}
                fill="#FAFBFD"
                stroke="#D1D6DB"
                strokeWidth={0.9}
              />
              {/* Center IC Isolation Trench */}
              <rect
                x={tx + termW / 2 - 5}
                y={stripTopY + 6}
                width={10}
                height={stripH - 12}
                rx={2}
                fill="#EEF1F5"
                stroke="#DCE1E7"
                strokeWidth={0.7}
              />
              {TOP_TERMINAL_COLS.map((c, ci) => (
                <text
                  key={`c-l-${ci}`}
                  x={tx + 16 + ci * 9.5}
                  y={stripTopY + 9}
                  fontSize="6.5"
                  fontWeight="600"
                  fill="#8B95A1"
                  textAnchor="middle"
                >
                  {c}
                </text>
              ))}
              {BOT_TERMINAL_COLS.map((c, ci) => (
                <text
                  key={`c-r-${ci}`}
                  x={tx + 16 + (ci + 7) * 9.5}
                  y={stripTopY + 9}
                  fontSize="6.5"
                  fontWeight="600"
                  fill="#8B95A1"
                  textAnchor="middle"
                >
                  {c}
                </text>
              ))}

              {Array.from({ length: 63 }, (_, rIdx) => {
                const rowNum = rIdx + 1;
                const y = stripTopY + 14 + rIdx * rowPitch;
                return (
                  <g key={`row-${stripIdx}-${rowNum}`}>
                    {(rowNum === 1 || rowNum % 10 === 0) && (
                      <text
                        x={tx + 6}
                        y={y + 2}
                        fontSize="5.8"
                        fontWeight="600"
                        fill="#8B95A1"
                        textAnchor="middle"
                      >
                        {rowNum}
                      </text>
                    )}
                    {[...TOP_TERMINAL_COLS, ...BOT_TERMINAL_COLS].map((col) => {
                      const ref: HoleRef = {
                        boardId: board.id,
                        section: 'terminal',
                        stripIndex: stripIdx,
                        row: rowNum,
                        col,
                      };
                      const k = holeKey(ref);
                      const pt = projectHoleToSVG(ref, board);
                      const st = holeStyle(k);
                      return (
                        <g key={k} transform={`translate(${pt.x - ox}, ${pt.y - oy})`}>
                          {highlightedHoleKeys.has(k) && (
                            <circle r={4.2} fill="rgba(49,130,246,0.22)" />
                          )}
                          <rect
                            x={-2.1}
                            y={-2.1}
                            width={4.2}
                            height={4.2}
                            rx={0.8}
                            fill={st.inner}
                            stroke={st.outer}
                            strokeWidth={0.45}
                          />
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </g>
          ))}
        </g>
      );
    }

    // Standard 830 or 400 Breadboard
    const rows = board.type === '830' ? 63 : 30;
    const railLen = board.type === '830' ? 50 : 25;
    const padX = 32;
    const boardW = metrics.width;
    const boardH = metrics.height;

    const railXList = useMemo(
      () => buildGroupedRailOffsets(padX + 12, boardW - padX * 2 - 24, board.type === '830' ? 10 : 5),
      [board.type, boardW],
    );

    const railDefs: { rail: RailId; y: number }[] = [
      { rail: 'top-pos', y: 22 },
      { rail: 'top-neg', y: 36 },
      { rail: 'bot-pos', y: 236 },
      { rail: 'bot-neg', y: 250 },
    ];

    return (
      <g transform={`translate(${ox}, ${oy})`}>
        {/* Outer ABS Board Body with realistic subtle bevel */}
        <rect
          x={0}
          y={0}
          width={boardW}
          height={boardH}
          rx={10}
          fill="#FAFBFD"
          stroke="#CBD2D9"
          strokeWidth={1.6}
        />
        <rect
          x={2}
          y={2}
          width={boardW - 4}
          height={boardH - 4}
          rx={8}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={1.2}
        />

        {/* Top & Bottom Power Rail Red(+) / Blue(-) Indicators */}
        {renderSplitOrSolidLine(
          padX + 6,
          13,
          boardW - padX - 6,
          13,
          '#E5484D',
          board.type === '830' && board.splitPowerRails,
          1.7,
        )}
        {renderSplitOrSolidLine(
          padX + 6,
          45,
          boardW - padX - 6,
          45,
          '#3182F6',
          board.type === '830' && board.splitPowerRails,
          1.7,
        )}
        {renderSplitOrSolidLine(
          padX + 6,
          227,
          boardW - padX - 6,
          227,
          '#E5484D',
          board.type === '830' && board.splitPowerRails,
          1.7,
        )}
        {renderSplitOrSolidLine(
          padX + 6,
          259,
          boardW - padX - 6,
          259,
          '#3182F6',
          board.type === '830' && board.splitPowerRails,
          1.7,
        )}

        {/* Polarity Symbols */}
        <text x={15} y={26} fontSize="11" fontWeight="700" fill="#E5484D" textAnchor="middle">
          +
        </text>
        <text x={15} y={40} fontSize="12" fontWeight="700" fill="#3182F6" textAnchor="middle">
          −
        </text>
        <text x={15} y={240} fontSize="11" fontWeight="700" fill="#E5484D" textAnchor="middle">
          +
        </text>
        <text x={15} y={254} fontSize="12" fontWeight="700" fill="#3182F6" textAnchor="middle">
          −
        </text>

        {/* Channel Grooves */}
        <line x1={10} y1={50} x2={boardW - 10} y2={50} stroke="#E5E8EB" strokeWidth={1.2} />
        <line x1={10} y1={222} x2={boardW - 10} y2={222} stroke="#E5E8EB" strokeWidth={1.2} />

        {/* Central DIP-8 IC Isolation Trench (between E=115 and F=157) */}
        <rect
          x={14}
          y={128}
          width={boardW - 28}
          height={16}
          rx={3}
          fill="#EDF0F5"
          stroke="#DCE1E7"
          strokeWidth={1}
        />

        {/* Column Labels A-E & F-J (left & right edges) */}
        {TOP_TERMINAL_COLS.map((col, ci) => {
          const y = 59 + ci * STANDARD_PITCH + 3;
          return (
            <React.Fragment key={col}>
              <text x={13} y={y} fontSize="8.5" fontWeight="600" fill="#8B95A1" textAnchor="middle">
                {col}
              </text>
              <text
                x={boardW - 13}
                y={y}
                fontSize="8.5"
                fontWeight="600"
                fill="#8B95A1"
                textAnchor="middle"
              >
                {col}
              </text>
            </React.Fragment>
          );
        })}
        {BOT_TERMINAL_COLS.map((col, ci) => {
          const y = 157 + ci * STANDARD_PITCH + 3;
          return (
            <React.Fragment key={col}>
              <text x={13} y={y} fontSize="8.5" fontWeight="600" fill="#8B95A1" textAnchor="middle">
                {col}
              </text>
              <text
                x={boardW - 13}
                y={y}
                fontSize="8.5"
                fontWeight="600"
                fill="#8B95A1"
                textAnchor="middle"
              >
                {col}
              </text>
            </React.Fragment>
          );
        })}

        {/* Power Rail Holes */}
        {railDefs.map(({ rail, y }) =>
          Array.from({ length: railLen }, (_, idx) => {
            const ref: HoleRef = { boardId: board.id, section: 'rail', rail, index: idx };
            const k = holeKey(ref);
            const x = railXList[idx];
            const st = holeStyle(k);
            return (
              <g key={k} transform={`translate(${x}, ${y})`}>
                {(highlightedHoleKeys.has(k) || st.glow) && (
                  <circle
                    r={5.8}
                    fill={st.glow ? 'rgba(49,130,246,0.3)' : 'rgba(49,130,246,0.2)'}
                  />
                )}
                <rect
                  x={-3.1}
                  y={-3.1}
                  width={6.2}
                  height={6.2}
                  rx={1.3}
                  fill="#DDE2E8"
                />
                <rect
                  x={-2.5}
                  y={-2.5}
                  width={5}
                  height={5}
                  rx={1}
                  fill={st.inner}
                  stroke={st.outer}
                  strokeWidth={0.5}
                />
              </g>
            );
          }),
        )}

        {/* Terminal Strip Holes & Row Numbers */}
        {Array.from({ length: rows }, (_, rIdx) => {
          const rowNum = rIdx + 1;
          const x = padX + rIdx * STANDARD_PITCH;
          return (
            <g key={`col-${rowNum}`}>
              {(rowNum === 1 || rowNum % 5 === 0) && (
                <>
                  <text
                    x={x}
                    y={53}
                    fontSize="7.2"
                    fontWeight="600"
                    fill="#8B95A1"
                    textAnchor="middle"
                  >
                    {rowNum}
                  </text>
                  <text
                    x={x}
                    y={220}
                    fontSize="7.2"
                    fontWeight="600"
                    fill="#8B95A1"
                    textAnchor="middle"
                  >
                    {rowNum}
                  </text>
                </>
              )}
              {[...TOP_TERMINAL_COLS, ...BOT_TERMINAL_COLS].map((col) => {
                const ref: HoleRef = {
                  boardId: board.id,
                  section: 'terminal',
                  stripIndex: 0,
                  row: rowNum,
                  col,
                };
                const k = holeKey(ref);
                const pt = projectHoleToSVG(ref, board);
                const st = holeStyle(k);
                return (
                  <g key={k} transform={`translate(${pt.x - ox}, ${pt.y - oy})`}>
                    {(highlightedHoleKeys.has(k) || st.glow) && (
                      <circle
                        r={5.8}
                        fill={st.glow ? 'rgba(49,130,246,0.32)' : 'rgba(49,130,246,0.18)'}
                      />
                    )}
                    <rect
                      x={-3.1}
                      y={-3.1}
                      width={6.2}
                      height={6.2}
                      rx={1.3}
                      fill="#DDE2E8"
                    />
                    <rect
                      x={-2.5}
                      y={-2.5}
                      width={5}
                      height={5}
                      rx={1}
                      fill={st.inner}
                      stroke={st.outer}
                      strokeWidth={0.5}
                    />
                  </g>
                );
              })}
            </g>
          );
        })}
      </g>
    );
  },
);

BreadboardSVG.displayName = 'BreadboardSVG';
