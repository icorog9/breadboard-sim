import React from 'react';
import { Radio } from 'lucide-react';
import { useInstrumentStore } from '@/store/useInstrumentStore';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useUIStore } from '@/store/useUIStore';
import type { FunctionGenWaveform } from '@/types/instruments';

const WAVEFORMS: { id: FunctionGenWaveform; label: string }[] = [
  { id: 'sine', label: '정현파' },
  { id: 'square', label: '사각파' },
  { id: 'triangle', label: '삼각파' },
];

const FREQ_PRESETS = [
  { label: '100Hz', hz: 100 },
  { label: '1kHz', hz: 1000 },
  { label: '10kHz', hz: 10000 },
  { label: '100kHz', hz: 100000 },
];

export const FunctionGenPanel: React.FC = () => {
  const { functionGen, updateFunctionGen } = useInstrumentStore();
  const { scheduleLiveResim } = useSimulationStore();
  const { setCanvasTool, setActiveProbeRole } = useUIStore();

  const updateAndResim = (patch: Parameters<typeof updateFunctionGen>[0]) => {
    updateFunctionGen(patch);
    scheduleLiveResim();
  };

  return (
    <section className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-2.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Radio className="h-3.5 w-3.5 text-[var(--color-primary)]" />
          <span>Function Generator</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveProbeRole('fg-out');
              setCanvasTool('probe');
            }}
            className="text-[10px] font-medium text-[var(--color-primary)] hover:underline"
          >
            OUT 클립
          </button>
          <button
            type="button"
            onClick={() => updateAndResim({ enabled: !functionGen.enabled })}
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors ${
              functionGen.enabled
                ? 'bg-[var(--color-success)] text-white'
                : 'border border-[var(--border-strong)] bg-[var(--bg-main)] text-[var(--text-secondary)]'
            }`}
          >
            {functionGen.enabled ? 'OUT ON' : 'OUT OFF'}
          </button>
        </div>
      </div>

      {/* Waveform selector */}
      <div className="mt-2 grid grid-cols-3 gap-1">
        {WAVEFORMS.map((wf) => (
          <button
            key={wf.id}
            type="button"
            onClick={() => updateAndResim({ waveform: wf.id })}
            className={`rounded-[6px] border py-1 text-[11px] font-medium transition-colors ${
              functionGen.waveform === wf.id
                ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)]'
            }`}
          >
            {wf.label}
          </button>
        ))}
      </div>

      {/* Frequency & Amplitude */}
      <div className="mt-2 grid grid-cols-2 gap-1.5 tabular-nums">
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-2">
          <label
            htmlFor="fg-frequency"
            className="block text-[10px] font-medium text-[var(--text-secondary)]"
          >
            주파수 (Hz)
          </label>
          <input
            id="fg-frequency"
            name="fg-frequency"
            type="number"
            min={1}
            max={1000000}
            step="any"
            value={functionGen.frequencyHz}
            onChange={(e) => {
              const hz = Math.max(1, Math.min(1000000, Number(e.target.value) || 1));
              updateAndResim({ frequencyHz: hz });
            }}
            className="mt-1 h-7 w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-1.5 text-right font-mono text-xs font-semibold"
          />
          <div className="mt-1 flex flex-wrap gap-0.5">
            {FREQ_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => updateAndResim({ frequencyHz: p.hz })}
                className="rounded px-1 py-0.5 text-[9px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--color-primary)]"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="fg-amplitude"
              className="text-[10px] font-medium text-[var(--text-secondary)]"
            >
              진폭
            </label>
            <button
              type="button"
              onClick={() =>
                updateAndResim({
                  amplitudeUnit: functionGen.amplitudeUnit === 'vpp' ? 'vrms' : 'vpp',
                })
              }
              className="rounded bg-[var(--bg-secondary)] px-1 text-[9px] font-semibold uppercase text-[var(--color-primary)]"
            >
              {functionGen.amplitudeUnit}
            </button>
          </div>
          <input
            id="fg-amplitude"
            name="fg-amplitude"
            type="number"
            min={0.001}
            max={20}
            step="any"
            value={functionGen.amplitudeVpp}
            onChange={(e) => {
              const v = Math.max(0.001, Math.min(20, Number(e.target.value) || 0.001));
              updateAndResim({ amplitudeVpp: v });
            }}
            className="mt-1 h-7 w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-1.5 text-right font-mono text-xs font-semibold"
          />
          <div className="mt-1 flex items-center justify-between text-[9px] text-[var(--text-secondary)]">
            <span>DC 오프셋</span>
            <input
              id="fg-offset"
              name="fg-offset"
              type="number"
              min={-10}
              max={10}
              step={0.1}
              value={functionGen.dcOffsetV}
              onChange={(e) => updateAndResim({ dcOffsetV: Number(e.target.value) || 0 })}
              aria-label="DC 오프셋 (V)"
              className="h-4 w-12 rounded border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-1 text-right font-mono text-[10px]"
            />
          </div>
        </div>
      </div>

      {/* Output Impedance (High-Z vs 50Ω) & Duty Cycle */}
      <div className="mt-1.5 flex items-center justify-between gap-2 rounded-[6px] bg-[var(--bg-main)] px-2 py-1 text-[10px]">
        <span className="text-[var(--text-secondary)]">출력 임피던스</span>
        <div className="flex items-center gap-1">
          {(['high-z', '50ohm'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => updateAndResim({ loadMode: mode })}
              className={`rounded px-1.5 py-0.5 font-semibold ${
                functionGen.loadMode === mode
                  ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {mode === 'high-z' ? 'High-Z' : '50Ω (2× EMF)'}
            </button>
          ))}
        </div>
      </div>

      {functionGen.waveform === 'square' && (
        <div className="mt-1.5 flex items-center justify-between gap-2 rounded-[6px] bg-[var(--bg-main)] px-2 py-1 text-[10px] tabular-nums">
          <span className="text-[var(--text-secondary)]">듀티비 (Duty)</span>
          <div className="flex items-center gap-1.5">
            <input
              id="fg-duty"
              name="fg-duty"
              type="range"
              min={10}
              max={90}
              step={5}
              value={functionGen.dutyCyclePct}
              onChange={(e) => updateAndResim({ dutyCyclePct: Number(e.target.value) })}
              aria-label="사각파 듀티비"
              className="h-1.5 w-20 accent-[var(--color-primary)]"
            />
            <span className="font-mono font-semibold">{functionGen.dutyCyclePct}%</span>
          </div>
        </div>
      )}
    </section>
  );
};
