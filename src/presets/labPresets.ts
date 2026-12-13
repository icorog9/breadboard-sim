import { COMPONENT_CATALOG } from '@/catalog/componentCatalog';
import {
  getBoardMetrics,
  projectHoleToSVG,
  svgPointToGrid,
} from '@/canvas/boardProjection';
import { PROBE_PRESETS } from '@/store/useCircuitStore';
import {
  createDefaultInstrumentConfig,
  type InstrumentRuntimeConfig,
} from '@/types/instruments';
import type {
  BreadboardInstance,
  CircuitSnapshot,
  HoleRef,
  PlacedComponent,
  ProbeAttachment,
  ProbeRole,
  RotationDeg,
  TerminalColumn,
  WireColor,
  WireInstance,
} from '@/types/circuit';

export interface LabPresetDefinition {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  expectedSummary: string;
  circuit: CircuitSnapshot;
  instruments: InstrumentRuntimeConfig;
}

const MAIN_BOARD: BreadboardInstance = {
  id: 'bb-main',
  label: 'Main Breadboard (830)',
  type: '830',
  origin: { x: 0, y: 0 },
  rotation: 0,
  splitPowerRails: false,
};

function term(row: number, col: TerminalColumn): HoleRef {
  return { boardId: MAIN_BOARD.id, section: 'terminal', stripIndex: 0, row, col };
}

function rail(r: 'top-pos' | 'top-neg' | 'bot-pos' | 'bot-neg', index: number): HoleRef {
  return { boardId: MAIN_BOARD.id, section: 'rail', rail: r, index };
}

function makeComp(
  id: string,
  catalogId: string,
  designator: string,
  pinBindings: Record<string, HoleRef>,
  paramsPatch: Record<string, number | string | boolean> = {},
  rotation: RotationDeg = 0,
): PlacedComponent {
  const def = COMPONENT_CATALOG.find((c) => c.id === catalogId)!;
  const firstHole = Object.values(pinBindings)[0];
  const svgPt = projectHoleToSVG(firstHole, MAIN_BOARD);
  const pitch = getBoardMetrics(MAIN_BOARD).pitch;
  const params = { ...structuredClone(def.defaultParams), ...paramsPatch };
  return {
    id,
    catalogId,
    designator,
    position: svgPointToGrid(svgPt, pitch),
    rotation,
    pinBindings,
    params,
    toleranceMode: 'ideal',
    powerRatingW: typeof params.powerRatingW === 'number' ? params.powerRatingW : undefined,
  };
}

function makeWire(id: string, from: HoleRef, to: HoleRef, color: WireColor): WireInstance {
  return { id, from, to, color, routingStyle: 'manhattan', waypoints: [] };
}

function makeProbe(id: string, role: ProbeRole, hole: HoleRef): ProbeAttachment {
  const preset = PROBE_PRESETS.find((p) => p.role === role) ?? PROBE_PRESETS[0];
  return {
    id,
    role: preset.role,
    label: preset.label,
    color: preset.color,
    style: preset.style,
    hole,
    attenuation: preset.style === 'scope-probe' ? '10X' : undefined,
  };
}

function baseInstruments(
  patch: Partial<InstrumentRuntimeConfig>,
): InstrumentRuntimeConfig {
  const def = createDefaultInstrumentConfig();
  return {
    powerSupply: { ...def.powerSupply, ...(patch.powerSupply ?? {}) },
    functionGen: { ...def.functionGen, ...(patch.functionGen ?? {}) },
    multimeters: patch.multimeters ?? def.multimeters,
    oscilloscope: { ...def.oscilloscope, ...(patch.oscilloscope ?? {}) },
  };
}

// ---------------------------------------------------------------------------
// 1. 2N3904 Voltage-Divider Bias (VCC = +12V)
// ---------------------------------------------------------------------------
function buildExp1(): LabPresetDefinition {
  const circuit: CircuitSnapshot = {
    schemaVersion: 1,
    projectName: 'Exp 1: 2N3904 전압 분배 바이어스 (+12V)',
    boards: [structuredClone(MAIN_BOARD)],
    components: [
      makeComp('q1', 'bjt-2n3904', 'Q1', { E: term(20, 'E'), B: term(21, 'E'), C: term(22, 'E') }),
      makeComp('r1', 'resistor', 'R1', { '1': term(10, 'B'), '2': term(21, 'B') }, { resistanceOhms: 33000 }),
      makeComp('r2', 'resistor', 'R2', { '1': term(21, 'C'), '2': term(15, 'C') }, { resistanceOhms: 10000 }),
      makeComp('rc', 'resistor', 'RC', { '1': term(22, 'B'), '2': term(28, 'B') }, { resistanceOhms: 1500 }),
      makeComp('re', 'resistor', 'RE', { '1': term(20, 'C'), '2': term(15, 'D') }, { resistanceOhms: 1000 }),
      makeComp('gnd1', 'gnd-symbol', 'GND1', { gnd: rail('bot-neg', 5) }),
    ],
    wires: [
      makeWire('w1', rail('top-pos', 5), term(10, 'A'), 'red'),
      makeWire('w2', rail('top-pos', 15), term(28, 'A'), 'red'),
      makeWire('w3', rail('bot-neg', 10), term(15, 'A'), 'black'),
    ],
    probes: [
      makeProbe('p1', 'psu-ch1-pos', rail('top-pos', 0)),
      makeProbe('p2', 'psu-ch1-neg', rail('bot-neg', 0)),
      makeProbe('p3', 'dmm-pos', term(22, 'D')), // Collector voltage VC
      makeProbe('p4', 'dmm-neg', rail('bot-neg', 2)),
    ],
  };

  const def = createDefaultInstrumentConfig();
  return {
    id: 'exp-01-bjt-vdiv-bias',
    number: 1,
    title: '2N3904 전압 분배 바이어스',
    subtitle: 'VCC = +12V · R1=33kΩ, R2=10kΩ, RC=1.5kΩ, RE=1.0kΩ',
    expectedSummary: 'VB≈2.65V, VE≈2.00V, IC≈2.0mA, VC≈9.0V',
    circuit,
    instruments: baseInstruments({
      powerSupply: {
        ...def.powerSupply,
        enabled: true,
        trackingMode: 'independent',
        ch1: { enabled: true, voltageV: 12, currentLimitA: 1, inverted: false },
        ch2: { enabled: false, voltageV: 0, currentLimitA: 1, inverted: false },
      },
      functionGen: { ...def.functionGen, enabled: false },
    }),
  };
}

// ---------------------------------------------------------------------------
// 2. 2N3904 Dual-Supply Emitter Bias (±9V)
// ---------------------------------------------------------------------------
function buildExp2(): LabPresetDefinition {
  const circuit: CircuitSnapshot = {
    schemaVersion: 1,
    projectName: 'Exp 2: 2N3904 이미터 바이어스 (±9V)',
    boards: [structuredClone(MAIN_BOARD)],
    components: [
      makeComp('q1', 'bjt-2n3904', 'Q1', { E: term(20, 'E'), B: term(21, 'E'), C: term(22, 'E') }),
      makeComp('rb', 'resistor', 'RB', { '1': term(21, 'C'), '2': term(15, 'C') }, { resistanceOhms: 10000 }),
      makeComp('rc', 'resistor', 'RC', { '1': term(22, 'B'), '2': term(28, 'B') }, { resistanceOhms: 2000 }),
      makeComp('re', 'resistor', 'RE', { '1': term(20, 'B'), '2': term(10, 'B') }, { resistanceOhms: 4700 }),
      makeComp('gnd1', 'gnd-symbol', 'GND1', { gnd: rail('top-neg', 5) }),
    ],
    wires: [
      makeWire('w1', rail('top-pos', 15), term(28, 'A'), 'red'),
      makeWire('w2', rail('top-neg', 10), term(15, 'A'), 'black'),
      makeWire('w3', rail('bot-neg', 10), term(10, 'A'), 'blue'),
    ],
    probes: [
      makeProbe('p1', 'psu-ch1-pos', rail('top-pos', 0)),
      makeProbe('p2', 'psu-ch1-neg', rail('top-neg', 0)),
      makeProbe('p3', 'psu-ch2-neg', rail('bot-neg', 0)),
      makeProbe('p4', 'dmm-pos', term(20, 'D')),
      makeProbe('p5', 'dmm-neg', rail('top-neg', 2)),
    ],
  };

  const def = createDefaultInstrumentConfig();
  return {
    id: 'exp-02-bjt-emitter-bias',
    number: 2,
    title: '2N3904 이미터 바이어스 (±9V)',
    subtitle: '±9V 양전원 · RB=10kΩ, RC=2.0kΩ, RE=4.7kΩ',
    expectedSummary: 'VE≈-0.75V, IE≈1.75mA, VC≈5.5V',
    circuit,
    instruments: baseInstruments({
      powerSupply: {
        ...def.powerSupply,
        enabled: true,
        trackingMode: 'dual-tracking',
        ch1: { enabled: true, voltageV: 9, currentLimitA: 1, inverted: false },
        ch2: { enabled: true, voltageV: 9, currentLimitA: 1, inverted: true },
      },
      functionGen: { ...def.functionGen, enabled: false },
    }),
  };
}

// ---------------------------------------------------------------------------
// 3. 2N3904 Common-Emitter (CE) Amplifier (300mVpp, 1kHz, Av ≈ 8.5~8.8, 180°)
// ---------------------------------------------------------------------------
function buildExp3(): LabPresetDefinition {
  // Swamped CE amp: RC=3.3k || RL=10k => Rc_ac=2.48k; RE1=270 + re(~12) ≈ 282 => Av = 2480/282 ≈ 8.75!
  const circuit: CircuitSnapshot = {
    schemaVersion: 1,
    projectName: 'Exp 3: 2N3904 공통 이미터(CE) 증폭기',
    boards: [structuredClone(MAIN_BOARD)],
    components: [
      makeComp('q1', 'bjt-2n3904', 'Q1', { E: term(25, 'E'), B: term(26, 'E'), C: term(27, 'E') }),
      makeComp('r1', 'resistor', 'R1', { '1': term(14, 'B'), '2': term(26, 'B') }, { resistanceOhms: 33000 }),
      makeComp('r2', 'resistor', 'R2', { '1': term(26, 'C'), '2': term(18, 'C') }, { resistanceOhms: 10000 }),
      makeComp('rc', 'resistor', 'RC', { '1': term(27, 'B'), '2': term(33, 'B') }, { resistanceOhms: 3300 }),
      // Split emitter resistor: RE1=270Ω (unbypassed), RE2=680Ω (bypassed by CE=100µF)
      makeComp('re1', 'resistor', 'RE1', { '1': term(25, 'B'), '2': term(22, 'B') }, { resistanceOhms: 270 }),
      makeComp('re2', 'resistor', 'RE2', { '1': term(22, 'C'), '2': term(18, 'D') }, { resistanceOhms: 680 }),
      makeComp('ce', 'cap-electrolytic', 'CE', { pos: term(22, 'D'), neg: term(18, 'E') }, { capacitanceUf: 100 }),
      makeComp('cin', 'cap-electrolytic', 'C1', { pos: term(26, 'D'), neg: term(10, 'D') }, { capacitanceUf: 10 }),
      makeComp('cout', 'cap-electrolytic', 'C2', { pos: term(27, 'C'), neg: term(36, 'C') }, { capacitanceUf: 10 }),
      makeComp('rl', 'resistor', 'RL', { '1': term(36, 'D'), '2': term(40, 'D') }, { resistanceOhms: 10000 }),
      makeComp('gnd1', 'gnd-symbol', 'GND1', { gnd: rail('bot-neg', 5) }),
    ],
    wires: [
      makeWire('w1', rail('top-pos', 5), term(14, 'A'), 'red'),
      makeWire('w2', rail('top-pos', 20), term(33, 'A'), 'red'),
      makeWire('w3', rail('bot-neg', 10), term(18, 'A'), 'black'),
      makeWire('w4', rail('bot-neg', 25), term(40, 'A'), 'black'),
    ],
    probes: [
      makeProbe('p1', 'psu-ch1-pos', rail('top-pos', 0)),
      makeProbe('p2', 'psu-ch1-neg', rail('bot-neg', 0)),
      makeProbe('p3', 'fg-out', term(10, 'B')),
      makeProbe('p4', 'fg-gnd', rail('bot-neg', 2)),
      makeProbe('p5', 'scope-ch1', term(10, 'C')),
      makeProbe('p6', 'scope-ch2', term(36, 'E')),
      makeProbe('p7', 'scope-gnd', rail('bot-neg', 3)),
    ],
  };

  const def = createDefaultInstrumentConfig();
  return {
    id: 'exp-03-ce-amplifier',
    number: 3,
    title: '2N3904 공통 이미터(CE) 증폭기',
    subtitle: '300mVpp 1kHz · Swamped CE (RC=3.3kΩ, RE1=270Ω, RL=10kΩ)',
    expectedSummary: '전압 이득 Av ≈ 8.5~8.8, 위상차 180°',
    circuit,
    instruments: baseInstruments({
      powerSupply: {
        ...def.powerSupply,
        enabled: true,
        trackingMode: 'independent',
        ch1: { enabled: true, voltageV: 12, currentLimitA: 1, inverted: false },
        ch2: { enabled: false, voltageV: 0, currentLimitA: 1, inverted: false },
      },
      functionGen: {
        ...def.functionGen,
        enabled: true,
        waveform: 'sine',
        frequencyHz: 1000,
        amplitudeVpp: 0.3,
        loadMode: 'high-z',
      },
    }),
  };
}

// ---------------------------------------------------------------------------
// 4. 2N3906 Common-Collector (CC) Emitter Follower (1.0Vpp, 1kHz, Av ≈ 0.99, 0°)
// ---------------------------------------------------------------------------
function buildExp4(): LabPresetDefinition {
  // PNP Emitter Follower: Emitter to +12V via RE=2.2k, Collector to GND, Base biased at ~6V
  const circuit: CircuitSnapshot = {
    schemaVersion: 1,
    projectName: 'Exp 4: 2N3906 공통 컬렉터(CC) 이미터 폴로워',
    boards: [structuredClone(MAIN_BOARD)],
    components: [
      makeComp('q1', 'bjt-2n3906', 'Q1', { E: term(25, 'E'), B: term(26, 'E'), C: term(27, 'E') }),
      makeComp('r1', 'resistor', 'R1', { '1': term(15, 'B'), '2': term(26, 'B') }, { resistanceOhms: 22000 }),
      makeComp('r2', 'resistor', 'R2', { '1': term(26, 'C'), '2': term(19, 'C') }, { resistanceOhms: 22000 }),
      makeComp('re', 'resistor', 'RE', { '1': term(15, 'C'), '2': term(25, 'B') }, { resistanceOhms: 2200 }),
      makeComp('cin', 'cap-electrolytic', 'C1', { pos: term(26, 'D'), neg: term(10, 'D') }, { capacitanceUf: 10 }),
      makeComp('cout', 'cap-electrolytic', 'C2', { pos: term(25, 'C'), neg: term(34, 'C') }, { capacitanceUf: 10 }),
      makeComp('rl', 'resistor', 'RL', { '1': term(34, 'D'), '2': term(38, 'D') }, { resistanceOhms: 10000 }),
      makeComp('gnd1', 'gnd-symbol', 'GND1', { gnd: rail('bot-neg', 5) }),
    ],
    wires: [
      makeWire('w1', rail('top-pos', 10), term(15, 'A'), 'red'),
      makeWire('w2', rail('bot-neg', 10), term(19, 'A'), 'black'),
      makeWire('w3', rail('bot-neg', 15), term(27, 'A'), 'black'), // Collector to GND
      makeWire('w4', rail('bot-neg', 25), term(38, 'A'), 'black'),
    ],
    probes: [
      makeProbe('p1', 'psu-ch1-pos', rail('top-pos', 0)),
      makeProbe('p2', 'psu-ch1-neg', rail('bot-neg', 0)),
      makeProbe('p3', 'fg-out', term(10, 'B')),
      makeProbe('p4', 'fg-gnd', rail('bot-neg', 2)),
      makeProbe('p5', 'scope-ch1', term(10, 'C')),
      makeProbe('p6', 'scope-ch2', term(34, 'E')),
      makeProbe('p7', 'scope-gnd', rail('bot-neg', 3)),
    ],
  };

  const def = createDefaultInstrumentConfig();
  return {
    id: 'exp-04-pnp-cc-follower',
    number: 4,
    title: '2N3906 공통 컬렉터(CC) 이미터 폴로워',
    subtitle: '1.0Vpp 1kHz · PNP 2N3906, RE=2.2kΩ, RL=10kΩ',
    expectedSummary: '전압 이득 Av ≈ 0.98~1.00, 위상차 0°',
    circuit,
    instruments: baseInstruments({
      powerSupply: {
        ...def.powerSupply,
        enabled: true,
        trackingMode: 'independent',
        ch1: { enabled: true, voltageV: 12, currentLimitA: 1, inverted: false },
        ch2: { enabled: false, voltageV: 0, currentLimitA: 1, inverted: false },
      },
      functionGen: {
        ...def.functionGen,
        enabled: true,
        waveform: 'sine',
        frequencyHz: 1000,
        amplitudeVpp: 1.0,
        loadMode: 'high-z',
      },
    }),
  };
}

// ---------------------------------------------------------------------------
// 5. 2N3904 + 2N3053 Darlington CC Power Amplifier (8Ω Speaker, 22Ω 2W RE)
// ---------------------------------------------------------------------------
function buildExp5(): LabPresetDefinition {
  // Darlington pair: Q1(2N3904) E -> Q2(2N3053) B, collectors tied to +12V,
  // Q2 E -> RE=22Ω(2W) -> GND & via 470µF -> 8Ω Speaker
  const circuit: CircuitSnapshot = {
    schemaVersion: 1,
    projectName: 'Exp 5: 2N3904+2N3053 달링턴 CC 전력 증폭기',
    boards: [structuredClone(MAIN_BOARD)],
    components: [
      makeComp('q1', 'bjt-2n3904', 'Q1', { E: term(22, 'E'), B: term(23, 'E'), C: term(24, 'E') }),
      makeComp('q2', 'bjt-2n3053', 'Q2', { E: term(28, 'E'), B: term(22, 'D'), C: term(24, 'D') }),
      makeComp('r1', 'resistor', 'R1', { '1': term(15, 'B'), '2': term(23, 'B') }, { resistanceOhms: 10000 }),
      makeComp('r2', 'resistor', 'R2', { '1': term(23, 'C'), '2': term(18, 'C') }, { resistanceOhms: 10000 }),
      makeComp(
        're',
        'resistor-power-22',
        'RE',
        { '1': term(28, 'B'), '2': term(18, 'B') },
        { resistanceOhms: 22, powerRatingW: 2 },
      ),
      makeComp('cin', 'cap-electrolytic', 'C1', { pos: term(23, 'D'), neg: term(10, 'D') }, { capacitanceUf: 10 }),
      makeComp('cout', 'cap-electrolytic', 'C2', { pos: term(28, 'C'), neg: term(36, 'C') }, { capacitanceUf: 100 }),
      makeComp('spk', 'speaker-8ohm', 'SPK1', { pos: term(36, 'D'), neg: term(40, 'D') }, { impedanceOhms: 8 }),
      makeComp('gnd1', 'gnd-symbol', 'GND1', { gnd: rail('bot-neg', 5) }),
    ],
    wires: [
      makeWire('w1', rail('top-pos', 10), term(15, 'A'), 'red'),
      makeWire('w2', rail('top-pos', 18), term(24, 'A'), 'red'),
      makeWire('w3', rail('bot-neg', 10), term(18, 'A'), 'black'),
      makeWire('w4', rail('bot-neg', 28), term(40, 'A'), 'black'),
    ],
    probes: [
      makeProbe('p1', 'psu-ch1-pos', rail('top-pos', 0)),
      makeProbe('p2', 'psu-ch1-neg', rail('bot-neg', 0)),
      makeProbe('p3', 'fg-out', term(10, 'B')),
      makeProbe('p4', 'fg-gnd', rail('bot-neg', 2)),
      makeProbe('p5', 'scope-ch1', term(10, 'C')),
      makeProbe('p6', 'scope-ch2', term(36, 'E')),
      makeProbe('p7', 'scope-gnd', rail('bot-neg', 3)),
    ],
  };

  const def = createDefaultInstrumentConfig();
  return {
    id: 'exp-05-darlington-power-amp',
    number: 5,
    title: '2N3904+2N3053 달링턴 전력 증폭기',
    subtitle: 'VCC=+12V · 22Ω(2W) 이미터 저항 + 8Ω 스피커 부하',
    expectedSummary: 'Av(FL) ≈ 0.76~0.85, 위상차 0°, 2N3053/22Ω 소비전력 실시간 표시',
    circuit,
    instruments: baseInstruments({
      powerSupply: {
        ...def.powerSupply,
        enabled: true,
        trackingMode: 'independent',
        ch1: { enabled: true, voltageV: 12, currentLimitA: 1.5, inverted: false },
        ch2: { enabled: false, voltageV: 0, currentLimitA: 1, inverted: false },
      },
      functionGen: {
        ...def.functionGen,
        enabled: true,
        waveform: 'sine',
        frequencyHz: 1000,
        amplitudeVpp: 2.0,
        loadMode: 'high-z',
      },
    }),
  };
}

// ---------------------------------------------------------------------------
// 6. 2N5458 JFET Drain Characteristics (VGG variable, VDD variable)
// ---------------------------------------------------------------------------
function buildExp6(): LabPresetDefinition {
  const circuit: CircuitSnapshot = {
    schemaVersion: 1,
    projectName: 'Exp 6: 2N5458 JFET 드레인 특성 측정',
    boards: [structuredClone(MAIN_BOARD)],
    components: [
      makeComp(
        'j1',
        'jfet-2n5458',
        'Q1',
        { D: term(25, 'E'), S: term(26, 'E'), G: term(27, 'E') },
        { idssMa: 6.0, vgsOffV: -3.0 },
      ),
      makeComp('rd', 'resistor', 'RD', { '1': term(25, 'B'), '2': term(30, 'B') }, { resistanceOhms: 100 }),
      makeComp('rg', 'resistor', 'RG', { '1': term(27, 'B'), '2': term(32, 'B') }, { resistanceOhms: 10000 }),
      makeComp('gnd1', 'gnd-symbol', 'GND1', { gnd: rail('bot-neg', 5) }),
    ],
    wires: [
      makeWire('w1', rail('top-pos', 15), term(30, 'A'), 'red'),
      makeWire('w2', rail('bot-neg', 15), term(26, 'A'), 'black'), // Source -> GND
      makeWire('w3', rail('bot-pos', 15), term(32, 'A'), 'blue'), // Gate -> VGG (CH2 negative)
    ],
    probes: [
      makeProbe('p1', 'psu-ch1-pos', rail('top-pos', 0)), // VDD
      makeProbe('p2', 'psu-ch1-neg', rail('bot-neg', 0)),
      makeProbe('p3', 'psu-ch2-neg', rail('bot-pos', 0)), // -VGG
      makeProbe('p4', 'dmm-pos', term(25, 'C')), // VDS
      makeProbe('p5', 'dmm-neg', rail('bot-neg', 2)),
    ],
  };

  const def = createDefaultInstrumentConfig();
  return {
    id: 'exp-06-jfet-drain-curve',
    number: 6,
    title: '2N5458 JFET 드레인 특성 측정',
    subtitle: 'VGG = 0, -0.5, -1.0V · VDD 가변 · IDSS/VGS(off) 편집 지원',
    expectedSummary: '옴 영역 → 정전류 포화 영역(IDSS≈6mA at VGS=0V)',
    circuit,
    instruments: baseInstruments({
      powerSupply: {
        ...def.powerSupply,
        enabled: true,
        trackingMode: 'independent',
        ch1: { enabled: true, voltageV: 10, currentLimitA: 1, inverted: false },
        ch2: { enabled: true, voltageV: 0.5, currentLimitA: 1, inverted: true },
      },
      functionGen: { ...def.functionGen, enabled: false },
    }),
  };
}

// ---------------------------------------------------------------------------
// 7. 2N5458 Self-Bias Common-Source (CS) Amplifier (50mVpp, 1kHz, 180°)
// ---------------------------------------------------------------------------
function buildExp7(): LabPresetDefinition {
  const circuit: CircuitSnapshot = {
    schemaVersion: 1,
    projectName: 'Exp 7: 2N5458 자기 바이어스 공통 소스(CS) 증폭기',
    boards: [structuredClone(MAIN_BOARD)],
    components: [
      makeComp(
        'j1',
        'jfet-2n5458',
        'Q1',
        { D: term(25, 'E'), S: term(26, 'E'), G: term(27, 'E') },
        { idssMa: 6.0, vgsOffV: -3.0 },
      ),
      makeComp('rg', 'resistor', 'RG', { '1': term(27, 'C'), '2': term(19, 'C') }, { resistanceOhms: 1000000 }),
      makeComp('rd', 'resistor', 'RD', { '1': term(25, 'B'), '2': term(31, 'B') }, { resistanceOhms: 2200 }),
      makeComp('rs', 'resistor', 'RS', { '1': term(26, 'B'), '2': term(19, 'B') }, { resistanceOhms: 470 }),
      makeComp('cs', 'cap-electrolytic', 'CS', { pos: term(26, 'C'), neg: term(19, 'D') }, { capacitanceUf: 100 }),
      makeComp('cin', 'cap-ceramic', 'C1', { '1': term(10, 'D'), '2': term(27, 'D') }, { capacitanceUf: 0.1 }),
      makeComp('cout', 'cap-electrolytic', 'C2', { pos: term(25, 'C'), neg: term(36, 'C') }, { capacitanceUf: 10 }),
      makeComp('rl', 'resistor', 'RL', { '1': term(36, 'D'), '2': term(40, 'D') }, { resistanceOhms: 10000 }),
      makeComp('gnd1', 'gnd-symbol', 'GND1', { gnd: rail('bot-neg', 5) }),
    ],
    wires: [
      makeWire('w1', rail('top-pos', 15), term(31, 'A'), 'red'),
      makeWire('w2', rail('bot-neg', 10), term(19, 'A'), 'black'),
      makeWire('w3', rail('bot-neg', 28), term(40, 'A'), 'black'),
    ],
    probes: [
      makeProbe('p1', 'psu-ch1-pos', rail('top-pos', 0)),
      makeProbe('p2', 'psu-ch1-neg', rail('bot-neg', 0)),
      makeProbe('p3', 'fg-out', term(10, 'B')),
      makeProbe('p4', 'fg-gnd', rail('bot-neg', 2)),
      makeProbe('p5', 'scope-ch1', term(10, 'C')),
      makeProbe('p6', 'scope-ch2', term(36, 'E')),
      makeProbe('p7', 'scope-gnd', rail('bot-neg', 3)),
    ],
  };

  const def = createDefaultInstrumentConfig();
  return {
    id: 'exp-07-jfet-cs-amp',
    number: 7,
    title: '2N5458 공통 소스(CS) 증폭기',
    subtitle: '50mVpp 1kHz · 자기 바이어스 (RD=2.2kΩ, RS=470Ω, RL=10kΩ)',
    expectedSummary: '전압 이득 Av ≈ 4~5, 위상차 180°',
    circuit,
    instruments: baseInstruments({
      powerSupply: {
        ...def.powerSupply,
        enabled: true,
        trackingMode: 'independent',
        ch1: { enabled: true, voltageV: 12, currentLimitA: 1, inverted: false },
        ch2: { enabled: false, voltageV: 0, currentLimitA: 1, inverted: false },
      },
      functionGen: {
        ...def.functionGen,
        enabled: true,
        waveform: 'sine',
        frequencyHz: 1000,
        amplitudeVpp: 0.05,
        loadMode: 'high-z',
      },
    }),
  };
}

// ---------------------------------------------------------------------------
// 8. 2N5458 Self-Bias Common-Drain (CD) Source Follower (0.5Vpp, 1kHz, 0°)
// ---------------------------------------------------------------------------
function buildExp8(): LabPresetDefinition {
  const circuit: CircuitSnapshot = {
    schemaVersion: 1,
    projectName: 'Exp 8: 2N5458 공통 드레인(CD) 소스 팔로워',
    boards: [structuredClone(MAIN_BOARD)],
    components: [
      makeComp(
        'j1',
        'jfet-2n5458',
        'Q1',
        { D: term(25, 'E'), S: term(26, 'E'), G: term(27, 'E') },
        { idssMa: 6.0, vgsOffV: -3.0 },
      ),
      makeComp('rg', 'resistor', 'RG', { '1': term(27, 'C'), '2': term(19, 'C') }, { resistanceOhms: 1000000 }),
      makeComp('rs', 'resistor', 'RS', { '1': term(26, 'B'), '2': term(19, 'B') }, { resistanceOhms: 1000 }),
      makeComp('cin', 'cap-ceramic', 'C1', { '1': term(10, 'D'), '2': term(27, 'D') }, { capacitanceUf: 0.1 }),
      makeComp('cout', 'cap-electrolytic', 'C2', { pos: term(26, 'C'), neg: term(36, 'C') }, { capacitanceUf: 10 }),
      makeComp('rl', 'resistor', 'RL', { '1': term(36, 'D'), '2': term(40, 'D') }, { resistanceOhms: 10000 }),
      makeComp('gnd1', 'gnd-symbol', 'GND1', { gnd: rail('bot-neg', 5) }),
    ],
    wires: [
      makeWire('w1', rail('top-pos', 15), term(25, 'A'), 'red'), // Drain -> VDD
      makeWire('w2', rail('bot-neg', 10), term(19, 'A'), 'black'),
      makeWire('w3', rail('bot-neg', 28), term(40, 'A'), 'black'),
    ],
    probes: [
      makeProbe('p1', 'psu-ch1-pos', rail('top-pos', 0)),
      makeProbe('p2', 'psu-ch1-neg', rail('bot-neg', 0)),
      makeProbe('p3', 'fg-out', term(10, 'B')),
      makeProbe('p4', 'fg-gnd', rail('bot-neg', 2)),
      makeProbe('p5', 'scope-ch1', term(10, 'C')),
      makeProbe('p6', 'scope-ch2', term(36, 'E')),
      makeProbe('p7', 'scope-gnd', rail('bot-neg', 3)),
    ],
  };

  const def = createDefaultInstrumentConfig();
  return {
    id: 'exp-08-jfet-cd-follower',
    number: 8,
    title: '2N5458 공통 드레인(CD) 소스 팔로워',
    subtitle: '0.5Vpp 1kHz · RS=1.0kΩ, RL=10kΩ',
    expectedSummary: '전압 이득 Av < 1 (≈0.65~0.80), 위상차 0°',
    circuit,
    instruments: baseInstruments({
      powerSupply: {
        ...def.powerSupply,
        enabled: true,
        trackingMode: 'independent',
        ch1: { enabled: true, voltageV: 12, currentLimitA: 1, inverted: false },
        ch2: { enabled: false, voltageV: 0, currentLimitA: 1, inverted: false },
      },
      functionGen: {
        ...def.functionGen,
        enabled: true,
        waveform: 'sine',
        frequencyHz: 1000,
        amplitudeVpp: 0.5,
        loadMode: 'high-z',
      },
    }),
  };
}

// ---------------------------------------------------------------------------
// 9. LM741C Inverting (-10x, 180°, Virtual Ground) Amplifier (±15V)
// ---------------------------------------------------------------------------
function buildExp9(): LabPresetDefinition {
  // LM741C pins straddling trench at rows 20..23:
  // 1:20F, 2(IN-):21F, 3(IN+):22F, 4(V-):23F, 5:23E, 6(OUT):22E, 7(V+):21E, 8:20E
  const circuit: CircuitSnapshot = {
    schemaVersion: 1,
    projectName: 'Exp 9: LM741C 반전 증폭기 (-10×, ±15V)',
    boards: [structuredClone(MAIN_BOARD)],
    components: [
      makeComp('u1', 'opamp-lm741c', 'U1', {
        '1': term(20, 'F'),
        '2': term(21, 'F'),
        '3': term(22, 'F'),
        '4': term(23, 'F'),
        '5': term(23, 'E'),
        '6': term(22, 'E'),
        '7': term(21, 'E'),
        '8': term(20, 'E'),
      }),
      makeComp('ri', 'resistor', 'Ri', { '1': term(14, 'H'), '2': term(21, 'H') }, { resistanceOhms: 1000 }),
      makeComp('rf', 'resistor', 'Rf', { '1': term(21, 'G'), '2': term(28, 'G') }, { resistanceOhms: 10000 }),
      makeComp('rl', 'resistor', 'RL', { '1': term(28, 'D'), '2': term(34, 'D') }, { resistanceOhms: 10000 }),
      makeComp('gnd1', 'gnd-symbol', 'GND1', { gnd: rail('top-neg', 5) }),
    ],
    wires: [
      makeWire('w1', rail('top-pos', 10), term(21, 'A'), 'red'), // Pin 7 (+15V)
      makeWire('w2', rail('bot-neg', 10), term(23, 'J'), 'blue'), // Pin 4 (-15V)
      makeWire('w3', rail('top-neg', 12), term(22, 'J'), 'black'), // Pin 3 IN(+) -> GND
      makeWire('w4', term(22, 'C'), term(28, 'C'), 'green'), // Pin 6 OUT -> node 28
      makeWire('w5', term(28, 'E'), term(28, 'F'), 'green'), // Jump across trench for Rf
      makeWire('w6', rail('top-neg', 20), term(34, 'A'), 'black'),
    ],
    probes: [
      makeProbe('p1', 'psu-ch1-pos', rail('top-pos', 0)),
      makeProbe('p2', 'psu-ch1-neg', rail('top-neg', 0)),
      makeProbe('p3', 'psu-ch2-neg', rail('bot-neg', 0)),
      makeProbe('p4', 'fg-out', term(14, 'J')),
      makeProbe('p5', 'fg-gnd', rail('top-neg', 2)),
      makeProbe('p6', 'scope-ch1', term(14, 'I')),
      makeProbe('p7', 'scope-ch2', term(28, 'B')),
      makeProbe('p8', 'scope-gnd', rail('top-neg', 3)),
      makeProbe('p9', 'dmm-pos', term(21, 'I')), // Virtual ground check V(-) ≈ 0V
      makeProbe('p10', 'dmm-neg', rail('top-neg', 4)),
    ],
  };

  const def = createDefaultInstrumentConfig();
  return {
    id: 'exp-09-lm741-inverting',
    number: 9,
    title: 'LM741C 반전/비반전 증폭기 (±15V)',
    subtitle: '±15V · Ri=1.0kΩ, Rf=10kΩ (-10×) · 가상 접지 V(-)≈0V',
    expectedSummary: '이득 -10×, 위상차 180°, 가상 접지 V(-) ≈ 0V',
    circuit,
    instruments: baseInstruments({
      powerSupply: {
        ...def.powerSupply,
        enabled: true,
        trackingMode: 'dual-tracking',
        ch1: { enabled: true, voltageV: 15, currentLimitA: 1, inverted: false },
        ch2: { enabled: true, voltageV: 15, currentLimitA: 1, inverted: true },
      },
      functionGen: {
        ...def.functionGen,
        enabled: true,
        waveform: 'sine',
        frequencyHz: 1000,
        amplitudeVpp: 1.0,
        loadMode: 'high-z',
      },
    }),
  };
}

// ---------------------------------------------------------------------------
// 10. LM741C Inverting Integrator + Antiparallel Red/Green LEDs (4Vpp 1kHz Square)
// ---------------------------------------------------------------------------
function buildExp10(): LabPresetDefinition {
  // Ideal integrator ΔVout = Vin_pk * (T/2) / (Ri * Cf)
  // With Vin_pk = 2V (4Vpp square), T/2 = 0.5ms, Ri = 10kΩ, Cf = 0.022µF:
  // ΔVout = 2 * 0.5e-3 / (10e3 * 22e-9) = 4.545 Vpp triangle wave!
  const circuit: CircuitSnapshot = {
    schemaVersion: 1,
    projectName: 'Exp 10: LM741C 반전 적분기 + 적색/녹색 역병렬 LED',
    boards: [structuredClone(MAIN_BOARD)],
    components: [
      makeComp('u1', 'opamp-lm741c', 'U1', {
        '1': term(20, 'F'),
        '2': term(21, 'F'),
        '3': term(22, 'F'),
        '4': term(23, 'F'),
        '5': term(23, 'E'),
        '6': term(22, 'E'),
        '7': term(21, 'E'),
        '8': term(20, 'E'),
      }),
      makeComp('ri', 'resistor', 'Ri', { '1': term(14, 'H'), '2': term(21, 'H') }, { resistanceOhms: 10000 }),
      makeComp('cf', 'cap-ceramic', 'Cf', { '1': term(21, 'G'), '2': term(28, 'G') }, { capacitanceUf: 0.022 }),
      makeComp('rf', 'resistor', 'Rf', { '1': term(21, 'I'), '2': term(28, 'I') }, { resistanceOhms: 100000 }),
      // Series LED current limiting resistor (330Ω) + Red/Green antiparallel LEDs
      makeComp('rled', 'resistor', 'Rled', { '1': term(28, 'C'), '2': term(34, 'C') }, { resistanceOhms: 330 }),
      makeComp('ledr', 'led-5mm', 'D1', { A: term(34, 'D'), K: term(38, 'D') }, { color: 'red' }),
      makeComp('ledg', 'led-5mm', 'D2', { A: term(38, 'E'), K: term(34, 'E') }, { color: 'green' }),
      makeComp('gnd1', 'gnd-symbol', 'GND1', { gnd: rail('top-neg', 5) }),
    ],
    wires: [
      makeWire('w1', rail('top-pos', 10), term(21, 'A'), 'red'),
      makeWire('w2', rail('bot-neg', 10), term(23, 'J'), 'blue'),
      makeWire('w3', rail('top-neg', 12), term(22, 'J'), 'black'),
      makeWire('w4', term(22, 'B'), term(28, 'B'), 'green'),
      makeWire('w5', term(28, 'E'), term(28, 'F'), 'green'),
      makeWire('w6', rail('top-neg', 24), term(38, 'A'), 'black'),
    ],
    probes: [
      makeProbe('p1', 'psu-ch1-pos', rail('top-pos', 0)),
      makeProbe('p2', 'psu-ch1-neg', rail('top-neg', 0)),
      makeProbe('p3', 'psu-ch2-neg', rail('bot-neg', 0)),
      makeProbe('p4', 'fg-out', term(14, 'J')),
      makeProbe('p5', 'fg-gnd', rail('top-neg', 2)),
      makeProbe('p6', 'scope-ch1', term(14, 'I')),
      makeProbe('p7', 'scope-ch2', term(28, 'A')),
      makeProbe('p8', 'scope-gnd', rail('top-neg', 3)),
    ],
  };

  const def = createDefaultInstrumentConfig();
  return {
    id: 'exp-10-lm741-integrator-leds',
    number: 10,
    title: 'LM741C 반전 적분기 + 역병렬 LED',
    subtitle: '4Vpp 1kHz 사각파 · Ri=10kΩ, Cf=0.022µF, Rf=100kΩ + 적색/녹색 LED',
    expectedSummary: '삼각파 출력 ≈ 4.5Vpp, 위상차 ±90°, 적색/녹색 LED Vf 차이 확인',
    circuit,
    instruments: baseInstruments({
      powerSupply: {
        ...def.powerSupply,
        enabled: true,
        trackingMode: 'dual-tracking',
        ch1: { enabled: true, voltageV: 15, currentLimitA: 1, inverted: false },
        ch2: { enabled: true, voltageV: 15, currentLimitA: 1, inverted: true },
      },
      functionGen: {
        ...def.functionGen,
        enabled: true,
        waveform: 'square',
        frequencyHz: 1000,
        amplitudeVpp: 4.0,
        dutyCyclePct: 50,
        loadMode: 'high-z',
      },
    }),
  };
}

export const LAB_PRESETS: LabPresetDefinition[] = [
  buildExp1(),
  buildExp2(),
  buildExp3(),
  buildExp4(),
  buildExp5(),
  buildExp6(),
  buildExp7(),
  buildExp8(),
  buildExp9(),
  buildExp10(),
];
