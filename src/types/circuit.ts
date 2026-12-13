/**
 * Pure logical circuit & breadboard data schema.
 *
 * IMPORTANT (3D Viewer Extensibility Rule):
 * This schema stores ONLY logical breadboard grid coordinates, board transforms
 * in millimeter/pitch units, pin-to-hole bindings, and electrical parameters.
 * No SVG/Canvas pixel coordinates, DOM references, or 2D-renderer-specific state
 * may be added here so that a 2D SVG/Canvas renderer and a future 3D renderer
 * can consume the exact same store state.
 */

export type BreadboardType = '830' | '400' | '2390-3t5d';

export type RotationDeg = 0 | 90 | 180 | 270;

export type RailId =
  | 'top-pos'
  | 'top-neg'
  | 'bot-pos'
  | 'bot-neg'
  | 'h-top-pos'
  | 'h-top-neg'
  | 'v1-pos'
  | 'v1-neg'
  | 'v2-pos'
  | 'v2-neg'
  | 'v3-pos'
  | 'v3-neg'
  | 'v4-pos'
  | 'v4-neg';

export type BindingPostId = 'Va' | 'Vb' | 'Vc' | 'GND';

export type TerminalColumn = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';

/**
 * Logical hole reference independent of rendering pixels.
 * - section 'terminal': stripIndex (0 for single 400/830, 0..2 for 2390 3T5D), row (1..63 or 1..30), col ('A'..'J')
 * - section 'rail': rail identifier & index (0..49 for 830/2390, 0..24 for 400)
 * - section 'binding-post': banana/wire binding post on 2390-3t5d lab board ('Va' | 'Vb' | 'Vc' | 'GND')
 */
export type HoleRef =
  | {
      boardId: string;
      section: 'terminal';
      stripIndex?: number;
      row: number;
      col: TerminalColumn;
    }
  | {
      boardId: string;
      section: 'rail';
      rail: RailId;
      index: number;
    }
  | {
      boardId: string;
      section: 'binding-post';
      post: BindingPostId;
    };

/** Logical 2.54mm (0.1 inch) grid pitch coordinate for free-placed items or waypoints */
export interface GridPoint {
  x: number;
  y: number;
}

export interface BreadboardInstance {
  id: string;
  label: string;
  type: BreadboardType;
  /** Logical origin in 2.54mm pitch units */
  origin: GridPoint;
  rotation: RotationDeg;
  /** For 830-hole boards: whether the top/bottom 50-hole power rails are split at hole 25 */
  splitPowerRails: boolean;
}

export type WireColor =
  | 'red'
  | 'black'
  | 'blue'
  | 'yellow'
  | 'green'
  | 'orange'
  | 'white'
  | 'purple';

export type WireRoutingStyle = 'straight' | 'manhattan' | 'bezier';

export interface WireInstance {
  id: string;
  from: HoleRef;
  to: HoleRef;
  color: WireColor;
  routingStyle: WireRoutingStyle;
  /** Intermediate bend points in logical 2.54mm pitch coordinates */
  waypoints: GridPoint[];
}

export type ComponentCategory =
  | 'analog-core'
  | 'basic-passive'
  | 'semiconductors'
  | 'ics-opamps'
  | 'power'
  | 'input-sensors'
  | 'output'
  | 'boards';

export type PackageType =
  | 'axial-resistor'
  | 'power-resistor-2w'
  | 'potentiometer'
  | 'ceramic-cap'
  | 'electrolytic-cap'
  | 'inductor'
  | 'diode-axial'
  | 'to-92'
  | 'to-5-can'
  | 'to-220'
  | 'dip-8'
  | 'dip-14'
  | 'led-5mm'
  | 'led-rgb'
  | 'speaker'
  | 'buzzer'
  | 'switch-tact'
  | 'switch-slide'
  | 'switch-dip'
  | 'battery'
  | 'gnd-symbol'
  | 'sensor-module'
  | 'display-7seg'
  | 'dc-motor'
  | 'mcu-board';

export interface PinDefinition {
  id: string;
  label: string;
  /** Offset relative to component origin in logical 2.54mm pitch units (at rotation 0) */
  offset: GridPoint;
  polarity?: 'positive' | 'negative' | 'neutral';
}

export interface ComponentCatalogItem {
  id: string;
  name: string;
  shortName: string;
  category: ComponentCategory;
  packageType: PackageType;
  description: string;
  /** Whether this component is one of the primary lab-report benchmark components */
  isLabCore: boolean;
  /** Pin layout in logical 2.54mm grid units */
  pins: PinDefinition[];
  /** Default editable electrical parameters */
  defaultParams: Record<string, number | string | boolean>;
  /** Current implementation availability */
  implementationStatus: 'ready-phase-2' | 'extension-phase-5';
}

export interface PlacedComponent {
  id: string;
  catalogId: string;
  designator: string;
  /** Anchor position in logical 2.54mm pitch units */
  position: GridPoint;
  rotation: RotationDeg;
  /** Pin ID -> connected breadboard hole (null if floating/off-board) */
  pinBindings: Record<string, HoleRef | null>;
  params: Record<string, number | string | boolean>;
  toleranceMode: 'ideal' | 'realistic';
  powerRatingW?: number;
}

export type ProbeRole =
  | 'psu-ch1-pos'
  | 'psu-ch1-neg'
  | 'psu-ch2-pos'
  | 'psu-ch2-neg'
  | 'fg-out'
  | 'fg-gnd'
  | 'scope-ch1'
  | 'scope-ch2'
  | 'scope-gnd'
  | 'dmm-pos'
  | 'dmm-neg';

export type ProbeStyle = 'alligator' | 'scope-probe' | 'dmm-probe';

export interface ProbeAttachment {
  id: string;
  role: ProbeRole;
  label: string;
  color: string;
  style: ProbeStyle;
  hole: HoleRef;
  attenuation?: '1X' | '10X';
}

export interface CircuitSnapshot {
  schemaVersion: 1;
  projectName: string;
  boards: BreadboardInstance[];
  components: PlacedComponent[];
  wires: WireInstance[];
  probes: ProbeAttachment[];
}
