import { resolveBreadboardNets } from '@/engine/breadboardGeometry';
import type { BreadboardInstance, HoleRef, PlacedComponent, WireInstance } from '@/types/circuit';

export type OhmmeterResult =
  | { status: 'ok'; ohms: number }
  | { status: 'short'; ohms: 0 }
  | { status: 'open' };

/**
 * Exact DC equivalent resistance (R_eq) solver between two breadboard holes
 * using Modified Nodal Analysis (inject 1A at posNode, ground negNode, solve G*V = I).
 * Supports single resistors, series/parallel/bridge networks, potentiometers, speakers,
 * switches, and LDRs instantly (<0.1ms) without requiring power to be on.
 */
export function measureEquivalentResistance(
  boards: BreadboardInstance[],
  components: PlacedComponent[],
  wires: WireInstance[],
  posHole: HoleRef,
  negHole: HoleRef,
): OhmmeterResult {
  const netRes = resolveBreadboardNets(boards, wires);
  const posNet = netRes.getNetForHole(posHole);
  const negNet = netRes.getNetForHole(negHole);
  if (!posNet || !negNet) return { status: 'open' };
  if (posNet === negNet) return { status: 'short', ohms: 0 };

  // Collect all resistive branches (netA, netB, resistanceOhms)
  const edges: { a: string; b: string; r: number }[] = [];
  const addBranch = (h1: HoleRef | null | undefined, h2: HoleRef | null | undefined, r: number) => {
    if (!h1 || !h2 || r <= 0 || !Number.isFinite(r)) return;
    const a = netRes.getNetForHole(h1);
    const b = netRes.getNetForHole(h2);
    if (a && b && a !== b) {
      edges.push({ a, b, r });
    }
  };

  for (const comp of components) {
    switch (comp.catalogId) {
      case 'resistor':
      case 'resistor-power-22':
        addBranch(comp.pinBindings['1'], comp.pinBindings['2'], Number(comp.params.resistanceOhms ?? 1000));
        break;
      case 'potentiometer': {
        const total = Math.max(1, Number(comp.params.resistanceOhms ?? 10000));
        const wiper = Math.max(0.001, Math.min(0.999, Number(comp.params.wiperPosition ?? 0.5)));
        addBranch(comp.pinBindings['1'], comp.pinBindings['2'], total * wiper);
        addBranch(comp.pinBindings['2'], comp.pinBindings['3'], total * (1 - wiper));
        break;
      }
      case 'speaker-8ohm':
        addBranch(comp.pinBindings.pos, comp.pinBindings.neg, Number(comp.params.impedanceOhms ?? 8));
        break;
      case 'switch-tact':
        if (comp.params.closed) {
          addBranch(comp.pinBindings['1'], comp.pinBindings['2'], 0.05);
        }
        break;
      case 'sensor-ldr': {
        const lux = Math.max(1, Number(comp.params.lux ?? 500));
        addBranch(comp.pinBindings['1'], comp.pinBindings['2'], Math.max(100, 500000 / lux));
        break;
      }
      default:
        break;
    }
  }

  // BFS from posNet to find connected component & verify negNet is reachable
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    if (!adj.has(e.a)) adj.set(e.a, []);
    if (!adj.has(e.b)) adj.set(e.b, []);
    adj.get(e.a)!.push(e.b);
    adj.get(e.b)!.push(e.a);
  }

  const visited = new Set<string>([posNet]);
  const queue = [posNet];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const next of adj.get(cur) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  if (!visited.has(negNet)) return { status: 'open' };

  // Index all non-reference nodes in the connected component (negNet is reference 0V)
  const nodes = Array.from(visited).filter((n) => n !== negNet);
  const idxMap = new Map<string, number>();
  nodes.forEach((n, i) => idxMap.set(n, i));
  const N = nodes.length;
  if (N === 0) return { status: 'short', ohms: 0 };

  // Assemble conductance matrix G (N x N) and RHS current vector I (1A injected into posNet)
  const G: number[][] = Array.from({ length: N }, () => new Array(N).fill(0));
  const rhs = new Array<number>(N).fill(0);
  const posIdx = idxMap.get(posNet)!;
  rhs[posIdx] = 1.0;

  for (const e of edges) {
    if (!visited.has(e.a) || !visited.has(e.b)) continue;
    const g = 1 / e.r;
    const ia = idxMap.get(e.a);
    const ib = idxMap.get(e.b);
    if (ia !== undefined) G[ia][ia] += g;
    if (ib !== undefined) G[ib][ib] += g;
    if (ia !== undefined && ib !== undefined) {
      G[ia][ib] -= g;
      G[ib][ia] -= g;
    }
  }

  // Gaussian elimination with partial pivoting
  for (let col = 0; col < N; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(G[col][col]);
    for (let r = col + 1; r < N; r++) {
      const v = Math.abs(G[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-18) return { status: 'open' };
    if (pivotRow !== col) {
      [G[col], G[pivotRow]] = [G[pivotRow], G[col]];
      [rhs[col], rhs[pivotRow]] = [rhs[pivotRow], rhs[col]];
    }
    const diag = G[col][col];
    for (let r = col + 1; r < N; r++) {
      const factor = G[r][col] / diag;
      if (factor === 0) continue;
      for (let c = col; c < N; c++) {
        G[r][c] -= factor * G[col][c];
      }
      rhs[r] -= factor * rhs[col];
    }
  }

  // Back-substitution
  const v = new Array<number>(N).fill(0);
  for (let r = N - 1; r >= 0; r--) {
    let sum = rhs[r];
    for (let c = r + 1; c < N; c++) {
      sum -= G[r][c] * v[c];
    }
    v[r] = sum / G[r][r];
  }

  const rEq = v[posIdx];
  if (!Number.isFinite(rEq) || rEq < 0 || rEq > 1e9) return { status: 'open' };
  if (rEq < 0.01) return { status: 'short', ohms: 0 };
  return { status: 'ok', ohms: rEq };
}
