export type SimulationStatus = 'idle' | 'initializing' | 'running' | 'paused' | 'error';

export type SimulationEngineMode = 'not-implemented' | 'ngspice-wasm' | 'fallback-mna';

export type ERCSeverity = 'error' | 'warning' | 'info';

export interface ERCIssue {
  id: string;
  severity: ERCSeverity;
  code: string;
  message: string;
  componentId?: string;
  netId?: string;
}

export interface ConsoleEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  source: 'system' | 'erc' | 'spice';
  message: string;
}
