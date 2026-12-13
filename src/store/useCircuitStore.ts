import { create } from 'zustand';
import { produce } from 'immer';
import { COMPONENT_CATALOG } from '@/catalog/componentCatalog';
import {
  getBoardMetrics,
  getDefaultPlacementPoint,
  gridPointToSVG,
  snapComponentPinsToBoard,
} from '@/canvas/boardProjection';
import { holesEqual } from '@/engine/breadboardGeometry';
import type {
  BreadboardInstance,
  BreadboardType,
  CircuitSnapshot,
  GridPoint,
  HoleRef,
  PlacedComponent,
  ProbeAttachment,
  ProbeRole,
  ProbeStyle,
  RotationDeg,
  WireColor,
  WireInstance,
  WireRoutingStyle,
} from '@/types/circuit';

const MAX_HISTORY = 100;

export const WIRE_COLOR_HEX: Record<WireColor, string> = {
  red: '#E5484D',
  black: '#1F242B',
  blue: '#3182F6',
  yellow: '#EAB308',
  green: '#00B894',
  orange: '#F59E0B',
  white: '#E5E8EB',
  purple: '#8B5CF6',
};

export const PROBE_PRESETS: {
  role: ProbeRole;
  label: string;
  color: string;
  style: ProbeStyle;
}[] = [
  { role: 'psu-ch1-pos', label: '전원 +V', color: '#E5484D', style: 'alligator' },
  { role: 'psu-ch1-neg', label: '전원 GND', color: '#1F242B', style: 'alligator' },
  { role: 'psu-ch2-neg', label: '전원 -V', color: '#3182F6', style: 'alligator' },
  { role: 'fg-out', label: '파형 출력', color: '#F59E0B', style: 'alligator' },
  { role: 'fg-gnd', label: '파형 GND', color: '#4E5968', style: 'alligator' },
  { role: 'scope-ch1', label: '스코프 CH1', color: '#EAB308', style: 'scope-probe' },
  { role: 'scope-ch2', label: '스코프 CH2', color: '#00B894', style: 'scope-probe' },
  { role: 'scope-gnd', label: '스코프 GND', color: '#1F242B', style: 'alligator' },
  { role: 'dmm-pos', label: '멀티미터 +', color: '#DC2626', style: 'dmm-probe' },
  { role: 'dmm-neg', label: '멀티미터 −', color: '#333B46', style: 'dmm-probe' },
];

function createInitialSnapshot(): CircuitSnapshot {
  return {
    schemaVersion: 1,
    projectName: 'Untitled Analog Lab',
    boards: [
      {
        id: 'bb-main',
        label: 'Main Breadboard (830)',
        type: '830',
        origin: { x: 0, y: 0 },
        rotation: 0,
        splitPowerRails: false,
      },
    ],
    components: [],
    wires: [],
    probes: [],
  };
}

function getDesignatorPrefix(catalogId: string): string {
  if (catalogId.startsWith('resistor') || catalogId === 'potentiometer') return 'R';
  if (catalogId.startsWith('cap-')) return 'C';
  if (catalogId === 'inductor') return 'L';
  if (catalogId.startsWith('bjt-') || catalogId.startsWith('jfet-') || catalogId.startsWith('mosfet-'))
    return 'Q';
  if (catalogId.startsWith('opamp-') || catalogId.startsWith('ic-')) return 'U';
  if (catalogId.startsWith('diode-') || catalogId.startsWith('led-')) return 'D';
  if (catalogId.startsWith('speaker')) return 'SPK';
  if (catalogId.startsWith('battery')) return 'BAT';
  if (catalogId === 'gnd-symbol') return 'GND';
  if (catalogId.startsWith('switch-')) return 'SW';
  if (catalogId.startsWith('sensor-')) return 'SEN';
  return 'X';
}

function nextDesignator(catalogId: string, existing: PlacedComponent[]): string {
  const prefix = getDesignatorPrefix(catalogId);
  let num = 1;
  const used = new Set(existing.map((c) => c.designator));
  while (used.has(`${prefix}${num}`)) {
    num++;
  }
  return `${prefix}${num}`;
}

let uidCounter = 1;
function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${uidCounter++}`;
}

function extractSnapshot(state: CircuitSnapshot): CircuitSnapshot {
  return {
    schemaVersion: state.schemaVersion,
    projectName: state.projectName,
    boards: structuredClone(state.boards),
    components: structuredClone(state.components),
    wires: structuredClone(state.wires),
    probes: structuredClone(state.probes),
  };
}

interface CircuitStoreState extends CircuitSnapshot {
  isSaved: boolean;
  past: CircuitSnapshot[];
  future: CircuitSnapshot[];

  // Project & Board
  setProjectName: (name: string) => void;
  setBoardType: (boardId: string, type: BreadboardType) => void;
  toggleSplitPowerRails: (boardId: string) => void;
  addBoard: (type: BreadboardType) => void;
  clearCircuit: () => void;

  // Component CRUD
  addComponent: (catalogId: string, svgAnchor?: GridPoint, rotation?: RotationDeg) => PlacedComponent | null;
  moveComponent: (
    id: string,
    position: GridPoint,
    pinBindings: Record<string, HoleRef | null>,
    commitHistory?: boolean,
  ) => void;
  commitDragSnapshot: (beforeSnapshot: CircuitSnapshot) => void;
  rotateComponent: (id: string) => void;
  duplicateComponent: (id: string) => PlacedComponent | null;
  deleteComponent: (id: string) => void;
  updateComponentParams: (
    id: string,
    patch: Record<string, number | string | boolean>,
  ) => void;
  updateComponentMeta: (
    id: string,
    patch: Partial<Pick<PlacedComponent, 'designator' | 'toleranceMode' | 'powerRatingW'>>,
  ) => void;

  // Wire CRUD
  addWire: (
    from: HoleRef,
    to: HoleRef,
    color: WireColor,
    routingStyle?: WireRoutingStyle,
  ) => WireInstance | null;
  updateWire: (
    id: string,
    patch: Partial<Pick<WireInstance, 'from' | 'to' | 'color' | 'routingStyle' | 'waypoints'>>,
    commitHistory?: boolean,
  ) => void;
  reconnectWireEndpoint: (
    id: string,
    end: 'from' | 'to',
    newHole: HoleRef,
    commitHistory?: boolean,
  ) => boolean;
  addWireWaypoint: (id: string, point: GridPoint) => void;
  clearWireWaypoints: (id: string) => void;
  deleteWire: (id: string) => void;

  // Probe CRUD
  attachProbe: (role: ProbeRole, hole: HoleRef, attenuation?: '1X' | '10X') => ProbeAttachment;
  moveProbe: (id: string, hole: HoleRef, commitHistory?: boolean) => void;
  updateProbeAttenuation: (id: string, attenuation: '1X' | '10X') => void;
  deleteProbe: (id: string) => void;

  // History & Persistence
  loadSnapshot: (snapshot: CircuitSnapshot) => void;
  captureSnapshot: () => CircuitSnapshot;
  undo: () => void;
  redo: () => void;
  markSaved: () => void;
  exportJSON: () => string;
  importJSON: (json: string) => { ok: boolean; error?: string };
}

const initial = createInitialSnapshot();

export const useCircuitStore = create<CircuitStoreState>((set, get) => ({
  ...initial,
  isSaved: true,
  past: [],
  future: [],

  loadSnapshot: (snapshot) =>
    set((state) => ({
      ...structuredClone(snapshot),
      isSaved: true,
      past: [...state.past.slice(-(MAX_HISTORY - 1)), extractSnapshot(state)],
      future: [],
    })),

  captureSnapshot: () => extractSnapshot(get()),

  setProjectName: (projectName) =>
    set((state) => ({
      projectName,
      isSaved: false,
      past: [...state.past.slice(-(MAX_HISTORY - 1)), extractSnapshot(state)],
      future: [],
    })),

  setBoardType: (boardId, type) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const nextBoards: BreadboardInstance[] = produce(state.boards, (draft) => {
        const board = draft.find((b) => b.id === boardId);
        if (board) {
          board.type = type;
          board.label =
            type === '2390-3t5d'
              ? 'Full-Array Lab Board (2390 · 3T5D)'
              : type === '830'
                ? 'Main Breadboard (830)'
                : 'Half-Size Breadboard (400)';
        }
      });
      return {
        boards: nextBoards,
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), prev],
        future: [],
      };
    }),

  toggleSplitPowerRails: (boardId) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const nextBoards = produce(state.boards, (draft) => {
        const board = draft.find((b) => b.id === boardId);
        if (board) board.splitPowerRails = !board.splitPowerRails;
      });
      return {
        boards: nextBoards,
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), prev],
        future: [],
      };
    }),

  addBoard: (type) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const idx = state.boards.length;
      const newBoard: BreadboardInstance = {
        id: makeId('bb'),
        label:
          type === '2390-3t5d'
            ? `Lab Board ${idx + 1} (2390)`
            : type === '830'
              ? `Breadboard ${idx + 1} (830)`
              : `Breadboard ${idx + 1} (400)`,
        type,
        origin: { x: 0, y: idx * 22 },
        rotation: 0,
        splitPowerRails: false,
      };
      return {
        boards: [...state.boards, newBoard],
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), prev],
        future: [],
      };
    }),

  clearCircuit: () =>
    set((state) => ({
      components: [],
      wires: [],
      probes: [],
      isSaved: false,
      past: [...state.past.slice(-(MAX_HISTORY - 1)), extractSnapshot(state)],
      future: [],
    })),

  addComponent: (catalogId, svgAnchor, rotation) => {
    const def = COMPONENT_CATALOG.find((c) => c.id === catalogId);
    if (!def || def.pins.length === 0) return null;

    const state = get();
    const board = state.boards[0];
    if (!board) return null;

    const isDip8 = def.packageType === 'dip-8';
    const defaultRotation: RotationDeg =
      rotation ?? (board.type === '2390-3t5d' && isDip8 ? 90 : 0);
    const anchorSvg =
      svgAnchor ?? getDefaultPlacementPoint(board, isDip8, state.components.length);
    const snapped = snapComponentPinsToBoard(anchorSvg, def.pins, defaultRotation, state.boards);

    const powerRating =
      typeof def.defaultParams.powerRatingW === 'number'
        ? def.defaultParams.powerRatingW
        : undefined;

    const placed: PlacedComponent = {
      id: makeId('cmp'),
      catalogId: def.id,
      designator: nextDesignator(def.id, state.components),
      position: snapped.position,
      rotation: defaultRotation,
      pinBindings: snapped.pinBindings,
      params: structuredClone(def.defaultParams),
      toleranceMode: 'ideal',
      powerRatingW: powerRating,
    };

    set((s) => ({
      components: [...s.components, placed],
      isSaved: false,
      past: [...s.past.slice(-(MAX_HISTORY - 1)), extractSnapshot(s)],
      future: [],
    }));
    return placed;
  },

  moveComponent: (id, position, pinBindings, commitHistory = false) =>
    set((state) => {
      const prev = commitHistory ? extractSnapshot(state) : null;
      const nextComponents = produce(state.components, (draft) => {
        const comp = draft.find((c) => c.id === id);
        if (comp) {
          comp.position = position;
          comp.pinBindings = pinBindings;
        }
      });
      return {
        components: nextComponents,
        isSaved: false,
        ...(prev
          ? { past: [...state.past.slice(-(MAX_HISTORY - 1)), prev], future: [] }
          : {}),
      };
    }),

  commitDragSnapshot: (beforeSnapshot) =>
    set((state) => ({
      past: [...state.past.slice(-(MAX_HISTORY - 1)), beforeSnapshot],
      future: [],
      isSaved: false,
    })),

  rotateComponent: (id) =>
    set((state) => {
      const comp = state.components.find((c) => c.id === id);
      if (!comp) return state;
      const def = COMPONENT_CATALOG.find((c) => c.id === comp.catalogId);
      if (!def) return state;

      const prev = extractSnapshot(state);
      const nextRot = (((comp.rotation + 90) % 360) as RotationDeg);
      const board = state.boards[0];
      const pitch = board ? getBoardMetrics(board).pitch : 14;
      const anchorSvg = gridPointToSVG(comp.position, pitch);
      const snapped = snapComponentPinsToBoard(anchorSvg, def.pins, nextRot, state.boards);

      const nextComponents = produce(state.components, (draft) => {
        const target = draft.find((c) => c.id === id);
        if (target) {
          target.rotation = nextRot;
          target.position = snapped.position;
          target.pinBindings = snapped.pinBindings;
        }
      });
      return {
        components: nextComponents,
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), prev],
        future: [],
      };
    }),

  duplicateComponent: (id) => {
    const state = get();
    const comp = state.components.find((c) => c.id === id);
    if (!comp) return null;
    const def = COMPONENT_CATALOG.find((c) => c.id === comp.catalogId);
    if (!def) return null;

    const board = state.boards[0];
    const pitch = board ? getBoardMetrics(board).pitch : 14;
    const anchorSvg = gridPointToSVG(
      { x: comp.position.x + 2, y: comp.position.y + 1 },
      pitch,
    );
    const snapped = snapComponentPinsToBoard(anchorSvg, def.pins, comp.rotation, state.boards);
    const copy: PlacedComponent = {
      ...structuredClone(comp),
      id: makeId('cmp'),
      designator: nextDesignator(comp.catalogId, state.components),
      position: snapped.position,
      pinBindings: snapped.pinBindings,
    };

    set((s) => ({
      components: [...s.components, copy],
      isSaved: false,
      past: [...s.past.slice(-(MAX_HISTORY - 1)), extractSnapshot(s)],
      future: [],
    }));
    return copy;
  },

  deleteComponent: (id) =>
    set((state) => {
      if (!state.components.some((c) => c.id === id)) return state;
      return {
        components: state.components.filter((c) => c.id !== id),
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), extractSnapshot(state)],
        future: [],
      };
    }),

  updateComponentParams: (id, patch) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const nextComponents = produce(state.components, (draft) => {
        const comp = draft.find((c) => c.id === id);
        if (comp) {
          Object.assign(comp.params, patch);
          if (typeof patch.powerRatingW === 'number') {
            comp.powerRatingW = patch.powerRatingW;
          }
        }
      });
      return {
        components: nextComponents,
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), prev],
        future: [],
      };
    }),

  updateComponentMeta: (id, patch) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const nextComponents = produce(state.components, (draft) => {
        const comp = draft.find((c) => c.id === id);
        if (comp) Object.assign(comp, patch);
      });
      return {
        components: nextComponents,
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), prev],
        future: [],
      };
    }),

  addWire: (from, to, color, routingStyle = 'manhattan') => {
    if (holesEqual(from, to)) return null;
    const wire: WireInstance = {
      id: makeId('wire'),
      from,
      to,
      color,
      routingStyle,
      waypoints: [],
    };
    set((state) => ({
      wires: [...state.wires, wire],
      isSaved: false,
      past: [...state.past.slice(-(MAX_HISTORY - 1)), extractSnapshot(state)],
      future: [],
    }));
    return wire;
  },

  updateWire: (id, patch, commitHistory = true) =>
    set((state) => {
      const prev = commitHistory ? extractSnapshot(state) : null;
      const nextWires = produce(state.wires, (draft) => {
        const w = draft.find((item) => item.id === id);
        if (w) Object.assign(w, patch);
      });
      return {
        wires: nextWires,
        isSaved: false,
        ...(prev
          ? { past: [...state.past.slice(-(MAX_HISTORY - 1)), prev], future: [] }
          : {}),
      };
    }),

  reconnectWireEndpoint: (id, end, newHole, commitHistory = false) => {
    const state = get();
    const wire = state.wires.find((w) => w.id === id);
    if (!wire) return false;
    const opposite = end === 'from' ? wire.to : wire.from;
    if (holesEqual(opposite, newHole)) return false;

    const prev = commitHistory ? extractSnapshot(state) : null;
    const nextWires = produce(state.wires, (draft) => {
      const w = draft.find((item) => item.id === id);
      if (w) {
        w[end] = newHole;
      }
    });
    set((s) => ({
      wires: nextWires,
      isSaved: false,
      ...(prev
        ? { past: [...s.past.slice(-(MAX_HISTORY - 1)), prev], future: [] }
        : {}),
    }));
    return true;
  },

  addWireWaypoint: (id, point) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const nextWires = produce(state.wires, (draft) => {
        const w = draft.find((item) => item.id === id);
        if (w) w.waypoints.push(point);
      });
      return {
        wires: nextWires,
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), prev],
        future: [],
      };
    }),

  clearWireWaypoints: (id) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const nextWires = produce(state.wires, (draft) => {
        const w = draft.find((item) => item.id === id);
        if (w) w.waypoints = [];
      });
      return {
        wires: nextWires,
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), prev],
        future: [],
      };
    }),

  deleteWire: (id) =>
    set((state) => {
      if (!state.wires.some((w) => w.id === id)) return state;
      return {
        wires: state.wires.filter((w) => w.id !== id),
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), extractSnapshot(state)],
        future: [],
      };
    }),

  attachProbe: (role, hole, attenuation) => {
    const preset = PROBE_PRESETS.find((p) => p.role === role) ?? PROBE_PRESETS[0];
    const probe: ProbeAttachment = {
      id: makeId('prb'),
      role: preset.role,
      label: preset.label,
      color: preset.color,
      style: preset.style,
      hole,
      attenuation: preset.style === 'scope-probe' ? (attenuation ?? '10X') : undefined,
    };
    set((state) => {
      const prev = extractSnapshot(state);
      // Replace existing probe with same role (one CH1 probe, one PSU +V, etc.)
      const filtered = state.probes.filter((p) => p.role !== role);
      return {
        probes: [...filtered, probe],
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), prev],
        future: [],
      };
    });
    return probe;
  },

  moveProbe: (id, hole, commitHistory = false) =>
    set((state) => {
      const prev = commitHistory ? extractSnapshot(state) : null;
      const nextProbes = produce(state.probes, (draft) => {
        const p = draft.find((item) => item.id === id);
        if (p) p.hole = hole;
      });
      return {
        probes: nextProbes,
        isSaved: false,
        ...(prev
          ? { past: [...state.past.slice(-(MAX_HISTORY - 1)), prev], future: [] }
          : {}),
      };
    }),

  updateProbeAttenuation: (id, attenuation) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const nextProbes = produce(state.probes, (draft) => {
        const p = draft.find((item) => item.id === id);
        if (p) p.attenuation = attenuation;
      });
      return {
        probes: nextProbes,
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), prev],
        future: [],
      };
    }),

  deleteProbe: (id) =>
    set((state) => {
      if (!state.probes.some((p) => p.id === id)) return state;
      return {
        probes: state.probes.filter((p) => p.id !== id),
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), extractSnapshot(state)],
        future: [],
      };
    }),

  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const current = extractSnapshot(state);
      return {
        ...previous,
        isSaved: false,
        past: state.past.slice(0, -1),
        future: [current, ...state.future.slice(0, MAX_HISTORY - 1)],
      };
    }),

  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      const current = extractSnapshot(state);
      return {
        ...next,
        isSaved: false,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), current],
        future: state.future.slice(1),
      };
    }),

  markSaved: () => set({ isSaved: true }),

  exportJSON: () => {
    const snap = extractSnapshot(get());
    return JSON.stringify(snap, null, 2);
  },

  importJSON: (raw) => {
    try {
      const parsed = JSON.parse(raw) as Partial<CircuitSnapshot>;
      if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.boards)) {
        return { ok: false, error: '지원하지 않는 회로 파일 형식입니다.' };
      }
      const prev = extractSnapshot(get());
      set((state) => ({
        schemaVersion: 1,
        projectName: parsed.projectName ?? 'Imported Circuit',
        boards: parsed.boards as BreadboardInstance[],
        components: (parsed.components ?? []) as PlacedComponent[],
        wires: (parsed.wires ?? []) as WireInstance[],
        probes: (parsed.probes ?? []) as ProbeAttachment[],
        isSaved: true,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), prev],
        future: [],
      }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'JSON 파싱에 실패했습니다.' };
    }
  },
}));
