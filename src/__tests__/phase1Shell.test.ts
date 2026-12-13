import { describe, expect, it } from 'vitest';
import { classifyViewportMode } from '@/hooks/useViewportMode';
import { useCircuitStore } from '@/store/useCircuitStore';

describe('Phase 1 — 5-Viewport Classification', () => {
  it('classifies all 5 target verification viewports accurately', () => {
    expect(classifyViewportMode(1440, 900)).toBe('desktop');
    expect(classifyViewportMode(1180, 820)).toBe('tablet-landscape');
    expect(classifyViewportMode(820, 1180)).toBe('tablet-portrait');
    expect(classifyViewportMode(844, 390)).toBe('mobile-landscape');
    expect(classifyViewportMode(390, 844)).toBe('mobile-portrait');
  });
});

describe('Phase 1 — useCircuitStore Pure Schema & Undo/Redo', () => {
  it('supports board type toggle, undo/redo, and schemaVersion 1 JSON roundtrip', () => {
    const store = useCircuitStore.getState();
    expect(store.boards[0].type).toBe('830');

    store.setBoardType('bb-main', '400');
    expect(useCircuitStore.getState().boards[0].type).toBe('400');

    useCircuitStore.getState().undo();
    expect(useCircuitStore.getState().boards[0].type).toBe('830');

    useCircuitStore.getState().redo();
    expect(useCircuitStore.getState().boards[0].type).toBe('400');

    const json = useCircuitStore.getState().exportJSON();
    const res = useCircuitStore.getState().importJSON(json);
    expect(res.ok).toBe(true);
    expect(useCircuitStore.getState().boards[0].type).toBe('400');

    // Reset back to 830
    useCircuitStore.getState().setBoardType('bb-main', '830');
  });
});
