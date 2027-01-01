import React from 'react';
import {
  Droplets,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Triangle,
} from 'lucide-react';
import {
  DolStarterAction,
  DolStarterState,
  FwdRevAction,
  FwdRevState,
  StarDeltaAction,
  StarDeltaState,
  TankPumpAction,
  TankPumpState,
} from '../utils/relaySimEngine';
import {
  FlowLegendStrip,
  LadderCoil,
  LadderContact,
  LiveWire,
  WireTone,
} from './LadderSvgPrimitives';

// ============================================================================
// 1. DOL STARTER + AUTO-OFF TON TIMER PANEL
// ============================================================================

export function DolStarterPanel({
  dol,
  pressedPb,
  flashPushbutton,
  dispatch,
}: {
  dol: DolStarterState;
  pressedPb: string | null;
  flashPushbutton: (id: string) => void;
  dispatch: (action: DolStarterAction) => void;
}) {
  const timerPct = dol.timerEnabled
    ? Math.min(100, Math.round((dol.timerElapsedSec / dol.timerPresetSec) * 100))
    : 0;
  const remaining = Math.max(0, dol.timerPresetSec - dol.timerElapsedSec);

  const trace = !dol.olrHealthy
    ? 'TRIPPED AT OLR (95-96 NC OPEN) — KM1 coil dropped; reset overload relay to re-start'
    : dol.km1Coil
    ? dol.timerEnabled
      ? `LIVE LATCH FLOW: +24V → Stop PB (NC) → OLR (NC) → KM1-NO (Latch) → T1.DN (NC) → KM1 Coil  |  TON T1: ${dol.timerElapsedSec.toFixed(1)}s / ${dol.timerPresetSec}s`
      : 'LIVE LATCH FLOW: +24V → Stop PB (NC) → OLR (NC) → KM1-NO (Latch) → KM1 Coil → 0V (Continuous Run)'
    : dol.timerDone
    ? `AUTO-STOPPED BY T1.DN (${dol.timerPresetSec}s) — Press Start PB (I0.1) to start a new timed cycle`
    : 'STANDBY 24V: Waiting at open Start PB (I0.1) — Stop PB (I0.0) & OLR (95-96) closed';

  return (
    <div className="space-y-4">
      <div
        data-testid="dol-status-banner"
        className={`rounded-xl px-4 py-3 border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
          !dol.olrHealthy
            ? 'bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-700 text-red-900 dark:text-red-200'
            : dol.km1Coil
            ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
        }`}
      >
        <div className="flex items-center gap-2">
          {!dol.olrHealthy ? (
            <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <span>{dol.statusMessage}</span>
        </div>
        <span className="font-mono-num text-[11px] opacity-85">
          {dol.timerEnabled
            ? `TON T1: ${dol.km1Coil ? `${remaining.toFixed(1)}s left` : `${dol.timerPresetSec}s preset`}`
            : 'Continuous DOL Mode'}
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Authentic IEC DOL + TON Timer Ladder SVG */}
        <div className="xl:col-span-7 rounded-xl bg-[#0B1324] border border-slate-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-white">
              DOL Motor Starter IEC Ladder — Single Stop PB + KM1 Latch + TON Auto-Off Timer
            </p>
            <span className="text-[11px] font-mono-num text-amber-300">
              KM1: {dol.km1Coil ? 'RUNNING' : 'STOPPED'}
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 700 264"
              className="w-full min-w-[540px] h-auto"
              role="img"
              aria-label="DOL Motor Starter IEC Ladder Diagram with TON Auto-Off Timer"
            >
              {/* Vertical Power Rails */}
              <LiveWire
                d="M 56 24 L 56 248"
                flowing={dol.km1Coil}
                liveStandby={!dol.km1Coil}
                tone="emerald"
                strokeWidth={3.4}
              />
              <LiveWire
                d="M 656 24 L 656 248"
                flowing={dol.km1Coil}
                tone="emerald"
                strokeWidth={3.4}
              />
              <text x="56" y="16" textAnchor="middle" fill="#fbbf24" fontSize="10" fontFamily="monospace" fontWeight="700">
                L (+24V)
              </text>
              <text x="656" y="16" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace" fontWeight="700">
                N (0V)
              </text>

              {/* ================= NW1: MOTOR CONTACTOR KM1 ================= */}
              <text x="12" y="72" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                NW1
              </text>

              {/* Single Stop PB (I0.0 NC) */}
              <LiveWire
                d="M 56 68 L 112 68"
                flowing={dol.km1Coil}
                liveStandby={!dol.km1Coil}
                tone="emerald"
              />
              <LadderContact
                cx={122}
                cy={68}
                label="Stop PB"
                address="I0.0"
                nc
                closed={pressedPb !== 'dol_stop'}
                flowing={dol.km1Coil}
                blocked={pressedPb === 'dol_stop'}
                tone="emerald"
              />

              {/* Thermal Overload OLR (95-96 NC) */}
              <LiveWire
                d="M 132 68 L 208 68"
                flowing={dol.km1Coil}
                liveStandby={pressedPb !== 'dol_stop' && !dol.km1Coil}
                tone="emerald"
              />
              <LadderContact
                cx={218}
                cy={68}
                label="OLR"
                address="95-96"
                nc
                closed={dol.olrHealthy}
                flowing={dol.km1Coil}
                blocked={!dol.olrHealthy}
                tone="emerald"
                subNote={!dol.olrHealthy ? 'TRIPPED' : undefined}
              />

              {/* Junction x=268 -> Start PB (I0.1) || KM1-NO Latch */}
              <LiveWire
                d="M 228 68 L 268 68"
                flowing={dol.km1Coil}
                liveStandby={dol.olrHealthy && !dol.km1Coil}
                tone="emerald"
              />
              {/* Top branch Start PB */}
              <LiveWire
                d="M 268 68 L 326 68"
                flowing={pressedPb === 'dol_start' && dol.km1Coil}
                liveStandby={dol.olrHealthy && !(pressedPb === 'dol_start' && dol.km1Coil)}
                tone="emerald"
              />
              <LadderContact
                cx={336}
                cy={68}
                label="Start PB"
                address="I0.1"
                closed={pressedPb === 'dol_start'}
                flowing={pressedPb === 'dol_start' && dol.km1Coil}
                tone="emerald"
              />
              <LiveWire
                d="M 346 68 L 404 68"
                flowing={pressedPb === 'dol_start' && dol.km1Coil}
                tone="emerald"
              />

              {/* Parallel Latch Branch: KM1-NO */}
              <LiveWire
                d="M 268 68 L 268 128 L 326 128"
                flowing={dol.km1Coil}
                liveStandby={dol.olrHealthy && !dol.km1Coil}
                tone="emerald"
              />
              <LadderContact
                cx={336}
                cy={128}
                label="KM1 Latch"
                address="KM1-NO"
                closed={dol.km1Coil}
                flowing={dol.km1Coil}
                tone="emerald"
                subNote={dol.km1Coil ? 'HOLDING' : undefined}
              />
              <LiveWire
                d="M 346 128 L 404 128 L 404 68"
                flowing={dol.km1Coil}
                tone="emerald"
              />

              {/* Optional T1.DN NC Auto-Off Contact */}
              {dol.timerEnabled ? (
                <>
                  <LiveWire d="M 404 68 L 468 68" flowing={dol.km1Coil} tone="emerald" />
                  <LadderContact
                    cx={478}
                    cy={68}
                    label="Auto-Off"
                    address="T1.DN"
                    nc
                    closed={!dol.timerDone}
                    flowing={dol.km1Coil}
                    blocked={dol.timerDone}
                    tone="emerald"
                    subNote={dol.timerDone ? 'OPEN (DONE)' : 'CLOSED'}
                  />
                  <LiveWire d="M 488 68 L 570 68" flowing={dol.km1Coil} tone="emerald" />
                </>
              ) : (
                <LiveWire d="M 404 68 L 570 68" flowing={dol.km1Coil} tone="emerald" />
              )}

              {/* KM1 Motor Contactor Coil */}
              <LadderCoil
                cx={584}
                cy={68}
                label="Motor"
                address="KM1"
                active={dol.km1Coil}
                tone="emerald"
                subNote={dol.km1Coil ? 'LATCHED' : 'OFF'}
              />
              <LiveWire d="M 598 68 L 656 68" flowing={dol.km1Coil} tone="emerald" />

              {/* ================= NW2: TON T1 AUTO-OFF TIMER ================= */}
              <text x="12" y="218" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                NW2
              </text>
              <LiveWire
                d="M 56 214 L 180 214"
                flowing={dol.km1Coil && dol.timerEnabled}
                liveStandby={dol.timerEnabled && !dol.km1Coil}
                tone="amber"
              />
              <LadderContact
                cx={190}
                cy={214}
                label="KM1 Aux"
                address="KM1-NO"
                closed={dol.km1Coil}
                flowing={dol.km1Coil && dol.timerEnabled}
                tone="amber"
              />
              <LiveWire
                d="M 200 214 L 380 214"
                flowing={dol.km1Coil && dol.timerEnabled}
                tone="amber"
              />

              {/* IEC TON T1 Timer Block */}
              <rect
                x="380"
                y="186"
                width="172"
                height="56"
                rx="8"
                fill={dol.km1Coil && dol.timerEnabled ? '#1e1b0b' : '#0f172a'}
                stroke={
                  !dol.timerEnabled
                    ? '#475569'
                    : dol.km1Coil
                    ? '#f59e0b'
                    : dol.timerDone
                    ? '#ef4444'
                    : '#475569'
                }
                strokeWidth="2"
              />
              <text x="466" y="204" textAnchor="middle" fill="#fde68a" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                TON T1 {dol.timerEnabled ? '(AUTO-OFF)' : '(BYPASSED)'}
              </text>
              <text x="466" y="220" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontFamily="monospace" fontWeight="700">
                ET: {dol.timerElapsedSec.toFixed(1)}s / PT: {dol.timerPresetSec}s
              </text>
              <rect x="394" y="227" width="144" height="6" rx="3" fill="#1e293b" />
              <rect
                x="394"
                y="227"
                width={Math.round((144 * timerPct) / 100)}
                height="6"
                rx="3"
                fill={dol.timerDone ? '#ef4444' : '#f59e0b'}
              />

              <LiveWire
                d="M 552 214 L 656 214"
                flowing={dol.km1Coil && dol.timerEnabled}
                tone="amber"
              />
            </svg>
          </div>

          <div
            data-testid="dol-flow-trace"
            className="rounded-lg bg-slate-900/90 border border-white/10 px-3 py-2 text-[11px] font-mono-num text-emerald-300"
          >
            {trace}
          </div>
          <FlowLegendStrip />
        </div>

        {/* DOL Controls + Motor Visual */}
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Power className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>DOL Control Station &amp; Auto-Off Timer</span>
              </p>
              <button
                type="button"
                onClick={() => dispatch({ type: 'RESET' })}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="dol-start-btn"
                onClick={() => {
                  flashPushbutton('dol_start');
                  dispatch({ type: 'PRESS_START' });
                }}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-white cursor-pointer transition-all ${
                  dol.km1Coil
                    ? 'bg-emerald-600 ring-2 ring-emerald-400/60'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                Start PB (Latch KM1)
              </button>
              <button
                type="button"
                data-testid="dol-stop-btn"
                onClick={() => {
                  flashPushbutton('dol_stop');
                  dispatch({ type: 'PRESS_STOP' });
                }}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold cursor-pointer"
              >
                Stop PB (I0.0 NC)
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="dol-timer-toggle"
                onClick={() => dispatch({ type: 'TOGGLE_TIMER_MODE' })}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer flex items-center justify-center gap-1.5 ${
                  dol.timerEnabled
                    ? 'bg-amber-500/15 border-amber-500 text-amber-800 dark:text-amber-300'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Timer className="w-3.5 h-3.5" />
                <span>{dol.timerEnabled ? 'TON Timer: ON' : 'TON Timer: OFF'}</span>
              </button>
              <button
                type="button"
                data-testid="dol-olr-btn"
                onClick={() => dispatch({ type: 'TOGGLE_OLR' })}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  dol.olrHealthy
                    ? 'bg-white dark:bg-slate-900 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300 hover:bg-red-50'
                    : 'bg-red-600 border-red-700 text-white'
                }`}
              >
                {dol.olrHealthy ? 'Simulate OLR Trip' : 'Reset OLR (95-96)'}
              </button>
            </div>

            {dol.timerEnabled && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
                <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <span>Auto-Off Timer Preset (TON T1)</span>
                  <span className="font-mono-num">{dol.timerPresetSec} s</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={60}
                  step={1}
                  value={dol.timerPresetSec}
                  onChange={(e) => dispatch({ type: 'SET_TIMER_PRESET', sec: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>
            )}

            {/* Motor Status Card */}
            <div className="rounded-xl bg-[#0B1324] border border-slate-800 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-12 h-12 rounded-full border-2 flex items-center justify-center font-mono-num font-extrabold text-sm ${
                    !dol.olrHealthy
                      ? 'border-red-500 bg-red-950/60 text-red-300'
                      : dol.km1Coil
                      ? 'border-emerald-400 bg-emerald-950/60 text-emerald-300 animate-spin'
                      : 'border-slate-600 bg-slate-900 text-slate-400'
                  }`}
                  style={dol.km1Coil ? { animationDuration: '1.4s' } : undefined}
                >
                  M3~
                </div>
                <div>
                  <p className="text-xs font-bold text-white">3-Phase Induction Motor</p>
                  <p className="text-[11px] font-mono-num text-slate-400">
                    {!dol.olrHealthy
                      ? 'TRIPPED · OLR 95-96 OPEN'
                      : dol.km1Coil
                      ? 'RUNNING · 415V 50Hz (100% V)'
                      : 'IDLE · 0 RPM'}
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-num font-bold ${
                  !dol.olrHealthy
                    ? 'bg-red-500/20 text-red-300'
                    : dol.km1Coil
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {!dol.olrHealthy ? 'FAULT' : dol.km1Coil ? 'RUN' : 'STOP'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. FORWARD / REVERSE MOTOR STARTER PANEL
// ============================================================================

export function FwdRevPanel({
  fwdRev,
  pressedPb,
  flashPushbutton,
  dispatch,
}: {
  fwdRev: FwdRevState;
  pressedPb: string | null;
  flashPushbutton: (id: string) => void;
  dispatch: (action: FwdRevAction) => void;
}) {
  const anyRun = fwdRev.fwdCoil || fwdRev.revCoil;
  const activeTone: WireTone = fwdRev.fwdCoil ? 'emerald' : 'sky';

  const trace = !fwdRev.olrHealthy
    ? 'TRIPPED AT OLR (95-96 NC OPEN) — Both KM_F and KM_R de-energized'
    : fwdRev.fwdCoil
    ? 'LIVE LATCH FLOW: +24V → Stop PB (NC) → OLR (NC) → KM_F-NO (Latch) → KM_R-NC → Coil (KM_F)  |  NW2 locked by KM_F-NC OPEN'
    : fwdRev.revCoil
    ? 'LIVE LATCH FLOW: +24V → Stop PB (NC) → OLR (NC) → KM_R-NO (Latch) → KM_F-NC → Coil (KM_R)  |  NW1 locked by KM_R-NC OPEN'
    : fwdRev.cooldownRemainingSec > 0
    ? `ANTI-PLUGGING COAST DELAY: ${fwdRev.cooldownRemainingSec.toFixed(1)}s remaining before opposite direction can latch`
    : 'STANDBY 24V: Waiting at open PB-FWD (I0.1) & PB-REV (I0.2) — single Stop PB (I0.0) & OLR closed';

  return (
    <div className="space-y-4">
      <div
        data-testid="fwdrev-status-banner"
        className={`rounded-xl px-4 py-3 border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
          !fwdRev.olrHealthy || fwdRev.lastBlockedDir
            ? 'bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-700 text-red-900 dark:text-red-200'
            : anyRun
            ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
        }`}
      >
        <div className="flex items-center gap-2">
          {!fwdRev.olrHealthy || fwdRev.lastBlockedDir ? (
            <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <span>{fwdRev.statusMessage}</span>
        </div>
        <span className="font-mono-num text-[11px] opacity-85">
          Safety: KM_F · KM_R = {fwdRev.fwdCoil && fwdRev.revCoil ? '1 (SHORT!)' : '0 (SAFE)'}
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Authentic IEC Forward/Reverse Ladder Diagram */}
        <div className="xl:col-span-7 rounded-xl bg-[#0B1324] border border-slate-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-white">
              Forward / Reverse IEC Ladder — Single Stop PB + Latch + NC Cross-Interlock
            </p>
            <span className="text-[11px] font-mono-num text-amber-300">
              {fwdRev.fwdCoil
                ? 'CW · FORWARD'
                : fwdRev.revCoil
                ? 'CCW · REVERSE'
                : fwdRev.cooldownRemainingSec > 0
                ? `COAST ${fwdRev.cooldownRemainingSec.toFixed(1)}s`
                : 'STANDSTILL'}
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 700 326"
              className="w-full min-w-[540px] h-auto"
              role="img"
              aria-label="Forward Reverse Motor Starter IEC Ladder Diagram"
            >
              {/* Left & Right Power Rails */}
              <LiveWire
                d="M 56 24 L 56 308"
                flowing={anyRun}
                liveStandby={fwdRev.olrHealthy && !anyRun}
                tone={activeTone}
                strokeWidth={3.4}
              />
              <LiveWire
                d="M 656 24 L 656 308"
                flowing={anyRun}
                tone={activeTone}
                strokeWidth={3.4}
              />
              <text x="56" y="16" textAnchor="middle" fill="#fbbf24" fontSize="10" fontFamily="monospace" fontWeight="700">
                L (+24V)
              </text>
              <text x="656" y="16" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace" fontWeight="700">
                N (0V)
              </text>

              {/* ================= NW1: FORWARD (KM_F) ================= */}
              <text x="12" y="72" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                NW1
              </text>
              <LiveWire
                d="M 56 68 L 108 68"
                flowing={fwdRev.fwdCoil}
                liveStandby={fwdRev.olrHealthy && !fwdRev.fwdCoil}
                tone="emerald"
              />
              <LadderContact
                cx={118}
                cy={68}
                label="Stop PB"
                address="I0.0"
                nc
                closed={pressedPb !== 'fr_stop'}
                flowing={fwdRev.fwdCoil}
                blocked={pressedPb === 'fr_stop'}
                tone="emerald"
              />
              <LiveWire
                d="M 128 68 L 194 68"
                flowing={fwdRev.fwdCoil}
                liveStandby={fwdRev.olrHealthy && !fwdRev.fwdCoil}
                tone="emerald"
              />
              <LadderContact
                cx={204}
                cy={68}
                label="OLR"
                address="95-96"
                nc
                closed={fwdRev.olrHealthy}
                flowing={fwdRev.fwdCoil}
                blocked={!fwdRev.olrHealthy}
                tone="emerald"
              />
              <LiveWire
                d="M 214 68 L 252 68"
                flowing={fwdRev.fwdCoil}
                liveStandby={fwdRev.olrHealthy && !fwdRev.fwdCoil}
                tone="emerald"
              />
              {/* PB-FWD || KM_F-NO */}
              <LiveWire
                d="M 252 68 L 308 68"
                flowing={pressedPb === 'fr_fwd' && fwdRev.fwdCoil}
                liveStandby={fwdRev.olrHealthy && !(pressedPb === 'fr_fwd' && fwdRev.fwdCoil)}
                tone="emerald"
              />
              <LadderContact
                cx={318}
                cy={68}
                label="PB-FWD"
                address="I0.1"
                closed={pressedPb === 'fr_fwd'}
                flowing={pressedPb === 'fr_fwd' && fwdRev.fwdCoil}
                blocked={fwdRev.lastBlockedDir === 'FWD'}
                tone="emerald"
              />
              <LiveWire
                d="M 328 68 L 384 68"
                flowing={pressedPb === 'fr_fwd' && fwdRev.fwdCoil}
                liveStandby={fwdRev.lastBlockedDir === 'FWD'}
                tone="emerald"
              />
              <LiveWire
                d="M 252 68 L 252 126 L 308 126"
                flowing={fwdRev.fwdCoil}
                liveStandby={fwdRev.olrHealthy && !fwdRev.fwdCoil}
                tone="emerald"
              />
              <LadderContact
                cx={318}
                cy={126}
                label="FWD Latch"
                address="KM_F-NO"
                closed={fwdRev.fwdCoil}
                flowing={fwdRev.fwdCoil}
                tone="emerald"
                subNote={fwdRev.fwdCoil ? 'HOLDING' : undefined}
              />
              <LiveWire
                d="M 328 126 L 384 126 L 384 68"
                flowing={fwdRev.fwdCoil}
                tone="emerald"
              />

              {/* KM_R-NC Interlock -> KM_F Coil */}
              <LiveWire
                d="M 384 68 L 456 68"
                flowing={fwdRev.fwdCoil}
                liveStandby={fwdRev.lastBlockedDir === 'FWD'}
                tone="emerald"
              />
              <LadderContact
                cx={466}
                cy={68}
                label="REV Lock"
                address="KM_R-NC"
                nc
                closed={!fwdRev.revCoil}
                flowing={fwdRev.fwdCoil}
                blocked={fwdRev.revCoil}
                tone="emerald"
                subNote={fwdRev.revCoil ? 'OPEN' : 'CLOSED'}
              />
              <LiveWire d="M 476 68 L 570 68" flowing={fwdRev.fwdCoil} tone="emerald" />
              <LadderCoil
                cx={584}
                cy={68}
                label="Forward"
                address="KM_F"
                active={fwdRev.fwdCoil}
                tone="emerald"
                subNote={fwdRev.fwdCoil ? 'CW RUN' : 'OFF'}
              />
              <LiveWire d="M 598 68 L 656 68" flowing={fwdRev.fwdCoil} tone="emerald" />

              {/* Interlock Dashed Link */}
              <line x1="466" y1="96" x2="466" y2="188" stroke="#f59e0b" strokeWidth="1.4" strokeDasharray="4 4" />
              <rect x="414" y="136" width="104" height="18" rx="4" fill="#0f172a" stroke="#f59e0b" strokeOpacity="0.65" />
              <text x="466" y="148" textAnchor="middle" fill="#fbbf24" fontSize="8.5" fontFamily="monospace" fontWeight="700">
                PHASE LOCK
              </text>

              {/* ================= NW2: REVERSE (KM_R) ================= */}
              <text x="12" y="222" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                NW2
              </text>
              <LiveWire
                d="M 56 218 L 108 218"
                flowing={fwdRev.revCoil}
                liveStandby={fwdRev.olrHealthy && !fwdRev.revCoil}
                tone="sky"
              />
              <LadderContact
                cx={118}
                cy={218}
                label="Stop PB"
                address="I0.0"
                nc
                closed={pressedPb !== 'fr_stop'}
                flowing={fwdRev.revCoil}
                blocked={pressedPb === 'fr_stop'}
                tone="sky"
              />
              <LiveWire
                d="M 128 218 L 194 218"
                flowing={fwdRev.revCoil}
                liveStandby={fwdRev.olrHealthy && !fwdRev.revCoil}
                tone="sky"
              />
              <LadderContact
                cx={204}
                cy={218}
                label="OLR"
                address="95-96"
                nc
                closed={fwdRev.olrHealthy}
                flowing={fwdRev.revCoil}
                blocked={!fwdRev.olrHealthy}
                tone="sky"
              />
              <LiveWire
                d="M 214 218 L 252 218"
                flowing={fwdRev.revCoil}
                liveStandby={fwdRev.olrHealthy && !fwdRev.revCoil}
                tone="sky"
              />
              {/* PB-REV || KM_R-NO */}
              <LiveWire
                d="M 252 218 L 308 218"
                flowing={pressedPb === 'fr_rev' && fwdRev.revCoil}
                liveStandby={fwdRev.olrHealthy && !(pressedPb === 'fr_rev' && fwdRev.revCoil)}
                tone="sky"
              />
              <LadderContact
                cx={318}
                cy={218}
                label="PB-REV"
                address="I0.2"
                closed={pressedPb === 'fr_rev'}
                flowing={pressedPb === 'fr_rev' && fwdRev.revCoil}
                blocked={fwdRev.lastBlockedDir === 'REV'}
                tone="sky"
              />
              <LiveWire
                d="M 328 218 L 384 218"
                flowing={pressedPb === 'fr_rev' && fwdRev.revCoil}
                liveStandby={fwdRev.lastBlockedDir === 'REV'}
                tone="sky"
              />
              <LiveWire
                d="M 252 218 L 252 276 L 308 276"
                flowing={fwdRev.revCoil}
                liveStandby={fwdRev.olrHealthy && !fwdRev.revCoil}
                tone="sky"
              />
              <LadderContact
                cx={318}
                cy={276}
                label="REV Latch"
                address="KM_R-NO"
                closed={fwdRev.revCoil}
                flowing={fwdRev.revCoil}
                tone="sky"
                subNote={fwdRev.revCoil ? 'HOLDING' : undefined}
              />
              <LiveWire
                d="M 328 276 L 384 276 L 384 218"
                flowing={fwdRev.revCoil}
                tone="sky"
              />

              {/* KM_F-NC Interlock -> KM_R Coil */}
              <LiveWire
                d="M 384 218 L 456 218"
                flowing={fwdRev.revCoil}
                liveStandby={fwdRev.lastBlockedDir === 'REV'}
                tone="sky"
              />
              <LadderContact
                cx={466}
                cy={218}
                label="FWD Lock"
                address="KM_F-NC"
                nc
                closed={!fwdRev.fwdCoil}
                flowing={fwdRev.revCoil}
                blocked={fwdRev.fwdCoil}
                tone="sky"
                subNote={fwdRev.fwdCoil ? 'OPEN' : 'CLOSED'}
              />
              <LiveWire d="M 476 218 L 570 218" flowing={fwdRev.revCoil} tone="sky" />
              <LadderCoil
                cx={584}
                cy={218}
                label="Reverse"
                address="KM_R"
                active={fwdRev.revCoil}
                tone="sky"
                subNote={fwdRev.revCoil ? 'CCW RUN' : 'OFF'}
              />
              <LiveWire d="M 598 218 L 656 218" flowing={fwdRev.revCoil} tone="sky" />
            </svg>
          </div>

          <div
            data-testid="fwdrev-flow-trace"
            className="rounded-lg bg-slate-900/90 border border-white/10 px-3 py-2 text-[11px] font-mono-num text-emerald-300"
          >
            {trace}
          </div>
          <FlowLegendStrip />
        </div>

        {/* Forward / Reverse Controls + Rotor Card */}
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Forward / Reverse Pushbutton Station</span>
              </p>
              <button
                type="button"
                onClick={() => dispatch({ type: 'RESET' })}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="fwdrev-fwd-btn"
                onClick={() => {
                  flashPushbutton('fr_fwd');
                  dispatch({ type: 'PRESS_FWD' });
                }}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-white cursor-pointer ${
                  fwdRev.fwdCoil
                    ? 'bg-emerald-600 ring-2 ring-emerald-400/60'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                PB-FWD (CW Latch)
              </button>
              <button
                type="button"
                data-testid="fwdrev-rev-btn"
                onClick={() => {
                  flashPushbutton('fr_rev');
                  dispatch({ type: 'PRESS_REV' });
                }}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-white cursor-pointer ${
                  fwdRev.revCoil
                    ? 'bg-sky-600 ring-2 ring-sky-400/60'
                    : 'bg-sky-600 hover:bg-sky-700'
                }`}
              >
                PB-REV (CCW Latch)
              </button>
              <button
                type="button"
                data-testid="fwdrev-stop-btn"
                onClick={() => {
                  flashPushbutton('fr_stop');
                  dispatch({ type: 'PRESS_STOP' });
                }}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold cursor-pointer"
              >
                Stop PB (I0.0 NC)
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'TOGGLE_OLR' })}
                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                  fwdRev.olrHealthy
                    ? 'bg-white dark:bg-slate-900 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300'
                    : 'bg-red-600 border-red-700 text-white'
                }`}
              >
                {fwdRev.olrHealthy ? 'Simulate OLR Trip' : 'Reset OLR (95-96)'}
              </button>
            </div>

            {/* Anti-Plugging Coast Timer */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
              <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <span>Anti-Plugging Coast Delay Timer</span>
                <span className="font-mono-num">
                  {fwdRev.cooldownRemainingSec > 0
                    ? `${fwdRev.cooldownRemainingSec.toFixed(1)}s left`
                    : `${fwdRev.stopDelaySec} s`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={8}
                step={1}
                value={fwdRev.stopDelaySec}
                onChange={(e) => dispatch({ type: 'SET_COOLDOWN_SEC', sec: Number(e.target.value) })}
                className="w-full accent-sky-500"
              />
            </div>

            {/* Live Phase Sequence & Direction Visual */}
            <div className="rounded-xl bg-[#0B1324] border border-slate-800 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-12 h-12 rounded-full border-2 flex items-center justify-center font-mono-num font-extrabold text-xs ${
                    fwdRev.fwdCoil
                      ? 'border-emerald-400 bg-emerald-950/60 text-emerald-300 animate-spin'
                      : fwdRev.revCoil
                      ? 'border-sky-400 bg-sky-950/60 text-sky-300 animate-spin'
                      : 'border-slate-600 bg-slate-900 text-slate-400'
                  }`}
                  style={
                    fwdRev.fwdCoil
                      ? { animationDuration: '1.4s' }
                      : fwdRev.revCoil
                      ? { animationDuration: '1.4s', animationDirection: 'reverse' }
                      : undefined
                  }
                >
                  {fwdRev.fwdCoil ? 'CW ↻' : fwdRev.revCoil ? 'CCW ↺' : '0 RPM'}
                </div>
                <div>
                  <p className="text-xs font-bold text-white">
                    {fwdRev.fwdCoil
                      ? 'Phase Order: L1–L2–L3 → U–V–W'
                      : fwdRev.revCoil
                      ? 'Swapped: L1–L3–L2 → U–W–V'
                      : 'Phase Power Disconnected'}
                  </p>
                  <p className="text-[11px] font-mono-num text-slate-400">
                    {fwdRev.fwdCoil
                      ? 'KM_F-NC OPEN locks KM_R OFF'
                      : fwdRev.revCoil
                      ? 'KM_R-NC OPEN locks KM_F OFF'
                      : 'Safe to select Forward or Reverse'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. STAR–DELTA MOTOR STARTER (LIVE TON TIMER + ANTI-SHORT INTERLOCK)
// ============================================================================

export function StarDeltaPanel({
  sd,
  pressedPb,
  flashPushbutton,
  dispatch,
}: {
  sd: StarDeltaState;
  pressedPb: string | null;
  flashPushbutton: (id: string) => void;
  dispatch: (action: StarDeltaAction) => void;
}) {
  const timerPct = Math.min(100, Math.round((sd.timerElapsedSec / sd.timerPresetSec) * 100));

  const trace = !sd.olrHealthy
    ? 'TRIPPED AT OLR (95-96 NC OPEN) — KM_MAIN, KM_STAR & KM_DELTA all dropped'
    : sd.phase === 'STAR_START'
    ? `STAR START (Y): NW1 (KM_MAIN Latched) → NW2 (TON T1 ${sd.timerElapsedSec.toFixed(1)}s/${sd.timerPresetSec}s) → NW3 (T1.DN NC + KM_DELTA-NC → KM_STAR ON)  |  NW4 blocked at KM_STAR-NC`
    : sd.phase === 'TRANSITION_DEAD'
    ? 'CHANGEOVER DEAD-TIME (0.4s): T1.DN opened KM_STAR; waiting arc-clear before KM_DELTA closes'
    : sd.phase === 'DELTA_RUN'
    ? 'DELTA RUN (Δ): NW1 (KM_MAIN Latched) + NW4 (T1.DN NO + KM_STAR-NC → KM_DELTA ON)  |  NW3 locked OFF by KM_DELTA-NC'
    : 'STANDBY 24V: Press Start PB (I0.1) to latch KM_MAIN and begin Y → Δ timed start';

  return (
    <div className="space-y-4">
      <div
        data-testid="stardelta-status-banner"
        className={`rounded-xl px-4 py-3 border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
          !sd.olrHealthy
            ? 'bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-700 text-red-900 dark:text-red-200'
            : sd.phase === 'DELTA_RUN'
            ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
            : sd.phase === 'STAR_START' || sd.phase === 'TRANSITION_DEAD'
            ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
        }`}
      >
        <div className="flex items-center gap-2">
          {!sd.olrHealthy ? (
            <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <span>{sd.statusMessage}</span>
        </div>
        <span className="font-mono-num text-[11px] opacity-85">
          Anti-Short: Y · Δ = {sd.starCoil && sd.deltaCoil ? '1 (FAULT)' : '0 (SAFE)'}
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Authentic 4-Rung Star–Delta IEC Ladder Diagram */}
        <div className="xl:col-span-7 rounded-xl bg-[#0B1324] border border-slate-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-white">
              Star–Delta (Y→Δ) IEC Ladder — KM_MAIN Latch + TON T1 + Y/Δ Interlock
            </p>
            <span className="text-[11px] font-mono-num text-amber-300">
              Phase: {sd.phase.replace('_', ' ')}
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 700 412"
              className="w-full min-w-[540px] h-auto"
              role="img"
              aria-label="Star Delta Motor Starter IEC Ladder Diagram"
            >
              <LiveWire
                d="M 56 24 L 56 394"
                flowing={sd.mainCoil}
                liveStandby={sd.olrHealthy && !sd.mainCoil}
                tone={sd.deltaCoil ? 'emerald' : 'amber'}
                strokeWidth={3.4}
              />
              <LiveWire
                d="M 656 24 L 656 394"
                flowing={sd.mainCoil}
                tone={sd.deltaCoil ? 'emerald' : 'amber'}
                strokeWidth={3.4}
              />
              <text x="56" y="16" textAnchor="middle" fill="#fbbf24" fontSize="10" fontFamily="monospace" fontWeight="700">
                L (+24V)
              </text>
              <text x="656" y="16" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace" fontWeight="700">
                N (0V)
              </text>

              {/* ================= NW1: KM_MAIN LATCH ================= */}
              <text x="12" y="72" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                NW1
              </text>
              <LiveWire d="M 56 68 L 112 68" flowing={sd.mainCoil} liveStandby={sd.olrHealthy && !sd.mainCoil} tone="emerald" />
              <LadderContact
                cx={122}
                cy={68}
                label="Stop PB"
                address="I0.0"
                nc
                closed={pressedPb !== 'sd_stop'}
                flowing={sd.mainCoil}
                blocked={pressedPb === 'sd_stop'}
                tone="emerald"
              />
              <LiveWire d="M 132 68 L 210 68" flowing={sd.mainCoil} liveStandby={sd.olrHealthy && !sd.mainCoil} tone="emerald" />
              <LadderContact
                cx={220}
                cy={68}
                label="OLR"
                address="95-96"
                nc
                closed={sd.olrHealthy}
                flowing={sd.mainCoil}
                blocked={!sd.olrHealthy}
                tone="emerald"
              />
              <LiveWire d="M 230 68 L 284 68" flowing={sd.mainCoil} liveStandby={sd.olrHealthy && !sd.mainCoil} tone="emerald" />
              {/* Start PB || KM_MAIN Latch */}
              <LiveWire
                d="M 284 68 L 350 68"
                flowing={pressedPb === 'sd_start' && sd.mainCoil}
                liveStandby={sd.olrHealthy && !(pressedPb === 'sd_start' && sd.mainCoil)}
                tone="emerald"
              />
              <LadderContact
                cx={360}
                cy={68}
                label="Start PB"
                address="I0.1"
                closed={pressedPb === 'sd_start'}
                flowing={pressedPb === 'sd_start' && sd.mainCoil}
                tone="emerald"
              />
              <LiveWire d="M 370 68 L 434 68" flowing={pressedPb === 'sd_start' && sd.mainCoil} tone="emerald" />
              <LiveWire
                d="M 284 68 L 284 126 L 350 126"
                flowing={sd.mainCoil}
                liveStandby={sd.olrHealthy && !sd.mainCoil}
                tone="emerald"
              />
              <LadderContact
                cx={360}
                cy={126}
                label="Main Latch"
                address="KM_M-NO"
                closed={sd.mainCoil}
                flowing={sd.mainCoil}
                tone="emerald"
                subNote={sd.mainCoil ? 'HOLDING' : undefined}
              />
              <LiveWire d="M 370 126 L 434 126 L 434 68" flowing={sd.mainCoil} tone="emerald" />
              <LiveWire d="M 434 68 L 570 68" flowing={sd.mainCoil} tone="emerald" />
              <LadderCoil
                cx={584}
                cy={68}
                label="Main"
                address="KM_M"
                active={sd.mainCoil}
                tone="emerald"
                subNote={sd.mainCoil ? 'LATCHED' : 'OFF'}
              />
              <LiveWire d="M 598 68 L 656 68" flowing={sd.mainCoil} tone="emerald" />

              {/* ================= NW2: TON T1 STAR->DELTA TIMER ================= */}
              <text x="12" y="206" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                NW2
              </text>
              <LiveWire d="M 56 202 L 154 202" flowing={sd.mainCoil} liveStandby={!sd.mainCoil} tone="amber" />
              <LadderContact cx={164} cy={202} label="Main Aux" address="KM_M-NO" closed={sd.mainCoil} flowing={sd.mainCoil} tone="amber" />
              <LiveWire d="M 174 202 L 352 202" flowing={sd.mainCoil} tone="amber" />
              <rect
                x="352"
                y="176"
                width="196"
                height="52"
                rx="8"
                fill={sd.mainCoil ? '#1e1b0b' : '#0f172a'}
                stroke={sd.timerDone ? '#10b981' : sd.mainCoil ? '#f59e0b' : '#475569'}
                strokeWidth="2"
              />
              <text x="450" y="194" textAnchor="middle" fill="#fde68a" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                TON T1 (Y → Δ TIMER)
              </text>
              <text x="450" y="209" textAnchor="middle" fill="#e2e8f0" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                {sd.timerElapsedSec.toFixed(1)}s / {sd.timerPresetSec}s {sd.timerDone ? '· T1.DN=1' : ''}
              </text>
              <rect x="368" y="216" width="164" height="6" rx="3" fill="#1e293b" />
              <rect
                x="368"
                y="216"
                width={Math.round((164 * timerPct) / 100)}
                height="6"
                rx="3"
                fill={sd.timerDone ? '#10b981' : '#f59e0b'}
              />
              <LiveWire d="M 548 202 L 656 202" flowing={sd.mainCoil} tone="amber" />

              {/* ================= NW3: STAR CONTACTOR (KM_STAR) ================= */}
              <text x="12" y="294" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                NW3
              </text>
              <LiveWire d="M 56 290 L 154 290" flowing={sd.starCoil} liveStandby={sd.mainCoil && !sd.starCoil} tone="amber" />
              <LadderContact cx={164} cy={290} label="Main Aux" address="KM_M-NO" closed={sd.mainCoil} flowing={sd.starCoil} tone="amber" />
              <LiveWire d="M 174 290 L 284 290" flowing={sd.starCoil} liveStandby={sd.mainCoil && !sd.starCoil} tone="amber" />
              <LadderContact
                cx={294}
                cy={290}
                label="Timer NC"
                address="T1.DN"
                nc
                closed={!sd.timerDone}
                flowing={sd.starCoil}
                blocked={sd.mainCoil && sd.timerDone}
                tone="amber"
              />
              <LiveWire d="M 304 290 L 424 290" flowing={sd.starCoil} tone="amber" />
              <LadderContact
                cx={434}
                cy={290}
                label="Delta Lock"
                address="KM_Δ-NC"
                nc
                closed={!sd.deltaCoil}
                flowing={sd.starCoil}
                blocked={sd.deltaCoil}
                tone="amber"
                subNote={sd.deltaCoil ? 'OPEN' : 'CLOSED'}
              />
              <LiveWire d="M 444 290 L 570 290" flowing={sd.starCoil} tone="amber" />
              <LadderCoil
                cx={584}
                cy={290}
                label="Star (Y)"
                address="KM_Y"
                active={sd.starCoil}
                tone="amber"
                subNote={sd.starCoil ? '33% I_st' : 'OFF'}
              />
              <LiveWire d="M 598 290 L 656 290" flowing={sd.starCoil} tone="amber" />

              {/* ================= NW4: DELTA CONTACTOR (KM_DELTA) ================= */}
              <text x="12" y="368" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                NW4
              </text>
              <LiveWire d="M 56 364 L 154 364" flowing={sd.deltaCoil} liveStandby={sd.mainCoil && !sd.deltaCoil} tone="emerald" />
              <LadderContact cx={164} cy={364} label="Main Aux" address="KM_M-NO" closed={sd.mainCoil} flowing={sd.deltaCoil} tone="emerald" />
              <LiveWire d="M 174 364 L 284 364" flowing={sd.deltaCoil} liveStandby={sd.mainCoil && !sd.deltaCoil} tone="emerald" />
              <LadderContact
                cx={294}
                cy={364}
                label="Timer NO"
                address="T1.DN"
                closed={sd.timerDone}
                flowing={sd.deltaCoil}
                tone="emerald"
              />
              <LiveWire d="M 304 364 L 424 364" flowing={sd.deltaCoil} liveStandby={sd.phase === 'TRANSITION_DEAD'} tone="emerald" />
              <LadderContact
                cx={434}
                cy={364}
                label="Star Lock"
                address="KM_Y-NC"
                nc
                closed={!sd.starCoil}
                flowing={sd.deltaCoil}
                blocked={sd.starCoil}
                tone="emerald"
                subNote={sd.starCoil ? 'OPEN' : 'CLOSED'}
              />
              <LiveWire d="M 444 364 L 570 364" flowing={sd.deltaCoil} tone="emerald" />
              <LadderCoil
                cx={584}
                cy={364}
                label="Delta (Δ)"
                address="KM_Δ"
                active={sd.deltaCoil}
                tone="emerald"
                subNote={sd.deltaCoil ? '100% RUN' : 'OFF'}
              />
              <LiveWire d="M 598 364 L 656 364" flowing={sd.deltaCoil} tone="emerald" />
            </svg>
          </div>

          <div
            data-testid="stardelta-flow-trace"
            className="rounded-lg bg-slate-900/90 border border-white/10 px-3 py-2 text-[11px] font-mono-num text-emerald-300"
          >
            {trace}
          </div>
          <FlowLegendStrip />
        </div>

        {/* Star–Delta Controls & Live Winding Card */}
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Triangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Star–Delta Starter Controls</span>
              </p>
              <button
                type="button"
                onClick={() => dispatch({ type: 'RESET' })}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="stardelta-start-btn"
                onClick={() => {
                  flashPushbutton('sd_start');
                  dispatch({ type: 'PRESS_START' });
                }}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-white cursor-pointer ${
                  sd.mainCoil
                    ? 'bg-emerald-600 ring-2 ring-emerald-400/60'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                Start PB (Start Y→Δ)
              </button>
              <button
                type="button"
                data-testid="stardelta-stop-btn"
                onClick={() => {
                  flashPushbutton('sd_stop');
                  dispatch({ type: 'PRESS_STOP' });
                }}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold cursor-pointer"
              >
                Stop PB (I0.0 NC)
              </button>
            </div>

            <button
              type="button"
              onClick={() => dispatch({ type: 'TOGGLE_OLR' })}
              className={`w-full min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                sd.olrHealthy
                  ? 'bg-white dark:bg-slate-900 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300'
                  : 'bg-red-600 border-red-700 text-white'
              }`}
            >
              {sd.olrHealthy ? 'Simulate Overload Relay Trip (OLR 95-96)' : 'Reset OLR (95-96)'}
            </button>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
              <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <span>Star-to-Delta Changeover Timer (TON T1)</span>
                <span className="font-mono-num">{sd.timerPresetSec} s</span>
              </div>
              <input
                type="range"
                min={2}
                max={15}
                step={1}
                value={sd.timerPresetSec}
                onChange={(e) => dispatch({ type: 'SET_TIMER_SEC', sec: Number(e.target.value) })}
                className="w-full accent-amber-500"
              />
            </div>

            {/* 3 Contactor Readout Cards */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
              <div
                data-testid="sd-main-card"
                className={`p-2.5 rounded-xl border text-center ${
                  sd.mainCoil
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                }`}
              >
                <p className="text-[10.5px] font-mono-num text-slate-500">MAIN</p>
                <p className="text-xs font-mono-num font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {sd.mainCoil ? 'ON' : 'OFF'}
                </p>
              </div>
              <div
                data-testid="sd-star-card"
                className={`p-2.5 rounded-xl border text-center ${
                  sd.starCoil
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-700'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                }`}
              >
                <p className="text-[10.5px] font-mono-num text-slate-500">STAR (Y)</p>
                <p className="text-xs font-mono-num font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {sd.starCoil ? 'ON (33%)' : 'OFF'}
                </p>
              </div>
              <div
                data-testid="sd-delta-card"
                className={`p-2.5 rounded-xl border text-center ${
                  sd.deltaCoil
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                }`}
              >
                <p className="text-[10.5px] font-mono-num text-slate-500">DELTA (Δ)</p>
                <p className="text-xs font-mono-num font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {sd.deltaCoil ? 'ON (100%)' : 'OFF'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. AUTO WATER TANK PUMP CONTROL (FLOAT SWITCH LATCH + DRY-RUN GUARD)
// ============================================================================

export function TankPumpPanel({
  tank,
  pressedPb,
  flashPushbutton,
  dispatch,
}: {
  tank: TankPumpState;
  pressedPb: string | null;
  flashPushbutton: (id: string) => void;
  dispatch: (action: TankPumpAction) => void;
}) {
  const lowFloatClosed = tank.waterLevelPct <= 20;
  const highFloatClosed = tank.waterLevelPct < 95;

  const trace = !tank.sumpWaterOk
    ? 'DRY-RUN BLOCKED: Underground sump empty (FS_DRY NO OPEN) — K_PUMP dropped to protect pump seal'
    : tank.pumpCoil
    ? `LIVE LATCH FLOW: +24V → Stop PB (NC) → K_PUMP-NO (Latch) → FS_HIGH (NC Closed) → FS_DRY (NO Closed) → K_PUMP ON (${tank.waterLevelPct.toFixed(0)}%)`
    : !highFloatClosed
    ? 'TANK FULL (95%): FS_HIGH (NC) opened and broke K_PUMP latch automatically'
    : `STANDBY (${tank.waterLevelPct.toFixed(0)}%): Waiting for Start PB or water level ≤ 20% (FS_LOW NO)`;

  const waterHeightPx = Math.round((tank.waterLevelPct / 100) * 118);
  const waterTopY = 148 - waterHeightPx;

  return (
    <div className="space-y-4">
      <div
        data-testid="tank-status-banner"
        className={`rounded-xl px-4 py-3 border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
          !tank.sumpWaterOk
            ? 'bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-700 text-red-900 dark:text-red-200'
            : tank.pumpCoil
            ? 'bg-sky-50 dark:bg-sky-950/35 border-sky-300 dark:border-sky-700 text-sky-900 dark:text-sky-200'
            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
        }`}
      >
        <span>{tank.statusMessage}</span>
        <span className="font-mono-num text-[11px]">
          Tank: {tank.waterLevelPct.toFixed(0)}% · Pump: {tank.pumpCoil ? 'FILLING' : 'OFF'}
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7 rounded-xl bg-[#0B1324] border border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-white">
              Automatic Overhead Tank Pump IEC Ladder — Float Latch &amp; Dry-Run Guard
            </p>
            <span className="text-[11px] font-mono-num text-sky-300">
              Start ≤20% · Stop 95%
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 700 260"
              className="w-full min-w-[540px] h-auto"
              role="img"
              aria-label="Automatic Water Tank Pump IEC Ladder Diagram"
            >
              <LiveWire
                d="M 56 24 L 56 244"
                flowing={tank.pumpCoil}
                liveStandby={!tank.pumpCoil}
                tone="sky"
                strokeWidth={3.4}
              />
              <LiveWire
                d="M 656 24 L 656 244"
                flowing={tank.pumpCoil}
                tone="sky"
                strokeWidth={3.4}
              />
              <text x="56" y="16" textAnchor="middle" fill="#fbbf24" fontSize="10" fontFamily="monospace" fontWeight="700">
                L (+24V)
              </text>
              <text x="656" y="16" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace" fontWeight="700">
                N (0V)
              </text>

              {/* NW1: 3-way parallel latch (Start PB || FS_LOW || K_PUMP-NO) */}
              <text x="12" y="72" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                NW1
              </text>
              <LiveWire d="M 56 68 L 108 68" flowing={tank.pumpCoil} liveStandby={!tank.pumpCoil} tone="sky" />
              <LadderContact
                cx={118}
                cy={68}
                label="Stop PB"
                address="I0.0"
                nc
                closed={pressedPb !== 'tank_stop'}
                flowing={tank.pumpCoil}
                blocked={pressedPb === 'tank_stop'}
                tone="sky"
              />
              <LiveWire d="M 128 68 L 172 68" flowing={tank.pumpCoil} liveStandby={!tank.pumpCoil} tone="sky" />

              {/* Branch 1: Manual Start PB */}
              <LiveWire
                d="M 172 68 L 236 68"
                flowing={pressedPb === 'tank_start' && tank.pumpCoil}
                liveStandby={!(pressedPb === 'tank_start' && tank.pumpCoil)}
                tone="sky"
              />
              <LadderContact
                cx={246}
                cy={68}
                label="Start PB"
                address="I0.1"
                closed={pressedPb === 'tank_start'}
                flowing={pressedPb === 'tank_start' && tank.pumpCoil}
                tone="sky"
              />
              <LiveWire d="M 256 68 L 320 68" flowing={pressedPb === 'tank_start' && tank.pumpCoil} tone="sky" />

              {/* Branch 2: Low Level Float Switch (FS_LOW NO) */}
              <LiveWire
                d="M 172 68 L 172 132 L 236 132"
                flowing={lowFloatClosed && tank.pumpCoil}
                liveStandby={!(lowFloatClosed && tank.pumpCoil)}
                tone="sky"
              />
              <LadderContact
                cx={246}
                cy={132}
                label="Low Float"
                address="FS_LOW"
                closed={lowFloatClosed}
                flowing={lowFloatClosed && tank.pumpCoil}
                tone="sky"
                subNote={lowFloatClosed ? '≤20% CLOSED' : '>20% OPEN'}
              />
              <LiveWire d="M 256 132 L 320 132 L 320 68" flowing={lowFloatClosed && tank.pumpCoil} tone="sky" />

              {/* Branch 3: Pump Seal-in Latch (K_PUMP-NO) */}
              <LiveWire
                d="M 172 132 L 172 198 L 236 198"
                flowing={tank.pumpCoil}
                liveStandby={!tank.pumpCoil}
                tone="sky"
              />
              <LadderContact
                cx={246}
                cy={198}
                label="Pump Latch"
                address="K_PUMP-NO"
                closed={tank.pumpCoil}
                flowing={tank.pumpCoil}
                tone="sky"
                subNote={tank.pumpCoil ? 'HOLDING' : undefined}
              />
              <LiveWire d="M 256 198 L 320 198 L 320 132" flowing={tank.pumpCoil} tone="sky" />

              {/* Series High Float NC (95%) + Sump Dry-Run NO */}
              <LiveWire d="M 320 68 L 382 68" flowing={tank.pumpCoil} tone="sky" />
              <LadderContact
                cx={392}
                cy={68}
                label="High Float"
                address="FS_HIGH"
                nc
                closed={highFloatClosed}
                flowing={tank.pumpCoil}
                blocked={!highFloatClosed}
                tone="sky"
                subNote={!highFloatClosed ? 'FULL (OPEN)' : '<95%'}
              />
              <LiveWire d="M 402 68 L 478 68" flowing={tank.pumpCoil} tone="sky" />
              <LadderContact
                cx={488}
                cy={68}
                label="Sump Guard"
                address="FS_DRY"
                closed={tank.sumpWaterOk}
                flowing={tank.pumpCoil}
                blocked={!tank.sumpWaterOk}
                tone="sky"
                subNote={tank.sumpWaterOk ? 'WATER OK' : 'DRY (OPEN)'}
              />
              <LiveWire d="M 498 68 L 570 68" flowing={tank.pumpCoil} tone="sky" />
              <LadderCoil
                cx={584}
                cy={68}
                label="Pump"
                address="K_PUMP"
                active={tank.pumpCoil}
                tone="sky"
                subNote={tank.pumpCoil ? 'RUNNING' : 'OFF'}
              />
              <LiveWire d="M 598 68 L 656 68" flowing={tank.pumpCoil} tone="sky" />
            </svg>
          </div>

          <div
            data-testid="tank-flow-trace"
            className="rounded-lg bg-slate-900/90 border border-white/10 px-3 py-2 text-[11px] font-mono-num text-sky-300"
          >
            {trace}
          </div>
          <FlowLegendStrip />
        </div>

        {/* Overhead Tank Visual + Controls */}
        <div className="xl:col-span-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Live Overhead Tank &amp; Sump Controls</span>
            </p>
            <button
              type="button"
              onClick={() => dispatch({ type: 'RESET' })}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="rounded-xl bg-[#0B1324] border border-slate-800 p-3">
            <svg viewBox="0 0 280 172" className="w-full h-auto" role="img" aria-label="Overhead Water Tank Live Level">
              {/* Tank body */}
              <rect x="64" y="24" width="152" height="128" rx="10" fill="#0f172a" stroke="#475569" strokeWidth="2.5" />
              {/* Water fill */}
              <rect
                x="68"
                y={waterTopY}
                width="144"
                height={waterHeightPx}
                rx="6"
                fill="rgba(14,165,233,0.45)"
                stroke="#38bdf8"
                strokeWidth="1.5"
              />
              {/* 95% High Float line */}
              <line x1="60" y1="36" x2="220" y2="36" stroke="#f59e0b" strokeDasharray="4 4" strokeWidth="1.4" />
              <text x="224" y="40" fill="#fbbf24" fontSize="8.5" fontFamily="monospace" fontWeight="700">95% HI</text>
              {/* 20% Low Float line */}
              <line x1="60" y1="124" x2="220" y2="124" stroke="#34d399" strokeDasharray="4 4" strokeWidth="1.4" />
              <text x="224" y="128" fill="#6ee7b7" fontSize="8.5" fontFamily="monospace" fontWeight="700">20% LO</text>
              {/* Center Readout */}
              <text x="140" y="88" textAnchor="middle" fill="#ffffff" fontSize="22" fontFamily="monospace" fontWeight="800">
                {tank.waterLevelPct.toFixed(0)}%
              </text>
              <text x="140" y="106" textAnchor="middle" fill={tank.pumpCoil ? '#7dd3fc' : '#94a3b8'} fontSize="9.5" fontFamily="monospace" fontWeight="700">
                {tank.pumpCoil ? 'PUMP FILLING ▲' : tank.draining ? 'DRAINING ▼' : 'PUMP IDLE'}
              </text>
              {/* Sump status pill */}
              <text x="140" y="166" textAnchor="middle" fill={tank.sumpWaterOk ? '#6ee7b7' : '#f87171'} fontSize="9" fontFamily="monospace" fontWeight="700">
                UNDERGROUND SUMP: {tank.sumpWaterOk ? 'WATER OK (FS_DRY CLOSED)' : 'EMPTY (DRY-RUN TRIP)'}
              </text>
            </svg>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="tank-start-btn"
              onClick={() => {
                flashPushbutton('tank_start');
                dispatch({ type: 'PRESS_START' });
              }}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
            >
              Start PB (Latch Pump)
            </button>
            <button
              type="button"
              data-testid="tank-stop-btn"
              onClick={() => {
                flashPushbutton('tank_stop');
                dispatch({ type: 'PRESS_STOP' });
              }}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
            >
              Stop PB (I0.0 NC)
            </button>
            <button
              type="button"
              data-testid="tank-drain-btn"
              onClick={() => dispatch({ type: 'TOGGLE_DRAIN' })}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                tank.draining
                  ? 'bg-amber-500/20 border-amber-500 text-amber-800 dark:text-amber-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {tank.draining ? 'Close Usage Tap' : 'Open Usage Drain Tap'}
            </button>
            <button
              type="button"
              data-testid="tank-sump-btn"
              onClick={() => dispatch({ type: 'TOGGLE_SUMP_OK' })}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                tank.sumpWaterOk
                  ? 'bg-white dark:bg-slate-900 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300'
                  : 'bg-red-600 border-red-700 text-white'
              }`}
            >
              {tank.sumpWaterOk ? 'Simulate Dry Sump' : 'Refill Sump (OK)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
