import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Info,
  PlayCircle,
  Terminal,
  Trash2,
} from 'lucide-react';
import { resolveBreadboardNets } from '@/engine/breadboardGeometry';
import type { ConsoleTab, ViewportState } from '@/types/viewport';
import { useCircuitStore } from '@/store/useCircuitStore';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useUIStore } from '@/store/useUIStore';
import { StatusBadge } from '@/components/common/StatusBadge';

interface BottomConsoleProps {
  viewport: ViewportState;
  embedded?: boolean;
}

const TABS: { id: ConsoleTab; label: string; icon: React.ReactNode }[] = [
  { id: 'simulation', label: 'Simulation', icon: <PlayCircle className="h-3.5 w-3.5" /> },
  { id: 'console', label: 'Console', icon: <Terminal className="h-3.5 w-3.5" /> },
  { id: 'errors', label: 'Errors', icon: <AlertTriangle className="h-3.5 w-3.5" /> },
  { id: 'circuit-info', label: 'Circuit Info', icon: <Info className="h-3.5 w-3.5" /> },
];

export const BottomConsole: React.FC<BottomConsoleProps> = ({ viewport, embedded = false }) => {
  const { activeConsoleTab, setActiveConsoleTab, consoleOpen, toggleConsole } = useUIStore();
  const { boards, components, wires, probes } = useCircuitStore();
  const { engineMode, status, lastResult, ercIssues, logs, clearLogs } = useSimulationStore();
  const netInfo = useMemo(() => resolveBreadboardNets(boards, wires), [boards, wires]);

  const renderContent = () => {
    if (activeConsoleTab === 'simulation') {
      const nodeEntries = lastResult
        ? Object.entries(lastResult.dcNodeVoltages).filter(([k]) => k !== '0')
        : [];
      return (
        <div className="space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[var(--text-primary)]">SPICE 엔진</span>
              <StatusBadge
                variant={
                  status === 'error' ? 'error' : status === 'running' ? 'success' : 'core'
                }
              >
                ngspice-45.2 WASM ({status})
              </StatusBadge>
              {lastResult && (
                <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                  {lastResult.elapsedMs.toFixed(0)}ms
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-1 text-[11px] tabular-nums">
              <span>
                CH1 I:{' '}
                <strong className="text-[var(--text-primary)]">
                  {lastResult?.psuCurrentsA.ch1 != null
                    ? `${(lastResult.psuCurrentsA.ch1 * 1000).toFixed(2)}mA`
                    : '—'}
                </strong>
              </span>
              <span>
                CH2 I:{' '}
                <strong className="text-[var(--text-primary)]">
                  {lastResult?.psuCurrentsA.ch2 != null
                    ? `${(lastResult.psuCurrentsA.ch2 * 1000).toFixed(2)}mA`
                    : '—'}
                </strong>
              </span>
              <span>
                DMM:{' '}
                <strong className="text-[var(--text-primary)]">
                  {lastResult?.dmmVoltageV != null ? `${lastResult.dmmVoltageV.toFixed(3)}V` : '—'}
                </strong>
              </span>
            </div>
          </div>

          {nodeEntries.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 font-mono text-[11px] tabular-nums">
              {nodeEntries.slice(0, 12).map(([node, v]) => (
                <span
                  key={node}
                  className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 py-0.5 text-[var(--text-primary)]"
                >
                  V({node}) = {v.toFixed(3)}V
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-[var(--text-secondary)]">
              회로를 구성하고 상단 Run Simulation 버튼을 누르면 ngspice-wasm이 실제 DC 동작점(.op) 및
              과도 파형(.tran)을 계산합니다.
            </p>
          )}
        </div>
      );
    }

    if (activeConsoleTab === 'console') {
      return (
        <div className="space-y-1 font-mono text-[11px]">
          <div className="mb-1 flex items-center justify-between font-sans">
            <span className="text-[11px] text-[var(--text-secondary)]">
              시스템 로그 ({logs.length})
            </span>
            {logs.length > 0 && (
              <button
                type="button"
                onClick={clearLogs}
                className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
              >
                <Trash2 className="h-3 w-3" />
                <span>지우기</span>
              </button>
            )}
          </div>
          {logs.length === 0 ? (
            <div className="text-[var(--text-secondary)]">기록된 로그가 없습니다.</div>
          ) : (
            logs.map((entry) => (
              <div
                key={entry.id}
                className="flex items-start gap-2 rounded-[6px] px-1.5 py-0.5 hover:bg-[var(--bg-secondary)]"
              >
                <span className="shrink-0 text-[var(--text-secondary)] tabular-nums">
                  [{entry.timestamp}]
                </span>
                <span
                  className={`shrink-0 uppercase ${
                    entry.level === 'error'
                      ? 'text-[var(--color-error)]'
                      : entry.level === 'warn'
                        ? 'text-[var(--color-warning)]'
                        : 'text-[var(--color-primary)]'
                  }`}
                >
                  {entry.source}
                </span>
                <span className="text-[var(--text-primary)]">{entry.message}</span>
              </div>
            ))
          )}
        </div>
      );
    }

    if (activeConsoleTab === 'errors') {
      return ercIssues.length === 0 ? (
        <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <StatusBadge variant="success">ERC 0건</StatusBadge>
          <span>현재 검출된 회로 오류·경고가 없습니다.</span>
        </div>
      ) : (
        <div className="space-y-1.5 text-xs">
          {ercIssues.map((issue) => (
            <div
              key={issue.id}
              className={`flex items-center gap-2 rounded-[6px] px-2.5 py-1.5 ${
                issue.severity === 'error'
                  ? 'bg-[var(--color-error-soft)] text-[var(--color-error)]'
                  : issue.severity === 'warning'
                    ? 'bg-[var(--color-warning-soft)] text-[#9A6700]'
                    : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
              }`}
            >
              <span className="font-mono text-[10px] font-semibold">[{issue.code}]</span>
              <span>{issue.message}</span>
            </div>
          ))}
        </div>
      );
    }

    // circuit-info
    const primaryBoard = boards[0];
    return (
      <div className="grid grid-cols-2 gap-2 text-xs tabular-nums sm:grid-cols-4">
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 py-1.5">
          <div className="text-[10px] text-[var(--text-secondary)]">브레드보드</div>
          <div className="font-semibold text-[var(--text-primary)]">
            {primaryBoard
              ? primaryBoard.type === '2390-3t5d'
                ? `2390홀 3T5D (${boards.length})`
                : `${primaryBoard.type}홀 (${boards.length})`
              : '0'}
          </div>
        </div>
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 py-1.5">
          <div className="text-[10px] text-[var(--text-secondary)]">부품 / 와이어 / 프로브</div>
          <div className="font-semibold text-[var(--text-primary)]">
            {components.length} / {wires.length} / {probes.length}
          </div>
        </div>
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 py-1.5">
          <div className="text-[10px] text-[var(--text-secondary)]">연결 Net / 뷰포트</div>
          <div className="font-semibold text-[var(--text-primary)]">
            {netInfo.wireConnectedNetCount} Nets · {viewport.mode}
          </div>
        </div>
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 py-1.5">
          <div className="text-[10px] text-[var(--text-secondary)]">SPICE 엔진</div>
          <div className="font-semibold text-[var(--text-primary)]">{engineMode}</div>
        </div>
      </div>
    );
  };

  if (embedded) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-[var(--bg-main)]">
        <div className="flex shrink-0 items-center gap-1 border-b border-[var(--border-subtle)] px-2.5 py-1.5 overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveConsoleTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-[8px] px-2.5 py-1 text-xs font-medium transition-colors ${
                activeConsoleTab === tab.id
                  ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
        <div className="thin-scroll flex-1 overflow-y-auto p-3">{renderContent()}</div>
      </div>
    );
  }

  return (
    <section className="safe-pad-bottom shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-main)]">
      {/* Header Bar */}
      <div className="flex h-9 items-center justify-between px-3">
        <div className="flex items-center gap-1 overflow-x-auto">
          {TABS.map((tab) => {
            const active = consoleOpen && activeConsoleTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveConsoleTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.id === 'errors' && (
                  <span className="rounded-full bg-[var(--bg-secondary)] px-1.5 text-[10px] tabular-nums text-[var(--text-secondary)]">
                    {ercIssues.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden text-[11px] tabular-nums text-[var(--text-secondary)] md:inline">
            {viewport.mode} · {viewport.width}×{viewport.height}
          </span>
          <button
            type="button"
            onClick={toggleConsole}
            aria-label={consoleOpen ? '콘솔 접기' : '콘솔 펼치기'}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
          >
            {consoleOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Collapsible Body */}
      {consoleOpen && (
        <div className="thin-scroll h-32 overflow-y-auto border-t border-[var(--border-subtle)] px-3 py-2.5">
          {renderContent()}
        </div>
      )}
    </section>
  );
};
