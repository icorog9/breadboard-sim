import React, { useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  Cpu,
  Download,
  Menu,
  MoreHorizontal,
  Play,
  Redo2,
  Settings,
  SlidersHorizontal,
  Square,
  Undo2,
  Upload,
} from 'lucide-react';
import { LAB_PRESETS, type LabPresetDefinition } from '@/presets/labPresets';
import { useInstrumentStore } from '@/store/useInstrumentStore';
import type { ViewportState } from '@/types/viewport';
import { useCircuitStore } from '@/store/useCircuitStore';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useUIStore } from '@/store/useUIStore';
import { StatusBadge } from '@/components/common/StatusBadge';

interface TopBarProps {
  viewport: ViewportState;
}

export const TopBar: React.FC<TopBarProps> = ({ viewport }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const {
    projectName,
    isSaved,
    past,
    future,
    undo,
    redo,
    exportJSON,
    importJSON,
    loadSnapshot,
    markSaved,
  } = useCircuitStore();
  const { setInstrumentConfig } = useInstrumentStore();
  const { status, engineMode, requestRun, stopSimulation, appendLog } = useSimulationStore();
  const {
    rightPanelTab,
    setRightPanelTab,
    setSelectedEntity,
    toggleTabletDrawer,
    toggleTabletRightSheet,
    toggleTabletSplitInstrument,
    tabletSplitInstrument,
    setMobileLandscapeLeftOpen,
    setMobileLandscapeRightOpen,
    mobileLandscapeLeftOpen,
    mobileLandscapeRightOpen,
    mobileInstrumentSplit,
    toggleMobileInstrumentSplit,
    setMobileSheetTab,
    setActiveConsoleTab,
  } = useUIStore();

  const isRunning = status === 'running';
  const handleRunToggle = () => {
    if (isRunning) {
      stopSimulation();
    } else {
      requestRun();
      setActiveConsoleTab(engineMode === 'not-implemented' ? 'console' : 'simulation');
    }
  };

  const handleExportJSON = () => {
    const json = exportJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.replace(/[^a-zA-Z0-9가-힣_-]+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    markSaved();
    appendLog('info', 'system', `회로 프로젝트 JSON 저장 완료 (${a.download}).`);
  };

  const handleLoadPreset = (preset: LabPresetDefinition) => {
    loadSnapshot(preset.circuit);
    setInstrumentConfig(structuredClone(preset.instruments));
    setSelectedEntity(null);
    setPresetsOpen(false);
    setRightPanelTab('instruments');
    appendLog('info', 'system', `실험 프리셋 로드: #${preset.number} ${preset.title}`);
    void requestRun();
  };

  const handleImportChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importJSON(String(reader.result ?? ''));
      if (res.ok) {
        appendLog('info', 'system', `회로 프로젝트 불러오기 완료 (${file.name}).`);
      } else {
        appendLog('error', 'system', res.error ?? '불러오기 실패');
      }
      setActiveConsoleTab('console');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const presetsPopover = presetsOpen ? (
    <div className="fixed inset-0 z-50" onClick={() => setPresetsOpen(false)}>
      <div
        className="absolute top-[52px] right-3 w-[350px] max-w-[92vw] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-2 shadow-[var(--shadow-md)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1.5 flex items-center justify-between px-2 py-1">
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            내장 전자회로실험 프리셋 (10종)
          </span>
          <span className="text-[10px] text-[var(--text-secondary)]">원클릭 로드 + 해석</span>
        </div>
        <div className="thin-scroll max-h-[65vh] space-y-1 overflow-y-auto">
          {LAB_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleLoadPreset(preset)}
              className="flex w-full flex-col rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-2 text-left transition-colors hover:border-[var(--color-primary)] hover:bg-[var(--bg-active-softer)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  #{preset.number}. {preset.title}
                </span>
              </div>
              <span className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                {preset.subtitle}
              </span>
              <span className="mt-0.5 text-[10px] font-medium text-[var(--color-primary)]">
                {preset.expectedSummary}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  ) : null;

  // Mobile Landscape: ultra-slim 40px icon-focused bar
  if (viewport.mode === 'mobile-landscape') {
    return (
      <>
        <header className="safe-pad-top safe-pad-x flex h-[40px] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-main)] px-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileLandscapeLeftOpen(!mobileLandscapeLeftOpen)}
            aria-label="부품 라이브러리 열기"
            className={`flex h-7 w-7 items-center justify-center rounded-[8px] border transition-colors ${
              mobileLandscapeLeftOpen
                ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                : 'border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
            }`}
          >
            <Menu className="h-4 w-4" />
          </button>
          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
            {projectName}
          </span>
          <StatusBadge variant="core">SPICE</StatusBadge>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={undo}
            disabled={past.length === 0}
            aria-label="실행 취소"
            className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            aria-label="다시 실행"
            className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRunToggle}
            className="flex h-7 items-center gap-1 rounded-[8px] bg-[var(--color-primary)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)]"
          >
            {isRunning ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>{isRunning ? 'Stop' : 'Run'}</span>
          </button>
          <button
            type="button"
            onClick={() => setPresetsOpen(!presetsOpen)}
            aria-label="실험 프리셋"
            className="flex h-7 w-7 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] text-[var(--color-primary)] hover:bg-[var(--bg-secondary)]"
          >
            <BookOpen className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMobileLandscapeRightOpen(!mobileLandscapeRightOpen)}
            aria-label="속성 및 계측기"
            className={`flex h-7 w-7 items-center justify-center rounded-[8px] border transition-colors ${
              mobileLandscapeRightOpen
                ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                : 'border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>
      {presetsPopover}
      </>
    );
  }

  // Mobile Portrait: compact 44px bar (Run/Stop, Undo/Redo, More)
  if (viewport.mode === 'mobile-portrait') {
    return (
      <>
      <header className="safe-pad-top safe-pad-x flex h-[44px] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-main)] px-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-[var(--color-primary)] text-white">
            <Cpu className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold leading-tight text-[var(--text-primary)]">
              {projectName}
            </div>
            <div className="text-[10px] leading-tight text-[var(--text-secondary)]">
              Analog Lab · Offline Ready
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={undo}
            disabled={past.length === 0}
            aria-label="실행 취소"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            aria-label="다시 실행"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={toggleMobileInstrumentSplit}
            aria-label="계측기 상하 분할"
            className={`flex h-8 w-8 items-center justify-center rounded-[8px] border transition-colors ${
              mobileInstrumentSplit
                ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                : 'border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
            }`}
          >
            <Activity className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleRunToggle}
            className="flex h-8 items-center gap-1 rounded-[8px] bg-[var(--color-primary)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)]"
          >
            {isRunning ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isRunning ? 'Stop' : 'Run'}</span>
          </button>
          <button
            type="button"
            onClick={() => setPresetsOpen(!presetsOpen)}
            aria-label="실험 프리셋"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] text-[var(--color-primary)] hover:bg-[var(--bg-secondary)]"
          >
            <BookOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setMobileSheetTab('console')}
            aria-label="더보기 및 콘솔"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>
      </header>
      {presetsPopover}
      </>
    );
  }

  // Tablet Landscape & Tablet Portrait: Slim 44px bar
  if (viewport.mode === 'tablet-landscape' || viewport.mode === 'tablet-portrait') {
    return (
      <>
      <header className="safe-pad-top safe-pad-x flex h-[44px] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-main)] px-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {viewport.mode === 'tablet-landscape' && (
            <button
              type="button"
              onClick={toggleTabletDrawer}
              aria-label="부품 서랍 토글"
              className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]"
            >
              <Menu className="h-4 w-4" />
            </button>
          )}
          <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[var(--color-primary)] text-white">
            <Cpu className="h-4 w-4" />
          </div>
          <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {projectName}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-success)]" />
            {isSaved ? '저장됨' : '변경됨'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={undo}
            disabled={past.length === 0}
            aria-label="실행 취소"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            aria-label="다시 실행"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-[var(--border-subtle)]" />

          <button
            type="button"
            onClick={() => setPresetsOpen(!presetsOpen)}
            className="flex h-8 items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[var(--color-primary)]" />
            <span>프리셋</span>
          </button>
          <button
            type="button"
            onClick={handleRunToggle}
            className="flex h-8 items-center gap-1.5 rounded-[8px] bg-[var(--color-primary)] px-3 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)]"
          >
            {isRunning ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isRunning ? 'Stop' : 'Run'}</span>
          </button>

          {viewport.mode === 'tablet-landscape' && (
            <>
              <button
                type="button"
                onClick={toggleTabletSplitInstrument}
                className={`flex h-8 items-center gap-1.5 rounded-[8px] border px-2.5 text-xs font-medium transition-colors ${
                  tabletSplitInstrument
                    ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
                }`}
              >
                <Activity className="h-3.5 w-3.5" />
                <span>계측기 Split</span>
              </button>
              <button
                type="button"
                onClick={toggleTabletRightSheet}
                aria-label="속성 패널 열기"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </header>
      {presetsPopover}
      </>
    );
  }

  // Desktop (>= 1200px): Full 52px Top Bar
  return (
    <header className="safe-pad-top safe-pad-x flex h-[52px] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-main)] px-4">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--color-primary)] text-white">
            <Cpu className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <div className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">
              Breadboard Lab
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">Analog Circuit Simulator</div>
          </div>
        </div>

        <div className="h-5 w-px bg-[var(--border-subtle)]" />

        <div className="flex items-center gap-2 min-w-0">
          <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
            {projectName}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-success)]" />
            {isSaved ? '저장됨' : '저장 필요'}
          </span>
          <StatusBadge variant="core">ngspice-45.2 Offline Ready</StatusBadge>
        </div>
      </div>

      {presetsPopover}

      {/* Hidden JSON File Picker */}
      <input
        ref={fileInputRef}
        id="circuit-json-import"
        name="circuit-json-import"
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportChange}
      />

      {/* Center controls */}
      <div className="flex items-center gap-2">
        <div className="flex items-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-0.5">
          <button
            type="button"
            onClick={undo}
            disabled={past.length === 0}
            title="실행 취소 (Undo)"
            aria-label="실행 취소"
            className="flex h-7 w-8 items-center justify-center rounded-[6px] text-[var(--text-primary)] hover:bg-[var(--bg-main)] disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            title="다시 실행 (Redo)"
            aria-label="다시 실행"
            className="flex h-7 w-8 items-center justify-center rounded-[6px] text-[var(--text-primary)] hover:bg-[var(--bg-main)] disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleRunToggle}
          className="flex h-8 items-center gap-1.5 rounded-[8px] bg-[var(--color-primary)] px-3.5 text-[13px] font-semibold text-white shadow-[var(--shadow-sm)] transition-colors hover:bg-[var(--color-primary-hover)]"
        >
          {isRunning ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{isRunning ? 'Stop Simulation' : 'Run Simulation'}</span>
        </button>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setPresetsOpen(!presetsOpen)}
          title="내장 실험 프리셋 10종"
          className={`flex h-8 items-center gap-1 rounded-[8px] border px-2.5 text-xs font-medium transition-colors ${
            presetsOpen
              ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5 text-[var(--color-primary)]" />
          <span>실험 프리셋</span>
        </button>
        <button
          type="button"
          onClick={handleExportJSON}
          title="JSON 저장 (Export)"
          aria-label="JSON 저장"
          className="flex h-8 items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]"
        >
          <Download className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
          <span>저장</span>
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="JSON 불러오기 (Import)"
          aria-label="JSON 불러오기"
          className="flex h-8 items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]"
        >
          <Upload className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
          <span>열기</span>
        </button>
        <button
          type="button"
          onClick={() =>
            setRightPanelTab(rightPanelTab === 'instruments' ? 'properties' : 'instruments')
          }
          className={`flex h-8 items-center gap-1.5 rounded-[8px] border px-3 text-xs font-medium transition-colors ${
            rightPanelTab === 'instruments'
              ? 'border-[var(--color-primary)] bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          <span>계측기 독</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveConsoleTab('circuit-info')}
          aria-label="설정 및 환경 정보"
          title="회로 정보 / 설정"
          className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
