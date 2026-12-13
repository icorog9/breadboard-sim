import React, { useEffect } from 'react';
import {
  Copy,
  Cpu,
  Crosshair,
  Flame,
  Grid3X3,
  Plus,
  RotateCw,
  Spline,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { speakerAudio } from '@/audio/speakerAudio';
import { useInstrumentStore } from '@/store/useInstrumentStore';
import { useSimulationStore } from '@/store/useSimulationStore';
import { COMPONENT_CATALOG, RESISTOR_PRESET_OHMS } from '@/catalog/componentCatalog';
import { formatHoleLabel } from '@/engine/breadboardGeometry';
import { getBoardMetrics, projectHoleToSVG, svgPointToGrid } from '@/canvas/boardProjection';
import { WIRE_COLOR_HEX, useCircuitStore } from '@/store/useCircuitStore';
import { useUIStore } from '@/store/useUIStore';
import type { WireColor, WireRoutingStyle } from '@/types/circuit';
import { StatusBadge } from '@/components/common/StatusBadge';

const WIRE_COLORS: WireColor[] = [
  'red',
  'black',
  'blue',
  'yellow',
  'green',
  'orange',
  'white',
  'purple',
];

const POWER_RATINGS = [0.25, 0.5, 1, 2, 5];
const LED_COLORS = ['red', 'green', 'yellow', 'blue', 'white'];

export const PropertiesPanel: React.FC = () => {
  const {
    selectedEntity,
    setSelectedEntity,
    selectedCatalogId,
    loupeEnabled,
    toggleLoupe,
    boardRotatedOverride,
    toggleBoardRotation,
  } = useUIStore();
  const { status: simStatus, lastResult, scheduleLiveResim } = useSimulationStore();
  const { functionGen } = useInstrumentStore();
  const {
    boards,
    components,
    wires,
    probes,
    setBoardType,
    toggleSplitPowerRails,
    clearCircuit,
    rotateComponent,
    duplicateComponent,
    deleteComponent,
    updateComponentParams: rawUpdateComponentParams,
    updateComponentMeta: rawUpdateComponentMeta,
    updateWire,
    addWireWaypoint,
    clearWireWaypoints,
    deleteWire,
    updateProbeAttenuation,
    deleteProbe,
  } = useCircuitStore();

  const updateComponentParams = (id: string, patch: Record<string, number | string | boolean>) => {
    rawUpdateComponentParams(id, patch);
    scheduleLiveResim();
  };

  const updateComponentMeta = (
    id: string,
    patch: Partial<{ designator: string; toleranceMode: 'ideal' | 'realistic'; powerRatingW: number }>,
  ) => {
    rawUpdateComponentMeta(id, patch);
    scheduleLiveResim();
  };

  // Sync optional Web Audio speaker output with real ngspice simulated output
  useEffect(() => {
    const activeSpeaker = components.find(
      (c) => c.catalogId === 'speaker-8ohm' && Boolean(c.params.audioEnabled),
    );
    if (!activeSpeaker || simStatus !== 'running' || !lastResult?.transient) {
      speakerAudio.stop();
      return;
    }
    const ch2 = lastResult.transient.metrics.ch2;
    const freq = ch2?.frequencyHz ?? functionGen.frequencyHz;
    const vRms = ch2?.vRmsAc ?? 0;
    const waveMap: Record<string, OscillatorType> = {
      sine: 'sine',
      square: 'square',
      triangle: 'triangle',
    };
    speakerAudio.update(true, freq, vRms, waveMap[functionGen.waveform] ?? 'sine');
    return () => {
      if (!components.some((c) => c.catalogId === 'speaker-8ohm' && Boolean(c.params.audioEnabled))) {
        speakerAudio.stop();
      }
    };
  }, [components, simStatus, lastResult, functionGen.frequencyHz, functionGen.waveform]);

  const mainBoard = boards[0];

  // 1. Selected Placed Component Inspector
  if (selectedEntity?.kind === 'component') {
    const comp = components.find((c) => c.id === selectedEntity.id);
    const def = comp ? COMPONENT_CATALOG.find((c) => c.id === comp.catalogId) : null;
    if (comp && def) {
      const isResistor =
        def.packageType === 'axial-resistor' || def.packageType === 'power-resistor-2w';
      const isBjt = def.id.startsWith('bjt-');
      const isJfet = def.id === 'jfet-2n5458';
      const isCap =
        def.packageType === 'ceramic-cap' || def.packageType === 'electrolytic-cap';
      const isLed = def.packageType === 'led-5mm';
      const isSpeaker = def.packageType === 'speaker';

      return (
        <div className="thin-scroll flex h-full min-h-0 flex-col gap-3 overflow-y-auto bg-[var(--bg-main)] p-3">
          {/* Header & Quick Actions */}
          <section className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5 shrink-0 text-[var(--color-primary)]" />
                  <h3 className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {comp.designator} · {def.shortName}
                  </h3>
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {def.name} ({comp.rotation}°)
                </div>
              </div>
              <StatusBadge variant="core">배치됨</StatusBadge>
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => rotateComponent(comp.id)}
                className="inline-flex items-center justify-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>회전</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const copy = duplicateComponent(comp.id);
                  if (copy) setSelectedEntity({ kind: 'component', id: copy.id });
                }}
                className="inline-flex items-center justify-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>복제</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteComponent(comp.id);
                  setSelectedEntity(null);
                }}
                className="inline-flex items-center justify-center gap-1 rounded-[8px] border border-[var(--color-error)]/30 bg-[var(--bg-main)] py-1.5 text-[11px] font-medium text-[var(--color-error)] hover:bg-[var(--color-error-soft)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>삭제</span>
              </button>
            </div>
          </section>

          {/* Editable Electrical Parameters */}
          <section className="space-y-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3">
            <div className="text-xs font-semibold text-[var(--text-primary)]">소자 파라미터</div>

            {/* Designator */}
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="prop-designator" className="text-[11px] text-[var(--text-secondary)]">
                참조 기호
              </label>
              <input
                id="prop-designator"
                name="designator"
                type="text"
                value={comp.designator}
                onChange={(e) => updateComponentMeta(comp.id, { designator: e.target.value })}
                className="h-7 w-28 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 text-right text-xs font-medium tabular-nums focus:border-[var(--color-primary)] focus:bg-[var(--bg-main)] focus:outline-none"
              />
            </div>

            {/* Resistor Controls */}
            {isResistor && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="prop-ohms" className="text-[11px] text-[var(--text-secondary)]">
                    저항값 (Ω)
                  </label>
                  <input
                    id="prop-ohms"
                    name="resistanceOhms"
                    type="number"
                    min={1}
                    max={100000000}
                    step="any"
                    value={Number(comp.params.resistanceOhms ?? 1000)}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (v > 0) updateComponentParams(comp.id, { resistanceOhms: v });
                    }}
                    className="h-7 w-28 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 text-right text-xs font-medium tabular-nums focus:border-[var(--color-primary)] focus:bg-[var(--bg-main)] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 text-[10px] font-medium text-[var(--text-secondary)]">
                    보고서 프리셋 저항값
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {RESISTOR_PRESET_OHMS.map((r) => (
                      <button
                        key={r.label}
                        type="button"
                        onClick={() =>
                          updateComponentParams(comp.id, {
                            resistanceOhms: r.ohms,
                            powerRatingW: r.powerW,
                          })
                        }
                        className={`rounded-[6px] border px-1.5 py-0.5 text-[10px] tabular-nums transition-colors ${
                          Number(comp.params.resistanceOhms) === r.ohms
                            ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] font-semibold text-[var(--color-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="mb-1 text-[10px] text-[var(--text-secondary)]">컬러 띠</div>
                    <div className="grid grid-cols-2 gap-1">
                      {[4, 5].map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => updateComponentParams(comp.id, { bands: b })}
                          className={`rounded-[6px] border py-1 text-[11px] font-medium ${
                            Number(comp.params.bands ?? 4) === b
                              ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                              : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {b}색
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[10px] text-[var(--text-secondary)]">오차 모드</div>
                    <div className="grid grid-cols-2 gap-1">
                      {(['ideal', 'realistic'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => updateComponentMeta(comp.id, { toleranceMode: mode })}
                          className={`rounded-[6px] border py-1 text-[11px] font-medium ${
                            comp.toleranceMode === mode
                              ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                              : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {mode === 'ideal' ? '이상적' : '현실'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-1 text-[10px] text-[var(--text-secondary)]">정격 전력</div>
                  <div className="grid grid-cols-5 gap-1">
                    {POWER_RATINGS.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => updateComponentParams(comp.id, { powerRatingW: w })}
                        className={`rounded-[6px] border py-1 text-[10px] font-medium tabular-nums ${
                          Number(comp.params.powerRatingW ?? comp.powerRatingW ?? 0.25) === w
                            ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {w === 0.25 ? '1/4W' : w === 0.5 ? '1/2W' : `${w}W`}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* BJT Controls (2N3904 / 2N3906 / 2N3053) */}
            {isBjt && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="prop-bf" className="text-[11px] text-[var(--text-secondary)]">
                    전류 이득 βF
                  </label>
                  <input
                    id="prop-bf"
                    name="bf"
                    type="number"
                    min={20}
                    max={500}
                    value={Number(comp.params.bf ?? 200)}
                    onChange={(e) => updateComponentParams(comp.id, { bf: Number(e.target.value) })}
                    className="h-7 w-24 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 text-right text-xs font-medium tabular-nums"
                  />
                </div>
              </div>
            )}

            {/* 2N5458 JFET Controls (IDSS & VGS(off) with lab report deviation preset) */}
            {isJfet && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="prop-idss" className="text-[11px] text-[var(--text-secondary)]">
                    IDSS (mA)
                  </label>
                  <input
                    id="prop-idss"
                    name="idssMa"
                    type="number"
                    min={0.5}
                    max={15}
                    step={0.01}
                    value={Number(comp.params.idssMa ?? 6.0)}
                    onChange={(e) =>
                      updateComponentParams(comp.id, { idssMa: Number(e.target.value) })
                    }
                    className="h-7 w-24 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 text-right text-xs font-medium tabular-nums"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="prop-vgsoff" className="text-[11px] text-[var(--text-secondary)]">
                    VGS(off) / VTO (V)
                  </label>
                  <input
                    id="prop-vgsoff"
                    name="vgsOffV"
                    type="number"
                    min={-8}
                    max={-0.2}
                    step={0.01}
                    value={Number(comp.params.vgsOffV ?? -3.0)}
                    onChange={(e) =>
                      updateComponentParams(comp.id, { vgsOffV: Number(e.target.value) })
                    }
                    className="h-7 w-24 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 text-right text-xs font-medium tabular-nums"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateComponentParams(comp.id, { idssMa: 3.69, vgsOffV: -0.63 })
                  }
                  className="w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-1 text-[10px] font-medium text-[var(--color-primary)] hover:bg-[var(--bg-active-soft)]"
                >
                  보고서 실측 편차 적용 (3.69mA / -0.63V)
                </button>
              </div>
            )}

            {/* Capacitor Controls */}
            {isCap && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="prop-cap" className="text-[11px] text-[var(--text-secondary)]">
                    정전용량 (µF)
                  </label>
                  <input
                    id="prop-cap"
                    name="capacitanceUf"
                    type="number"
                    min={0.0001}
                    max={10000}
                    step="any"
                    value={Number(comp.params.capacitanceUf ?? 0.1)}
                    onChange={(e) =>
                      updateComponentParams(comp.id, { capacitanceUf: Number(e.target.value) })
                    }
                    className="h-7 w-24 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 text-right text-xs font-medium tabular-nums"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {(def.packageType === 'ceramic-cap'
                    ? [0.01, 0.1, 0.22]
                    : [1, 10, 47, 100]
                  ).map((uF) => (
                    <button
                      key={uF}
                      type="button"
                      onClick={() => updateComponentParams(comp.id, { capacitanceUf: uF })}
                      className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 py-0.5 text-[10px] tabular-nums hover:border-[var(--color-primary)]"
                    >
                      {uF}µF
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* LED Color Selector */}
            {isLed && (
              <div>
                <div className="mb-1 text-[10px] text-[var(--text-secondary)]">LED 색상 (Vf 자동 반영)</div>
                <div className="grid grid-cols-5 gap-1">
                  {LED_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => updateComponentParams(comp.id, { color: col })}
                      className={`rounded-[6px] border py-1 text-[10px] font-medium capitalize ${
                        String(comp.params.color) === col
                          ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {col}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Speaker Impedance & Optional Web Audio Playback */}
            {isSpeaker && (
              <div className="space-y-2">
                <div>
                  <div className="mb-1 text-[10px] text-[var(--text-secondary)]">스피커 임피던스</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[8, 16].map((imp) => (
                      <button
                        key={imp}
                        type="button"
                        onClick={() => updateComponentParams(comp.id, { impedanceOhms: imp })}
                        className={`rounded-[6px] border py-1 text-xs font-medium tabular-nums ${
                          Number(comp.params.impedanceOhms ?? 8) === imp
                            ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {imp}Ω
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateComponentParams(comp.id, {
                      audioEnabled: !Boolean(comp.params.audioEnabled),
                    })
                  }
                  className={`flex w-full items-center justify-center gap-1.5 rounded-[8px] border py-1.5 text-xs font-medium transition-colors ${
                    Boolean(comp.params.audioEnabled)
                      ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                  }`}
                >
                  {Boolean(comp.params.audioEnabled) ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {Boolean(comp.params.audioEnabled)
                      ? 'Web Audio 사운드 ON'
                      : 'Web Audio 사운드 OFF'}
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* Live SPICE Telemetry Card (Real measured power/current/warnings) */}
          {simStatus === 'running' && lastResult?.telemetry[comp.id] && (
            <section
              className={`rounded-[10px] border p-3 text-xs tabular-nums ${
                lastResult.telemetry[comp.id].overheated ||
                lastResult.telemetry[comp.id].reversePolarity ||
                lastResult.telemetry[comp.id].ledBurnedOut
                  ? 'border-[var(--color-error)]/40 bg-[var(--color-error-soft)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)]">실시간 SPICE 계측</span>
                {lastResult.telemetry[comp.id].overheated && (
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-error)]">
                    <Flame className="h-3.5 w-3.5" />
                    발열 초과
                  </span>
                )}
              </div>
              <div className="mt-1.5 space-y-1 font-mono text-[11px]">
                {lastResult.telemetry[comp.id].voltageAcrossV !== undefined && (
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">단자 전압</span>
                    <span>{lastResult.telemetry[comp.id].voltageAcrossV!.toFixed(3)} V</span>
                  </div>
                )}
                {lastResult.telemetry[comp.id].currentA !== undefined && (
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">전류</span>
                    <span>{(lastResult.telemetry[comp.id].currentA! * 1000).toFixed(2)} mA</span>
                  </div>
                )}
                {lastResult.telemetry[comp.id].powerW !== undefined && (
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">소비 전력</span>
                    <span
                      className={
                        lastResult.telemetry[comp.id].overheated
                          ? 'font-bold text-[var(--color-error)]'
                          : ''
                      }
                    >
                      {lastResult.telemetry[comp.id].powerW!.toFixed(3)} W
                      {lastResult.telemetry[comp.id].ratedPowerW !== undefined
                        ? ` / ${lastResult.telemetry[comp.id].ratedPowerW}W`
                        : ''}
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Live Pin-to-Hole Mapping */}
          <section className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3">
            <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              핀 연결 상태 (실시간 스냅)
            </div>
            <div className="grid grid-cols-2 gap-1">
              {def.pins.map((pin) => {
                const hole = comp.pinBindings[pin.id];
                return (
                  <div
                    key={pin.id}
                    className="flex items-center justify-between rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 py-1 text-[11px] tabular-nums"
                  >
                    <span className="font-medium text-[var(--text-primary)]">{pin.label}</span>
                    <span
                      className={
                        hole
                          ? 'font-semibold text-[var(--color-primary)]'
                          : 'text-[var(--color-warning)]'
                      }
                    >
                      {hole ? formatHoleLabel(hole) : '미연결'}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      );
    }
  }

  // 2. Selected Wire Inspector
  if (selectedEntity?.kind === 'wire') {
    const wire = wires.find((w) => w.id === selectedEntity.id);
    if (wire) {
      const handleAddMidpoint = () => {
        const b1 = boards.find((b) => b.id === wire.from.boardId);
        const b2 = boards.find((b) => b.id === wire.to.boardId);
        if (!b1 || !b2) return;
        const p1 = projectHoleToSVG(wire.from, b1);
        const p2 = projectHoleToSVG(wire.to, b2);
        const midSvg = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 - 16 };
        const pitch = getBoardMetrics(b1).pitch;
        addWireWaypoint(wire.id, svgPointToGrid(midSvg, pitch));
      };

      return (
        <div className="thin-scroll flex h-full min-h-0 flex-col gap-3 overflow-y-auto bg-[var(--bg-main)] p-3">
          <section className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Spline className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                <span>점퍼 와이어</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  deleteWire(wire.id);
                  setSelectedEntity(null);
                }}
                className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[11px] font-medium text-[var(--color-error)] hover:bg-[var(--color-error-soft)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>삭제</span>
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between rounded-[6px] bg-[var(--bg-main)] px-2.5 py-1.5 text-[11px] tabular-nums">
              <span>{formatHoleLabel(wire.from)}</span>
              <span className="text-[var(--text-secondary)]">→</span>
              <span>{formatHoleLabel(wire.to)}</span>
            </div>
            <p className="mt-1.5 text-[10px] leading-4 text-[var(--text-secondary)]">
              양쪽 끝점 핸들을 꾹 눌러 드래그하면 다른 구멍으로 바로 옮길 수 있습니다.
            </p>
          </section>

          <section className="space-y-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3">
            <div>
              <div className="mb-1.5 text-[11px] font-medium text-[var(--text-secondary)]">색상</div>
              <div className="flex flex-wrap gap-2">
                {WIRE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updateWire(wire.id, { color: c })}
                    aria-label={`와이어 색상 ${c}`}
                    className={`h-6 w-6 rounded-full border transition-transform ${
                      wire.color === c
                        ? 'scale-110 border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/30'
                        : 'border-[var(--border-strong)]'
                    }`}
                    style={{ backgroundColor: WIRE_COLOR_HEX[c] }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                배선 형태
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'manhattan', label: '직각' },
                    { id: 'straight', label: '직선' },
                    { id: 'bezier', label: '곡선' },
                  ] as { id: WireRoutingStyle; label: string }[]
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => updateWire(wire.id, { routingStyle: st.id })}
                    className={`rounded-[8px] border py-1.5 text-xs font-medium ${
                      wire.routingStyle === st.id
                        ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                  꺾임점 (Waypoints: {wire.waypoints.length})
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleAddMidpoint}
                  className="inline-flex items-center justify-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--color-primary)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>꺾임점 추가</span>
                </button>
                <button
                  type="button"
                  onClick={() => clearWireWaypoints(wire.id)}
                  disabled={wire.waypoints.length === 0}
                  className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-1.5 text-[11px] font-medium text-[var(--text-secondary)] disabled:opacity-40"
                >
                  초기화
                </button>
              </div>
            </div>
          </section>
        </div>
      );
    }
  }

  // 3. Selected Probe Inspector
  if (selectedEntity?.kind === 'probe') {
    const probe = probes.find((p) => p.id === selectedEntity.id);
    if (probe) {
      return (
        <div className="thin-scroll flex h-full min-h-0 flex-col gap-3 overflow-y-auto bg-[var(--bg-main)] p-3">
          <section className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Crosshair className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                <span>{probe.label}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  deleteProbe(probe.id);
                  setSelectedEntity(null);
                }}
                className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[11px] font-medium text-[var(--color-error)] hover:bg-[var(--color-error-soft)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>제거</span>
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between rounded-[6px] bg-[var(--bg-main)] px-2.5 py-1.5 text-[11px] tabular-nums">
              <span className="text-[var(--text-secondary)]">연결 홀</span>
              <span className="font-semibold text-[var(--color-primary)]">
                {formatHoleLabel(probe.hole)}
              </span>
            </div>
            <p className="mt-1.5 text-[10px] leading-4 text-[var(--text-secondary)]">
              프로브를 꾹 눌러 드래그하면 다른 구멍으로 바로 옮겨 측정할 수 있습니다.
            </p>
            {probe.style === 'scope-probe' && (
              <div className="mt-2.5">
                <div className="mb-1 text-[10px] text-[var(--text-secondary)]">프로브 감쇠비</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['1X', '10X'] as const).map((att) => (
                    <button
                      key={att}
                      type="button"
                      onClick={() => updateProbeAttenuation(probe.id, att)}
                      className={`rounded-[8px] border py-1 text-xs font-medium ${
                        (probe.attenuation ?? '10X') === att
                          ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {att}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      );
    }
  }

  // 4. Default View: Breadboard Settings + Catalog Spec Preview
  const selectedItem = COMPONENT_CATALOG.find((c) => c.id === selectedCatalogId) ?? null;

  return (
    <div className="thin-scroll flex h-full min-h-0 flex-col gap-3 overflow-y-auto bg-[var(--bg-main)] p-3">
      {mainBoard && (
        <section className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Grid3X3 className="h-3.5 w-3.5 text-[var(--color-primary)]" />
              <span>브레드보드 설정</span>
            </div>
            <StatusBadge variant="core">Active</StatusBadge>
          </div>

          <div className="mt-2.5 space-y-2">
            <div>
              <div className="mb-1 text-[11px] font-medium text-[var(--text-secondary)]">
                보드 규격
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { type: '400', label: '400홀' },
                    { type: '830', label: '830홀' },
                    { type: '2390-3t5d', label: '2390 풀배열' },
                  ] as const
                ).map(({ type, label }) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setBoardType(mainBoard.id, type)}
                    className={`rounded-[8px] border py-1.5 text-[11px] font-medium tabular-nums transition-colors ${
                      mainBoard.type === type
                        ? 'border-[var(--color-primary)] bg-[var(--bg-main)] text-[var(--color-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {mainBoard.type === '2390-3t5d' && (
                <p className="mt-1.5 text-[10px] leading-4 text-[var(--text-secondary)]">
                  3T5D 대형 실습 보드: 터미널 3열(63행×3) + 전원 레일 5줄 + Va/Vb/Vc/GND 바인딩 포스트
                </p>
              )}
            </div>

            {(mainBoard.type === '830' || mainBoard.type === '2390-3t5d') && (
              <label className="flex items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-2 text-xs">
                <span className="text-[var(--text-primary)]">전원 레일 25홀 분할</span>
                <input
                  id="split-power-rails-toggle"
                  name="split-power-rails"
                  type="checkbox"
                  checked={mainBoard.splitPowerRails}
                  onChange={() => toggleSplitPowerRails(mainBoard.id)}
                  className="h-4 w-4 accent-[var(--color-primary)]"
                />
              </label>
            )}

            <label className="flex items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-2 text-xs">
              <span className="text-[var(--text-primary)]">배선/이동 시 확대경 루페</span>
              <input
                id="touch-loupe-toggle"
                name="touch-loupe-toggle"
                type="checkbox"
                checked={loupeEnabled}
                onChange={toggleLoupe}
                className="h-4 w-4 accent-[var(--color-primary)]"
              />
            </label>

            <button
              type="button"
              onClick={() => toggleBoardRotation(Boolean(boardRotatedOverride))}
              className="flex w-full items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>브레드보드 가로/세로 회전 (90°)</span>
            </button>

            {(components.length > 0 || wires.length > 0 || probes.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  clearCircuit();
                  setSelectedEntity(null);
                }}
                className="flex w-full items-center justify-center gap-1 rounded-[8px] border border-[var(--color-error)]/25 bg-[var(--bg-main)] py-1.5 text-[11px] font-medium text-[var(--color-error)] hover:bg-[var(--color-error-soft)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>보드 전체 비우기</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Selected Catalog Item Quick Reference */}
      {selectedItem && (
        <section className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 shrink-0 text-[var(--color-primary)]" />
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                {selectedItem.name}
              </h3>
            </div>
            <StatusBadge variant="neutral">Spec</StatusBadge>
          </div>
          <p className="mt-1.5 text-[11px] leading-4 text-[var(--text-secondary)]">
            {selectedItem.description}
          </p>
          {selectedItem.pins.length > 0 && (
            <div className="mt-2.5 grid grid-cols-2 gap-1">
              {selectedItem.pins.map((pin) => (
                <div
                  key={pin.id}
                  className="flex items-center justify-between rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 py-1 text-[11px] tabular-nums"
                >
                  <span className="font-medium text-[var(--text-primary)]">{pin.label}</span>
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    ({pin.offset.x}, {pin.offset.y})
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
