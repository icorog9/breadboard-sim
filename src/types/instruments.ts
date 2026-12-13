export interface PowerSupplyChannel {
  enabled: boolean;
  voltageV: number;
  currentLimitA: number;
  inverted: boolean;
}

export interface PowerSupplyConfig {
  enabled: boolean;
  trackingMode: 'independent' | 'dual-tracking';
  ch1: PowerSupplyChannel;
  ch2: PowerSupplyChannel;
}

export type DMMMode = 'dc-v' | 'ac-v' | 'dc-i' | 'ac-i' | 'ohm' | 'diode';

export interface MultimeterInstance {
  id: string;
  label: string;
  mode: DMMMode;
  enabled: boolean;
}

export type FunctionGenWaveform = 'sine' | 'square' | 'triangle';
export type FunctionGenLoadMode = 'high-z' | '50ohm';

export interface FunctionGenConfig {
  enabled: boolean;
  waveform: FunctionGenWaveform;
  frequencyHz: number;
  amplitudeVpp: number;
  amplitudeUnit: 'vpp' | 'vrms';
  dcOffsetV: number;
  dutyCyclePct: number;
  loadMode: FunctionGenLoadMode;
}

export type ScopeCoupling = 'dc' | 'ac' | 'gnd';

export interface ScopeChannelConfig {
  enabled: boolean;
  voltsPerDiv: number;
  offsetDiv: number;
  coupling: ScopeCoupling;
  attenuation: '1X' | '10X';
}

export interface ScopeTriggerConfig {
  source: 'ch1' | 'ch2';
  edge: 'rising' | 'falling';
  levelV: number;
}

export interface OscilloscopeConfig {
  enabled: boolean;
  running: boolean;
  mode: 'yt' | 'xy' | 'dc-sweep';
  timePerDivSec: number;
  ch1: ScopeChannelConfig;
  ch2: ScopeChannelConfig;
  trigger: ScopeTriggerConfig;
  cursorsEnabled: boolean;
  cursorX1Div: number;
  cursorX2Div: number;
  cursorY1Div: number;
  cursorY2Div: number;
}

export interface InstrumentRuntimeConfig {
  powerSupply: PowerSupplyConfig;
  functionGen: FunctionGenConfig;
  multimeters: MultimeterInstance[];
  oscilloscope: OscilloscopeConfig;
}

export function createDefaultInstrumentConfig(): InstrumentRuntimeConfig {
  return {
    powerSupply: {
      enabled: true,
      trackingMode: 'dual-tracking',
      ch1: { enabled: true, voltageV: 12, currentLimitA: 1.0, inverted: false },
      ch2: { enabled: true, voltageV: 12, currentLimitA: 1.0, inverted: true },
    },
    functionGen: {
      enabled: false,
      waveform: 'sine',
      frequencyHz: 1000,
      amplitudeVpp: 0.3,
      amplitudeUnit: 'vpp',
      dcOffsetV: 0,
      dutyCyclePct: 50,
      loadMode: 'high-z',
    },
    multimeters: [
      { id: 'dmm-1', label: 'DMM 1', mode: 'dc-v', enabled: true },
    ],
    oscilloscope: {
      enabled: true,
      running: true,
      mode: 'yt',
      timePerDivSec: 0.0005, // 500µs/div -> 5ms across 10 divs (5 cycles of 1kHz)
      ch1: { enabled: true, voltsPerDiv: 0.5, offsetDiv: 0, coupling: 'ac', attenuation: '10X' },
      ch2: { enabled: true, voltsPerDiv: 1.0, offsetDiv: 0, coupling: 'ac', attenuation: '10X' },
      trigger: { source: 'ch1', edge: 'rising', levelV: 0 },
      cursorsEnabled: false,
      cursorX1Div: -2,
      cursorX2Div: 2,
      cursorY1Div: 1,
      cursorY2Div: -1,
    },
  };
}
