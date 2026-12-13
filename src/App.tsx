import React, { useEffect } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useCircuitStore } from '@/store/useCircuitStore';
import { useSimulationStore } from '@/store/useSimulationStore';

export const App: React.FC = () => {
  // Automatically re-run live SPICE simulation whenever components, wires, probes, or board settings
  // change while the simulator is running (no manual Stop/Run cycle required!)
  useEffect(() => {
    let prevBoards = useCircuitStore.getState().boards;
    let prevComponents = useCircuitStore.getState().components;
    let prevWires = useCircuitStore.getState().wires;
    let prevProbes = useCircuitStore.getState().probes;

    const unsubscribe = useCircuitStore.subscribe((state) => {
      const changed =
        state.boards !== prevBoards ||
        state.components !== prevComponents ||
        state.wires !== prevWires ||
        state.probes !== prevProbes;
      if (!changed) return;
      prevBoards = state.boards;
      prevComponents = state.components;
      prevWires = state.wires;
      prevProbes = state.probes;

      if (useSimulationStore.getState().status === 'running') {
        useSimulationStore.getState().scheduleLiveResim();
      }
    });
    return unsubscribe;
  }, []);

  return <AppShell />;
};

export default App;
