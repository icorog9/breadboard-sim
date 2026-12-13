import React from 'react';
import { Gauge, Plus, Trash2 } from 'lucide-react';
import { formatResistance } from '@/catalog/resistorCodes';
import { measureEquivalentResistance } from '@/simulation/ohmmeter';
import { useCircuitStore } from '@/store/useCircuitStore';
import { useInstrumentStore } from '@/store/useInstrumentStore';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useUIStore } from '@/store/useUIStore';
import type { DMMMode } from '@/types/instruments';

const DMM_MODES: { id: DMMMode; label: string }[] = [
  { id: 'dc-v', label: 'DC V' },
  { id: 'ac-v', label: 'AC V' },
  { id: 'dc-i', label: 'DC I' },
  { id: 'ohm', label: 'Ω' },
  { id: 'diode', label: 'Diode' },
];

export const MultimeterPanel: React.FC = () => {
  const { multimeters, addMultimeter, removeMultimeter, setMultimeterMode, powerSupply } =
    useInstrumentStore();
  const { status, lastResult } = useSimulationStore();
  const { boards, components, wires, probes } = useCircuitStore();
  const { selectedEntity, setCanvasTool, setActiveProbeRole } = useUIStore();

  const dmmPosProbe = probes.find((p) => p.role === 'dmm-pos');
  const dmmNegProbe = probes.find((p) => p.role === 'dmm-neg');
  const hasDmmProbe = Boolean(dmmPosProbe);

  const computeReading = (mode: DMMMode): { value: string; note: string } => {
    if (mode === 'ohm') {
      if (status === 'running' && powerSupply.enabled) {
        return { value: 'PWR ON', note: '저항 측정 시 전원을 차단하세요' };
      }
      // 1. Real probe-to-probe equivalent resistance measurement (멀티미터 + / − 프로브 연결 시)
      if (dmmPosProbe && dmmNegProbe) {
        const res = measureEquivalentResistance(
          boards,
          components,
          wires,
          dmmPosProbe.hole,
          dmmNegProbe.hole,
        );
        if (res.status === 'short') {
          return { value: '0.00 Ω', note: '프로브 단락 (동일 노드)' };
        }
        if (res.status === 'ok') {
          return { value: formatResistance(res.ohms), note: '멀티미터 +/− 등가저항' };
        }
        return { value: 'OL', note: '프로브 간 개방 (미연결)' };
      }
      // 2. Fallback: standalone resistance of selected resistor component
      if (selectedEntity?.kind === 'component') {
        const comp = components.find((c) => c.id === selectedEntity.id);
        if (comp && (comp.catalogId === 'resistor' || comp.catalogId === 'resistor-power-22')) {
          const ohms = Number(comp.params.resistanceOhms ?? 1000);
          return {
            value: formatResistance(ohms),
            note: `${comp.designator} 단독 측정 (${comp.toleranceMode === 'realistic' ? '실측 오차' : '이상적'})`,
          };
        }
      }
      return { value: 'OL', note: '멀티미터 +/− 프로브를 저항 양단에 꽂으세요' };
    }

    if (status !== 'running' || !lastResult) {
      return { value: '—', note: 'Run Simulation 실행 대기' };
    }

    if (mode === 'dc-v') {
      if (lastResult.dmmVoltageV === null) {
        return { value: '— V', note: 'DMM +/− 프로브를 보드에 연결하세요' };
      }
      return { value: `${lastResult.dmmVoltageV.toFixed(3)} V`, note: 'DMM +/− 전위차' };
    }

    if (mode === 'ac-v') {
      if (lastResult.dmmAcVoltageV === null) {
        return { value: '— Vrms', note: 'AC 신호 및 DMM 프로브 필요' };
      }
      return { value: `${lastResult.dmmAcVoltageV.toFixed(3)} Vrms`, note: 'AC RMS' };
    }

    if (mode === 'dc-i') {
      if (selectedEntity?.kind === 'component') {
        const tel = lastResult.telemetry[selectedEntity.id];
        if (tel?.currentA !== undefined) {
          return {
            value: `${(tel.currentA * 1000).toFixed(3)} mA`,
            note: `${tel.designator} 분기 전류`,
          };
        }
      }
      if (lastResult.psuCurrentsA.ch1 !== null) {
        return {
          value: `${(lastResult.psuCurrentsA.ch1 * 1000).toFixed(2)} mA`,
          note: 'CH1 공급 전류 (소자 선택 시 분기 전류)',
        };
      }
      return { value: '— mA', note: '부품 선택 또는 전원 연결 필요' };
    }

    // Diode / continuity mode
    if (selectedEntity?.kind === 'component') {
      const comp = components.find((c) => c.id === selectedEntity.id);
      if (comp?.catalogId === 'led-5mm') {
        const color = String(comp.params.color ?? 'red');
        const vfMap: Record<string, string> = {
          red: '1.88 V',
          yellow: '2.02 V',
          green: '2.22 V',
          blue: '3.10 V',
          white: '3.10 V',
        };
        return { value: vfMap[color] ?? '1.90 V', note: `${comp.designator} (${color} LED Vf)` };
      }
      if (comp?.catalogId.startsWith('diode-')) {
        return { value: '0.68 V', note: `${comp.designator} 실리콘 순방향` };
      }
    }
    return { value: 'OL', note: '다이오드/LED 선택 시 Vf 표시' };
  };

  return (
    <section className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Gauge className="h-3.5 w-3.5 text-[var(--color-primary)]" />
          <span>Digital Multimeter ({multimeters.length})</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setActiveProbeRole('dmm-pos');
              setCanvasTool('probe');
            }}
            className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-primary)]"
          >
            {hasDmmProbe ? '프로브 이동' : '+ 프로브'}
          </button>
          <button
            type="button"
            onClick={addMultimeter}
            aria-label="멀티미터 추가"
            className="flex h-5 w-5 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-primary)] hover:border-[var(--color-primary)]"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="mt-2 space-y-2">
        {multimeters.map((dmm) => {
          const reading = computeReading(dmm.mode);
          return (
            <div
              key={dmm.id}
              className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                  {dmm.label}
                </span>
                {multimeters.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeMultimeter(dmm.id)}
                    aria-label={`${dmm.label} 삭제`}
                    className="text-[var(--text-secondary)] hover:text-[var(--color-error)]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>

              <div className="mt-1 flex items-baseline justify-between gap-2 tabular-nums">
                <span className="font-mono text-base font-bold text-[var(--text-primary)]">
                  {reading.value}
                </span>
                <span className="truncate text-[10px] text-[var(--text-secondary)]">
                  {reading.note}
                </span>
              </div>

              <div className="mt-1.5 grid grid-cols-5 gap-1">
                {DMM_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMultimeterMode(dmm.id, m.id)}
                    className={`rounded-[5px] py-0.5 text-[10px] font-medium transition-colors ${
                      dmm.mode === m.id
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
