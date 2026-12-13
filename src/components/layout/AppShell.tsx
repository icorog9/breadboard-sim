import React from 'react';
import {
  Activity,
  ChevronUp,
  Cpu,
  Layers,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Terminal,
  X,
} from 'lucide-react';
import { useViewportMode } from '@/hooks/useViewportMode';
import { useUIStore } from '@/store/useUIStore';
import type { TabletPortraitDockTab } from '@/types/viewport';
import { TopBar } from '@/components/layout/TopBar';
import { ComponentLibraryPanel } from '@/components/layout/ComponentLibraryPanel';
import { PropertiesPanel } from '@/components/layout/PropertiesPanel';
import { InstrumentDockPanel } from '@/components/instruments/InstrumentDockPanel';
import { BottomConsole } from '@/components/layout/BottomConsole';
import { BreadboardCanvas } from '@/components/canvas/BreadboardCanvas';
import { StatusBadge } from '@/components/common/StatusBadge';

const DOCK_TABS: { id: TabletPortraitDockTab; label: string; icon: React.ReactNode }[] = [
  { id: 'components', label: '부품', icon: <Cpu className="h-3.5 w-3.5" /> },
  { id: 'properties', label: '속성', icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
  { id: 'instruments', label: '계측기', icon: <Activity className="h-3.5 w-3.5" /> },
  { id: 'console', label: '콘솔', icon: <Terminal className="h-3.5 w-3.5" /> },
];

export const AppShell: React.FC = () => {
  const viewport = useViewportMode();
  const {
    rightPanelTab,
    setRightPanelTab,
    tabletDrawerOpen,
    setTabletDrawerOpen,
    tabletRightSheetOpen,
    setTabletRightSheetOpen,
    tabletSplitInstrument,
    tabletPortraitTab,
    setTabletPortraitTab,
    tabletPortraitDockCollapsed,
    toggleTabletPortraitDock,
    mobileLandscapeLeftOpen,
    setMobileLandscapeLeftOpen,
    mobileLandscapeRightOpen,
    setMobileLandscapeRightOpen,
    mobileLandscapeConsoleOpen,
    setMobileLandscapeConsoleOpen,
    mobileInstrumentFullscreen,
    toggleMobileInstrumentFullscreen,
    mobileSheetSnap,
    setMobileSheetSnap,
    cycleMobileSheetSnap,
    mobileSheetTab,
    setMobileSheetTab,
    mobileInstrumentSplit,
    toggleMobileInstrumentSplit,
  } = useUIStore();

  const renderRightPanelWithTabs = () => (
    <div className="flex h-full min-h-0 flex-col bg-[var(--bg-main)]">
      <div className="flex shrink-0 border-b border-[var(--border-subtle)] p-1.5">
        <button
          type="button"
          onClick={() => setRightPanelTab('properties')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-xs font-medium transition-colors ${
            rightPanelTab === 'properties'
              ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>속성</span>
        </button>
        <button
          type="button"
          onClick={() => setRightPanelTab('instruments')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-xs font-medium transition-colors ${
            rightPanelTab === 'instruments'
              ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          <span>계측기</span>
        </button>
      </div>
      <div className="min-h-0 flex-1">
        {rightPanelTab === 'properties' ? <PropertiesPanel /> : <InstrumentDockPanel />}
      </div>
    </div>
  );

  // 1. DESKTOP (>= 1200px)
  if (viewport.mode === 'desktop') {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--bg-main)]">
        <TopBar viewport={viewport} />
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Left Fixed Sidebar: 260px */}
          <aside className="w-[var(--sidebar-desktop-w)] shrink-0 border-r border-[var(--border-subtle)]">
            <ComponentLibraryPanel />
          </aside>

          {/* Center Maximum Workspace */}
          <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <BreadboardCanvas viewport={viewport} />
            <BottomConsole viewport={viewport} />
          </main>

          {/* Right Fixed Inspector & Instrument Dock */}
          <aside
            className={`shrink-0 border-l border-[var(--border-subtle)] transition-[width] duration-150 ${
              rightPanelTab === 'instruments' ? 'w-[320px]' : 'w-[var(--inspector-desktop-w)]'
            }`}
          >
            {renderRightPanelWithTabs()}
          </aside>
        </div>
      </div>
    );
  }

  // 2. TABLET LANDSCAPE (900~1199px, landscape)
  if (viewport.mode === 'tablet-landscape') {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--bg-main)]">
        <TopBar viewport={viewport} />

        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {/* Left Icon Rail (52px) */}
          <nav className="safe-pad-x flex w-[52px] shrink-0 flex-col items-center gap-2 border-r border-[var(--border-subtle)] bg-[var(--bg-main)] py-2.5">
            <button
              type="button"
              onClick={() => setTabletDrawerOpen(!tabletDrawerOpen)}
              title="부품 라이브러리"
              aria-label="부품 라이브러리"
              className={`flex h-9 w-9 items-center justify-center rounded-[8px] transition-colors ${
                tabletDrawerOpen
                  ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Cpu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setRightPanelTab('properties');
                setTabletRightSheetOpen(!tabletRightSheetOpen);
              }}
              title="속성 인스펙터"
              aria-label="속성 인스펙터"
              className={`flex h-9 w-9 items-center justify-center rounded-[8px] transition-colors ${
                tabletRightSheetOpen && rightPanelTab === 'properties'
                  ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setRightPanelTab('instruments');
                setTabletRightSheetOpen(!tabletRightSheetOpen);
              }}
              title="가상 계측기"
              aria-label="가상 계측기"
              className={`flex h-9 w-9 items-center justify-center rounded-[8px] transition-colors ${
                tabletRightSheetOpen && rightPanelTab === 'instruments'
                  ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Activity className="h-4 w-4" />
            </button>
          </nav>

          {/* Left Collapsible Drawer Overlay */}
          {tabletDrawerOpen && (
            <aside className="absolute inset-y-0 left-[52px] z-20 w-[260px] border-r border-[var(--border-subtle)] bg-[var(--bg-main)] shadow-[var(--shadow-md)]">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2">
                <span className="text-xs font-semibold">부품 라이브러리</span>
                <button
                  type="button"
                  onClick={() => setTabletDrawerOpen(false)}
                  aria-label="닫기"
                  className="rounded-[6px] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="h-[calc(100%-37px)]">
                <ComponentLibraryPanel />
              </div>
            </aside>
          )}

          {/* Center Workspace (>= 75% width by default) */}
          <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <div className="flex min-h-0 flex-1 overflow-hidden">
              <BreadboardCanvas viewport={viewport} />
              {/* Optional Split View Instrument Dock */}
              {tabletSplitInstrument && (
                <aside className="w-[270px] shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-main)]">
                  <InstrumentDockPanel compact />
                </aside>
              )}
            </div>
            <BottomConsole viewport={viewport} />
          </main>

          {/* Right Slide-Over Inspector */}
          {tabletRightSheetOpen && !tabletSplitInstrument && (
            <aside className="absolute inset-y-0 right-0 z-20 w-[280px] border-l border-[var(--border-subtle)] bg-[var(--bg-main)] shadow-[var(--shadow-md)]">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2">
                <span className="text-xs font-semibold">인스펙터 & 계측기</span>
                <button
                  type="button"
                  onClick={() => setTabletRightSheetOpen(false)}
                  aria-label="닫기"
                  className="rounded-[6px] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="h-[calc(100%-37px)]">{renderRightPanelWithTabs()}</div>
            </aside>
          )}
        </div>
      </div>
    );
  }

  // 3. TABLET PORTRAIT (600~899px, portrait)
  if (viewport.mode === 'tablet-portrait') {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--bg-main)]">
        <TopBar viewport={viewport} />

        {/* Top~Center 70% Workspace */}
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <BreadboardCanvas viewport={viewport} />
        </main>

        {/* Bottom Docked Panel (Components / Properties / Instruments / Console) */}
        <section
          className={`safe-pad-bottom flex shrink-0 flex-col border-t border-[var(--border-subtle)] bg-[var(--bg-main)] transition-all duration-200 ${
            tabletPortraitDockCollapsed ? 'h-[44px]' : 'h-[30%] min-h-[250px] max-h-[360px]'
          }`}
        >
          <div className="flex h-[44px] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-3">
            <div className="flex items-center gap-1">
              {DOCK_TABS.map((tab) => {
                const active = !tabletPortraitDockCollapsed && tabletPortraitTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTabletPortraitTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={toggleTabletPortraitDock}
              aria-label="하단 패널 접기/펼치기"
              className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]"
            >
              <ChevronUp
                className={`h-4 w-4 transition-transform ${
                  tabletPortraitDockCollapsed ? '' : 'rotate-180'
                }`}
              />
            </button>
          </div>

          {!tabletPortraitDockCollapsed && (
            <div className="min-h-0 flex-1 overflow-hidden">
              {tabletPortraitTab === 'components' && <ComponentLibraryPanel compact />}
              {tabletPortraitTab === 'properties' && <PropertiesPanel />}
              {tabletPortraitTab === 'instruments' && <InstrumentDockPanel compact />}
              {tabletPortraitTab === 'console' && <BottomConsole viewport={viewport} embedded />}
            </div>
          )}
        </section>
      </div>
    );
  }

  // 4. MOBILE LANDSCAPE (height < 500px, landscape)
  if (viewport.mode === 'mobile-landscape') {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--bg-main)]">
        <TopBar viewport={viewport} />

        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {/* Center Canvas >= 85% */}
          <main className="flex min-h-0 min-w-0 flex-1">
            <BreadboardCanvas viewport={viewport} />
          </main>

          {/* Bottom-left Floating Status Badge (tap to expand console overlay) */}
          <button
            type="button"
            onClick={() => setMobileLandscapeConsoleOpen(!mobileLandscapeConsoleOpen)}
            className="absolute bottom-2 left-2 z-10 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] shadow-[var(--shadow-sm)]"
          >
            <Terminal className="h-3 w-3 text-[var(--color-primary)]" />
            <span>ERC 0</span>
            <span className="text-[var(--text-secondary)]">·</span>
            <span className="text-[var(--text-secondary)]">SPICE 대기</span>
          </button>

          {/* Left Overlay Drawer (Components) */}
          {mobileLandscapeLeftOpen && (
            <aside className="absolute inset-y-0 left-0 z-20 w-[260px] max-w-[70vw] border-r border-[var(--border-subtle)] bg-[var(--bg-main)] shadow-[var(--shadow-md)]">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-2.5 py-1.5">
                <span className="text-xs font-semibold">부품 라이브러리</span>
                <button
                  type="button"
                  onClick={() => setMobileLandscapeLeftOpen(false)}
                  aria-label="닫기"
                  className="rounded-[6px] p-1 text-[var(--text-secondary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="h-[calc(100%-33px)]">
                <ComponentLibraryPanel
                  onSelectComplete={() => setMobileLandscapeLeftOpen(false)}
                />
              </div>
            </aside>
          )}

          {/* Right Overlay Sheet (Properties / Instruments PIP or Fullscreen) */}
          {mobileLandscapeRightOpen && (
            <aside
              className={`absolute inset-y-0 right-0 z-20 border-l border-[var(--border-subtle)] bg-[var(--bg-main)] shadow-[var(--shadow-md)] ${
                mobileInstrumentFullscreen ? 'w-full' : 'w-[280px] max-w-[75vw]'
              }`}
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-2.5 py-1.5">
                <span className="text-xs font-semibold">속성 / 계측기</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleMobileInstrumentFullscreen}
                    aria-label="전체화면 전환"
                    className="rounded-[6px] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]"
                  >
                    {mobileInstrumentFullscreen ? (
                      <Minimize2 className="h-3.5 w-3.5" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileLandscapeRightOpen(false)}
                    aria-label="닫기"
                    className="rounded-[6px] p-1 text-[var(--text-secondary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="h-[calc(100%-33px)]">{renderRightPanelWithTabs()}</div>
            </aside>
          )}

          {/* Console Overlay Sheet */}
          {mobileLandscapeConsoleOpen && (
            <div className="absolute inset-x-2 bottom-2 z-30 h-[55%] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-main)] shadow-[var(--shadow-md)] overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5">
                <span className="text-xs font-semibold">시뮬레이션 콘솔</span>
                <button
                  type="button"
                  onClick={() => setMobileLandscapeConsoleOpen(false)}
                  aria-label="닫기"
                  className="rounded-[6px] p-1 text-[var(--text-secondary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="h-[calc(100%-33px)]">
                <BottomConsole viewport={viewport} embedded />
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 5. MOBILE PORTRAIT (< 600px, portrait)
  const sheetHeightClass =
    mobileSheetSnap === 'full'
      ? 'h-[82%]'
      : mobileSheetSnap === 'half'
        ? 'h-[48%]'
        : 'h-[56px]';

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--bg-main)]">
      <TopBar viewport={viewport} />

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Optional Top-Bottom Instrument Split View */}
        {mobileInstrumentSplit && (
          <div className="h-[42%] shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-main)]">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Activity className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                <span>상단 계측기 분할 뷰</span>
              </div>
              <button
                type="button"
                onClick={toggleMobileInstrumentSplit}
                aria-label="분할 뷰 닫기"
                className="rounded-[6px] p-1 text-[var(--text-secondary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="h-[calc(100%-33px)]">
              <InstrumentDockPanel compact />
            </div>
          </div>
        )}

        {/* Center Workspace (~75% when sheet collapsed) */}
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden pb-[56px]">
          <BreadboardCanvas viewport={viewport} />
        </main>

        {/* Floating Action Button (FAB) for quick Component Library Half-Sheet */}
        {mobileSheetSnap === 'collapsed' && (
          <button
            type="button"
            onClick={() => {
              setMobileSheetTab('components');
              setMobileSheetSnap('half');
            }}
            className="absolute right-3 bottom-[68px] z-20 flex h-11 items-center gap-1.5 rounded-full bg-[var(--color-primary)] px-4 text-xs font-semibold text-white shadow-[var(--shadow-md)] active:scale-95"
          >
            <Layers className="h-4 w-4" />
            <span>부품 추가</span>
          </button>
        )}

        {/* 3-Step Bottom Sheet (collapsed / half / full) */}
        <section
          className={`safe-pad-bottom absolute inset-x-0 bottom-0 z-30 flex flex-col rounded-t-[14px] border-t border-[var(--border-subtle)] bg-[var(--bg-main)] shadow-[var(--shadow-sheet)] transition-all duration-200 ${sheetHeightClass}`}
        >
          {/* Sheet Drag Handle & Tabs */}
          <div className="flex shrink-0 flex-col border-b border-[var(--border-subtle)] px-3 pt-1.5 pb-2">
            <button
              type="button"
              onClick={cycleMobileSheetSnap}
              aria-label="하단 시트 크기 전환 (축소/반화면/전체)"
              className="mx-auto mb-1.5 flex w-16 items-center justify-center py-0.5"
            >
              <span className="h-1 w-9 rounded-full bg-[var(--border-strong)]" />
            </button>
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                {DOCK_TABS.map((tab) => {
                  const active = mobileSheetSnap !== 'collapsed' && mobileSheetTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMobileSheetTab(tab.id)}
                      className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]'
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
              {mobileSheetSnap !== 'collapsed' ? (
                <button
                  type="button"
                  onClick={() => setMobileSheetSnap('collapsed')}
                  aria-label="시트 축소"
                  className="rounded-[6px] p-1 text-[var(--text-secondary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <StatusBadge variant="neutral">ERC 0</StatusBadge>
              )}
            </div>
          </div>

          {/* Sheet Content */}
          {mobileSheetSnap !== 'collapsed' && (
            <div className="min-h-0 flex-1 overflow-hidden">
              {mobileSheetTab === 'components' && (
                <ComponentLibraryPanel
                  compact
                  onSelectComplete={() => setMobileSheetTab('properties')}
                />
              )}
              {mobileSheetTab === 'properties' && <PropertiesPanel />}
              {mobileSheetTab === 'instruments' && <InstrumentDockPanel compact />}
              {mobileSheetTab === 'console' && <BottomConsole viewport={viewport} embedded />}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
