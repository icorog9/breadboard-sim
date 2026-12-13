import React from 'react';
import { Link2, Power, Unlink2 } from 'lucide-react';
import { useInstrumentStore } from '@/store/useInstrumentStore';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useUIStore } from '@/store/useUIStore';

function formatCurrent(amps: number | null): string {
  if (amps === null) return '— mA';
  const abs = Math.abs(amps);
  if (abs >= 1) return `${amps.toFixed(3)} A`;
  if (abs >= 0.001) return `${(amps * 1000).toFixed(2)} mA`;
  return `${(amps * 1e6).toFixed(1)} µA`;
}

export const PowerSupplyPanel: React.FC = () => {
  const { powerSupply, updatePowerSupply, updatePsuChannel } = useInstrumentStore();
  const { status, lastResult, scheduleLiveResim } = useSimulationStore();
  const { setCanvasTool, setActiveProbeRole } = useUIStore();

  const isLive = status === 'running' && powerSupply.enabled;
  const iCh1 = isLive ? (lastResult?.psuCurrentsA.ch1 ?? null) : null;
  const iCh2 = isLive ? (lastResult?.psuCurrentsA.ch2 ?? null) : null;

  const ch2EffectiveV =
    powerSupply.trackingMode === 'dual-tracking'
      ? powerSupply.ch1.voltageV
      : powerSupply.ch2.voltageV;

  // Quiescent total delivered DC power (P_Q = |V1*I1| + |V2*I2|)
  const totalPowerW =
    iCh1 !== null || iCh2 !== null
      ? Math.abs(powerSupply.ch1.voltageV * (iCh1 ?? 0)) +
        Math.abs(ch2EffectiveV * (iCh2 ?? 0))
      : null;

  const applyPreset = (v1: number, dual: boolean) => {
    updatePowerSupply({
      enabled: true,
      trackingMode: dual ? 'dual-tracking' : 'independent',
      ch1: { ...powerSupply.ch1, enabled: true, voltageV: v1, inverted: false },
      ch2: { ...powerSupply.ch2, enabled: dual, voltageV: dual ? v1 : 0, inverted: dual },
    });
    scheduleLiveResim();
  };

  return (
    <section className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-2.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Power className="h-3.5 w-3.5 text-[var(--color-primary)]" />
          <span>Dual DC Power Supply</span>
        </div>
        <button
          type="button"
          onClick={() => {
            updatePowerSupply({ enabled: !powerSupply.enabled });
            scheduleLiveResim();
          }}
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors ${
            powerSupply.enabled
              ? 'bg-[var(--color-success)] text-white'
              : 'border border-[var(--border-strong)] bg-[var(--bg-main)] text-[var(--text-secondary)]'
          }`}
        >
          {powerSupply.enabled ? 'OUT ON' : 'OUT OFF'}
        </button>
      </div>

      {/* Quick Presets & Tracking Mode */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          {[
            { label: '+12V', v: 12, dual: false },
            { label: '±9V', v: 9, dual: true },
            { label: '±15V', v: 15, dual: true },
          ].map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p.v, p.dual)}
              className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[var(--text-primary)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
            >
              {p.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            updatePowerSupply({
              trackingMode:
                powerSupply.trackingMode === 'dual-tracking' ? 'independent' : 'dual-tracking',
            });
            scheduleLiveResim();
          }}
          className={`inline-flex items-center gap-1 rounded-[6px] border px-1.5 py-0.5 text-[10px] font-medium ${
            powerSupply.trackingMode === 'dual-tracking'
              ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)]'
          }`}
        >
          {powerSupply.trackingMode === 'dual-tracking' ? (
            <Link2 className="h-3 w-3" />
          ) : (
            <Unlink2 className="h-3 w-3" />
          )}
          <span>{powerSupply.trackingMode === 'dual-tracking' ? '±V 트래킹' : '독립'}</span>
        </button>
      </div>

      {/* CH1 & CH2 Readouts and Controls */}
      <div className="mt-2 grid grid-cols-2 gap-1.5 tabular-nums">
        {/* CH1 */}
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-[#E5484D]">CH1 (+V)</span>
            <button
              type="button"
              onClick={() => {
                setActiveProbeRole('psu-ch1-pos');
                setCanvasTool('probe');
              }}
              className="text-[10px] text-[var(--color-primary)] hover:underline"
            >
              클립
            </button>
          </div>
          <div className="mt-1 font-mono text-sm font-bold text-[var(--text-primary)]">
            {powerSupply.ch1.inverted ? '-' : '+'}
            {powerSupply.ch1.voltageV.toFixed(2)} V
          </div>
          <div className="font-mono text-[11px] text-[var(--text-secondary)]">
            {formatCurrent(iCh1)}
          </div>
          <input
            id="psu-ch1-voltage"
            name="psu-ch1-voltage"
            type="range"
            min={0}
            max={30}
            step={0.1}
            value={powerSupply.ch1.voltageV}
            onChange={(e) => {
              const v = Number(e.target.value);
              updatePsuChannel('ch1', { voltageV: v, enabled: true });
              scheduleLiveResim();
            }}
            aria-label="CH1 전압 조절"
            className="mt-1.5 h-1.5 w-full accent-[var(--color-primary)]"
          />
          <input
            id="psu-ch1-voltage-num"
            name="psu-ch1-voltage-num"
            type="number"
            min={0}
            max={30}
            step={0.01}
            value={powerSupply.ch1.voltageV}
            onChange={(e) => {
              const v = Math.max(0, Math.min(30, Number(e.target.value) || 0));
              updatePsuChannel('ch1', { voltageV: v, enabled: true });
              scheduleLiveResim();
            }}
            aria-label="CH1 정밀 전압 입력"
            className="mt-1 h-6 w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-1.5 text-right font-mono text-[11px]"
          />
        </div>

        {/* CH2 */}
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-[#3182F6]">
              CH2 ({powerSupply.ch2.inverted ? '-V' : '+V'})
            </span>
            <button
              type="button"
              onClick={() => {
                setActiveProbeRole('psu-ch2-neg');
                setCanvasTool('probe');
              }}
              className="text-[10px] text-[var(--color-primary)] hover:underline"
            >
              클립
            </button>
          </div>
          <div className="mt-1 font-mono text-sm font-bold text-[var(--text-primary)]">
            {powerSupply.ch2.enabled
              ? `${powerSupply.ch2.inverted ? '-' : '+'}${ch2EffectiveV.toFixed(2)} V`
              : 'OFF'}
          </div>
          <div className="font-mono text-[11px] text-[var(--text-secondary)]">
            {formatCurrent(iCh2)}
          </div>
          <input
            id="psu-ch2-voltage"
            name="psu-ch2-voltage"
            type="range"
            min={0}
            max={30}
            step={0.1}
            disabled={powerSupply.trackingMode === 'dual-tracking'}
            value={ch2EffectiveV}
            onChange={(e) => {
              const v = Number(e.target.value);
              updatePsuChannel('ch2', { voltageV: v, enabled: true });
              scheduleLiveResim();
            }}
            aria-label="CH2 전압 조절"
            className="mt-1.5 h-1.5 w-full accent-[var(--color-primary)] disabled:opacity-40"
          />
          <div className="mt-1 flex items-center gap-1">
            <input
              id="psu-ch2-voltage-num"
              name="psu-ch2-voltage-num"
              type="number"
              min={0}
              max={30}
              step={0.01}
              disabled={powerSupply.trackingMode === 'dual-tracking'}
              value={ch2EffectiveV}
              onChange={(e) => {
                const v = Math.max(0, Math.min(30, Number(e.target.value) || 0));
                updatePsuChannel('ch2', { voltageV: v, enabled: true });
                scheduleLiveResim();
              }}
              aria-label="CH2 정밀 전압 입력"
              className="h-6 min-w-0 flex-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-1.5 text-right font-mono text-[11px] disabled:opacity-50"
            />
            <button
              type="button"
              onClick={() => {
                updatePsuChannel('ch2', { inverted: !powerSupply.ch2.inverted, enabled: true });
                scheduleLiveResim();
              }}
              title="극성 반전 (+/-)"
              className="h-6 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-1.5 text-[10px] font-semibold"
            >
              ±
            </button>
          </div>
        </div>
      </div>

      {/* Quiescent Total Power Readout */}
      <div className="mt-1.5 flex items-center justify-between rounded-[6px] bg-[var(--bg-main)] px-2 py-1 text-[10px] tabular-nums">
        <span className="text-[var(--text-secondary)]">공급 소비전력 (PQ)</span>
        <span className="font-mono font-semibold text-[var(--text-primary)]">
          {totalPowerW !== null ? `${(totalPowerW * 1000).toFixed(1)} mW` : '—'}
        </span>
      </div>
    </section>
  );
};
