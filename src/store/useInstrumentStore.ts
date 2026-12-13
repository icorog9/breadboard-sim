import { create } from 'zustand';
import {
  createDefaultInstrumentConfig,
  type DMMMode,
  type FunctionGenConfig,
  type InstrumentRuntimeConfig,
  type OscilloscopeConfig,
  type PowerSupplyConfig,
} from '@/types/instruments';

interface InstrumentStoreState extends InstrumentRuntimeConfig {
  updatePowerSupply: (patch: Partial<PowerSupplyConfig>) => void;
  updatePsuChannel: (ch: 'ch1' | 'ch2', patch: Partial<PowerSupplyConfig['ch1']>) => void;
  updateFunctionGen: (patch: Partial<FunctionGenConfig>) => void;
  updateOscilloscope: (patch: Partial<OscilloscopeConfig>) => void;
  updateScopeChannel: (ch: 'ch1' | 'ch2', patch: Partial<OscilloscopeConfig['ch1']>) => void;
  addMultimeter: () => void;
  removeMultimeter: (id: string) => void;
  setMultimeterMode: (id: string, mode: DMMMode) => void;
  setInstrumentConfig: (config: Partial<InstrumentRuntimeConfig>) => void;
  resetInstruments: () => void;
}

const defaults = createDefaultInstrumentConfig();

export const useInstrumentStore = create<InstrumentStoreState>((set) => ({
  ...defaults,

  updatePowerSupply: (patch) =>
    set((state) => ({
      powerSupply: { ...state.powerSupply, ...patch },
    })),

  updatePsuChannel: (ch, patch) =>
    set((state) => ({
      powerSupply: {
        ...state.powerSupply,
        [ch]: { ...state.powerSupply[ch], ...patch },
      },
    })),

  updateFunctionGen: (patch) =>
    set((state) => ({
      functionGen: { ...state.functionGen, ...patch },
    })),

  updateOscilloscope: (patch) =>
    set((state) => ({
      oscilloscope: { ...state.oscilloscope, ...patch },
    })),

  updateScopeChannel: (ch, patch) =>
    set((state) => ({
      oscilloscope: {
        ...state.oscilloscope,
        [ch]: { ...state.oscilloscope[ch], ...patch },
      },
    })),

  addMultimeter: () =>
    set((state) => ({
      multimeters: [
        ...state.multimeters,
        {
          id: `dmm-${state.multimeters.length + 1}`,
          label: `DMM ${state.multimeters.length + 1}`,
          mode: 'dc-v',
          enabled: true,
        },
      ],
    })),

  removeMultimeter: (id) =>
    set((state) => ({
      multimeters: state.multimeters.filter((m) => m.id !== id),
    })),

  setMultimeterMode: (id, mode) =>
    set((state) => ({
      multimeters: state.multimeters.map((m) => (m.id === id ? { ...m, mode } : m)),
    })),

  setInstrumentConfig: (config) =>
    set((state) => ({
      powerSupply: config.powerSupply ?? state.powerSupply,
      functionGen: config.functionGen ?? state.functionGen,
      multimeters: config.multimeters ?? state.multimeters,
      oscilloscope: config.oscilloscope ?? state.oscilloscope,
    })),

  resetInstruments: () => set(createDefaultInstrumentConfig()),
}));
