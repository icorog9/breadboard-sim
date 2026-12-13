import type { CircuitSnapshot } from '@/types/circuit';
import type { InstrumentRuntimeConfig } from '@/types/instruments';
import type { DcSweepCurve, FullSimulationOutput } from '@/simulation/spiceRunner';
import type { SpiceWorkerRequest, SpiceWorkerResponse } from '@/simulation/spiceWorker';

let workerInstance: Worker | null = null;
let reqCounter = 1;
const pendingSim = new Map<
  number,
  { resolve: (val: FullSimulationOutput) => void; reject: (err: Error) => void }
>();
const pendingSweep = new Map<
  number,
  { resolve: (val: DcSweepCurve[]) => void; reject: (err: Error) => void }
>();

function getWorker(): Worker {
  if (!workerInstance) {
    // Vite bundles this ES Web Worker + self-contained ngspice-45.2 WASM into dist/assets/ locally (100% offline)
    workerInstance = new Worker(new URL('./spiceWorker.ts', import.meta.url), {
      type: 'module',
    });
    workerInstance.onmessage = (event: MessageEvent<SpiceWorkerResponse>) => {
      const msg = event.data;
      if (msg.type === 'simulate-result') {
        const entry = pendingSim.get(msg.requestId);
        if (entry) {
          pendingSim.delete(msg.requestId);
          entry.resolve(msg.result);
        }
      } else if (msg.type === 'dc-sweep-result') {
        const entry = pendingSweep.get(msg.requestId);
        if (entry) {
          pendingSweep.delete(msg.requestId);
          entry.resolve(msg.curves);
        }
      } else if (msg.type === 'error') {
        const err = new Error(msg.message);
        const sEntry = pendingSim.get(msg.requestId);
        if (sEntry) {
          pendingSim.delete(msg.requestId);
          sEntry.reject(err);
        }
        const swEntry = pendingSweep.get(msg.requestId);
        if (swEntry) {
          pendingSweep.delete(msg.requestId);
          swEntry.reject(err);
        }
      }
    };
    workerInstance.onerror = (err) => {
      const error = new Error(err.message || 'SPICE Web Worker 오류가 발생했습니다.');
      for (const [, p] of pendingSim) p.reject(error);
      for (const [, p] of pendingSweep) p.reject(error);
      pendingSim.clear();
      pendingSweep.clear();
    };
  }
  return workerInstance;
}

export function runCircuitInWorker(
  circuit: CircuitSnapshot,
  instruments: InstrumentRuntimeConfig,
  options?: { forceTransient?: boolean; tranCycles?: number },
): Promise<FullSimulationOutput> {
  const worker = getWorker();
  const requestId = reqCounter++;
  return new Promise((resolve, reject) => {
    pendingSim.set(requestId, { resolve, reject });
    const req: SpiceWorkerRequest = {
      type: 'simulate',
      requestId,
      circuit,
      instruments,
      options,
    };
    worker.postMessage(req);
  });
}

export function runDcSweepInWorker(
  circuit: CircuitSnapshot,
  instruments: InstrumentRuntimeConfig,
): Promise<DcSweepCurve[]> {
  const worker = getWorker();
  const requestId = reqCounter++;
  return new Promise((resolve, reject) => {
    pendingSweep.set(requestId, { resolve, reject });
    const req: SpiceWorkerRequest = {
      type: 'dc-sweep',
      requestId,
      circuit,
      instruments,
    };
    worker.postMessage(req);
  });
}
