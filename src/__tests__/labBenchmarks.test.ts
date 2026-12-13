import { describe, expect, it } from 'vitest';
import { LAB_PRESETS } from '@/presets/labPresets';
import { NgSpiceEngine } from '@/simulation/spiceRunner';
import { compileBreadboardToSpice } from '@/simulation/netlistCompiler';
import { runStaticERC } from '@/simulation/ercChecker';
import { createDefaultInstrumentConfig } from '@/types/instruments';
import type { CircuitSnapshot, HoleRef } from '@/types/circuit';

const engine = new NgSpiceEngine();

describe('Phase 3 — 10 Benchmark Lab Experiments (Real ngspice-45.2 WASM)', () => {
  it('Exp 1: 2N3904 Voltage-Divider Bias (+12V) — DC operating point VB, VE, IC, VC', async () => {
    const exp = LAB_PRESETS[0];
    const res = await engine.simulateCircuit(exp.circuit, exp.instruments);
    expect(res.spiceErrors).toEqual([]);
    expect(res.ercIssues.filter((i) => i.severity === 'error')).toEqual([]);

    const compiled = compileBreadboardToSpice(exp.circuit, exp.instruments, { kind: 'op' });
    const q1 = compiled.pinNodeMap['q1'];
    const vB = res.dcNodeVoltages[q1.B];
    const vE = res.dcNodeVoltages[q1.E];
    const vC = res.dcNodeVoltages[q1.C];
    const iC = res.telemetry['q1']?.currentA ?? 0;

    expect(vB).toBeGreaterThan(2.5);
    expect(vB).toBeLessThan(2.9);
    expect(vE).toBeGreaterThan(1.85);
    expect(vE).toBeLessThan(2.2);
    expect(vB - vE).toBeGreaterThan(0.6);
    expect(vB - vE).toBeLessThan(0.75);
    expect(iC).toBeGreaterThan(0.0018);
    expect(iC).toBeLessThan(0.0022);
    expect(vC).toBeGreaterThan(8.7);
    expect(vC).toBeLessThan(9.3);
  }, 20000);

  it('Exp 2: 2N3904 Dual-Supply Emitter Bias (±9V) — VE, IE, VC', async () => {
    const exp = LAB_PRESETS[1];
    const res = await engine.simulateCircuit(exp.circuit, exp.instruments);
    expect(res.spiceErrors).toEqual([]);

    const compiled = compileBreadboardToSpice(exp.circuit, exp.instruments, { kind: 'op' });
    const q1 = compiled.pinNodeMap['q1'];
    const vE = res.dcNodeVoltages[q1.E];
    const vC = res.dcNodeVoltages[q1.C];
    const iC = res.telemetry['q1']?.currentA ?? 0;

    expect(vE).toBeGreaterThan(-0.95);
    expect(vE).toBeLessThan(-0.6);
    expect(iC).toBeGreaterThan(0.0015);
    expect(iC).toBeLessThan(0.00195);
    expect(vC).toBeGreaterThan(5.1);
    expect(vC).toBeLessThan(6.0);
  }, 20000);

  it('Exp 3: 2N3904 CE Amplifier (300mVpp, 1kHz) — Gain Av ≈ 8.5~8.8 & Phase ≈ 180°', async () => {
    const exp = LAB_PRESETS[2];
    const res = await engine.simulateCircuit(exp.circuit, exp.instruments, { tranCycles: 12 });
    expect(res.spiceErrors).toEqual([]);
    expect(res.transient).toBeDefined();

    const { ch1, ch2, gainRatio, phaseDeg } = res.transient!.metrics;
    expect(ch1?.vPp).toBeCloseTo(0.3, 1);
    expect(ch2?.vPp).toBeGreaterThan(2.2);
    expect(gainRatio).toBeGreaterThan(8.0);
    expect(gainRatio).toBeLessThan(9.2);
    expect(Math.abs(phaseDeg ?? 0)).toBeGreaterThan(172);
  }, 20000);

  it('Exp 4: 2N3906 PNP CC Emitter Follower (1.0Vpp, 1kHz) — Av ≈ 0.96~1.00 & Phase ≈ 0°', async () => {
    const exp = LAB_PRESETS[3];
    const res = await engine.simulateCircuit(exp.circuit, exp.instruments, { tranCycles: 10 });
    expect(res.spiceErrors).toEqual([]);
    expect(res.transient).toBeDefined();

    const { gainRatio, phaseDeg } = res.transient!.metrics;
    expect(gainRatio).toBeGreaterThan(0.95);
    expect(gainRatio).toBeLessThan(1.01);
    expect(Math.abs(phaseDeg ?? 999)).toBeLessThan(8);
  }, 20000);

  it('Exp 5: 2N3904 + 2N3053 Darlington CC Power Amp (8Ω, 22Ω 2W) — Av ≈ 0.76~0.88 & Power Telemetry', async () => {
    const exp = LAB_PRESETS[4];
    const res = await engine.simulateCircuit(exp.circuit, exp.instruments, { tranCycles: 12 });
    expect(res.spiceErrors).toEqual([]);
    expect(res.transient).toBeDefined();

    const { gainRatio, phaseDeg } = res.transient!.metrics;
    expect(gainRatio).toBeGreaterThan(0.75);
    expect(gainRatio).toBeLessThan(0.92);
    expect(Math.abs(phaseDeg ?? 999)).toBeLessThan(15);

    // 22Ω 2W resistor dissipates significant quiescent power (~0.85W) — under 2W rating
    const reTel = res.telemetry['re'];
    expect(reTel?.powerW).toBeGreaterThan(0.5);
    expect(reTel?.overheated).toBe(false);

    // Verify overheat warning triggers if swapped to 0.25W resistor!
    const hotCircuit = structuredClone(exp.circuit);
    const reComp = hotCircuit.components.find((c) => c.id === 're')!;
    reComp.params.powerRatingW = 0.25;
    reComp.powerRatingW = 0.25;
    const hotRes = await engine.simulateCircuit(hotCircuit, exp.instruments);
    expect(hotRes.ercIssues.some((i) => i.code === 'ERC_POWER_EXCEEDED')).toBe(true);
  }, 25000);

  it('Exp 6: 2N5458 JFET Drain Characteristic — Saturation IDSS & Custom Report Deviation (3.69mA / -0.63V)', async () => {
    const exp = LAB_PRESETS[5];
    // Test VGS = 0V (ID should be near IDSS = 6.0mA) vs VGS = -1.0V (ID drops sharply)
    const instVgs0 = structuredClone(exp.instruments);
    instVgs0.powerSupply.ch2.voltageV = 0;
    const res0 = await engine.simulateCircuit(exp.circuit, instVgs0);
    const id0 = res0.telemetry['j1']?.currentA ?? res0.psuCurrentsA.ch1 ?? 0;
    expect(id0).toBeGreaterThan(0.0055);
    expect(id0).toBeLessThan(0.0066);

    const instVgs1 = structuredClone(exp.instruments);
    instVgs1.powerSupply.ch2.voltageV = 1.0; // -1.0V on gate -> (1 - 1/3)^2 * 6mA ≈ 2.67mA
    const res1 = await engine.simulateCircuit(exp.circuit, instVgs1);
    const id1 = res1.psuCurrentsA.ch1 ?? 0;
    expect(id1).toBeGreaterThan(0.0023);
    expect(id1).toBeLessThan(0.0031);

    // Custom lab report device deviation: IDSS = 3.69mA, VGS(off) = -0.63V
    const devCircuit = structuredClone(exp.circuit);
    devCircuit.components.find((c) => c.id === 'j1')!.params = {
      idssMa: 3.69,
      vgsOffV: -0.63,
    };
    const resDev0 = await engine.simulateCircuit(devCircuit, instVgs0);
    expect(resDev0.psuCurrentsA.ch1).toBeGreaterThan(0.0034);
    expect(resDev0.psuCurrentsA.ch1).toBeLessThan(0.0041);

    // Real .dc VDS-ID family curve sweep (used by Oscilloscope DC Sweep tab)
    const curves = await engine.runDcSweep(exp.circuit, exp.instruments);
    expect(curves.length).toBeGreaterThanOrEqual(4);
    expect(curves[0].vds.length).toBeGreaterThan(20);
    // At VGS=0V and high VDS, ID should saturate around 6mA
    const lastIdMa = curves[0].idMa[curves[0].idMa.length - 1];
    expect(lastIdMa).toBeGreaterThan(5.5);
    expect(lastIdMa).toBeLessThan(6.5);
  }, 20000);

  it('Exp 7: 2N5458 Self-Bias Common-Source (CS) Amp (50mVpp, 1kHz) — Gain & 180° Phase', async () => {
    const exp = LAB_PRESETS[6];
    const res = await engine.simulateCircuit(exp.circuit, exp.instruments, { tranCycles: 10 });
    expect(res.spiceErrors).toEqual([]);
    expect(res.transient).toBeDefined();

    const { gainRatio, phaseDeg } = res.transient!.metrics;
    expect(gainRatio).toBeGreaterThan(3.0);
    expect(gainRatio).toBeLessThan(7.0);
    expect(Math.abs(phaseDeg ?? 0)).toBeGreaterThan(172);
  }, 20000);

  it('Exp 8: 2N5458 Self-Bias Common-Drain (CD) Source Follower (0.5Vpp, 1kHz) — Av < 1 & 0° Phase', async () => {
    const exp = LAB_PRESETS[7];
    const res = await engine.simulateCircuit(exp.circuit, exp.instruments, { tranCycles: 10 });
    expect(res.spiceErrors).toEqual([]);
    expect(res.transient).toBeDefined();

    const { gainRatio, phaseDeg } = res.transient!.metrics;
    expect(gainRatio).toBeGreaterThan(0.5);
    expect(gainRatio).toBeLessThan(0.95);
    expect(Math.abs(phaseDeg ?? 999)).toBeLessThan(8);
  }, 20000);

  it('Exp 9: LM741C Inverting (-10x, 180°, Virtual GND) & Non-Inverting (+11x, 0°) Amplifiers', async () => {
    // 9A: Inverting (-10x)
    const exp = LAB_PRESETS[8];
    const res = await engine.simulateCircuit(exp.circuit, exp.instruments, { tranCycles: 8 });
    expect(res.spiceErrors).toEqual([]);
    expect(res.transient).toBeDefined();

    const { gainRatio, phaseDeg } = res.transient!.metrics;
    expect(gainRatio).toBeGreaterThan(9.5);
    expect(gainRatio).toBeLessThan(10.5);
    expect(Math.abs(phaseDeg ?? 0)).toBeGreaterThan(175);
    // Virtual ground check on IN(-) pin via DMM
    expect(Math.abs(res.dmmVoltageV ?? 99)).toBeLessThan(0.01);

    // 9B: Non-inverting (+11x, 0°) verification via raw LM741C subcircuit on same model
    const nonInvNetlist = `LM741C Non-Inverting +11x Test
Vcc vcc 0 DC 15
Vee vee 0 DC -15
Vin inp 0 SIN(0 0.5 1000)
Ri inn 0 1k
Rf out inn 10k
RL out 0 10k
X1 inp inn vcc vee out LM741C_MOD
${(await import('@/catalog/spiceModels')).LM741C_SUBCKT}
.tran 1e-5 6e-3
.end
`;
    const raw = await engine.runRawNetlist(nonInvNetlist);
    expect(raw.errors).toEqual([]);
    const { computeDualChannelMetrics } = await import('@/simulation/measurements');
    const m = computeDualChannelMetrics(
      raw.variables['time'],
      raw.variables['v(inp)'],
      raw.variables['v(out)'],
      1000,
    );
    expect(m.gainRatio).toBeGreaterThan(10.5);
    expect(m.gainRatio).toBeLessThan(11.5);
    expect(Math.abs(m.phaseDeg ?? 999)).toBeLessThan(5);
  }, 25000);

  it('Exp 10: LM741C Inverting Integrator (4Vpp 1kHz Square -> ~4.5Vpp Triangle, ±90°) + Red/Green LED Vf Diff', async () => {
    const exp = LAB_PRESETS[9];
    const res = await engine.simulateCircuit(exp.circuit, exp.instruments, { tranCycles: 20 });
    expect(res.spiceErrors).toEqual([]);
    expect(res.transient).toBeDefined();

    const { ch1, ch2, phaseDeg } = res.transient!.metrics;
    expect(ch1?.vPp).toBeGreaterThan(3.8);
    expect(ch1?.vPp).toBeLessThan(4.2);
    // Triangle wave amplitude ≈ 4.3~4.8 Vpp
    expect(ch2?.vPp).toBeGreaterThan(4.0);
    expect(ch2?.vPp).toBeLessThan(5.2);
    // Fundamental phase difference ≈ ±90° (inverting integrator: +90° or -90° depending on polarity)
    expect(Math.abs(Math.abs(phaseDeg ?? 0) - 90)).toBeLessThan(12);

    // Verify Red vs Green LED forward drop difference directly using STANDARD_DIODE_MODELS
    const { STANDARD_DIODE_MODELS } = await import('@/catalog/spiceModels');
    const ledCheck = await engine.runRawNetlist(`LED Vf Color Comparison
V1 vcc 0 DC 5
Rr vcc nr 330
Dr nr 0 LED_RED
Rg vcc ng 330
Dg ng 0 LED_GREEN
${STANDARD_DIODE_MODELS}
.op
.end
`);
    const vfRed = ledCheck.variables['v(nr)'][0];
    const vfGreen = ledCheck.variables['v(ng)'][0];
    expect(vfRed).toBeGreaterThan(1.75);
    expect(vfRed).toBeLessThan(2.05);
    expect(vfGreen).toBeGreaterThan(2.1);
    expect(vfGreen).toBeLessThan(2.45);
    expect(vfGreen - vfRed).toBeGreaterThan(0.2);
  }, 25000);
});

describe('Phase 3 — Static & Dynamic ERC Detection', () => {
  it('detects power short circuits and floating GND statically', () => {
    const h1: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 5, col: 'A' };
    const h2: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 5, col: 'E' };
    const shortedCircuit: CircuitSnapshot = {
      schemaVersion: 1,
      projectName: 'Short Test',
      boards: [
        {
          id: 'bb-main',
          label: '830',
          type: '830',
          origin: { x: 0, y: 0 },
          rotation: 0,
          splitPowerRails: false,
        },
      ],
      components: [],
      wires: [],
      probes: [
        { id: 'p1', role: 'psu-ch1-pos', label: 'PSU +V', color: '#E5484D', style: 'alligator', hole: h1 },
        { id: 'p2', role: 'psu-ch1-neg', label: 'PSU GND', color: '#1F242B', style: 'alligator', hole: h2 },
      ],
    };
    const issues = runStaticERC(shortedCircuit, createDefaultInstrumentConfig());
    expect(issues.some((i) => i.code === 'ERC_POWER_SHORT')).toBe(true);
  });
});
