import React, { useEffect, useId, useMemo, useRef } from 'react';
import {
  Activity,
  Crosshair,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Wand2,
} from 'lucide-react';
import { useInstrumentStore } from '@/store/useInstrumentStore';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useUIStore } from '@/store/useUIStore';
import type { ScopeCoupling } from '@/types/instruments';

const VOLTS_PER_DIV_STEPS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10];
const TIME_PER_DIV_STEPS = [
  1e-6, 5e-6, 10e-6, 50e-6, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 1e-2, 5e-2, 0.1, 0.5,
];

function formatVoltsDiv(v: number): string {
  return v < 1 ? `${Math.round(v * 1000)}mV` : `${v}V`;
}

function formatTimeDiv(sec: number): string {
  if (sec < 1e-3) return `${Math.round(sec * 1e6)}µs`;
  if (sec < 1) return `${Math.round(sec * 1e3)}ms`;
  return `${sec}s`;
}

function formatFreq(hz: number | null | undefined): string {
  if (!hz || !Number.isFinite(hz)) return '—';
  if (hz >= 1e6) return `${(hz / 1e6).toFixed(2)}MHz`;
  if (hz >= 1e3) return `${(hz / 1e3).toFixed(2)}kHz`;
  return `${hz.toFixed(1)}Hz`;
}

function formatVolt(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  if (Math.abs(v) < 1) return `${(v * 1000).toFixed(1)}mV`;
  return `${v.toFixed(2)}V`;
}

function applyCoupling(values: number[], coupling: ScopeCoupling, vAvg: number): number[] {
  if (coupling === 'gnd') return values.map(() => 0);
  if (coupling === 'ac') return values.map((v) => v - vAvg);
  return values;
}

function findTriggerTime(
  time: number[],
  values: number[],
  level: number,
  edge: 'rising' | 'falling',
  windowSpan: number,
): number {
  if (time.length < 4) return time[0] ?? 0;
  const tMax = time[time.length - 1];
  // Search in steady-state middle region so full windowSpan fits around trigger
  const minT = Math.max(time[0], tMax * 0.35);
  const maxT = Math.max(minT, tMax - windowSpan * 0.6);

  for (let i = 1; i < time.length; i++) {
    if (time[i] < minT) continue;
    if (time[i] > maxT) break;
    const prev = values[i - 1];
    const curr = values[i];
    const crossed =
      edge === 'rising' ? prev <= level && curr > level : prev >= level && curr < level;
    if (crossed) {
      const frac = (level - prev) / Math.max(1e-15, Math.abs(curr - prev)) * Math.sign(curr - prev);
      return time[i - 1] + Math.max(0, Math.min(1, Math.abs(frac))) * (time[i] - time[i - 1]);
    }
  }
  return minT;
}

interface OscilloscopePanelProps {
  expanded?: boolean;
  onToggleExpand?: () => void;
}

const SWEEP_PALETTE = ['#FFD43B', '#20C997', '#3182F6', '#F5A623', '#E5484D'];

export const OscilloscopePanel: React.FC<OscilloscopePanelProps> = ({
  expanded = false,
  onToggleExpand,
}) => {
  const uid = useId();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { oscilloscope, updateOscilloscope, updateScopeChannel } = useInstrumentStore();
  const { status, lastResult, dcSweepCurves, dcSweepLoading, requestDcSweep } =
    useSimulationStore();
  const { setCanvasTool, setActiveProbeRole } = useUIStore();

  const isRunning = status === 'running';
  const transient = isRunning ? lastResult?.transient : undefined;

  // Hold snapshot when user pauses oscilloscope Run/Hold
  const heldTransientRef = useRef(transient);
  if (oscilloscope.running && transient) {
    heldTransientRef.current = transient;
  }
  const activeTransient = oscilloscope.running ? transient : heldTransientRef.current;
  const activeMetrics = activeTransient?.metrics;

  const handleAutoScale = () => {
    if (!activeMetrics) return;
    const pickVdiv = (vpp: number | undefined): number => {
      if (!vpp || vpp < 1e-4) return 0.5;
      const ideal = vpp / 4.5; // Fit ~4.5 divisions tall on 8-div screen
      return VOLTS_PER_DIV_STEPS.find((s) => s >= ideal) ?? 10;
    };
    const freq = activeMetrics.ch1?.frequencyHz ?? activeMetrics.ch2?.frequencyHz;
    const idealTdiv = freq && freq > 0 ? (3 / freq) / 10 : 0.0005; // Show ~3 full cycles across 10 divs
    const tdiv = TIME_PER_DIV_STEPS.find((s) => s >= idealTdiv) ?? 0.5;

    updateOscilloscope({ timePerDivSec: tdiv });
    if (activeMetrics.ch1) {
      updateScopeChannel('ch1', { voltsPerDiv: pickVdiv(activeMetrics.ch1.vPp), offsetDiv: 0 });
    }
    if (activeMetrics.ch2) {
      updateScopeChannel('ch2', { voltsPerDiv: pickVdiv(activeMetrics.ch2.vPp), offsetDiv: 0 });
    }
  };

  // High-performance Canvas 2D renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(200, Math.round(rect.width));
    const h = Math.max(140, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Dark Instrument Screen Background (#11161F)
    ctx.fillStyle = '#11161F';
    ctx.fillRect(0, 0, w, h);

    // 2. 10x8 Graticule Grid
    const divsX = 10;
    const divsY = 8;
    const stepX = w / divsX;
    const stepY = h / divsY;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < divsX; i++) {
      const x = Math.round(i * stepX) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let j = 1; j < divsY; j++) {
      const y = Math.round(j * stepY) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // Center axes
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(0, Math.round(h / 2) + 0.5);
    ctx.lineTo(w, Math.round(h / 2) + 0.5);
    ctx.moveTo(Math.round(w / 2) + 0.5, 0);
    ctx.lineTo(Math.round(w / 2) + 0.5, h);
    ctx.stroke();

    // 3A. DC SWEEP MODE (JFET VDS vs ID family curves)
    if (oscilloscope.mode === 'dc-sweep') {
      if (dcSweepCurves.length === 0) {
        ctx.fillStyle = '#8B95A1';
        ctx.font = '500 11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          dcSweepLoading ? 'ngspice .dc 스윕 계산 중...' : '[스윕 실행] 클릭 → VDS-ID 곡선',
          w / 2,
          h / 2,
        );
        ctx.restore();
        return;
      }

      const maxV = Math.max(12, ...dcSweepCurves.flatMap((c) => c.vds));
      const maxI = Math.max(1, ...dcSweepCurves.flatMap((c) => c.idMa)) * 1.15;
      const padL = 32;
      const padB = 20;
      const padT = 14;
      const padR = 12;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;

      // Axis labels
      ctx.fillStyle = '#8B95A1';
      ctx.font = '10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${maxI.toFixed(1)}mA`, 4, padT + 8);
      ctx.fillText('0mA', 4, h - padB);
      ctx.textAlign = 'right';
      ctx.fillText(`VDS (${maxV.toFixed(0)}V)`, w - 6, h - 5);

      dcSweepCurves.forEach((curve, idx) => {
        ctx.strokeStyle = SWEEP_PALETTE[idx % SWEEP_PALETTE.length];
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < curve.vds.length; i++) {
          const x = padL + (curve.vds[i] / maxV) * plotW;
          const y = padT + plotH - (curve.idMa[i] / maxI) * plotH;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Legend tag at right end of curve
        const lastIdx = curve.vds.length - 1;
        if (lastIdx >= 0) {
          const ly = padT + plotH - (curve.idMa[lastIdx] / maxI) * plotH;
          ctx.fillStyle = SWEEP_PALETTE[idx % SWEEP_PALETTE.length];
          ctx.font = '600 9px ui-monospace, monospace';
          ctx.textAlign = 'right';
          ctx.fillText(curve.vgLabel, w - 8, Math.max(12, ly - 3));
        }
      });

      ctx.restore();
      return;
    }

    // No live waveform yet
    if (!activeTransient || activeTransient.time.length < 2) {
      ctx.fillStyle = '#8B95A1';
      ctx.font = '500 11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        isRunning ? '프로브 및 함수 발생기 연결 대기' : 'Run Simulation 실행 대기',
        w / 2,
        h / 2,
      );
      ctx.restore();
      return;
    }

    const { time, ch1: rawCh1, ch2: rawCh2, metrics: m } = activeTransient;
    const ch1 = rawCh1
      ? applyCoupling(rawCh1, oscilloscope.ch1.coupling, m.ch1?.vAvg ?? 0)
      : null;
    const ch2 = rawCh2
      ? applyCoupling(rawCh2, oscilloscope.ch2.coupling, m.ch2?.vAvg ?? 0)
      : null;

    // 3B. X-Y MODE (CH1 on X, CH2 on Y)
    if (oscilloscope.mode === 'xy') {
      if (!ch1 || !ch2) {
        ctx.fillStyle = '#8B95A1';
        ctx.font = '500 11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('X-Y 모드는 CH1과 CH2 프로브가 모두 필요합니다', w / 2, h / 2);
        ctx.restore();
        return;
      }
      const startIdx = Math.floor(time.length * 0.4);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = startIdx; i < time.length; i++) {
        const x = w / 2 + (ch1[i] / oscilloscope.ch1.voltsPerDiv) * stepX;
        const y = h / 2 - (ch2[i] / oscilloscope.ch2.voltsPerDiv) * stepY;
        if (i === startIdx) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    // 3C. Y-T MODE with Edge-Locked Trigger Stabilization
    const totalWindowSec = oscilloscope.timePerDivSec * divsX;
    const trigSeries = oscilloscope.trigger.source === 'ch1' ? ch1 : ch2;
    const trigTime = trigSeries
      ? findTriggerTime(
          time,
          trigSeries,
          oscilloscope.trigger.levelV,
          oscilloscope.trigger.edge,
          totalWindowSec,
        )
      : time[Math.floor(time.length * 0.4)];

    const tStart = trigTime - totalWindowSec * 0.3;
    const tEnd = tStart + totalWindowSec;

    const drawTrace = (
      series: number[] | null,
      enabled: boolean,
      vPerDiv: number,
      offsetDiv: number,
      color: string,
    ) => {
      if (!series || !enabled) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < time.length; i++) {
        if (time[i] < tStart) continue;
        if (time[i] > tEnd) break;
        const x = ((time[i] - tStart) / totalWindowSec) * w;
        const y = h / 2 - (series[i] / vPerDiv + offsetDiv) * stepY;
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    };

    drawTrace(
      ch1,
      oscilloscope.ch1.enabled,
      oscilloscope.ch1.voltsPerDiv,
      oscilloscope.ch1.offsetDiv,
      '#FFD43B',
    );
    drawTrace(
      ch2,
      oscilloscope.ch2.enabled,
      oscilloscope.ch2.voltsPerDiv,
      oscilloscope.ch2.offsetDiv,
      '#20C997',
    );

    // Trigger Level Line
    const trigCh = oscilloscope.trigger.source === 'ch1' ? oscilloscope.ch1 : oscilloscope.ch2;
    const trigY =
      h / 2 - (oscilloscope.trigger.levelV / trigCh.voltsPerDiv + trigCh.offsetDiv) * stepY;
    ctx.strokeStyle = 'rgba(245, 166, 35, 0.55)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, trigY);
    ctx.lineTo(w, trigY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Manual X/Y Cursors
    if (oscilloscope.cursorsEnabled) {
      const cx1 = w / 2 + oscilloscope.cursorX1Div * stepX;
      const cx2 = w / 2 + oscilloscope.cursorX2Div * stepX;
      const cy1 = h / 2 - oscilloscope.cursorY1Div * stepY;
      const cy2 = h / 2 - oscilloscope.cursorY2Div * stepY;

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx1, 0);
      ctx.lineTo(cx1, h);
      ctx.moveTo(cx2, 0);
      ctx.lineTo(cx2, h);
      ctx.moveTo(0, cy1);
      ctx.lineTo(w, cy1);
      ctx.moveTo(0, cy2);
      ctx.lineTo(w, cy2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Scale Overlay Legend
    ctx.font = '600 9.5px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFD43B';
    ctx.fillText(
      `CH1 ${formatVoltsDiv(oscilloscope.ch1.voltsPerDiv)}/div ${oscilloscope.ch1.coupling.toUpperCase()}`,
      6,
      13,
    );
    ctx.fillStyle = '#20C997';
    ctx.fillText(
      `CH2 ${formatVoltsDiv(oscilloscope.ch2.voltsPerDiv)}/div ${oscilloscope.ch2.coupling.toUpperCase()}`,
      6,
      25,
    );
    ctx.fillStyle = '#D1D6DB';
    ctx.textAlign = 'right';
    ctx.fillText(`T ${formatTimeDiv(oscilloscope.timePerDivSec)}/div`, w - 6, 13);

    ctx.restore();
  }, [
    activeTransient,
    dcSweepCurves,
    dcSweepLoading,
    isRunning,
    oscilloscope,
    expanded,
  ]);

  const cursorDeltaT = Math.abs(oscilloscope.cursorX2Div - oscilloscope.cursorX1Div) * oscilloscope.timePerDivSec;
  const cursorDeltaV = Math.abs(oscilloscope.cursorY1Div - oscilloscope.cursorY2Div) * oscilloscope.ch1.voltsPerDiv;

  const phaseText = useMemo(() => {
    const p = activeMetrics?.phaseDeg;
    if (p === null || p === undefined || !Number.isFinite(p)) return '—';
    return `${p > 0 ? '+' : ''}${p.toFixed(1)}°`;
  }, [activeMetrics]);

  return (
    <section className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-2.5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Activity className="h-3.5 w-3.5 text-[var(--color-primary)]" />
          <span>2-Ch Oscilloscope</span>
        </div>

        <div className="flex items-center gap-1">
          {/* Y-T / X-Y / DC Sweep tabs */}
          {(['yt', 'xy', 'dc-sweep'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                updateOscilloscope({ mode: m });
                if (m === 'dc-sweep' && dcSweepCurves.length === 0) {
                  void requestDcSweep();
                }
              }}
              className={`rounded-[5px] px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                oscilloscope.mode === m
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'bg-[var(--bg-main)] text-[var(--text-secondary)]'
              }`}
            >
              {m === 'yt' ? 'Y-T' : m === 'xy' ? 'X-Y' : 'DC Sweep'}
            </button>
          ))}
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              aria-label={expanded ? '축소' : '플로팅 확대'}
              title={expanded ? '축소' : '오실로스코프 크게 보기'}
              className="flex h-5 w-5 items-center justify-center rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {expanded ? (
                <Minimize2 className="h-3 w-3" />
              ) : (
                <Maximize2 className="h-3 w-3" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Canvas 2D Screen */}
      <div className="mt-2 overflow-hidden rounded-[8px] border border-[#232B38]">
        <canvas
          ref={canvasRef}
          className={`block w-full ${expanded ? 'h-[300px]' : 'h-[168px]'}`}
        />
      </div>

      {/* Action Toolbar: Run/Hold, Auto Scale, Cursors, DC Sweep Run, Probes */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => updateOscilloscope({ running: !oscilloscope.running })}
            className={`inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[10px] font-semibold ${
              oscilloscope.running
                ? 'border-[var(--color-success)]/40 bg-[var(--color-success-soft)] text-[#008F72]'
                : 'border-[var(--color-warning)]/40 bg-[var(--color-warning-soft)] text-[#B7791F]'
            }`}
          >
            {oscilloscope.running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>{oscilloscope.running ? 'Run' : 'Hold'}</span>
          </button>

          <button
            type="button"
            onClick={handleAutoScale}
            className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-primary)] hover:border-[var(--color-primary)]"
          >
            <Wand2 className="h-3 w-3 text-[var(--color-primary)]" />
            <span>Auto</span>
          </button>

          <button
            type="button"
            onClick={() => updateOscilloscope({ cursorsEnabled: !oscilloscope.cursorsEnabled })}
            className={`inline-flex items-center gap-1 rounded-[6px] border px-1.5 py-0.5 text-[10px] font-medium ${
              oscilloscope.cursorsEnabled
                ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)]'
            }`}
          >
            <Crosshair className="h-3 w-3" />
            <span>커서</span>
          </button>

          {oscilloscope.mode === 'dc-sweep' && (
            <button
              type="button"
              onClick={() => void requestDcSweep()}
              disabled={dcSweepLoading}
              className="inline-flex items-center gap-1 rounded-[6px] bg-[var(--color-primary)] px-2 py-0.5 text-[10px] font-semibold text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${dcSweepLoading ? 'animate-spin' : ''}`} />
              <span>스윕 실행</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setActiveProbeRole('scope-ch1');
              setCanvasTool('probe');
            }}
            className="rounded-[5px] border border-[#EAB308]/40 bg-[#FEF9C3] px-1.5 py-0.5 text-[10px] font-semibold text-[#854D0E]"
          >
            CH1 핀
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveProbeRole('scope-ch2');
              setCanvasTool('probe');
            }}
            className="rounded-[5px] border border-[#00B894]/40 bg-[#D1FAE5] px-1.5 py-0.5 text-[10px] font-semibold text-[#065F46]"
          >
            CH2 핀
          </button>
        </div>
      </div>

      {/* Automatic Measure Grid */}
      <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-2 text-[10px] tabular-nums">
        <div>
          <div className="font-semibold text-[#B7791F]">CH1 Measure</div>
          <div className="mt-0.5 font-mono text-[var(--text-primary)]">
            Vpp {formatVolt(activeMetrics?.ch1?.vPp)} · Vrms {formatVolt(activeMetrics?.ch1?.vRmsAc)}
          </div>
          <div className="font-mono text-[var(--text-secondary)]">
            f {formatFreq(activeMetrics?.ch1?.frequencyHz)}
          </div>
        </div>
        <div>
          <div className="font-semibold text-[#008F72]">CH2 Measure</div>
          <div className="mt-0.5 font-mono text-[var(--text-primary)]">
            Vpp {formatVolt(activeMetrics?.ch2?.vPp)} · Vrms {formatVolt(activeMetrics?.ch2?.vRmsAc)}
          </div>
          <div className="font-mono text-[var(--text-secondary)]">
            f {formatFreq(activeMetrics?.ch2?.frequencyHz)}
          </div>
        </div>
        <div className="col-span-2 flex items-center justify-between border-t border-[var(--border-subtle)] pt-1 font-mono text-[11px]">
          <span>
            Phase:{' '}
            <strong className="text-[var(--color-primary)]">{phaseText}</strong>
          </span>
          <span>
            Gain:{' '}
            <strong className="text-[var(--text-primary)]">
              {activeMetrics?.gainRatio != null ? `${activeMetrics.gainRatio.toFixed(2)}×` : '—'}
            </strong>
          </span>
        </div>
      </div>

      {/* Manual Cursor Controls & ΔT / ΔV readout */}
      {oscilloscope.cursorsEnabled && (
        <div className="mt-1.5 space-y-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-2 text-[10px] tabular-nums">
          <div className="flex items-center justify-between font-mono font-semibold text-[var(--text-primary)]">
            <span>ΔT: {formatTimeDiv(cursorDeltaT)}</span>
            <span>1/ΔT: {cursorDeltaT > 0 ? formatFreq(1 / cursorDeltaT) : '—'}</span>
            <span>ΔV(CH1): {formatVolt(cursorDeltaV)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              id={`${uid}-cx1`}
              name="scope-cx1"
              type="range"
              min={-5}
              max={5}
              step={0.2}
              value={oscilloscope.cursorX1Div}
              onChange={(e) => updateOscilloscope({ cursorX1Div: Number(e.target.value) })}
              aria-label="X1 커서"
              className="h-1.5 w-full accent-[var(--color-primary)]"
            />
            <input
              id={`${uid}-cx2`}
              name="scope-cx2"
              type="range"
              min={-5}
              max={5}
              step={0.2}
              value={oscilloscope.cursorX2Div}
              onChange={(e) => updateOscilloscope({ cursorX2Div: Number(e.target.value) })}
              aria-label="X2 커서"
              className="h-1.5 w-full accent-[var(--color-primary)]"
            />
          </div>
        </div>
      )}

      {/* Channel Scales, Timebase & Trigger Controls */}
      <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px] tabular-nums">
        {(['ch1', 'ch2'] as const).map((chKey) => {
          const ch = oscilloscope[chKey];
          const isCh1 = chKey === 'ch1';
          return (
            <div
              key={chKey}
              className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-1.5"
            >
              <div className="flex items-center justify-between">
                <span className={`font-bold ${isCh1 ? 'text-[#B7791F]' : 'text-[#008F72]'}`}>
                  {isCh1 ? 'CH1' : 'CH2'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateScopeChannel(chKey, {
                        coupling:
                          ch.coupling === 'dc' ? 'ac' : ch.coupling === 'ac' ? 'gnd' : 'dc',
                      })
                    }
                    className="rounded bg-[var(--bg-secondary)] px-1 font-semibold uppercase text-[var(--text-primary)]"
                  >
                    {ch.coupling}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateScopeChannel(chKey, { enabled: !ch.enabled })}
                    className={`rounded px-1 font-semibold ${
                      ch.enabled
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {ch.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
              <select
                id={`${uid}-${chKey}-vdiv`}
                name={`scope-${chKey}-vdiv`}
                value={ch.voltsPerDiv}
                onChange={(e) =>
                  updateScopeChannel(chKey, { voltsPerDiv: Number(e.target.value) })
                }
                aria-label={`${chKey} Volts/div`}
                className="mt-1 h-6 w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-1 font-mono text-[10px]"
              >
                {VOLTS_PER_DIV_STEPS.map((v) => (
                  <option key={v} value={v}>
                    {formatVoltsDiv(v)}/div
                  </option>
                ))}
              </select>
            </div>
          );
        })}

        {/* Timebase */}
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-1.5">
          <div className="font-semibold text-[var(--text-secondary)]">Time/div</div>
          <select
            id={`${uid}-time-div`}
            name="scope-time-div"
            value={oscilloscope.timePerDivSec}
            onChange={(e) => updateOscilloscope({ timePerDivSec: Number(e.target.value) })}
            aria-label="Time/div"
            className="mt-1 h-6 w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-1 font-mono text-[10px]"
          >
            {TIME_PER_DIV_STEPS.map((t) => (
              <option key={t} value={t}>
                {formatTimeDiv(t)}/div
              </option>
            ))}
          </select>
        </div>

        {/* Trigger */}
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--text-secondary)]">Trigger</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  updateOscilloscope({
                    trigger: {
                      ...oscilloscope.trigger,
                      source: oscilloscope.trigger.source === 'ch1' ? 'ch2' : 'ch1',
                    },
                  })
                }
                className="rounded bg-[var(--bg-secondary)] px-1 font-semibold uppercase"
              >
                {oscilloscope.trigger.source}
              </button>
              <button
                type="button"
                onClick={() =>
                  updateOscilloscope({
                    trigger: {
                      ...oscilloscope.trigger,
                      edge: oscilloscope.trigger.edge === 'rising' ? 'falling' : 'rising',
                    },
                  })
                }
                className="rounded bg-[var(--bg-secondary)] px-1 font-semibold"
              >
                {oscilloscope.trigger.edge === 'rising' ? '↗' : '↘'}
              </button>
            </div>
          </div>
          <input
            id={`${uid}-trigger-level`}
            name="scope-trigger-level"
            type="range"
            min={-5}
            max={5}
            step={0.1}
            value={oscilloscope.trigger.levelV}
            onChange={(e) =>
              updateOscilloscope({
                trigger: { ...oscilloscope.trigger, levelV: Number(e.target.value) },
              })
            }
            aria-label="트리거 레벨"
            className="mt-1.5 h-1.5 w-full accent-[var(--color-warning)]"
          />
        </div>
      </div>
    </section>
  );
};
