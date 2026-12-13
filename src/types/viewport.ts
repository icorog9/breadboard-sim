export type ViewportMode =
  | 'desktop'
  | 'tablet-landscape'
  | 'tablet-portrait'
  | 'mobile-landscape'
  | 'mobile-portrait';

export type Orientation = 'landscape' | 'portrait';

export interface ViewportState {
  width: number;
  height: number;
  mode: ViewportMode;
  orientation: Orientation;
  isTouchDevice: boolean;
}

export type CanvasToolMode = 'select' | 'wire' | 'probe' | 'pan';

export type ConsoleTab = 'simulation' | 'console' | 'errors' | 'circuit-info';

export type RightPanelTab = 'properties' | 'instruments';

export type MobileSheetSnap = 'collapsed' | 'half' | 'full';

export type TabletPortraitDockTab = 'components' | 'properties' | 'instruments' | 'console';
