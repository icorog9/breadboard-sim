import { create } from 'zustand';
import { runCircuitInWorker, runDcSweepInWorker } from '@/simulation/workerClient';
import type { DcSweepCurve, FullSimulationOutput } from '@/simulation/spiceRunner';
import { useCircuitStore } from '@/store/useCircuitStore';
import { useInstrumentStore } from '@/store/useInstrumentStore';
import type {
  ConsoleEntry,
  ERCIssue,
  SimulationEngineMode,
  SimulationStatus,
} from '@/types/simulation';

interface SimulationStoreState {
  status: SimulationStatus;
  engineMode: SimulationEngineMode;
  lastResult: FullSimulationOutput | null;
  dcSweepCurves: DcSweepCurve[];
  dcSweepLoading: boolean;
  ercIssues: ERCIssue[];
  logs: ConsoleEntry[];

  requestRun: (silent?: boolean) => Promise<void>;
  scheduleLiveResim: () => void;
  requestDcSweep: () => Promise<void>;
  stopSimulation: () => void;
  appendLog: (level: ConsoleEntry['level'], source: ConsoleEntry['source'], message: string) => void;
  clearLogs: () => void;
}

function nowTime(): string {
  return new Date().toTimeString().slice(0, 8);
}

let logSeq = 1;
let liveTimer: number | null = null;
let latestRunToken = 0;

export const useSimulationStore = create<SimulationStoreState>((set, get) => ({
  status: 'idle',
  engineMode: 'ngspice-wasm',
  lastResult: null,
  dcSweepCurves: [],
  dcSweepLoading: false,
  ercIssues: [],
  logs: [
    {
      id: `log-${logSeq++}`,
      timestamp: nowTime(),
      level: 'info',
      source: 'spice',
      message: 'ngspice-45.2 WASM Web Worker 엔진 준비 완료 (100% 로컬 오프라인 실행).',
    },
  ],

  requestRun: async (silent = false) => {
    const token = ++latestRunToken;
    const circuit = useCircuitStore.getState().captureSnapshot();
    const inst = useInstrumentStore.getState();
    const instruments = {
      powerSupply: inst.powerSupply,
      functionGen: inst.functionGen,
      multimeters: inst.multimeters,
      oscilloscope: inst.oscilloscope,
    };

    if (!silent) {
      set((state) => ({
        status: 'initializing',
        logs: [
          ...state.logs,
          {
            id: `log-${logSeq++}`,
            timestamp: nowTime(),
            level: 'info',
            source: 'spice',
            message: `SPICE Netlist 컴파일 및 ngspice-wasm 실행 (부품 ${circuit.components.length}, 와이어 ${circuit.wires.length})...`,
          },
        ],
      }));
    }

    try {
      const result = await runCircuitInWorker(circuit, instruments);
      if (token !== latestRunToken) return; // Ignore stale response

      const errCount = result.ercIssues.filter((i) => i.severity === 'error').length;
      const warnCount = result.ercIssues.filter((i) => i.severity === 'warning').length;
      const nodeCount = Object.keys(result.dcNodeVoltages).length;

      set((state) => ({
        status: errCount > 0 ? 'error' : 'running',
        engineMode: result.engineMode,
        lastResult: result,
        ercIssues: result.ercIssues,
        logs: silent
          ? state.logs
          : [
              ...state.logs,
              {
                id: `log-${logSeq++}`,
                timestamp: nowTime(),
                level: errCount > 0 ? 'error' : warnCount > 0 ? 'warn' : 'info',
                source: 'spice',
                message:
                  errCount > 0
                    ? `ERC 치명적 오류 ${errCount}건으로 해석이 중단되었습니다. Errors 탭을 확인하세요.`
                    : `해석 완료 (${result.elapsedMs.toFixed(0)}ms) · DC 노드 ${nodeCount}개${
                        result.transient ? ` · 파형 ${result.transient.time.length}pt` : ''
                      }${warnCount > 0 ? ` · 경고 ${warnCount}건` : ''}.`,
              },
            ],
      }));
    } catch (err) {
      if (token !== latestRunToken) return;
      const message = err instanceof Error ? err.message : String(err);
      get().appendLog('error', 'spice', `시뮬레이션 실행 오류: ${message}`);
      set({ status: 'error' });
    }
  },

  scheduleLiveResim: () => {
    const { status } = get();
    if (status !== 'running') return;
    if (liveTimer !== null) window.clearTimeout(liveTimer);
    liveTimer = window.setTimeout(() => {
      liveTimer = null;
      void get().requestRun(true);
    }, 110);
  },

  requestDcSweep: async () => {
    const circuit = useCircuitStore.getState().captureSnapshot();
    const inst = useInstrumentStore.getState();
    set({ dcSweepLoading: true });
    try {
      const curves = await runDcSweepInWorker(circuit, {
        powerSupply: inst.powerSupply,
        functionGen: inst.functionGen,
        multimeters: inst.multimeters,
        oscilloscope: inst.oscilloscope,
      });
      set({ dcSweepCurves: curves, dcSweepLoading: false });
      get().appendLog(
        'info',
        'spice',
        `DC Sweep 완료: ${curves.length}개 VDS-ID 특성 곡선 생성.`,
      );
    } catch (err) {
      get().appendLog(
        'error',
        'spice',
        `DC Sweep 오류: ${err instanceof Error ? err.message : String(err)}`,
      );
      set({ dcSweepLoading: false });
    }
  },

  stopSimulation: () => {
    if (liveTimer !== null) {
      window.clearTimeout(liveTimer);
      liveTimer = null;
    }
    set((state) => ({
      status: 'idle',
      logs: [
        ...state.logs,
        {
          id: `log-${logSeq++}`,
          timestamp: nowTime(),
          level: 'info',
          source: 'spice',
          message: '시뮬레이션이 중지되었습니다.',
        },
      ],
    }));
  },

  appendLog: (level, source, message) =>
    set((state) => ({
      logs: [
        ...state.logs,
        {
          id: `log-${logSeq++}`,
          timestamp: nowTime(),
          level,
          source,
          message,
        },
      ],
    })),

  clearLogs: () => set({ logs: [] }),
}));
