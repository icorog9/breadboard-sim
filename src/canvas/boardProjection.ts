/**
 * 2D SVG Coordinate Projection Layer.
 *
 * Strictly separated from useCircuitStore: converts logical breadboard
 * HoleRefs & 2.54mm GridPoints to 2D SVG scene coordinates and performs
 * nearest-hole hit-testing / pin-snapping.
 */
import type {
  BindingPostId,
  BreadboardInstance,
  GridPoint,
  HoleRef,
  PinDefinition,
  RailId,
  RotationDeg,
  TerminalColumn,
} from '@/types/circuit';
import {
  ALL_TERMINAL_COLS,
  BINDING_POST_IDS,
  TOP_TERMINAL_COLS,
  enumerateBoardHoles,
  holeKey,
  rotateOffset,
} from '@/engine/breadboardGeometry';

/** Standard 2.54mm pitch in SVG units for 830/400 boards */
export const STANDARD_PITCH = 14;
/** Trench span in pitch units between row E and row F (2 pitch gap -> E to F = 3 pitch units) */
export const STANDARD_TRENCH_Y_E = 115;
export const STANDARD_TRENCH_Y_F = 157; // 115 + 3 * 14 = 157 (matches DIP-8 offset y=0..3!)

export interface BoardLayoutMetrics {
  width: number;
  height: number;
  pitch: number;
}

export function getBoardMetrics(board: BreadboardInstance): BoardLayoutMetrics {
  if (board.type === '2390-3t5d') {
    return { width: 640, height: 780, pitch: 9.5 };
  }
  const rows = board.type === '830' ? 63 : 30;
  const padX = 32;
  const width = padX * 2 + (rows - 1) * STANDARD_PITCH;
  const height = 272;
  return { width, height, pitch: STANDARD_PITCH };
}

/** Compute the exact 50 (or 25) hole coordinates along a 5-hole grouped power rail */
export function buildGroupedRailOffsets(start: number, span: number, groups: number): number[] {
  const pts: number[] = [];
  const gPitch = span / groups;
  const holeStep = (gPitch * 0.72) / 4;
  for (let g = 0; g < groups; g++) {
    const gStart = start + g * gPitch + gPitch * 0.14;
    for (let k = 0; k < 5; k++) {
      pts.push(gStart + k * holeStep);
    }
  }
  return pts;
}

const BINDING_POST_X_3T5D: Record<BindingPostId, number> = {
  Va: 286,
  Vb: 378,
  Vc: 470,
  GND: 562,
};

/** Maps a logical HoleRef to exact 2D SVG coordinates on the board */
export function projectHoleToSVG(hole: HoleRef, board: BreadboardInstance): GridPoint {
  const originX = board.origin.x * STANDARD_PITCH;
  const originY = board.origin.y * STANDARD_PITCH;

  if (board.type === '2390-3t5d') {
    const startX = 36;
    const railW = 38;
    const termW = 138;
    const stripTopY = 152;
    const rowPitch = 9.5;
    const stripH = 62 * rowPitch + 24; // 613px

    if (hole.section === 'binding-post') {
      return { x: originX + BINDING_POST_X_3T5D[hole.post], y: originY + 54 };
    }

    if (hole.section === 'rail') {
      if (hole.rail === 'h-top-pos' || hole.rail === 'h-top-neg') {
        const xs = buildGroupedRailOffsets(startX + 12, 566 - 24, 10);
        const x = xs[hole.index] ?? startX + 12;
        const y = hole.rail === 'h-top-pos' ? 120 : 131;
        return { x: originX + x, y: originY + y };
      }
      const railXs = [
        startX,
        startX + railW + termW,
        startX + (railW + termW) * 2,
        startX + (railW + termW) * 3,
      ];
      const railIdxMap: Partial<Record<RailId, number>> = {
        'top-pos': 0,
        'top-neg': 0,
        'bot-pos': 1,
        'bot-neg': 1,
        'v1-pos': 0,
        'v1-neg': 0,
        'v2-pos': 1,
        'v2-neg': 1,
        'v3-pos': 2,
        'v3-neg': 2,
        'v4-pos': 3,
        'v4-neg': 3,
      };
      const rIdx = railIdxMap[hole.rail] ?? 0;
      const isPos = hole.rail.endsWith('-pos');
      const ys = buildGroupedRailOffsets(stripTopY + 12, stripH - 24, 10);
      const y = ys[hole.index] ?? stripTopY + 12;
      const x = railXs[rIdx] + (isPos ? 24.5 : 13.5);
      return { x: originX + x, y: originY + y };
    }

    // Terminal strip (0..2)
    const termXs = [
      startX + railW,
      startX + railW * 2 + termW,
      startX + railW * 3 + termW * 2,
    ];
    const strip = hole.stripIndex ?? 0;
    const tx = termXs[strip] ?? termXs[0];
    const colPitch = 9.5;
    const isTopHalf = TOP_TERMINAL_COLS.includes(hole.col);
    const colIdx = isTopHalf
      ? TOP_TERMINAL_COLS.indexOf(hole.col)
      : (['F', 'G', 'H', 'I', 'J'] as TerminalColumn[]).indexOf(hole.col);
    // Left half A-E, center gap 28.5 (3 * 9.5) so DIP-8 straddles E & F seamlessly!
    const x = isTopHalf ? tx + 16 + colIdx * colPitch : tx + 16 + (colIdx + 7) * colPitch;
    const y = stripTopY + 14 + (hole.row - 1) * rowPitch;
    return { x: originX + x, y: originY + y };
  }

  // Standard 830 or 400 breadboard
  const rows = board.type === '830' ? 63 : 30;
  const groups = board.type === '830' ? 10 : 5;
  const padX = 32;
  const boardW = padX * 2 + (rows - 1) * STANDARD_PITCH;

  if (hole.section === 'rail') {
    const xs = buildGroupedRailOffsets(padX + 12, boardW - padX * 2 - 24, groups);
    const x = xs[hole.index] ?? padX + 12;
    const yMap: Partial<Record<RailId, number>> = {
      'top-pos': 22,
      'top-neg': 36,
      'bot-pos': 236,
      'bot-neg': 250,
    };
    return { x: originX + x, y: originY + (yMap[hole.rail] ?? 22) };
  }

  if (hole.section === 'terminal') {
    const x = padX + (hole.row - 1) * STANDARD_PITCH;
    const topIdx = TOP_TERMINAL_COLS.indexOf(hole.col);
    if (topIdx >= 0) {
      // A=59, B=73, C=87, D=101, E=115
      const y = STANDARD_TRENCH_Y_E - (4 - topIdx) * STANDARD_PITCH;
      return { x: originX + x, y: originY + y };
    }
    const botIdx = (['F', 'G', 'H', 'I', 'J'] as TerminalColumn[]).indexOf(hole.col);
    // F=157, G=171, H=185, I=199, J=213
    const y = STANDARD_TRENCH_Y_F + Math.max(0, botIdx) * STANDARD_PITCH;
    return { x: originX + x, y: originY + y };
  }

  return { x: originX, y: originY };
}

/** Converts a logical 2.54mm GridPoint to SVG coordinates (relative to first board pitch) */
export function gridPointToSVG(pt: GridPoint, pitch = STANDARD_PITCH): GridPoint {
  return { x: pt.x * pitch, y: pt.y * pitch };
}

export function svgPointToGrid(pt: GridPoint, pitch = STANDARD_PITCH): GridPoint {
  return { x: pt.x / pitch, y: pt.y / pitch };
}

export interface HoleHit {
  hole: HoleRef;
  point: GridPoint;
  distance: number;
  board: BreadboardInstance;
}

/** Cache of projected hole positions per board signature for fast 60fps hit-testing */
const boardHitCache = new Map<string, { hole: HoleRef; point: GridPoint }[]>();

export function getProjectedBoardHoles(
  board: BreadboardInstance,
): { hole: HoleRef; point: GridPoint }[] {
  const sig = `${board.id}:${board.type}:${board.origin.x}:${board.origin.y}:${board.rotation}`;
  const cached = boardHitCache.get(sig);
  if (cached) return cached;

  const holes = enumerateBoardHoles(board);
  const projected = holes.map((hole) => ({
    hole,
    point: projectHoleToSVG(hole, board),
  }));
  boardHitCache.set(sig, projected);
  return projected;
}

/** Finds the closest breadboard hole within `maxRadius` SVG units */
export function findNearestHole(
  svgPt: GridPoint,
  boards: BreadboardInstance[],
  maxRadius = 14,
): HoleHit | null {
  let best: HoleHit | null = null;
  let bestDistSq = maxRadius * maxRadius;

  for (const board of boards) {
    const projected = getProjectedBoardHoles(board);
    for (const item of projected) {
      const dx = item.point.x - svgPt.x;
      const dy = item.point.y - svgPt.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        best = {
          hole: item.hole,
          point: item.point,
          distance: Math.sqrt(distSq),
          board,
        };
      }
    }
  }
  return best;
}

/**
 * Given a desired anchor SVG point, component pins, and rotation,
 * snaps each pin cleanly to the closest valid breadboard hole.
 * For DIP-8 packages on 830/400/2390 boards, ensures pins straddle the center trench cleanly.
 */
export function snapComponentPinsToBoard(
  anchorSvg: GridPoint,
  pins: PinDefinition[],
  rotation: RotationDeg,
  boards: BreadboardInstance[],
): {
  position: GridPoint;
  pinBindings: Record<string, HoleRef | null>;
  snappedPinCoords: Record<string, GridPoint>;
} {
  const board = boards[0];
  const pitch = board ? getBoardMetrics(board).pitch : STANDARD_PITCH;

  // First snap pin[0] (or anchor) to nearest hole if close enough
  let effectiveAnchorSvg = { ...anchorSvg };
  if (pins.length > 0 && board) {
    const firstPin = pins[0];
    const r0 = rotateOffset(firstPin.offset, rotation);
    const desiredFirstSvg = {
      x: anchorSvg.x + r0.x * pitch,
      y: anchorSvg.y + r0.y * pitch,
    };
    const hit0 = findNearestHole(desiredFirstSvg, boards, pitch * 1.4);
    if (hit0) {
      effectiveAnchorSvg = {
        x: hit0.point.x - r0.x * pitch,
        y: hit0.point.y - r0.y * pitch,
      };
    }
  }

  const pinBindings: Record<string, HoleRef | null> = {};
  const snappedPinCoords: Record<string, GridPoint> = {};
  const usedKeys = new Set<string>();

  for (const pin of pins) {
    const r = rotateOffset(pin.offset, rotation);
    const targetSvg = {
      x: effectiveAnchorSvg.x + r.x * pitch,
      y: effectiveAnchorSvg.y + r.y * pitch,
    };
    const hit = findNearestHole(targetSvg, boards, pitch * 0.85);
    if (hit && !usedKeys.has(holeKey(hit.hole))) {
      usedKeys.add(holeKey(hit.hole));
      pinBindings[pin.id] = hit.hole;
      snappedPinCoords[pin.id] = hit.point;
    } else {
      pinBindings[pin.id] = null;
      snappedPinCoords[pin.id] = targetSvg;
    }
  }

  return {
    position: svgPointToGrid(effectiveAnchorSvg, pitch),
    pinBindings,
    snappedPinCoords,
  };
}

/** Default placement SVG point for a newly added component (DIP-8 straddles the center trench) */
export function getDefaultPlacementPoint(
  board: BreadboardInstance,
  isDip8: boolean,
  existingCount: number,
): GridPoint {
  const offsetIndex = existingCount % 8;
  if (board.type === '2390-3t5d') {
    const row = 8 + offsetIndex * 5;
    if (isDip8) {
      // Straddle center trench of Strip 0: E & F columns, rotation 90 puts 4 pins on E and 4 on F
      const holeE: HoleRef = { boardId: board.id, section: 'terminal', stripIndex: 0, row, col: 'E' };
      return projectHoleToSVG(holeE, board);
    }
    const holeC: HoleRef = { boardId: board.id, section: 'terminal', stripIndex: 0, row, col: 'C' };
    return projectHoleToSVG(holeC, board);
  }

  const row = 8 + offsetIndex * 6;
  if (isDip8) {
    // DIP-8 pins 5..8 at y=0 (E row = 115), pins 1..4 at y=3 (F row = 157)
    const holeE: HoleRef = { boardId: board.id, section: 'terminal', stripIndex: 0, row, col: 'E' };
    return projectHoleToSVG(holeE, board);
  }
  const holeC: HoleRef = { boardId: board.id, section: 'terminal', stripIndex: 0, row, col: 'C' };
  return projectHoleToSVG(holeC, board);
}

export { ALL_TERMINAL_COLS, BINDING_POST_IDS };
