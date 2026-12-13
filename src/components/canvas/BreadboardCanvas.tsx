import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Crosshair,
  Hand,
  Maximize2,
  MousePointer2,
  RotateCw,
  ScanSearch,
  SlidersHorizontal,
  Spline,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { COMPONENT_CATALOG } from '@/catalog/componentCatalog';
import {
  findNearestHole,
  getBoardMetrics,
  gridPointToSVG,
  snapComponentPinsToBoard,
  svgPointToGrid,
} from '@/canvas/boardProjection';
import {
  formatHoleLabel,
  holeKey,
  resolveBreadboardNets,
} from '@/engine/breadboardGeometry';
import { PROBE_PRESETS, WIRE_COLOR_HEX, useCircuitStore } from '@/store/useCircuitStore';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useUIStore } from '@/store/useUIStore';
import type {
  BreadboardType,
  CircuitSnapshot,
  GridPoint,
  HoleRef,
  PlacedComponent,
  ProbeAttachment,
  RotationDeg,
  WireColor,
  WireInstance,
  WireRoutingStyle,
} from '@/types/circuit';
import type { CanvasToolMode, ViewportState } from '@/types/viewport';
import { BreadboardSVG } from '@/components/canvas/BreadboardSVG';
import { ComponentLayer } from '@/components/canvas/ComponentLayer';
import { WireLayer } from '@/components/canvas/WireLayer';
import { TouchLoupe } from '@/components/canvas/TouchLoupe';
import { StatusBadge } from '@/components/common/StatusBadge';

interface BreadboardCanvasProps {
  viewport: ViewportState;
}

const TOOL_ITEMS: { id: CanvasToolMode; label: string; icon: React.ReactNode }[] = [
  { id: 'select', label: '선택/이동', icon: <MousePointer2 className="h-3.5 w-3.5" /> },
  { id: 'wire', label: '와이어 배선', icon: <Spline className="h-3.5 w-3.5" /> },
  { id: 'probe', label: '프로브 측정', icon: <Crosshair className="h-3.5 w-3.5" /> },
  { id: 'pan', label: '화면 팬', icon: <Hand className="h-3.5 w-3.5" /> },
];

const BOARD_SWITCH_ITEMS: { type: BreadboardType; label: string }[] = [
  { type: '400', label: '400홀' },
  { type: '830', label: '830홀' },
  { type: '2390-3t5d', label: '2390 풀배열' },
];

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

const WIRE_STYLES: { id: WireRoutingStyle; label: string }[] = [
  { id: 'manhattan', label: '직각' },
  { id: 'straight', label: '직선' },
  { id: 'bezier', label: '곡선' },
];

type DragMode =
  | { kind: 'none' }
  | { kind: 'pan'; startClient: GridPoint; startPan: GridPoint }
  | {
      kind: 'component';
      componentId: string;
      beforeSnapshot: CircuitSnapshot;
      offsetSvg: GridPoint;
      moved: boolean;
    }
  | {
      kind: 'waypoint';
      wireId: string;
      waypointIdx: number;
      beforeSnapshot: CircuitSnapshot;
    }
  | {
      kind: 'wire-endpoint';
      wireId: string;
      end: 'from' | 'to';
      beforeSnapshot: CircuitSnapshot;
      startClient: GridPoint;
      active: boolean;
      moved: boolean;
    }
  | {
      kind: 'probe';
      probeId: string;
      beforeSnapshot: CircuitSnapshot;
      startClient: GridPoint;
      active: boolean;
      moved: boolean;
    };

export const BreadboardCanvas: React.FC<BreadboardCanvasProps> = ({ viewport }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const {
    boards,
    components,
    wires,
    probes,
    setBoardType,
    addComponent,
    moveComponent,
    commitDragSnapshot,
    rotateComponent,
    duplicateComponent,
    deleteComponent,
    addWire,
    updateWire,
    reconnectWireEndpoint,
    deleteWire,
    attachProbe,
    moveProbe,
    deleteProbe,
    captureSnapshot,
    undo,
    redo,
  } = useCircuitStore();

  const {
    canvasTool,
    setCanvasTool,
    placingCatalogId,
    setPlacingCatalogId,
    selectedEntity,
    setSelectedEntity,
    hoveredHole,
    setHoveredHole,
    activeWireColor,
    setActiveWireColor,
    activeWireStyle,
    setActiveWireStyle,
    activeProbeRole,
    setActiveProbeRole,
    zoomPercent,
    setZoomPercent,
    panX,
    panY,
    setPan,
    requestFitToView,
    loupeEnabled,
    toggleLoupe,
    boardRotatedOverride,
    toggleBoardRotation,
    setRightPanelTab,
    setMobileSheetTab,
    setTabletRightSheetOpen,
  } = useUIStore();

  const { status: simStatus, lastResult, scheduleLiveResim } = useSimulationStore();
  const mainBoard = boards[0];
  const boardType: BreadboardType = mainBoard?.type ?? '830';
  const isFullArray = boardType === '2390-3t5d';
  const isMobilePortrait = viewport.mode === 'mobile-portrait';
  const isMobileLandscape = viewport.mode === 'mobile-landscape';
  // Universal horizontal/vertical 90° board rotation (default vertical on mobile portrait for 400/830, toggleable everywhere!)
  const rotateVertical =
    boardRotatedOverride !== null
      ? boardRotatedOverride
      : isMobilePortrait && !isFullArray;

  // Base scene bounding box
  const metrics = mainBoard ? getBoardMetrics(mainBoard) : { width: 932, height: 272, pitch: 14 };
  const scenePad = 64;
  const sceneW = (rotateVertical ? metrics.height : metrics.width) + scenePad * 2;
  const sceneH = (rotateVertical ? metrics.width : metrics.height) + scenePad * 2;

  // Interactive local states
  const [wireStartHole, setWireStartHole] = useState<HoleRef | null>(null);
  const [replugPreview, setReplugPreview] = useState<{
    wireId: string;
    end: 'from' | 'to';
    point: GridPoint;
  } | null>(null);
  const [movingProbePreview, setMovingProbePreview] = useState<{
    probeId: string;
    point: GridPoint;
  } | null>(null);
  const [pointerSvg, setPointerSvg] = useState<GridPoint | null>(null);
  const [loupeScreenPos, setLoupeScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    componentId: string;
  } | null>(null);

  const dragRef = useRef<DragMode>({ kind: 'none' });
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const lastTapTimeRef = useRef<number>(0);

  // Electrical net resolution (Union-Find over internal breadboard clips + placed wires)
  const netResolution = useMemo(() => resolveBreadboardNets(boards, wires), [boards, wires]);

  // Real-time Primary Blue Net Highlight set
  const highlightedHoleKeys = useMemo(() => {
    const set = new Set<string>();
    const focusHole = hoveredHole ?? wireStartHole;
    if (focusHole) {
      const connected = netResolution.getConnectedHoles(focusHole);
      for (const h of connected) set.add(holeKey(h));
    }
    return set;
  }, [hoveredHole, wireStartHole, netResolution]);

  // Convert client pointer coordinates -> board SVG coordinates
  const clientToBoardSVG = useCallback(
    (clientX: number, clientY: number): GridPoint | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;

      // Account for preserveAspectRatio="xMidYMid meet"
      const scale = Math.min(rect.width / sceneW, rect.height / sceneH);
      const renderedW = sceneW * scale;
      const renderedH = sceneH * scale;
      const offsetX = rect.left + (rect.width - renderedW) / 2;
      const offsetY = rect.top + (rect.height - renderedH) / 2;

      const viewX = (clientX - offsetX) / scale;
      const viewY = (clientY - offsetY) / scale;

      // Invert pan & zoom transform centered at (sceneW/2, sceneH/2)
      const z = zoomPercent / 100;
      const unzoomedX = (viewX - sceneW / 2 - panX) / z + sceneW / 2;
      const unzoomedY = (viewY - sceneH / 2 - panY) / z + sceneH / 2;

      const innerX = unzoomedX - scenePad;
      const innerY = unzoomedY - scenePad;

      if (rotateVertical) {
        // Inverse of translate(metrics.height, 0) rotate(90):
        // (x', y') = (metrics.height - y, x) => x = y', y = metrics.height - x'
        return { x: innerY, y: metrics.height - innerX };
      }
      return { x: innerX, y: innerY };
    },
    [sceneW, sceneH, zoomPercent, panX, panY, rotateVertical, metrics.height],
  );

  // Keyboard shortcuts (Undo, Redo, Rotate, Delete, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (e.key === 'Escape') {
        setWireStartHole(null);
        setPlacingCatalogId(null);
        setContextMenu(null);
        setSelectedEntity(null);
        return;
      }
      if (e.key.toLowerCase() === 'r' && selectedEntity?.kind === 'component') {
        e.preventDefault();
        rotateComponent(selectedEntity.id);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!selectedEntity) return;
        e.preventDefault();
        if (selectedEntity.kind === 'component') deleteComponent(selectedEntity.id);
        else if (selectedEntity.kind === 'wire') deleteWire(selectedEntity.id);
        else if (selectedEntity.kind === 'probe') deleteProbe(selectedEntity.id);
        setSelectedEntity(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedEntity,
    undo,
    redo,
    rotateComponent,
    deleteComponent,
    deleteWire,
    deleteProbe,
    setPlacingCatalogId,
    setSelectedEntity,
  ]);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Non-passive wheel zoom listener (eliminates passive event listener warning)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 12 : -12;
      const currentZoom = useUIStore.getState().zoomPercent;
      useUIStore.getState().setZoomPercent(currentZoom + delta);
    };
    el.addEventListener('wheel', onWheelNative, { passive: false });
    return () => el.removeEventListener('wheel', onWheelNative);
  }, []);

  // Pointer down on canvas background / holes
  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    setContextMenu(null);
    activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 2-finger pinch zoom start
    if (activeTouchesRef.current.size === 2) {
      clearLongPress();
      const pts = Array.from(activeTouchesRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist, zoom: zoomPercent };
      dragRef.current = { kind: 'none' };
      return;
    }

    // Double-tap / double-click background Fit-to-View
    const now = Date.now();
    if (
      e.button === 0 &&
      canvasTool === 'pan' &&
      now - lastTapTimeRef.current < 280
    ) {
      requestFitToView();
      lastTapTimeRef.current = 0;
      return;
    }
    lastTapTimeRef.current = now;

    const svgPt = clientToBoardSVG(e.clientX, e.clientY);
    if (!svgPt) return;
    setPointerSvg(svgPt);

    const hitRadius = e.pointerType === 'touch' ? 20 : 13;
    const hit = findNearestHole(svgPt, boards, hitRadius);

    // Middle mouse button or Pan tool -> Pan canvas
    if (e.button === 1 || canvasTool === 'pan') {
      dragRef.current = {
        kind: 'pan',
        startClient: { x: e.clientX, y: e.clientY },
        startPan: { x: panX, y: panY },
      };
      return;
    }

    // 1. Placement Mode (placing a catalog component)
    if (placingCatalogId) {
      const def = COMPONENT_CATALOG.find((c) => c.id === placingCatalogId);
      const isDip8 = def?.packageType === 'dip-8';
      const defaultRot: RotationDeg = isFullArray && isDip8 ? 90 : 0;
      const created = addComponent(placingCatalogId, svgPt, defaultRot);
      if (created) {
        setSelectedEntity({ kind: 'component', id: created.id });
      }
      setPlacingCatalogId(null);
      return;
    }

    // 2. Wire Mode
    if (canvasTool === 'wire') {
      if (loupeEnabled && e.pointerType === 'touch' && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setLoupeScreenPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }
      if (hit) {
        if (!wireStartHole) {
          setWireStartHole(hit.hole);
        } else {
          const created = addWire(wireStartHole, hit.hole, activeWireColor, activeWireStyle);
          if (created) {
            setSelectedEntity({ kind: 'wire', id: created.id });
          }
          setWireStartHole(null);
        }
      } else {
        setWireStartHole(null);
      }
      return;
    }

    // 3. Probe Mode (clip alligator / scope / DMM probe onto any hole or binding post)
    if (canvasTool === 'probe') {
      if (hit) {
        const probe = attachProbe(activeProbeRole, hit.hole);
        setSelectedEntity({ kind: 'probe', id: probe.id });
      }
      return;
    }

    // 4. Select mode clicking empty canvas -> deselect or pan
    setSelectedEntity(null);
    dragRef.current = {
      kind: 'pan',
      startClient: { x: e.clientX, y: e.clientY },
      startPan: { x: panX, y: panY },
    };
  };

  // Pointer down on a placed component
  const handleComponentPointerDown = (e: React.PointerEvent, comp: PlacedComponent) => {
    if (canvasTool === 'wire' || canvasTool === 'probe' || canvasTool === 'pan' || placingCatalogId) {
      return; // let canvas handle hole/wire/probe interaction
    }
    e.stopPropagation();
    setContextMenu(null);
    setSelectedEntity({ kind: 'component', id: comp.id });

    const svgPt = clientToBoardSVG(e.clientX, e.clientY);
    if (!svgPt) return;

    const anchorSvg = gridPointToSVG(comp.position, metrics.pitch);
    dragRef.current = {
      kind: 'component',
      componentId: comp.id,
      beforeSnapshot: captureSnapshot(),
      offsetSvg: { x: svgPt.x - anchorSvg.x, y: svgPt.y - anchorSvg.y },
      moved: false,
    };

    // Touch long-press -> Context menu (Rotate / Duplicate / Delete / Properties)
    if (e.pointerType === 'touch' && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const menuX = e.clientX - rect.left;
      const menuY = e.clientY - rect.top;
      clearLongPress();
      longPressTimerRef.current = window.setTimeout(() => {
        if (dragRef.current.kind === 'component' && !dragRef.current.moved) {
          dragRef.current = { kind: 'none' };
          setContextMenu({ x: menuX, y: menuY, componentId: comp.id });
        }
      }, 500);
    }
  };

  const handleComponentContextMenu = (e: React.MouseEvent, comp: PlacedComponent) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedEntity({ kind: 'component', id: comp.id });
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setContextMenu({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        componentId: comp.id,
      });
    }
  };

  const handleSelectWire = (e: React.PointerEvent, wire: WireInstance) => {
    if (canvasTool === 'pan') return;
    e.stopPropagation();
    setContextMenu(null);
    setSelectedEntity({ kind: 'wire', id: wire.id });
  };

  const handleWireEndpointPointerDown = (
    e: React.PointerEvent,
    wire: WireInstance,
    end: 'from' | 'to',
  ) => {
    if (canvasTool === 'pan' || canvasTool === 'probe' || placingCatalogId) return;
    e.stopPropagation();
    setContextMenu(null);

    const svgPt = clientToBoardSVG(e.clientX, e.clientY);
    if (!svgPt) return;

    const alreadySelected = selectedEntity?.kind === 'wire' && selectedEntity.id === wire.id;
    const beforeSnapshot = captureSnapshot();

    dragRef.current = {
      kind: 'wire-endpoint',
      wireId: wire.id,
      end,
      beforeSnapshot,
      startClient: { x: e.clientX, y: e.clientY },
      active: alreadySelected,
      moved: false,
    };

    if (alreadySelected) {
      setReplugPreview({ wireId: wire.id, end, point: svgPt });
      if (loupeEnabled && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setLoupeScreenPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }
      return;
    }

    // Select wire on tap, and activate endpoint replug on 240ms press-and-hold (꾹 누르기)
    setSelectedEntity({ kind: 'wire', id: wire.id });
    clearLongPress();
    const clientX = e.clientX;
    const clientY = e.clientY;
    longPressTimerRef.current = window.setTimeout(() => {
      const cur = dragRef.current;
      if (cur.kind === 'wire-endpoint' && cur.wireId === wire.id && cur.end === end) {
        cur.active = true;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(15);
        }
        const pt = clientToBoardSVG(clientX, clientY) ?? svgPt;
        setReplugPreview({ wireId: wire.id, end, point: pt });
        if (loupeEnabled && containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          setLoupeScreenPos({ x: clientX - rect.left, y: clientY - rect.top });
        }
      }
    }, 240);
  };

  const handleDragWaypointStart = (
    e: React.PointerEvent,
    wire: WireInstance,
    waypointIdx: number,
  ) => {
    e.stopPropagation();
    dragRef.current = {
      kind: 'waypoint',
      wireId: wire.id,
      waypointIdx,
      beforeSnapshot: captureSnapshot(),
    };
  };

  const handleSelectProbe = (e: React.PointerEvent, probe: ProbeAttachment) => {
    if (canvasTool === 'pan' || placingCatalogId) return;
    e.stopPropagation();
    setContextMenu(null);

    const svgPt = clientToBoardSVG(e.clientX, e.clientY);
    if (!svgPt) return;

    const alreadySelected = selectedEntity?.kind === 'probe' && selectedEntity.id === probe.id;
    const beforeSnapshot = captureSnapshot();

    dragRef.current = {
      kind: 'probe',
      probeId: probe.id,
      beforeSnapshot,
      startClient: { x: e.clientX, y: e.clientY },
      active: alreadySelected,
      moved: false,
    };

    if (alreadySelected) {
      setMovingProbePreview({ probeId: probe.id, point: svgPt });
      if (loupeEnabled && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setLoupeScreenPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }
      return;
    }

    // Select on tap; activate press-and-hold (240ms 꾹 누르기) to move probe smoothly to any hole
    setSelectedEntity({ kind: 'probe', id: probe.id });
    clearLongPress();
    const clientX = e.clientX;
    const clientY = e.clientY;
    longPressTimerRef.current = window.setTimeout(() => {
      const cur = dragRef.current;
      if (cur.kind === 'probe' && cur.probeId === probe.id) {
        cur.active = true;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(15);
        }
        const pt = clientToBoardSVG(clientX, clientY) ?? svgPt;
        setMovingProbePreview({ probeId: probe.id, point: pt });
        if (loupeEnabled && containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          setLoupeScreenPos({ x: clientX - rect.left, y: clientY - rect.top });
        }
      }
    }, 240);
  };

  // Pointer Move on Canvas
  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (activeTouchesRef.current.has(e.pointerId)) {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // 2-finger pinch zoom
    if (activeTouchesRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activeTouchesRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const ratio = dist / Math.max(10, pinchStartRef.current.dist);
      setZoomPercent(pinchStartRef.current.zoom * ratio);
      return;
    }

    const svgPt = clientToBoardSVG(e.clientX, e.clientY);
    if (!svgPt) return;
    setPointerSvg(svgPt);

    const hitRadius = e.pointerType === 'touch' ? 20 : 13;
    const hit = findNearestHole(svgPt, boards, hitRadius);
    setHoveredHole(hit ? hit.hole : null);

    // Update Magnifier Loupe position when explicitly enabled (on touch or during drag/wire/probe/place)
    const isPrecisionAction =
      canvasTool === 'wire' ||
      canvasTool === 'probe' ||
      placingCatalogId !== null ||
      dragRef.current.kind === 'component' ||
      dragRef.current.kind === 'waypoint' ||
      (dragRef.current.kind === 'wire-endpoint' && dragRef.current.active) ||
      (dragRef.current.kind === 'probe' && dragRef.current.active);

    if (loupeEnabled && containerRef.current && isPrecisionAction) {
      const rect = containerRef.current.getBoundingClientRect();
      setLoupeScreenPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    } else if (!loupeEnabled) {
      setLoupeScreenPos(null);
    }

    const drag = dragRef.current;
    if (drag.kind === 'pan') {
      const dx = e.clientX - drag.startClient.x;
      const dy = e.clientY - drag.startClient.y;
      setPan(drag.startPan.x + dx, drag.startPan.y + dy);
      return;
    }

    if (drag.kind === 'component') {
      clearLongPress();
      const comp = components.find((c) => c.id === drag.componentId);
      if (!comp) return;
      const def = COMPONENT_CATALOG.find((c) => c.id === comp.catalogId);
      if (!def) return;

      drag.moved = true;
      const desiredAnchor = {
        x: svgPt.x - drag.offsetSvg.x,
        y: svgPt.y - drag.offsetSvg.y,
      };
      const snapped = snapComponentPinsToBoard(desiredAnchor, def.pins, comp.rotation, boards);
      moveComponent(comp.id, snapped.position, snapped.pinBindings, false);
      return;
    }

    if (drag.kind === 'waypoint') {
      const wire = wires.find((w) => w.id === drag.wireId);
      if (!wire) return;
      const nextWps = [...wire.waypoints];
      nextWps[drag.waypointIdx] = svgPointToGrid(svgPt, metrics.pitch);
      updateWire(wire.id, { waypoints: nextWps }, false);
      return;
    }

    if (drag.kind === 'wire-endpoint') {
      const moveDist = Math.hypot(
        e.clientX - drag.startClient.x,
        e.clientY - drag.startClient.y,
      );
      // If user hasn't held 240ms yet and dragged away slightly on mouse, activate immediately;
      // on touch, wait for 240ms hold (unless already selected) so accidental swipes don't pull wires
      if (!drag.active) {
        if (e.pointerType !== 'touch' && moveDist > 5) {
          clearLongPress();
          drag.active = true;
        } else if (e.pointerType === 'touch' && moveDist > 18) {
          clearLongPress();
          dragRef.current = { kind: 'none' };
          return;
        } else {
          return;
        }
      }

      drag.moved = true;
      const snappedPt = hit ? hit.point : svgPt;
      setReplugPreview({ wireId: drag.wireId, end: drag.end, point: snappedPt });
      if (hit) {
        reconnectWireEndpoint(drag.wireId, drag.end, hit.hole, false);
      }
      return;
    }

    if (drag.kind === 'probe') {
      const moveDist = Math.hypot(
        e.clientX - drag.startClient.x,
        e.clientY - drag.startClient.y,
      );
      if (!drag.active) {
        if (e.pointerType !== 'touch' && moveDist > 5) {
          clearLongPress();
          drag.active = true;
        } else if (e.pointerType === 'touch' && moveDist > 18) {
          clearLongPress();
          dragRef.current = { kind: 'none' };
          return;
        } else {
          return;
        }
      }

      drag.moved = true;
      const snappedPt = hit ? hit.point : svgPt;
      setMovingProbePreview({ probeId: drag.probeId, point: snappedPt });
      if (hit) {
        moveProbe(drag.probeId, hit.hole, false);
      }
    }
  };

  // Pointer Up / Cancel
  const handleCanvasPointerUp = (e: React.PointerEvent) => {
    clearLongPress();
    activeTouchesRef.current.delete(e.pointerId);
    if (activeTouchesRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    setLoupeScreenPos(null);

    // Touch drag-to-wire release completion
    if (e.pointerType === 'touch' && canvasTool === 'wire' && wireStartHole) {
      const svgPt = clientToBoardSVG(e.clientX, e.clientY);
      if (svgPt) {
        const hit = findNearestHole(svgPt, boards, 22);
        if (hit && holeKey(hit.hole) !== holeKey(wireStartHole)) {
          const created = addWire(wireStartHole, hit.hole, activeWireColor, activeWireStyle);
          if (created) setSelectedEntity({ kind: 'wire', id: created.id });
          setWireStartHole(null);
        }
      }
    }

    const drag = dragRef.current;
    if (drag.kind === 'component' && drag.moved) {
      commitDragSnapshot(drag.beforeSnapshot);
      scheduleLiveResim();
    } else if (drag.kind === 'waypoint') {
      commitDragSnapshot(drag.beforeSnapshot);
    } else if (drag.kind === 'wire-endpoint') {
      if (drag.active && drag.moved) {
        const svgPt = clientToBoardSVG(e.clientX, e.clientY);
        if (svgPt) {
          const hit = findNearestHole(svgPt, boards, e.pointerType === 'touch' ? 24 : 15);
          if (hit) {
            reconnectWireEndpoint(drag.wireId, drag.end, hit.hole, false);
          }
        }
        commitDragSnapshot(drag.beforeSnapshot);
        scheduleLiveResim();
      }
      setReplugPreview(null);
    } else if (drag.kind === 'probe') {
      if (drag.active && drag.moved) {
        const svgPt = clientToBoardSVG(e.clientX, e.clientY);
        if (svgPt) {
          const hit = findNearestHole(svgPt, boards, e.pointerType === 'touch' ? 24 : 15);
          if (hit) {
            moveProbe(drag.probeId, hit.hole, false);
          }
        }
        commitDragSnapshot(drag.beforeSnapshot);
        scheduleLiveResim();
      }
      setMovingProbePreview(null);
    }
    dragRef.current = { kind: 'none' };
  };

  const hoveredHoleKey = hoveredHole ? holeKey(hoveredHole) : null;
  const activeWireStartKey = wireStartHole ? holeKey(wireStartHole) : null;
  const placingDef = placingCatalogId
    ? COMPONENT_CATALOG.find((c) => c.id === placingCatalogId) ?? null
    : null;

  return (
    <div
      ref={containerRef}
      className="workspace-grid-bg relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden select-none"
      style={{ touchAction: 'none' }}
    >
      {/* Top Floating Mode & Zoom Controls */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-2.5 z-10 flex items-center justify-between gap-2 px-3 ${
          isMobileLandscape ? 'top-1.5 px-2' : ''
        }`}
      >
        {/* Canvas Mode Switcher */}
        <div className="pointer-events-auto flex items-center gap-0.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-1 shadow-[var(--shadow-sm)]">
          {TOOL_ITEMS.map((item) => {
            const active = canvasTool === item.id && !placingCatalogId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCanvasTool(item.id)}
                title={item.label}
                aria-label={item.label}
                className={`inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-[8px] px-2 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.icon}
                {!isMobileLandscape && !isMobilePortrait && (
                  <span className="text-xs">{item.label}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Right Zoom, Loupe Toggle & Board Orientation Controls */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-1 shadow-[var(--shadow-sm)]">
          <button
            type="button"
            onClick={toggleLoupe}
            title={loupeEnabled ? '확대경 루페 끄기' : '확대경 루페 켜기'}
            aria-label={loupeEnabled ? '확대경 루페 끄기' : '확대경 루페 켜기'}
            aria-pressed={loupeEnabled}
            className={`flex h-7 items-center gap-1 rounded-[8px] px-1.5 text-[11px] font-medium transition-colors ${
              loupeEnabled
                ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ScanSearch className="h-3.5 w-3.5" />
            {!isMobilePortrait && !isMobileLandscape && (
              <span>{loupeEnabled ? '루페 ON' : '루페'}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => toggleBoardRotation(rotateVertical)}
            title="브레드보드 가로/세로 90° 회전"
            aria-label="브레드보드 가로/세로 회전"
            aria-pressed={rotateVertical}
            className={`flex h-7 items-center gap-1 rounded-[8px] px-1.5 text-[11px] font-medium transition-colors ${
              rotateVertical
                ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <RotateCw className="h-3.5 w-3.5" />
            {!isMobilePortrait && !isMobileLandscape && (
              <span>{rotateVertical ? '세로' : '가로'}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setZoomPercent(zoomPercent - 15)}
            aria-label="축소"
            className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[40px] text-center text-[11px] font-medium tabular-nums text-[var(--text-primary)]">
            {zoomPercent}%
          </span>
          <button
            type="button"
            onClick={() => setZoomPercent(zoomPercent + 15)}
            aria-label="확대"
            className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          {!isMobilePortrait && (
            <button
              type="button"
              onClick={requestFitToView}
              title="화면 맞춤 (Fit to View)"
              aria-label="화면 맞춤"
              className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Contextual Secondary Tool Strip (Wire Color/Style OR Probe Selector OR Placement Banner OR Board Switcher) */}
      <div
        className={`pointer-events-none absolute inset-x-0 z-10 flex justify-center px-3 ${
          isMobileLandscape ? 'top-[42px]' : 'top-[50px]'
        }`}
      >
        {placingDef ? (
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-[var(--color-primary)] bg-[var(--bg-main)] px-3 py-1 text-xs shadow-[var(--shadow-sm)]">
            <span className="font-semibold text-[var(--color-primary)]">
              배치 모드: {placingDef.shortName}
            </span>
            <span className="hidden text-[var(--text-secondary)] sm:inline">
              원하는 브레드보드 홀을 클릭/탭하세요
            </span>
            <button
              type="button"
              onClick={() => setPlacingCatalogId(null)}
              aria-label="배치 취소"
              className="rounded-full p-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : canvasTool === 'wire' ? (
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1 shadow-[var(--shadow-sm)]">
            <div className="flex items-center gap-1">
              {WIRE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setActiveWireColor(c)}
                  aria-label={`와이어 색상 ${c}`}
                  title={c}
                  className={`h-4 w-4 rounded-full border transition-transform ${
                    activeWireColor === c
                      ? 'scale-125 border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/30'
                      : 'border-[var(--border-strong)]'
                  }`}
                  style={{ backgroundColor: WIRE_COLOR_HEX[c] }}
                />
              ))}
            </div>
            <div className="h-3.5 w-px bg-[var(--border-subtle)]" />
            <div className="flex items-center gap-0.5">
              {WIRE_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setActiveWireStyle(st.id)}
                  className={`rounded-[6px] px-1.5 py-0.5 text-[11px] font-medium ${
                    activeWireStyle === st.id
                      ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        ) : canvasTool === 'probe' ? (
          <div className="pointer-events-auto thin-scroll flex max-w-[92vw] items-center gap-1 overflow-x-auto rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2 py-1 shadow-[var(--shadow-sm)]">
            {PROBE_PRESETS.map((p) => (
              <button
                key={p.role}
                type="button"
                onClick={() => setActiveProbeRole(p.role)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-[6px] px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  activeProbeRole === p.role
                    ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-black/15"
                  style={{ backgroundColor: p.color }}
                />
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="pointer-events-auto flex items-center gap-1.5">
            {mainBoard && (
              <div className="flex items-center gap-0.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-0.5 shadow-[var(--shadow-sm)]">
                {BOARD_SWITCH_ITEMS.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => setBoardType(mainBoard.id, item.type)}
                    className={`rounded-[6px] px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors ${
                      boardType === item.type
                        ? 'bg-[var(--bg-active-soft)] text-[var(--color-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
            {hoveredHole && (
              <StatusBadge variant="preview" className="tabular-nums">
                {formatHoleLabel(hoveredHole)}
              </StatusBadge>
            )}
          </div>
        )}
      </div>

      {/* Main Interactive SVG Viewport */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${sceneW} ${sceneH}`}
        preserveAspectRatio="xMidYMid meet"
        className={`h-full w-full flex-1 ${isMobilePortrait || isFullArray || rotateVertical ? 'pt-16' : 'pt-8'}`}
        style={{
          cursor:
            canvasTool === 'pan'
              ? 'grab'
              : canvasTool === 'wire' || canvasTool === 'probe' || placingCatalogId
                ? 'crosshair'
                : 'default',
        }}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onPointerLeave={() => {
          setHoveredHole(null);
          setLoupeScreenPos(null);
        }}
      >
        <g
          transform={`translate(${sceneW / 2 + panX}, ${sceneH / 2 + panY}) scale(${zoomPercent / 100}) translate(${-sceneW / 2}, ${-sceneH / 2})`}
        >
          <g
            transform={
              rotateVertical
                ? `translate(${scenePad + metrics.height}, ${scenePad}) rotate(90)`
                : `translate(${scenePad}, ${scenePad})`
            }
          >
            {/* Layer 1: Breadboard(s) with real-time Primary Blue Net Highlighting */}
            {boards.map((b) => (
              <BreadboardSVG
                key={b.id}
                board={b}
                highlightedHoleKeys={highlightedHoleKeys}
                hoveredHoleKey={hoveredHoleKey}
                activeWireStartKey={activeWireStartKey}
              />
            ))}

            {/* Layer 2: Electronic Components & Placement Ghost */}
            <ComponentLayer
              boards={boards}
              components={components}
              selectedComponentId={
                selectedEntity?.kind === 'component' ? selectedEntity.id : null
              }
              telemetryMap={simStatus === 'running' ? lastResult?.telemetry : undefined}
              ghostComponent={
                placingCatalogId && pointerSvg
                  ? {
                      catalogId: placingCatalogId,
                      svgAnchor: pointerSvg,
                      rotation:
                        isFullArray &&
                        COMPONENT_CATALOG.find((c) => c.id === placingCatalogId)?.packageType ===
                          'dip-8'
                          ? 90
                          : 0,
                    }
                  : null
              }
              onPointerDownComponent={handleComponentPointerDown}
              onContextMenuComponent={handleComponentContextMenu}
            />

            {/* Layer 3: Jumper Wires, Draft Wire & Instrument Clips/Probes */}
            <WireLayer
              boards={boards}
              wires={wires}
              probes={probes}
              selectedWireId={selectedEntity?.kind === 'wire' ? selectedEntity.id : null}
              selectedProbeId={selectedEntity?.kind === 'probe' ? selectedEntity.id : null}
              repluggingEndpoint={replugPreview}
              movingProbe={movingProbePreview}
              draftWire={
                wireStartHole && pointerSvg
                  ? {
                      from: wireStartHole,
                      toPoint: pointerSvg,
                      color: activeWireColor,
                      routingStyle: activeWireStyle,
                    }
                  : null
              }
              onSelectWire={handleSelectWire}
              onEndpointPointerDown={handleWireEndpointPointerDown}
              onDragWaypointStart={handleDragWaypointStart}
              onSelectProbe={handleSelectProbe}
            />
          </g>
        </g>
      </svg>

      {/* Magnifier Loupe (Renders complete boards + components + wires + probes when enabled) */}
      {loupeEnabled && mainBoard && pointerSvg && loupeScreenPos && (
        <TouchLoupe
          visible={Boolean(loupeScreenPos)}
          screenPos={loupeScreenPos}
          svgFocus={pointerSvg}
          boards={boards}
          components={components}
          wires={wires}
          probes={probes}
          selectedComponentId={
            selectedEntity?.kind === 'component' ? selectedEntity.id : null
          }
          selectedWireId={selectedEntity?.kind === 'wire' ? selectedEntity.id : null}
          selectedProbeId={selectedEntity?.kind === 'probe' ? selectedEntity.id : null}
          telemetryMap={simStatus === 'running' ? lastResult?.telemetry : undefined}
          ghostComponent={
            placingCatalogId && pointerSvg
              ? {
                  catalogId: placingCatalogId,
                  svgAnchor: pointerSvg,
                  rotation:
                    isFullArray &&
                    COMPONENT_CATALOG.find((c) => c.id === placingCatalogId)?.packageType ===
                      'dip-8'
                      ? 90
                      : 0,
                }
              : null
          }
          repluggingEndpoint={replugPreview}
          movingProbe={movingProbePreview}
          draftWire={
            wireStartHole && pointerSvg
              ? {
                  from: wireStartHole,
                  toPoint: pointerSvg,
                  color: activeWireColor,
                  routingStyle: activeWireStyle,
                }
              : null
          }
          hoveredHole={hoveredHole}
          highlightedHoleKeys={highlightedHoleKeys}
          hoveredHoleKey={hoveredHoleKey}
          activeWireStartKey={activeWireStartKey}
          rotateVertical={rotateVertical}
        />
      )}

      {/* Right-Click / Long-Press Component Context Menu */}
      {contextMenu && (
        <div
          className="absolute z-40 min-w-[144px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-1 shadow-[var(--shadow-md)]"
          style={{
            left: Math.min(contextMenu.x, (containerRef.current?.clientWidth ?? 300) - 160),
            top: Math.min(contextMenu.y, (containerRef.current?.clientHeight ?? 300) - 160),
          }}
        >
          <button
            type="button"
            onClick={() => {
              rotateComponent(contextMenu.componentId);
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]"
          >
            <RotateCw className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <span>회전 90° (R)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const copy = duplicateComponent(contextMenu.componentId);
              if (copy) setSelectedEntity({ kind: 'component', id: copy.id });
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]"
          >
            <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <span>복제</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedEntity({ kind: 'component', id: contextMenu.componentId });
              setRightPanelTab('properties');
              if (viewport.mode === 'mobile-portrait') setMobileSheetTab('properties');
              if (viewport.mode === 'tablet-landscape') setTabletRightSheetOpen(true);
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <span>속성 편집</span>
          </button>
          <div className="my-1 h-px bg-[var(--border-subtle)]" />
          <button
            type="button"
            onClick={() => {
              deleteComponent(contextMenu.componentId);
              setSelectedEntity(null);
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-xs text-[var(--color-error)] hover:bg-[var(--color-error-soft)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>삭제 (Del)</span>
          </button>
        </div>
      )}
    </div>
  );
};
