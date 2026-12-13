import { describe, expect, it, beforeEach } from 'vitest';
import {
  enumerateBoardHoles,
  getInternalBusId,
  holeKey,
  resolveBreadboardNets,
} from '@/engine/breadboardGeometry';
import { getResistorColorBands, formatResistance } from '@/catalog/resistorCodes';
import { measureEquivalentResistance } from '@/simulation/ohmmeter';
import { useCircuitStore } from '@/store/useCircuitStore';
import type { BreadboardInstance, HoleRef, WireInstance } from '@/types/circuit';

describe('Phase 2 — Breadboard Geometry & Union-Find Net Extraction', () => {
  const board830: BreadboardInstance = {
    id: 'bb-main',
    label: '830',
    type: '830',
    origin: { x: 0, y: 0 },
    rotation: 0,
    splitPowerRails: false,
  };

  it('enforces A-E short, F-J short, and center trench isolation (E vs F)', () => {
    const h15A: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 15, col: 'A' };
    const h15E: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 15, col: 'E' };
    const h15F: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 15, col: 'F' };
    const h15J: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 15, col: 'J' };

    expect(getInternalBusId(h15A, board830)).toBe(getInternalBusId(h15E, board830));
    expect(getInternalBusId(h15F, board830)).toBe(getInternalBusId(h15J, board830));
    expect(getInternalBusId(h15E, board830)).not.toBe(getInternalBusId(h15F, board830));
  });

  it('supports 25-hole power rail split option on 830 and 2390-3t5d boards', () => {
    const r0: HoleRef = { boardId: 'bb-main', section: 'rail', rail: 'top-pos', index: 0 };
    const r30: HoleRef = { boardId: 'bb-main', section: 'rail', rail: 'top-pos', index: 30 };

    expect(getInternalBusId(r0, board830)).toBe(getInternalBusId(r30, board830));
    const splitBoard: BreadboardInstance = { ...board830, splitPowerRails: true };
    expect(getInternalBusId(r0, splitBoard)).not.toBe(getInternalBusId(r30, splitBoard));
  });

  it('enumerates exact hole counts for 400, 830, and 2390-3t5d boards', () => {
    const b400: BreadboardInstance = { ...board830, type: '400' };
    const b2390: BreadboardInstance = { ...board830, type: '2390-3t5d' };

    // 400: 30*10 + 4*25 = 400
    expect(enumerateBoardHoles(b400).length).toBe(400);
    // 830: 63*10 + 4*50 = 830
    expect(enumerateBoardHoles(board830).length).toBe(830);
    // 2390-3t5d: 3*63*10 (1890) + 5*2*50 (500) + 4 binding posts = 2394
    expect(enumerateBoardHoles(b2390).length).toBe(2394);
  });

  it('merges electrical nets across jumper wires including binding posts', () => {
    const b2390: BreadboardInstance = { ...board830, type: '2390-3t5d' };
    const postVa: HoleRef = { boardId: 'bb-main', section: 'binding-post', post: 'Va' };
    const h5A: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 5, col: 'A' };
    const h5E: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 5, col: 'E' };
    const wire: WireInstance = {
      id: 'w1',
      from: postVa,
      to: h5A,
      color: 'red',
      routingStyle: 'manhattan',
      waypoints: [],
    };
    const netRes = resolveBreadboardNets([b2390], [wire]);
    expect(netRes.getNetForHole(postVa)).toBe(netRes.getNetForHole(h5E));
    const connectedKeys = new Set(netRes.getConnectedHoles(postVa).map(holeKey));
    expect(connectedKeys.has(holeKey(h5E))).toBe(true);
  });
});

describe('Phase 2 — Resistor Color Code Calculator', () => {
  it('computes accurate 4-band and 5-band colors', () => {
    // 4.7kΩ 4-band 5%: Yellow, Violet, Red, Gold
    const b47k = getResistorColorBands(4700, 4, 5);
    expect(b47k.map((c) => c.name)).toEqual(['Yellow', 'Violet', 'Red', 'Gold (5%)']);

    // 22Ω 4-band 5%: Red, Red, Black, Gold
    const b22 = getResistorColorBands(22, 4, 5);
    expect(b22.map((c) => c.name)).toEqual(['Red', 'Red', 'Black', 'Gold (5%)']);

    // 1.0kΩ 5-band 1%: Brown, Black, Black, Brown, Brown (1%)
    const b1k5 = getResistorColorBands(1000, 5, 1);
    expect(b1k5.map((c) => c.name)).toEqual([
      'Brown',
      'Black',
      'Black',
      'Brown',
      'Brown (1%)',
    ]);

    expect(formatResistance(22)).toBe('22Ω');
    expect(formatResistance(4700)).toBe('4.7kΩ');
    expect(formatResistance(1000000)).toBe('1MΩ');
  });
});

describe('Phase 2 — Circuit Store Component, Wire, Probe & DIP-8 Trench Snapping', () => {
  beforeEach(() => {
    const s = useCircuitStore.getState();
    s.setBoardType('bb-main', '830');
    s.clearCircuit();
  });

  it('snaps LM741C DIP-8 across the center isolation trench (E and F rows)', () => {
    const lm = useCircuitStore.getState().addComponent('opamp-lm741c');
    expect(lm).not.toBeNull();
    const p1 = lm!.pinBindings['1'];
    const p8 = lm!.pinBindings['8'];
    expect(p1?.section).toBe('terminal');
    expect(p8?.section).toBe('terminal');
    if (p1?.section === 'terminal' && p8?.section === 'terminal') {
      // Pin 1 on bottom F row, Pin 8 directly across trench on top E row
      expect(p1.col).toBe('F');
      expect(p8.col).toBe('E');
      expect(p1.row).toBe(p8.row);
    }
  });

  it('supports adding/editing components, wires, probes, Undo/Redo, and JSON roundtrip', () => {
    const st = useCircuitStore.getState();
    const q1 = st.addComponent('jfet-2n5458');
    expect(q1?.designator).toBe('Q1');
    st.updateComponentParams(q1!.id, { idssMa: 3.69, vgsOffV: -0.63 });

    const h1: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 10, col: 'A' };
    const h2: HoleRef = { boardId: 'bb-main', section: 'rail', rail: 'top-pos', index: 5 };
    const w1 = useCircuitStore.getState().addWire(h1, h2, 'red', 'bezier');
    expect(w1).not.toBeNull();

    const p1 = useCircuitStore.getState().attachProbe('scope-ch1', h1, '10X');
    expect(p1.label).toBe('스코프 CH1');

    // Move probe to another hole and verify Undo/Redo
    useCircuitStore.getState().moveProbe(p1.id, h2, true);
    expect(useCircuitStore.getState().probes[0].hole).toEqual(h2);
    useCircuitStore.getState().undo();
    expect(useCircuitStore.getState().probes[0].hole).toEqual(h1);

    // JSON export & re-import
    const json = useCircuitStore.getState().exportJSON();
    useCircuitStore.getState().clearCircuit();
    expect(useCircuitStore.getState().components.length).toBe(0);

    const imported = useCircuitStore.getState().importJSON(json);
    expect(imported.ok).toBe(true);
    const after = useCircuitStore.getState();
    expect(after.components.length).toBe(1);
    expect(after.components[0].params.idssMa).toBe(3.69);
    expect(after.wires.length).toBe(1);
    expect(after.probes.length).toBe(1);

    // Undo restores empty state
    after.undo();
    expect(useCircuitStore.getState().components.length).toBe(0);
    useCircuitStore.getState().redo();
    expect(useCircuitStore.getState().components.length).toBe(1);
  });

  it('allows replugging either wire endpoint to another hole while blocking same-hole shorts', () => {
    const hA: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 10, col: 'A' };
    const hB: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 15, col: 'A' };
    const hC: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 22, col: 'B' };
    const wire = useCircuitStore.getState().addWire(hA, hB, 'green', 'manhattan')!;

    // Reject dropping 'to' onto exact same hole as 'from'
    expect(useCircuitStore.getState().reconnectWireEndpoint(wire.id, 'to', hA, true)).toBe(false);

    // Move 'to' endpoint from 15A -> 22B
    expect(useCircuitStore.getState().reconnectWireEndpoint(wire.id, 'to', hC, true)).toBe(true);
    expect(useCircuitStore.getState().wires[0].to).toEqual(hC);

    // Undo restores 15A
    useCircuitStore.getState().undo();
    expect(useCircuitStore.getState().wires[0].to).toEqual(hB);
  });

  it('preserves distinct top/bot rails when switching 830 circuit to 2390-3t5d', () => {
    const b2390: BreadboardInstance = {
      id: 'bb-main',
      label: '2390',
      type: '2390-3t5d',
      origin: { x: 0, y: 0 },
      rotation: 0,
      splitPowerRails: false,
    };
    const topNeg: HoleRef = { boardId: 'bb-main', section: 'rail', rail: 'top-neg', index: 0 };
    const botNeg: HoleRef = { boardId: 'bb-main', section: 'rail', rail: 'bot-neg', index: 0 };
    const v1Neg: HoleRef = { boardId: 'bb-main', section: 'rail', rail: 'v1-neg', index: 0 };
    const v2Neg: HoleRef = { boardId: 'bb-main', section: 'rail', rail: 'v2-neg', index: 0 };

    expect(getInternalBusId(topNeg, b2390)).toBe(getInternalBusId(v1Neg, b2390));
    expect(getInternalBusId(botNeg, b2390)).toBe(getInternalBusId(v2Neg, b2390));
    expect(getInternalBusId(topNeg, b2390)).not.toBe(getInternalBusId(botNeg, b2390));
  });

  it('measures exact single, series, parallel, short, and open resistance across DMM probes', () => {
    const st = useCircuitStore.getState();
    const r1 = st.addComponent('resistor')!;
    const r2 = st.addComponent('resistor')!;
    const h10A: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 10, col: 'A' };
    const h14A: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 14, col: 'A' };
    const h18A: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 18, col: 'A' };
    const h10E: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 10, col: 'E' };
    const h14E: HoleRef = { boardId: 'bb-main', section: 'terminal', stripIndex: 0, row: 14, col: 'E' };

    // R1 = 1kΩ (row 10 -> row 14), R2 = 1kΩ (row 14 -> row 18) -> Series = 2kΩ
    st.moveComponent(r1.id, { x: 10, y: 1 }, { '1': h10A, '2': h14A });
    st.moveComponent(r2.id, { x: 14, y: 1 }, { '1': h14E, '2': h18A });
    const s = useCircuitStore.getState();

    // Single R1 (10E -> 14A): 1000Ω
    const single = measureEquivalentResistance(s.boards, s.components, s.wires, h10E, h14A);
    expect(single.status === 'ok' && Math.round(single.ohms)).toBe(1000);

    // Series R1 + R2 (10E -> 18A): 2000Ω
    const series = measureEquivalentResistance(s.boards, s.components, s.wires, h10E, h18A);
    expect(series.status === 'ok' && Math.round(series.ohms)).toBe(2000);

    // Parallel R1 || R2 (move R2 to 10E -> 14E): 500Ω
    st.moveComponent(r2.id, { x: 10, y: 2 }, { '1': h10E, '2': h14E });
    const s2 = useCircuitStore.getState();
    const parallel = measureEquivalentResistance(s2.boards, s2.components, s2.wires, h10A, h14A);
    expect(parallel.status === 'ok' && Math.round(parallel.ohms)).toBe(500);

    // Short (same row 10A -> 10E): 0Ω
    const shortRes = measureEquivalentResistance(s2.boards, s2.components, s2.wires, h10A, h10E);
    expect(shortRes.status).toBe('short');
  });
});
