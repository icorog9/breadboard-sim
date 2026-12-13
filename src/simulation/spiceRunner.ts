import { Simulation } from 'eecircuit-engine';
import type { RealDataType, ResultType } from 'eecircuit-engine';
import {
  compileBreadboardToSpice,
  type CompiledNetlist,
  type SpiceAnalysisCommand,
} from '@/simulation/netlistCompiler';
import {
  runDynamicERC,
  runStaticERC,
  type PostSimComponentTelemetry,
} from '@/simulation/ercChecker';
import {
  computeDualChannelMetrics,
  type DualChannelMetrics,
} from '@/simulation/measurements';
import type { CircuitSnapshot } from '@/types/circuit';
import type { InstrumentRuntimeConfig } from '@/types/instruments';
import type { ERCIssue } from '@/types/simulation';

export interface ParsedSpiceTable {
  header: string;
  variables: Record<string, number[]>;
  errors: string[];
}

export interface DcSweepCurve {
  vgLabel: string;
  vds: number[];
  idMa: number[];
}

export interface FullSimulationOutput {
  engineMode: 'ngspice-wasm';
  elapsedMs: number;
  netlistOp: string;
  netlistTran?: string;
  /** DC Operating point node voltages: nodeName (lowercase) -> Volts */
  dcNodeVoltages: Record<string, number>;
  /** Power supply real-time delivered current (Amps, positive = sourcing) */
  psuCurrentsA: { ch1: number | null; ch2: number | null };
  /** DMM differential DC voltage & AC RMS voltage if dmm probes are attached */
  dmmVoltageV: number | null;
  dmmAcVoltageV: number | null;
  /** Transient time-domain waveform vectors (if FG active or tran requested) */
  transient?: {
    time: number[];
    ch1: number[] | null;
    ch2: number[] | null;
    nodeSeries: Record<string, number[]>;
    metrics: DualChannelMetrics;
  };
  /** Static + Dynamic ERC issues */
  ercIssues: ERCIssue[];
  /** Per-component power, current, polarity, LED brightness telemetry */
  telemetry: Record<string, PostSimComponentTelemetry>;
  /** Raw ngspice stderr messages if any */
  spiceErrors: string[];
}

export function extractRealVariables(res: ResultType): Record<string, number[]> {
  const map: Record<string, number[]> = {};
  if (!res || !Array.isArray(res.data)) return map;
  if (res.dataType === 'real') {
    for (const col of res.data as RealDataType[]) {
      map[col.name.toLowerCase()] = col.values;
    }
  } else {
    // Complex data (e.g., .ac): store magnitude
    for (const col of res.data) {
      map[col.name.toLowerCase()] = col.values.map((c) => Math.hypot(c.real, c.img));
    }
  }
  return map;
}

/**
 * Reusable ngspice-45.2 WASM session wrapper.
 * Instantiates ngspice once and reuses it across fast consecutive simulations.
 */
export class NgSpiceEngine {
  private sim: Simulation | null = null;
  private startPromise: Promise<void> | null = null;

  async ensureStarted(): Promise<void> {
    if (this.sim?.isInitialized()) return;
    if (!this.startPromise) {
      this.sim = new Simulation();
      this.startPromise = this.sim.start();
    }
    await this.startPromise;
  }

  async runRawNetlist(netlist: string): Promise<ParsedSpiceTable> {
    await this.ensureStarted();
    const sim = this.sim!;
    sim.setNetList(netlist);
    const res = await sim.runSim();
    return {
      header: res.header,
      variables: extractRealVariables(res),
      errors: sim
        .getError()
        .filter((e) => {
          const t = e.trim();
          return t.length > 0 && !t.startsWith('Note:');
        }),
    };
  }

  /**
   * Executes complete breadboard simulation:
   * 1. Static ERC check (aborts on fatal power short or floating GND)
   * 2. .op DC Operating Point analysis -> node voltages, PSU currents, DMM voltage, Dynamic ERC
   * 3. .tran Transient analysis (when Function Generator is enabled) -> CH1/CH2 waveforms & metrics
   */
  async simulateCircuit(
    circuit: CircuitSnapshot,
    instruments: InstrumentRuntimeConfig,
    options?: { forceTransient?: boolean; tranCycles?: number },
  ): Promise<FullSimulationOutput> {
    const t0 = performance.now();
    const staticIssues = runStaticERC(circuit, instruments);
    const hasBlockingError = staticIssues.some(
      (i) =>
        i.code === 'ERC_POWER_SHORT' ||
        i.code === 'ERC_SOURCE_SHORT' ||
        i.code === 'ERC_FLOATING_GND' ||
        i.code === 'ERC_OPAMP_POWER_SHORT',
    );

    const compiledOp: CompiledNetlist = compileBreadboardToSpice(circuit, instruments, {
      kind: 'op',
    });

    if (hasBlockingError || circuit.components.length === 0) {
      return {
        engineMode: 'ngspice-wasm',
        elapsedMs: performance.now() - t0,
        netlistOp: compiledOp.netlist,
        dcNodeVoltages: {},
        psuCurrentsA: { ch1: null, ch2: null },
        dmmVoltageV: null,
        dmmAcVoltageV: null,
        ercIssues: staticIssues,
        telemetry: {},
        spiceErrors: [],
      };
    }

    // 1. Run DC Operating Point (.op)
    const opRes = await this.runRawNetlist(compiledOp.netlist);
    const dcNodeVoltages: Record<string, number> = { '0': 0 };
    for (const [varName, vals] of Object.entries(opRes.variables)) {
      if (varName.startsWith('v(') && varName.endsWith(')') && vals.length > 0) {
        const node = varName.slice(2, -1);
        dcNodeVoltages[node] = vals[0];
      }
    }

    // Extract PSU currents (SPICE convention: current entering + terminal is negative when sourcing)
    const getBranchI = (srcName?: string): number | null => {
      if (!srcName) return null;
      const key = `i(${srcName.toLowerCase()})`;
      const arr = opRes.variables[key];
      if (!arr || arr.length === 0) return null;
      return -arr[0];
    };

    const psuCurrentsA = {
      ch1: getBranchI(compiledOp.psuSources.ch1),
      ch2: getBranchI(compiledOp.psuSources.ch2),
    };

    // Extract BJT collector currents & LED currents from 0V sensing sources
    const bjtCollectorCurrentsA: Record<string, number> = {};
    const ledCurrentsA: Record<string, number> = {};
    for (const [compId, senseSrc] of Object.entries(compiledOp.senseSourceMap)) {
      const arr = opRes.variables[`i(${senseSrc})`];
      if (arr && arr.length > 0) {
        if (senseSrc.startsWith('vl_')) {
          ledCurrentsA[compId] = arr[0];
        } else {
          bjtCollectorCurrentsA[compId] = arr[0];
        }
      }
    }

    // DMM differential DC voltage
    let dmmVoltageV: number | null = null;
    const dmmPos = compiledOp.probeNodeMap['dmm-pos'];
    const dmmNeg = compiledOp.probeNodeMap['dmm-neg'];
    if (dmmPos && dmmNeg) {
      dmmVoltageV = (dcNodeVoltages[dmmPos] ?? 0) - (dcNodeVoltages[dmmNeg] ?? 0);
    } else if (dmmPos) {
      dmmVoltageV = dcNodeVoltages[dmmPos] ?? 0;
    }

    // Dynamic ERC
    const { issues: dynIssues, telemetry } = runDynamicERC(
      circuit.components,
      dcNodeVoltages,
      compiledOp.pinNodeMap,
      bjtCollectorCurrentsA,
      ledCurrentsA,
    );

    const allSpiceErrors = [...opRes.errors];
    let netlistTran: string | undefined;
    let transient: FullSimulationOutput['transient'];
    let dmmAcVoltageV: number | null = null;

    // 2. Run Transient Analysis (.tran) if Function Generator is enabled
    const shouldRunTran =
      Boolean(options?.forceTransient) ||
      (instruments.functionGen.enabled && Boolean(compiledOp.probeNodeMap['fg-out']));

    if (shouldRunTran) {
      const freq = Math.max(1, instruments.functionGen.frequencyHz);
      const period = 1 / freq;
      const cycles = options?.tranCycles ?? 16;
      const tstop = Math.max(period * cycles, instruments.oscilloscope.timePerDivSec * 10);
      const tstep = Math.min(period / 80, tstop / 1000);

      const tranCmd: SpiceAnalysisCommand = { kind: 'tran', tstep, tstop };
      const compiledTran = compileBreadboardToSpice(circuit, instruments, tranCmd);
      netlistTran = compiledTran.netlist;

      const tranRes = await this.runRawNetlist(compiledTran.netlist);
      allSpiceErrors.push(...tranRes.errors);

      const time = tranRes.variables['time'] ?? [];
      const nodeSeries: Record<string, number[]> = {};
      for (const [k, vals] of Object.entries(tranRes.variables)) {
        if (k.startsWith('v(') && k.endsWith(')')) {
          nodeSeries[k.slice(2, -1)] = vals;
        }
      }

      const resolveProbeSeries = (role: string): number[] | null => {
        const node = compiledTran.probeNodeMap[role];
        if (!node) return null;
        if (node === '0') return new Array(time.length).fill(0);
        return nodeSeries[node.toLowerCase()] ?? null;
      };

      const ch1 = resolveProbeSeries('scope-ch1');
      const ch2 = resolveProbeSeries('scope-ch2');
      const metrics = computeDualChannelMetrics(time, ch1, ch2, freq);

      // Compute AC RMS across DMM probes if attached
      const dmmPosSeries = resolveProbeSeries('dmm-pos');
      const dmmNegSeries = resolveProbeSeries('dmm-neg');
      if (dmmPosSeries && time.length > 4) {
        const diff = dmmPosSeries.map((v, i) => v - (dmmNegSeries ? dmmNegSeries[i] : 0));
        const dmmMeas = computeDualChannelMetrics(time, diff, null, freq);
        dmmAcVoltageV = dmmMeas.ch1?.vRmsAc ?? null;
      }

      transient = {
        time,
        ch1,
        ch2,
        nodeSeries,
        metrics,
      };
    }

    return {
      engineMode: 'ngspice-wasm',
      elapsedMs: performance.now() - t0,
      netlistOp: compiledOp.netlist,
      netlistTran,
      dcNodeVoltages,
      psuCurrentsA,
      dmmVoltageV,
      dmmAcVoltageV,
      transient,
      ercIssues: [...staticIssues, ...dynIssues],
      telemetry,
      spiceErrors: allSpiceErrors,
    };
  }

  /**
   * Executes real ngspice .dc sweep on the active circuit (e.g. 2N5458 JFET Vds-Id family curves
   * across Vgg = 0V, -0.5V, -1.0V, -1.5V using actual component parameters on the board).
   */
  async runDcSweep(
    circuit: CircuitSnapshot,
    instruments: InstrumentRuntimeConfig,
  ): Promise<DcSweepCurve[]> {
    const curves: DcSweepCurve[] = [];
    const jfet = circuit.components.find((c) => c.catalogId === 'jfet-2n5458');
    const vgsSteps = jfet
      ? [0, -0.25, -0.5, -1.0, -1.5].filter((v) => v > Number(jfet.params.vgsOffV ?? -3.0) + 0.05)
      : [0, -0.5, -1.0];

    for (const vgs of vgsSteps) {
      const instCopy: InstrumentRuntimeConfig = structuredClone(instruments);
      instCopy.powerSupply.enabled = true;
      instCopy.powerSupply.ch1.enabled = true;
      instCopy.powerSupply.ch2.enabled = true;
      instCopy.powerSupply.trackingMode = 'independent';
      instCopy.powerSupply.ch2.voltageV = Math.abs(vgs);
      instCopy.powerSupply.ch2.inverted = true;

      const compiled = compileBreadboardToSpice(circuit, instCopy, {
        kind: 'dc',
        sourceName: 'Vpsu1',
        start: 0,
        stop: 12,
        step: 0.25,
      });
      if (!compiled.psuSources.ch1) continue;

      const res = await this.runRawNetlist(compiled.netlist);
      const sweepX = res.variables['v(v-sweep)'] ?? res.variables['v-sweep'] ?? [];
      const iPsu = res.variables['i(vpsu1)'] ?? [];
      if (sweepX.length > 0 && iPsu.length === sweepX.length) {
        curves.push({
          vgLabel: `VGS = ${vgs.toFixed(2)}V`,
          vds: sweepX,
          idMa: iPsu.map((val) => Math.max(0, -val * 1000)),
        });
      }
    }
    return curves;
  }
}
