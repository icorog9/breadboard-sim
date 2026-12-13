import React, { useState } from 'react';
import { X } from 'lucide-react';
import { PowerSupplyPanel } from '@/components/instruments/PowerSupplyPanel';
import { MultimeterPanel } from '@/components/instruments/MultimeterPanel';
import { FunctionGenPanel } from '@/components/instruments/FunctionGenPanel';
import { OscilloscopePanel } from '@/components/instruments/OscilloscopePanel';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useSimulationStore } from '@/store/useSimulationStore';

interface InstrumentDockPanelProps {
  compact?: boolean;
}

export const InstrumentDockPanel: React.FC<InstrumentDockPanelProps> = ({ compact = false }) => {
  const { status } = useSimulationStore();
  const [floatingScopeOpen, setFloatingScopeOpen] = useState(false);

  return (
    <>
      <div
        className={`thin-scroll flex h-full min-h-0 flex-col gap-2.5 overflow-y-auto bg-[var(--bg-main)] ${
          compact ? 'p-2.5' : 'p-3'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[var(--text-primary)]">4대 가상 계측기</span>
          <StatusBadge variant={status === 'running' ? 'success' : 'neutral'}>
            {status === 'running' ? 'Live SPICE' : 'Standby'}
          </StatusBadge>
        </div>

        {/* 1. 2-Channel Digital Oscilloscope */}
        <OscilloscopePanel onToggleExpand={() => setFloatingScopeOpen(true)} />

        {/* 2. Dual DC Power Supply */}
        <PowerSupplyPanel />

        {/* 3. Function Generator */}
        <FunctionGenPanel />

        {/* 4. Digital Multimeter (Multi-instance) */}
        <MultimeterPanel />
      </div>

      {/* Floating Expanded Oscilloscope Window (Desktop / Tablet convenient view) */}
      {floatingScopeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4">
          <div className="w-full max-w-[760px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-main)] shadow-[var(--shadow-md)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  2-Channel Digital Oscilloscope (확대 보기)
                </span>
                <StatusBadge variant={status === 'running' ? 'success' : 'neutral'}>
                  {status === 'running' ? 'Live SPICE' : 'Standby'}
                </StatusBadge>
              </div>
              <button
                type="button"
                onClick={() => setFloatingScopeOpen(false)}
                aria-label="확대 창 닫기"
                className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[82vh] overflow-y-auto p-3">
              <OscilloscopePanel
                expanded
                onToggleExpand={() => setFloatingScopeOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
