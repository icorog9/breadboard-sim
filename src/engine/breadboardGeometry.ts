import type {
  BindingPostId,
  BreadboardInstance,
  GridPoint,
  HoleRef,
  PinDefinition,
  RailId,
  RotationDeg,
  TerminalColumn,
  WireInstance,
} from '@/types/circuit';

export const TOP_TERMINAL_COLS: readonly TerminalColumn[] = ['A', 'B', 'C', 'D', 'E'] as const;
export const BOT_TERMINAL_COLS: readonly TerminalColumn[] = ['F', 'G', 'H', 'I', 'J'] as const;
export const ALL_TERMINAL_COLS: readonly TerminalColumn[] = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
] as const;

export const BINDING_POST_IDS: readonly BindingPostId[] = ['Va', 'Vb', 'Vc', 'GND'] as const;

/** Stable unique key for any breadboard hole or binding post */
export function holeKey(hole: HoleRef): string {
  if (hole.section === 'terminal') {
    const strip = hole.stripIndex ?? 0;
    return `${hole.boardId}:T${strip}:${hole.row}:${hole.col}`;
  }
  if (hole.section === 'rail') {
    return `${hole.boardId}:R:${hole.rail}:${hole.index}`;
  }
  return `${hole.boardId}:P:${hole.post}`;
}

export function holesEqual(a: HoleRef | null | undefined, b: HoleRef | null | undefined): boolean {
  if (!a || !b) return false;
  return holeKey(a) === holeKey(b);
}

/**
 * Returns the internal metallic clip bus ID for a hole on a specific breadboard.
 * Two holes sharing the same clip ID are electrically shorted inside the breadboard:
 * - Same row in A~E -> shorted together
 * - Same row in F~J -> shorted together (isolated from A~E across center DIP trench)
 * - Power rails -> all 50 (or 25) holes shorted, or split at index 25 when splitPowerRails=true
 * - Binding posts -> individual isolated metal terminals until wired
 */
/** Normalizes 830/400 power rail IDs onto 2390-3T5D vertical Strip-1 flanking rails (v1 / v2) */
export function normalizeRailForBoard(rail: RailId, board: BreadboardInstance): RailId {
  if (board.type !== '2390-3t5d') return rail;
  switch (rail) {
    case 'top-pos':
      return 'v1-pos';
    case 'top-neg':
      return 'v1-neg';
    case 'bot-pos':
      return 'v2-pos';
    case 'bot-neg':
      return 'v2-neg';
    default:
      return rail;
  }
}

export function getInternalBusId(hole: HoleRef, board: BreadboardInstance): string {
  if (hole.section === 'terminal') {
    const strip = hole.stripIndex ?? 0;
    const half = TOP_TERMINAL_COLS.includes(hole.col) ? 'AE' : 'FJ';
    return `${board.id}:bus:T${strip}:R${hole.row}:${half}`;
  }
  if (hole.section === 'rail') {
    const effectiveRail = normalizeRailForBoard(hole.rail, board);
    const isSplittable = board.type === '830' || board.type === '2390-3t5d';
    const segment = isSplittable && board.splitPowerRails ? (hole.index < 25 ? 'L' : 'R') : 'ALL';
    return `${board.id}:bus:RAIL:${effectiveRail}:${segment}`;
  }
  return `${board.id}:bus:POST:${hole.post}`;
}

/** Lists all holes belonging to the exact same internal breadboard clip as `hole` */
export function getInternalBusHoles(hole: HoleRef, board: BreadboardInstance): HoleRef[] {
  if (hole.section === 'terminal') {
    const cols = TOP_TERMINAL_COLS.includes(hole.col) ? TOP_TERMINAL_COLS : BOT_TERMINAL_COLS;
    const stripIndex = hole.stripIndex ?? 0;
    return cols.map((col) => ({
      boardId: board.id,
      section: 'terminal',
      stripIndex,
      row: hole.row,
      col,
    }));
  }

  if (hole.section === 'rail') {
    const effectiveRail = normalizeRailForBoard(hole.rail, board);
    const total = board.type === '400' ? 25 : 50;
    const isSplittable = board.type === '830' || board.type === '2390-3t5d';
    let start = 0;
    let end = total;
    if (isSplittable && board.splitPowerRails) {
      if (hole.index < 25) {
        start = 0;
        end = 25;
      } else {
        start = 25;
        end = 50;
      }
    }
    const list: HoleRef[] = [];
    for (let i = start; i < end; i++) {
      list.push({ boardId: board.id, section: 'rail', rail: effectiveRail, index: i });
    }
    return list;
  }

  return [hole];
}

/** Enumerate all valid HoleRefs on a single breadboard instance */
export function enumerateBoardHoles(board: BreadboardInstance): HoleRef[] {
  const holes: HoleRef[] = [];

  if (board.type === '2390-3t5d') {
    // Binding posts
    for (const post of BINDING_POST_IDS) {
      holes.push({ boardId: board.id, section: 'binding-post', post });
    }
    // 5 Distribution rails (1 horizontal top + 4 vertical) x 2 poles (+/-) x 50 holes = 500
    const rails: RailId[] = [
      'h-top-pos',
      'h-top-neg',
      'v1-pos',
      'v1-neg',
      'v2-pos',
      'v2-neg',
      'v3-pos',
      'v3-neg',
      'v4-pos',
      'v4-neg',
    ];
    for (const rail of rails) {
      for (let i = 0; i < 50; i++) {
        holes.push({ boardId: board.id, section: 'rail', rail, index: i });
      }
    }
    // 3 Terminal strips x 63 rows x 10 cols = 1,890
    for (let stripIndex = 0; stripIndex < 3; stripIndex++) {
      for (let row = 1; row <= 63; row++) {
        for (const col of ALL_TERMINAL_COLS) {
          holes.push({ boardId: board.id, section: 'terminal', stripIndex, row, col });
        }
      }
    }
    return holes;
  }

  // 830 or 400 standard breadboard
  const rows = board.type === '830' ? 63 : 30;
  const railLen = board.type === '830' ? 50 : 25;
  const rails: RailId[] = ['top-pos', 'top-neg', 'bot-pos', 'bot-neg'];

  for (const rail of rails) {
    for (let i = 0; i < railLen; i++) {
      holes.push({ boardId: board.id, section: 'rail', rail, index: i });
    }
  }
  for (let row = 1; row <= rows; row++) {
    for (const col of ALL_TERMINAL_COLS) {
      holes.push({ boardId: board.id, section: 'terminal', stripIndex: 0, row, col });
    }
  }
  return holes;
}

/** Disjoint-set (Union-Find) for electrical net resolution across internal clips + wires */
class UnionFind {
  private parent = new Map<string, string>();

  find(x: string): string {
    if (!this.parent.has(x)) {
      this.parent.set(x, x);
      return x;
    }
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let cur = x;
    while (cur !== root) {
      const next = this.parent.get(cur)!;
      this.parent.set(cur, root);
      cur = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(ra, rb);
    }
  }
}

export interface NetResolution {
  /** Maps any internal bus ID -> canonical net ID (e.g. "net-1") */
  busToNet: Map<string, string>;
  /** Maps canonical net ID -> all internal bus IDs merged by wires */
  netToBuses: Map<string, Set<string>>;
  /** Quick lookup: holeKey -> canonical net ID */
  getNetForHole: (hole: HoleRef) => string | null;
  /** Returns all HoleRefs electrically connected to `hole` (including across wires) */
  getConnectedHoles: (hole: HoleRef) => HoleRef[];
  /** Total distinct connected nets that have at least one wire or component */
  wireConnectedNetCount: number;
}

export function resolveBreadboardNets(
  boards: BreadboardInstance[],
  wires: WireInstance[],
): NetResolution {
  const boardMap = new Map<string, BreadboardInstance>();
  for (const b of boards) boardMap.set(b.id, b);

  const uf = new UnionFind();
  const busSampleHole = new Map<string, { hole: HoleRef; board: BreadboardInstance }>();

  const registerHole = (hole: HoleRef): string | null => {
    const board = boardMap.get(hole.boardId);
    if (!board) return null;
    const bus = getInternalBusId(hole, board);
    uf.find(bus);
    if (!busSampleHole.has(bus)) {
      busSampleHole.set(bus, { hole, board });
    }
    return bus;
  };

  for (const wire of wires) {
    const b1 = registerHole(wire.from);
    const b2 = registerHole(wire.to);
    if (b1 && b2) {
      uf.union(b1, b2);
    }
  }

  const rootToNetId = new Map<string, string>();
  const busToNet = new Map<string, string>();
  const netToBuses = new Map<string, Set<string>>();
  let netCounter = 1;

  for (const bus of busSampleHole.keys()) {
    const root = uf.find(bus);
    let netId = rootToNetId.get(root);
    if (!netId) {
      netId = `net-${netCounter++}`;
      rootToNetId.set(root, netId);
      netToBuses.set(netId, new Set());
    }
    busToNet.set(bus, netId);
    netToBuses.get(netId)!.add(bus);
  }

  const getNetForHole = (hole: HoleRef): string | null => {
    const board = boardMap.get(hole.boardId);
    if (!board) return null;
    const bus = getInternalBusId(hole, board);
    return busToNet.get(bus) ?? bus;
  };

  const getConnectedHoles = (hole: HoleRef): HoleRef[] => {
    const board = boardMap.get(hole.boardId);
    if (!board) return [];
    const bus = getInternalBusId(hole, board);
    const netId = busToNet.get(bus);
    if (!netId) {
      return getInternalBusHoles(hole, board);
    }
    const buses = netToBuses.get(netId);
    if (!buses) return getInternalBusHoles(hole, board);

    const result: HoleRef[] = [];
    for (const memberBus of buses) {
      const sample = busSampleHole.get(memberBus);
      if (sample) {
        result.push(...getInternalBusHoles(sample.hole, sample.board));
      }
    }
    return result;
  };

  return {
    busToNet,
    netToBuses,
    getNetForHole,
    getConnectedHoles,
    wireConnectedNetCount: netToBuses.size,
  };
}

/** Rotate a pin offset in logical 2.54mm pitch grid coordinates */
export function rotateOffset(offset: GridPoint, rotation: RotationDeg): GridPoint {
  switch (rotation) {
    case 90:
      return { x: -offset.y, y: offset.x };
    case 180:
      return { x: -offset.x, y: -offset.y };
    case 270:
      return { x: offset.y, y: -offset.x };
    default:
      return { x: offset.x, y: offset.y };
  }
}

/** Rotate all pin offsets for a component around its anchor */
export function getRotatedPinPositions(
  anchor: GridPoint,
  pins: PinDefinition[],
  rotation: RotationDeg,
): Record<string, GridPoint> {
  const out: Record<string, GridPoint> = {};
  for (const pin of pins) {
    const r = rotateOffset(pin.offset, rotation);
    out[pin.id] = { x: anchor.x + r.x, y: anchor.y + r.y };
  }
  return out;
}

/** Human-readable label for a HoleRef (e.g., "15E", "Top +12", "Strip2 20F", "Va") */
export function formatHoleLabel(hole: HoleRef): string {
  if (hole.section === 'binding-post') return hole.post;
  if (hole.section === 'terminal') {
    const prefix = hole.stripIndex && hole.stripIndex > 0 ? `T${hole.stripIndex + 1}-` : '';
    return `${prefix}${hole.row}${hole.col}`;
  }
  const railNames: Record<RailId, string> = {
    'top-pos': 'Top +',
    'top-neg': 'Top -',
    'bot-pos': 'Bot +',
    'bot-neg': 'Bot -',
    'h-top-pos': 'HTop +',
    'h-top-neg': 'HTop -',
    'v1-pos': 'Rail1 +',
    'v1-neg': 'Rail1 -',
    'v2-pos': 'Rail2 +',
    'v2-neg': 'Rail2 -',
    'v3-pos': 'Rail3 +',
    'v3-neg': 'Rail3 -',
    'v4-pos': 'Rail4 +',
    'v4-neg': 'Rail4 -',
  };
  return `${railNames[hole.rail]}#${hole.index + 1}`;
}
