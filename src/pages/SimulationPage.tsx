import React, { useState } from 'react';
import { Pause, Play, RotateCcw, Zap } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { api } from '../services/api';
import { formatDateTime, formatPKR } from '../utils/format';

const SCENARIO_BUTTONS = [
  { index: 0, label: 'Normal Transfer (Low Risk)' },
  { index: 1, label: 'OTP Burst Attack' },
  { index: 2, label: 'New Device + Large Amount' },
  { index: 3, label: 'Suspicious IP + Failed OTP' },
  { index: 4, label: 'Routine Vendor Payment' },
];

export const SimulationPage: React.FC = () => {
  const { mode, state, simEvents, switchMode, refreshState, pushSimEvent, clearSimEvents } = useAuth();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  if (mode !== 'DEMO') {
    return (
      <div className="bg-white border border-[#E4E6E0] rounded-lg p-8 text-center space-y-3 max-w-lg mx-auto mt-8">
        <h1 className="text-lg font-semibold text-[#1F241D]">Demo Mode Required</h1>
        <p className="text-xs text-[#5F6659]">
          The live simulation page is strictly isolated inside Demo Mode so sample transactions
          never touch Real Mode records.
        </p>
        <button
          type="button"
          onClick={async () => {
            await switchMode('DEMO');
            showToast('Switched to Demo Mode.', 'info');
          }}
          className="h-9 px-4 bg-[#6B7A3A] text-white text-xs font-semibold rounded-md cursor-pointer"
        >
          Switch to Demo Mode
        </button>
      </div>
    );
  }

  const sim = state.simulation;

  const handleStart = async () => {
    setBusy(true);
    try {
      const res = await api.simStart();
      if (res.lastTick) pushSimEvent(res.lastTick);
      await refreshState('DEMO');
      showToast('Demo simulation started.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePause = async () => {
    setBusy(true);
    try {
      await api.simPause();
      await refreshState('DEMO');
      showToast('Simulation paused.', 'info');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResume = async () => {
    setBusy(true);
    try {
      await api.simResume();
      await refreshState('DEMO');
      showToast('Simulation resumed.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      await api.simReset();
      clearSimEvents();
      await refreshState('DEMO');
      showToast('Demo Mode sample data reset to baseline.', 'info');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleScenario = async (idx: number) => {
    setBusy(true);
    try {
      const tick = await api.simScenario(idx);
      pushSimEvent(tick);
      await refreshState('DEMO');
      showToast(`Triggered: ${tick.scenarioName}`, 'info');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1F241D]">Demo Mode Simulation</h1>
          <p className="text-xs text-[#5F6659] mt-0.5">
            Sample customers, synthetic balances, and live fraud scenarios powered by Socket.IO.
          </p>
        </div>
        <StatusBadge value={sim.status} />
      </div>

      {/* Prominent Start Simulation state before starting */}
      {sim.status === 'IDLE' ? (
        <div className="bg-white border border-[#E4E6E0] rounded-lg p-10 text-center space-y-4">
          <div className="max-w-md mx-auto space-y-2">
            <h2 className="text-lg font-semibold text-[#1F241D]">Ready to Simulate Live Fraud Scenarios</h2>
            <p className="text-xs text-[#5F6659] leading-relaxed">
              Starting the simulation generates live transfers including OTP bursts, failed OTP
              attempts, unrecognized devices, and suspicious IPs strictly inside Demo Mode.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleStart}
            className="inline-flex items-center gap-2 h-10 px-6 bg-[#6B7A3A] hover:bg-[#596630] text-white text-sm font-semibold rounded-md disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            Start Simulation
          </button>
        </div>
      ) : (
        <div className="bg-white border border-[#E4E6E0] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {sim.status === 'RUNNING' ? (
              <button
                type="button"
                disabled={busy}
                onClick={handlePause}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#FBF3E4] border border-[#EAD4AE] text-[#8C5B15] text-xs font-semibold rounded-md cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" /> Pause Simulation
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={handleResume}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#6B7A3A] text-white text-xs font-semibold rounded-md cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" /> Resume Simulation
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-white border border-[#D3D6CD] text-[#3F463A] text-xs font-semibold rounded-md cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Simulation
            </button>
          </div>
          <div className="text-xs text-[#5F6659]">
            Last scenario: <strong className="text-[#1F241D]">{sim.lastScenario}</strong>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <StatCard label="Simulation Ticks" value={sim.tickCount} />
        <StatCard label="Demo Transactions" value={state.transactions.length} />
        <StatCard label="Demo Held" value={state.transactions.filter((t) => t.status === 'HELD').length} accent="amber" />
        <StatCard label="Demo Blocked" value={state.transactions.filter((t) => t.status === 'BLOCKED').length} accent="crimson" />
      </div>

      {/* Manual Scenario Triggers */}
      <div className="bg-white border border-[#E4E6E0] rounded-lg p-4 space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1F241D]">
          <Zap className="w-3.5 h-3.5 text-[#6B7A3A]" />
          <span>Trigger Individual Demo Scenario</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {SCENARIO_BUTTONS.map((s) => (
            <button
              key={s.index}
              type="button"
              disabled={busy}
              onClick={() => handleScenario(s.index)}
              className="px-3 py-1.5 text-xs font-medium bg-[#F7F8F5] hover:bg-[#EEF2E4] border border-[#D5DDBF] text-[#3F463A] rounded-md disabled:opacity-50 cursor-pointer"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Feed */}
      <div className="bg-white border border-[#E4E6E0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E4E6E0] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#1F241D]">Live Transaction &amp; Risk Feed</h2>
          <span className="text-[11px] text-[#838A7C]">{simEvents.length} recent events</span>
        </div>
        <div className="divide-y divide-[#EFF0EC] max-h-[380px] overflow-y-auto">
          {simEvents.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#838A7C]">
              Click Start Simulation or trigger a scenario above to watch live risk-score updates.
            </div>
          ) : (
            simEvents.map((ev) => (
              <div key={ev.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-[#1F241D]">
                    {ev.scenarioName}{' '}
                    <span className="font-mono font-normal text-[#5F6659]">({ev.txnId})</span>
                  </div>
                  <div className="text-[11px] text-[#838A7C] mt-0.5">
                    {ev.description} · {formatDateTime(ev.timestamp)}
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="tabular-nums font-medium">{formatPKR(ev.amount)}</span>
                  <span className="tabular-nums text-[11px] text-[#5F6659]">Score {ev.riskScore}</span>
                  <StatusBadge value={ev.riskLevel} />
                  <StatusBadge value={ev.status} />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
