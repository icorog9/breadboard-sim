import { create } from 'zustand';
import type {
  ComponentCategory,
  HoleRef,
  ProbeRole,
  WireColor,
  WireRoutingStyle,
} from '@/types/circuit';
import type {
  CanvasToolMode,
  ConsoleTab,
  MobileSheetSnap,
  RightPanelTab,
  TabletPortraitDockTab,
} from '@/types/viewport';

export type SelectedEntity =
  | { kind: 'component'; id: string }
  | { kind: 'wire'; id: string }
  | { kind: 'probe'; id: string }
  | null;

interface UIState {
  canvasTool: CanvasToolMode;
  selectedCatalogId: string | null;
  /** Non-null when user selected a catalog item to drop onto the canvas */
  placingCatalogId: string | null;
  selectedEntity: SelectedEntity;
  hoveredHole: HoleRef | null;

  // Wire & Probe tool defaults
  activeWireColor: WireColor;
  activeWireStyle: WireRoutingStyle;
  activeProbeRole: ProbeRole;

  activeCategory: ComponentCategory | 'all';
  searchQuery: string;
  recentCatalogIds: string[];

  // Desktop / Tablet Landscape panel states
  rightPanelTab: RightPanelTab;
  consoleOpen: boolean;
  activeConsoleTab: ConsoleTab;
  tabletDrawerOpen: boolean;
  tabletRightSheetOpen: boolean;
  tabletSplitInstrument: boolean;

  // Tablet Portrait docked bottom panel
  tabletPortraitTab: TabletPortraitDockTab;
  tabletPortraitDockCollapsed: boolean;

  // Mobile Landscape overlays
  mobileLandscapeLeftOpen: boolean;
  mobileLandscapeRightOpen: boolean;
  mobileLandscapeConsoleOpen: boolean;
  mobileInstrumentFullscreen: boolean;

  // Mobile Portrait 3-step bottom sheet & split mode
  mobileSheetSnap: MobileSheetSnap;
  mobileSheetTab: TabletPortraitDockTab;
  mobileBoardRotated: boolean;
  mobileInstrumentSplit: boolean;

  // Canvas view transform & touch magnifier loupe
  zoomPercent: number;
  panX: number;
  panY: number;
  fitSignal: number;
  loupeEnabled: boolean;
  /** User-controlled 90° horizontal/vertical board orientation toggle (all viewports & boards) */
  boardRotatedOverride: boolean | null;

  // Actions
  setCanvasTool: (tool: CanvasToolMode) => void;
  selectCatalogItem: (catalogId: string | null) => void;
  setPlacingCatalogId: (catalogId: string | null) => void;
  setSelectedEntity: (entity: SelectedEntity) => void;
  setHoveredHole: (hole: HoleRef | null) => void;
  setActiveWireColor: (color: WireColor) => void;
  setActiveWireStyle: (style: WireRoutingStyle) => void;
  setActiveProbeRole: (role: ProbeRole) => void;

  setActiveCategory: (category: ComponentCategory | 'all') => void;
  setSearchQuery: (query: string) => void;
  setRightPanelTab: (tab: RightPanelTab) => void;
  toggleConsole: () => void;
  setConsoleOpen: (open: boolean) => void;
  setActiveConsoleTab: (tab: ConsoleTab) => void;
  toggleTabletDrawer: () => void;
  setTabletDrawerOpen: (open: boolean) => void;
  toggleTabletRightSheet: () => void;
  setTabletRightSheetOpen: (open: boolean) => void;
  toggleTabletSplitInstrument: () => void;
  setTabletPortraitTab: (tab: TabletPortraitDockTab) => void;
  toggleTabletPortraitDock: () => void;
  setMobileLandscapeLeftOpen: (open: boolean) => void;
  setMobileLandscapeRightOpen: (open: boolean) => void;
  setMobileLandscapeConsoleOpen: (open: boolean) => void;
  toggleMobileInstrumentFullscreen: () => void;
  setMobileSheetSnap: (snap: MobileSheetSnap) => void;
  cycleMobileSheetSnap: () => void;
  setMobileSheetTab: (tab: TabletPortraitDockTab) => void;
  toggleMobileBoardRotated: () => void;
  toggleMobileInstrumentSplit: () => void;
  setZoomPercent: (percent: number) => void;
  setPan: (x: number, y: number) => void;
  requestFitToView: () => void;
  toggleLoupe: () => void;
  setLoupeEnabled: (enabled: boolean) => void;
  toggleBoardRotation: (currentEffectiveRotated: boolean) => void;
}

const LOUPE_STORAGE_KEY = 'breadboard-sim-loupe-enabled';

function readInitialLoupeEnabled(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(LOUPE_STORAGE_KEY);
      if (saved === 'true') return true;
      if (saved === 'false') return false;
    }
  } catch {
    // Ignore storage access errors in restricted WebViews
  }
  return false;
}

export const useUIStore = create<UIState>((set) => ({
  canvasTool: 'select',
  selectedCatalogId: 'opamp-lm741c',
  placingCatalogId: null,
  selectedEntity: null,
  hoveredHole: null,

  activeWireColor: 'red',
  activeWireStyle: 'manhattan',
  activeProbeRole: 'scope-ch1',

  activeCategory: 'all',
  searchQuery: '',
  recentCatalogIds: ['bjt-2n3904', 'jfet-2n5458', 'opamp-lm741c', 'resistor'],

  rightPanelTab: 'properties',
  consoleOpen: true,
  activeConsoleTab: 'simulation',
  tabletDrawerOpen: false,
  tabletRightSheetOpen: false,
  tabletSplitInstrument: false,

  tabletPortraitTab: 'components',
  tabletPortraitDockCollapsed: false,

  mobileLandscapeLeftOpen: false,
  mobileLandscapeRightOpen: false,
  mobileLandscapeConsoleOpen: false,
  mobileInstrumentFullscreen: false,

  mobileSheetSnap: 'collapsed',
  mobileSheetTab: 'components',
  mobileBoardRotated: true,
  mobileInstrumentSplit: false,

  zoomPercent: 100,
  panX: 0,
  panY: 0,
  fitSignal: 0,
  loupeEnabled: readInitialLoupeEnabled(),
  boardRotatedOverride: null,

  setCanvasTool: (canvasTool) =>
    set({
      canvasTool,
      placingCatalogId: null,
    }),
  selectCatalogItem: (catalogId) =>
    set((state) => {
      if (!catalogId) return { selectedCatalogId: null };
      const nextRecent = [
        catalogId,
        ...state.recentCatalogIds.filter((id) => id !== catalogId),
      ].slice(0, 6);
      return {
        selectedCatalogId: catalogId,
        recentCatalogIds: nextRecent,
        rightPanelTab: 'properties',
      };
    }),
  setPlacingCatalogId: (placingCatalogId) =>
    set((state) => ({
      placingCatalogId,
      canvasTool: placingCatalogId ? 'select' : state.canvasTool,
      selectedCatalogId: placingCatalogId ?? state.selectedCatalogId,
    })),
  setSelectedEntity: (selectedEntity) =>
    set((state) => ({
      selectedEntity,
      rightPanelTab: selectedEntity ? 'properties' : state.rightPanelTab,
    })),
  setHoveredHole: (hoveredHole) => set({ hoveredHole }),
  setActiveWireColor: (activeWireColor) => set({ activeWireColor }),
  setActiveWireStyle: (activeWireStyle) => set({ activeWireStyle }),
  setActiveProbeRole: (activeProbeRole) => set({ activeProbeRole }),

  setActiveCategory: (activeCategory) => set({ activeCategory }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setRightPanelTab: (rightPanelTab) => set({ rightPanelTab }),
  toggleConsole: () => set((state) => ({ consoleOpen: !state.consoleOpen })),
  setConsoleOpen: (consoleOpen) => set({ consoleOpen }),
  setActiveConsoleTab: (activeConsoleTab) => set({ activeConsoleTab, consoleOpen: true }),
  toggleTabletDrawer: () => set((state) => ({ tabletDrawerOpen: !state.tabletDrawerOpen })),
  setTabletDrawerOpen: (tabletDrawerOpen) => set({ tabletDrawerOpen }),
  toggleTabletRightSheet: () =>
    set((state) => ({ tabletRightSheetOpen: !state.tabletRightSheetOpen })),
  setTabletRightSheetOpen: (tabletRightSheetOpen) => set({ tabletRightSheetOpen }),
  toggleTabletSplitInstrument: () =>
    set((state) => ({
      tabletSplitInstrument: !state.tabletSplitInstrument,
      rightPanelTab: !state.tabletSplitInstrument ? 'instruments' : state.rightPanelTab,
    })),
  setTabletPortraitTab: (tabletPortraitTab) =>
    set({ tabletPortraitTab, tabletPortraitDockCollapsed: false }),
  toggleTabletPortraitDock: () =>
    set((state) => ({ tabletPortraitDockCollapsed: !state.tabletPortraitDockCollapsed })),
  setMobileLandscapeLeftOpen: (mobileLandscapeLeftOpen) =>
    set({ mobileLandscapeLeftOpen, mobileLandscapeRightOpen: false }),
  setMobileLandscapeRightOpen: (mobileLandscapeRightOpen) =>
    set({ mobileLandscapeRightOpen, mobileLandscapeLeftOpen: false }),
  setMobileLandscapeConsoleOpen: (mobileLandscapeConsoleOpen) =>
    set({ mobileLandscapeConsoleOpen }),
  toggleMobileInstrumentFullscreen: () =>
    set((state) => ({ mobileInstrumentFullscreen: !state.mobileInstrumentFullscreen })),
  setMobileSheetSnap: (mobileSheetSnap) => set({ mobileSheetSnap }),
  cycleMobileSheetSnap: () =>
    set((state) => ({
      mobileSheetSnap:
        state.mobileSheetSnap === 'collapsed'
          ? 'half'
          : state.mobileSheetSnap === 'half'
            ? 'full'
            : 'collapsed',
    })),
  setMobileSheetTab: (mobileSheetTab) =>
    set((state) => ({
      mobileSheetTab,
      mobileSheetSnap: state.mobileSheetSnap === 'collapsed' ? 'half' : state.mobileSheetSnap,
    })),
  toggleMobileBoardRotated: () =>
    set((state) => ({ mobileBoardRotated: !state.mobileBoardRotated })),
  toggleMobileInstrumentSplit: () =>
    set((state) => ({ mobileInstrumentSplit: !state.mobileInstrumentSplit })),
  setZoomPercent: (zoomPercent) =>
    set({ zoomPercent: Math.max(40, Math.min(300, Math.round(zoomPercent))) }),
  setPan: (panX, panY) => set({ panX, panY }),
  requestFitToView: () =>
    set((state) => ({ zoomPercent: 100, panX: 0, panY: 0, fitSignal: state.fitSignal + 1 })),
  toggleLoupe: () =>
    set((state) => {
      const next = !state.loupeEnabled;
      try {
        window.localStorage.setItem(LOUPE_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write errors
      }
      return { loupeEnabled: next };
    }),
  setLoupeEnabled: (loupeEnabled) => {
    try {
      window.localStorage.setItem(LOUPE_STORAGE_KEY, String(loupeEnabled));
    } catch {
      // Ignore storage write errors
    }
    set({ loupeEnabled });
  },
  toggleBoardRotation: (currentEffectiveRotated) =>
    set({ boardRotatedOverride: !currentEffectiveRotated, panX: 0, panY: 0 }),
}));
