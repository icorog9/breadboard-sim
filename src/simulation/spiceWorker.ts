import {
  NgSpiceEngine,
  type DcSweepCurve,
  type FullSimulationOutput,
} from '@/simulation/spiceRunner';
import type { CircuitSnapshot } from '@/types/circuit';
import type { InstrumentRuntimeConfig } from '@/types/instruments';

export type SpiceWorkerRequest =
  | {
      type: 'simulate';
      requestId: number;
      circuit: CircuitSnapshot;
      instruments: InstrumentRuntimeConfig;
      options?: { forceTransient?: boolean; tranCycles?: number };
    }
  | {
      type: 'dc-sweep';
      requestId: number;
      circuit: CircuitSnapshot;
      instruments: InstrumentRuntimeConfig;
    }
  | {
      type: 'raw-netlist';
      requestId: number;
      netlist: string;
    };

export type SpiceWorkerResponse =
  | {
      type: 'simulate-result';
      requestId: number;
      result: FullSimulationOutput;
    }
  | {
      type: 'dc-sweep-result';
      requestId: number;
      curves: DcSweepCurve[];
    }
  | {
      type: 'raw-result';
      requestId: number;
      variables: Record<string, number[]>;
      errors: string[];
    }
  | {
      type: 'error';
      requestId: number;
      message: string;
    };

const engine = new NgSpiceEngine();

self.onmessage = async (event: MessageEvent<SpiceWorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'simulate') {
      const result = await engine.simulateCircuit(msg.circuit, msg.instruments, msg.options);
      const reply: SpiceWorkerResponse = {
        type: 'simulate-result',
        requestId: msg.requestId,
        result,
      };
      self.postMessage(reply);
    } else if (msg.type === 'dc-sweep') {
      const curves = await engine.runDcSweep(msg.circuit, msg.instruments);
      const reply: SpiceWorkerResponse = {
        type: 'dc-sweep-result',
        requestId: msg.requestId,
        curves,
      };
      self.postMessage(reply);
    } else if (msg.type === 'raw-netlist') {
      const parsed = await engine.runRawNetlist(msg.netlist);
      const reply: SpiceWorkerResponse = {
        type: 'raw-result',
        requestId: msg.requestId,
        variables: parsed.variables,
        errors: parsed.errors,
      };
      self.postMessage(reply);
    }
  } catch (err) {
    const reply: SpiceWorkerResponse = {
      type: 'error',
      requestId: msg.requestId,
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(reply);
  }
};
