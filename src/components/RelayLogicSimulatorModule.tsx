import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Droplets,
  GitBranch,
  Layers,
  Pause,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  TrafficCone,
  Triangle,
  Zap,
} from 'lucide-react';
import {
  AtsInterlockState,
  createInitialAtsState,
  createInitialDolState,
  createInitialFwdRevState,
  createInitialMutualInterlockState,
  createInitialSequentialState,
  createInitialStarDeltaState,
  createInitialTankPumpState,
  createInitialTrafficLightState,
  deriveTrafficTimerContacts,
  DolStarterState,
  FwdRevState,
  getTrafficPhaseDuration,
  MutualInterlockState,
  RelaySimPresetId,
  SequentialCascadeState,
  StarDeltaState,
  stepAtsInterlock,
  stepDolStarter,
  stepFwdRev,
  stepMutualInterlock,
  stepSequentialCascade,
  stepStarDelta,
  stepTankPump,
  stepTrafficLight,
  TankPumpState,
  TrafficLightState,
} from '../utils/relaySimEngine';
import {
  FlowLegendStrip,
  LadderCoil,
  LadderContact,
  LiveWire,
  WireTone,
} from './LadderSvgPrimitives';
import {
  DolStarterPanel,
  FwdRevPanel,
  StarDeltaPanel,
  TankPumpPanel,
} from './RelayStarterSimPanels';

const PRESETS: {
  id: RelaySimPresetId;
  title: string;
  subtitle: string;
  shortDesc: string;
}[] = [
  {
    id: 'dol_starter',
    title: 'DOL Starter + Timer',
    subtitle: 'PB Latch + Auto-Off TON',
    shortDesc: 'Single Stop PB, OLR guard, KM1 latch & timed auto-stop.',
  },
  {
    id: 'fwd_rev',
    title: 'Forward / Reverse',
    subtitle: 'CW / CCW + Phase Lock',
    shortDesc: 'Cross-interlocked KM_F/KM_R latch with coast-down timer.',
  },
  {
    id: 'star_delta',
    title: 'Star–Delta (Y→Δ)',
    subtitle: 'Live TON Timer + Lock',
    shortDesc: 'Reduced-current Star start transitioning safely to Delta.',
  },
  {
    id: 'traffic_light',
    title: 'Traffic Light Control',
    subtitle: '1-Side & 2-Side Road',
    shortDesc: 'Switch between 1-Side single lane and 2-Side intersection.',
  },
  {
    id: 'mutual_interlock',
    title: 'Mutual Interlock (K1/K2)',
    subtitle: '1 Stop PB + NC Lock',
    shortDesc: 'Momentary PB1/PB2 latching where K1 and K2 lock each other.',
  },
  {
    id: 'sequential_cascade',
    title: 'Sequential Cascade',
    subtitle: 'K1 → K2 → K3 Latched',
    shortDesc: 'Permissive start order with individual stop & latch per rung.',
  },
  {
    id: 'ats_interlock',
    title: 'Grid / Generator ATS',
    subtitle: 'Break-Before-Make · 2s',
    shortDesc: '415V power flow + interlocked Grid/Genset transfer ladder.',
  },
  {
    id: 'tank_level',
    title: 'Auto Water Tank Pump',
    subtitle: 'Float Latch + Dry-Run',
    shortDesc: 'Auto-start ≤20%, auto-stop 95%, plus dry-sump protection.',
  },
];

export function RelayLogicSimulatorModule() {
  const [activePreset, setActivePreset] = useState<RelaySimPresetId>('dol_starter');

  const [dol, setDol] = useState<DolStarterState>(() => createInitialDolState());
  const [fwdRev, setFwdRev] = useState<FwdRevState>(() => createInitialFwdRevState());
  const [starDelta, setStarDelta] = useState<StarDeltaState>(() => createInitialStarDeltaState());
  const [traffic, setTraffic] = useState<TrafficLightState>(() =>
    createInitialTrafficLightState('two_side')
  );
  const [interlock, setInterlock] = useState<MutualInterlockState>(() =>
    createInitialMutualInterlockState('strict_stop_first')
  );
  const [cascade, setCascade] = useState<SequentialCascadeState>(() =>
    createInitialSequentialState()
  );
  const [ats, setAts] = useState<AtsInterlockState>(() => createInitialAtsState());
  const [tank, setTank] = useState<TankPumpState>(() => createInitialTankPumpState());

  // Brief momentary pushbutton visual pulse so users see PB close -> latch take over -> PB release
  const [pressedPb, setPressedPb] = useState<string | null>(null);
  const pbTimerRef = useRef<number | null>(null);

  const flashPushbutton = (id: string) => {
    setPressedPb(id);
    if (pbTimerRef.current !== null) {
      window.clearTimeout(pbTimerRef.current);
    }
    pbTimerRef.current = window.setTimeout(() => {
      setPressedPb(null);
      pbTimerRef.current = null;
    }, 360);
  };

  useEffect(() => {
    return () => {
      if (pbTimerRef.current !== null) {
        window.clearTimeout(pbTimerRef.current);
      }
    };
  }, []);

  // Live 200ms timer tick for DOL Auto-Off TON
  useEffect(() => {
    if (activePreset !== 'dol_starter' || !dol.km1Coil || !dol.timerEnabled) return;
    const timer = window.setInterval(() => {
      setDol((prev) => stepDolStarter(prev, { type: 'TICK', deltaSec: 0.2 }));
    }, 200);
    return () => window.clearInterval(timer);
  }, [activePreset, dol.km1Coil, dol.timerEnabled]);

  // Live 200ms timer tick for Forward/Reverse coast-down delay
  useEffect(() => {
    if (activePreset !== 'fwd_rev' || fwdRev.cooldownRemainingSec <= 0) return;
    const timer = window.setInterval(() => {
      setFwdRev((prev) => stepFwdRev(prev, { type: 'TICK', deltaSec: 0.2 }));
    }, 200);
    return () => window.clearInterval(timer);
  }, [activePreset, fwdRev.cooldownRemainingSec > 0]);

  // Live 200ms timer tick for Star–Delta changeover
  useEffect(() => {
    if (
      activePreset !== 'star_delta' ||
      (starDelta.phase !== 'STAR_START' && starDelta.phase !== 'TRANSITION_DEAD')
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setStarDelta((prev) => stepStarDelta(prev, { type: 'TICK', deltaSec: 0.2 }));
    }, 200);
    return () => window.clearInterval(timer);
  }, [activePreset, starDelta.phase]);

  // Live 200ms timer tick for Traffic Light simulation when active
  useEffect(() => {
    if (activePreset !== 'traffic_light') return;
    if (!traffic.masterRun) return;
    if (!traffic.running && traffic.mode !== 'night_flash') return;

    const timer = window.setInterval(() => {
      setTraffic((prev) => stepTrafficLight(prev, { type: 'TICK', deltaSec: 0.2 }));
    }, 200);
    return () => window.clearInterval(timer);
  }, [activePreset, traffic.masterRun, traffic.running, traffic.mode]);

  // Live 200ms timer tick for ATS break-before-make delay
  useEffect(() => {
    if (activePreset !== 'ats_interlock' || !ats.pendingTarget) return;
    const timer = window.setInterval(() => {
      setAts((prev) => stepAtsInterlock(prev, { type: 'TICK', deltaSec: 0.2 }));
    }, 200);
    return () => window.clearInterval(timer);
  }, [activePreset, ats.pendingTarget]);

  // Live 200ms water fill / drain tick for Auto Water Tank Pump
  useEffect(() => {
    if (activePreset !== 'tank_level' || (!tank.pumpCoil && !tank.draining)) return;
    const timer = window.setInterval(() => {
      setTank((prev) => stepTankPump(prev, { type: 'TICK', deltaSec: 0.2 }));
    }, 200);
    return () => window.clearInterval(timer);
  }, [activePreset, tank.pumpCoil, tank.draining]);

  const trafficPhaseDuration = getTrafficPhaseDuration(
    traffic.phase,
    traffic.greenDurationSec,
    traffic.yellowDurationSec,
    traffic.allRedDurationSec,
    traffic.roadMode,
    traffic.redDurationSec
  );
  const trafficRemainingSec = Math.max(0, trafficPhaseDuration - traffic.elapsedSec);
  const trafficTimers = deriveTrafficTimerContacts(traffic.phase, traffic.masterRun);

  // Derived active path trace for Mutual Interlock (Single Stop PB, No E-Stop)
  const interlockPathTrace = interlock.k1Coil
    ? 'LIVE LATCH FLOW: +24V → Stop PB (I0.0 NC) → K1-NO (Latch) → K2-NC (Closed) → Coil (K1) → 0V  |  NW2 locked at K1-NC OPEN'
    : interlock.k2Coil
    ? 'LIVE LATCH FLOW: +24V → Stop PB (I0.0 NC) → K2-NO (Latch) → K1-NC (Closed) → Coil (K2) → 0V  |  NW1 locked at K2-NC OPEN'
    : 'STANDBY 24V: Single Stop PB (I0.0) closed — Waiting at open PB1 (I0.1) & PB2 (I0.2)';

  const anyInterlockFlow = interlock.k1Coil || interlock.k2Coil;
  const interlockActiveTone: WireTone = interlock.k1Coil ? 'emerald' : 'sky';

  // Derived active path trace for Sequential Cascade
  const cascadePathTrace = cascade.k3
    ? 'LIVE LATCH FLOW: NW1 (K1 Latched) → NW2 (K1-NO Perm + K2 Latched) → NW3 (K2-NO Perm + K3 Latched)'
    : cascade.k2
    ? 'LIVE LATCH FLOW: NW1 (K1 Latched) + NW2 (K2 Latched) → K2-NO Perm CLOSED (Press PB3 to latch K3)'
    : cascade.k1
    ? 'LIVE LATCH FLOW: NW1 (K1 Latched via K1-NO) → K1-NO Perm CLOSED (Press PB2 to latch K2) | NW3 blocked at K2-NO'
    : 'STANDBY 24V: Waiting at PB1 (I0.1) — NW2 & NW3 blocked by open K1-NO & K2-NO permissive contacts';

  // Derived active path trace for Traffic Light Ladder (1-Side & 2-Side)
  const trafficPathTrace = !traffic.masterRun
    ? 'STOPPED: M0 unlatched by Stop PB (I0.0) — Press Start PB (I0.1) to latch M0 and run traffic cycle'
    : traffic.roadMode === 'one_side'
    ? traffic.outputs.nsGreen
      ? 'LIVE 1-SIDE LADDER: NW1 (M0 Latch ON) → NW2 (T1.DN NC → K3 GREEN ON + TON T1 timing)'
      : traffic.outputs.nsYellow
      ? 'LIVE 1-SIDE LADDER: NW1 (M0 Latch ON) → NW3 (T1.DN NO + T2.DN NC → K2 YELLOW ON + TON T2 timing)'
      : 'LIVE 1-SIDE LADDER: NW1 (M0 Latch ON) → NW4 (T2.DN NO + T3.DN NC → K1 RED ON + TON T3 timing)'
    : traffic.outputs.nsGreen
    ? 'LIVE 2-SIDE LADDER: NW1 (M0 Latch ON) → NW2 (T1.DN NC + K6-NC → K3 NS-GRN) + NW7 (K4 EW-RED) | NW5 blocked at K3-NC OPEN'
    : traffic.outputs.nsYellow
    ? 'LIVE 2-SIDE LADDER: NW1 (M0 Latch ON) → NW3 (T1.DN NO + T2.DN NC → K2 NS-YEL) + NW7 (K4 EW-RED)'
    : traffic.outputs.ewGreen
    ? 'LIVE 2-SIDE LADDER: NW1 (M0 Latch ON) → NW4 (K1 NS-RED) + NW5 (TC1.DN NO + T3.DN NC + K3-NC → K6 EW-GRN) | NW2 blocked at K6-NC OPEN'
    : traffic.outputs.ewYellow
    ? 'LIVE 2-SIDE LADDER: NW1 (M0 Latch ON) → NW4 (K1 NS-RED) + NW6 (T3.DN NO + T4.DN NC → K5 EW-YEL)'
    : 'LIVE 2-SIDE LADDER: NW1 (M0 Latch ON) → All-Red Clearance (NW4 K1 NS-RED + NW7 K4 EW-RED)';

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-amber-500 shrink-0" />
            <span>Interactive Relay Ladder &amp; Motor Starter Simulator</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            8 industrial IEC 61131-3 Ladder simulations with single Stop PB, mandatory pushbutton latching, timers, and live moving current flow.
          </p>
        </div>
        <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
          8 Circuits · Single Stop PB · Live Flow
        </span>
      </div>

      {/* 8 Circuit Preset Cards (2 x 4 Symmetrical Grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {PRESETS.map((p) => {
          const selected = activePreset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              data-testid={`relay-sim-tab-${p.id}`}
              onClick={() => setActivePreset(p.id)}
              className={`text-left p-3 rounded-xl border transition-all cursor-pointer flex flex-col gap-1 ${
                selected
                  ? 'bg-[#0B1F3A] text-white border-[#0B1F3A] dark:bg-amber-500/15 dark:border-amber-400 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-amber-400/70'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    selected
                      ? 'bg-amber-400/20 text-amber-300 dark:bg-amber-400/25 dark:text-amber-300'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {p.id === 'dol_starter' && <Power className="w-3.5 h-3.5" />}
                  {p.id === 'fwd_rev' && <RefreshCw className="w-3.5 h-3.5" />}
                  {p.id === 'star_delta' && <Triangle className="w-3.5 h-3.5" />}
                  {p.id === 'traffic_light' && <TrafficCone className="w-3.5 h-3.5" />}
                  {p.id === 'mutual_interlock' && <ArrowRightLeft className="w-3.5 h-3.5" />}
                  {p.id === 'sequential_cascade' && <Layers className="w-3.5 h-3.5" />}
                  {p.id === 'ats_interlock' && <Zap className="w-3.5 h-3.5" />}
                  {p.id === 'tank_level' && <Droplets className="w-3.5 h-3.5" />}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold leading-snug truncate">{p.title}</p>
                  <p
                    className={`text-[10.5px] font-medium truncate ${
                      selected
                        ? 'text-amber-300 dark:text-amber-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {p.subtitle}
                  </p>
                </div>
              </div>
              <p
                className={`text-[10.5px] leading-snug ${
                  selected ? 'text-slate-200 dark:text-slate-300' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {p.shortDesc}
              </p>
            </button>
          );
        })}
      </div>

      {/* 1. DOL STARTER + AUTO-OFF TON TIMER */}
      {activePreset === 'dol_starter' && (
        <DolStarterPanel
          dol={dol}
          pressedPb={pressedPb}
          flashPushbutton={flashPushbutton}
          dispatch={(action) => setDol((prev) => stepDolStarter(prev, action))}
        />
      )}

      {/* 2. FORWARD / REVERSE MOTOR STARTER */}
      {activePreset === 'fwd_rev' && (
        <FwdRevPanel
          fwdRev={fwdRev}
          pressedPb={pressedPb}
          flashPushbutton={flashPushbutton}
          dispatch={(action) => setFwdRev((prev) => stepFwdRev(prev, action))}
        />
      )}

      {/* 3. STAR-DELTA MOTOR STARTER (LIVE TON TIMER) */}
      {activePreset === 'star_delta' && (
        <StarDeltaPanel
          sd={starDelta}
          pressedPb={pressedPb}
          flashPushbutton={flashPushbutton}
          dispatch={(action) => setStarDelta((prev) => stepStarDelta(prev, action))}
        />
      )}

      {/* 8. AUTO WATER TANK PUMP CONTROL */}
      {activePreset === 'tank_level' && (
        <TankPumpPanel
          tank={tank}
          pressedPb={pressedPb}
          flashPushbutton={flashPushbutton}
          dispatch={(action) => setTank((prev) => stepTankPump(prev, action))}
        />
      )}

      {/* ================================================================== */}
      {/* 4. TRAFFIC LIGHT CONTROL (1-SIDE SINGLE ROAD & 2-SIDE INTERSECTION) */}
      {/* ================================================================== */}
      {activePreset === 'traffic_light' && (
        <div className="space-y-4">
          {/* 1-Side Road vs 2-Side Road Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Road Configuration:
              </span>
              <div className="inline-flex rounded-lg bg-white dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-700 gap-1">
                <button
                  type="button"
                  data-testid="traffic-road-one"
                  onClick={() =>
                    setTraffic((s) => stepTrafficLight(s, { type: 'SET_ROAD_MODE', roadMode: 'one_side' }))
                  }
                  className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                    traffic.roadMode === 'one_side'
                      ? 'bg-[#0B1F3A] text-amber-300 dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  1-Side Road (Single Lane)
                </button>
                <button
                  type="button"
                  data-testid="traffic-road-two"
                  onClick={() =>
                    setTraffic((s) => stepTrafficLight(s, { type: 'SET_ROAD_MODE', roadMode: 'two_side' }))
                  }
                  className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                    traffic.roadMode === 'two_side'
                      ? 'bg-[#0B1F3A] text-amber-300 dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  2-Side Road (NS / EW)
                </button>
              </div>
            </div>
            <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
              {traffic.roadMode === 'one_side'
                ? '4-Rung IEC Ladder (M0 + T1/T2/T3)'
                : '7-Rung IEC Ladder (M0 + K3/K6 Interlock)'}
            </span>
          </div>

          <div
            data-testid="traffic-status-banner"
            className={`rounded-xl px-4 py-3 border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
              !traffic.masterRun
                ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                : traffic.mode === 'night_flash'
                ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200'
            }`}
          >
            <span>{traffic.statusMessage}</span>
            <span className="font-mono-num text-[11px]">
              {traffic.outputs.activeTimerTag} ·{' '}
              {traffic.masterRun && traffic.mode === 'auto'
                ? `${trafficRemainingSec.toFixed(1)}s left`
                : traffic.mode.replace(/_/g, ' ')}
            </span>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Visual Road & Signal Head(s) */}
            <div className="xl:col-span-7 rounded-xl bg-[#0B1324] border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-white">
                  {traffic.roadMode === 'one_side'
                    ? '1-Side Single Road · Live Signal Head'
                    : '2-Side Intersection · Dual Signal Heads'}
                </p>
                <span className="text-[11px] font-mono-num text-emerald-300">
                  M0 Latch: {traffic.masterRun ? 'ON' : 'OFF'}
                </span>
              </div>

              {traffic.roadMode === 'one_side' ? (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  {/* Single Signal Head */}
                  <div className="sm:col-span-4 flex flex-col items-center gap-2">
                    <span className="text-[11px] font-mono-num font-bold text-slate-300">
                      1-SIDE SIGNAL HEAD
                    </span>
                    <div className="w-22 rounded-2xl bg-slate-900 border-2 border-slate-700 p-3 flex flex-col items-center gap-2.5 shadow-inner">
                      <div
                        className={`w-11 h-11 rounded-full border-2 transition-all ${
                          traffic.outputs.nsRed
                            ? 'bg-red-500 border-red-300 shadow-[0_0_18px_rgba(239,68,68,0.85)]'
                            : 'bg-red-950/50 border-slate-700'
                        }`}
                      />
                      <div
                        className={`w-11 h-11 rounded-full border-2 transition-all ${
                          traffic.outputs.nsYellow
                            ? 'bg-amber-400 border-amber-200 shadow-[0_0_18px_rgba(251,191,36,0.85)]'
                            : 'bg-amber-950/50 border-slate-700'
                        }`}
                      />
                      <div
                        className={`w-11 h-11 rounded-full border-2 transition-all ${
                          traffic.outputs.nsGreen
                            ? 'bg-emerald-400 border-emerald-200 shadow-[0_0_18px_rgba(52,211,153,0.85)]'
                            : 'bg-emerald-950/50 border-slate-700'
                        }`}
                      />
                    </div>
                    <span className="text-[11px] font-mono-num font-bold text-amber-300">
                      {!traffic.masterRun
                        ? 'OFF'
                        : traffic.outputs.nsGreen
                        ? 'K3 GREEN (GO)'
                        : traffic.outputs.nsYellow
                        ? 'K2 YELLOW (WAIT)'
                        : 'K1 RED (STOP)'}
                    </span>
                  </div>

                  {/* Single-Road Straight Lane SVG */}
                  <div className="sm:col-span-8">
                    <svg viewBox="0 0 320 190" className="w-full h-auto" role="img" aria-label="1-Side Traffic Road">
                      <rect x="0" y="0" width="320" height="190" rx="12" fill="#0f172a" />
                      <rect x="0" y="42" width="320" height="106" fill="#1e293b" />
                      <line x1="0" y1="95" x2="320" y2="95" stroke="#64748b" strokeDasharray="10 8" strokeWidth="2.2" />
                      {/* Stop line */}
                      <line
                        x1="158"
                        y1="44"
                        x2="158"
                        y2="146"
                        stroke={
                          traffic.outputs.nsGreen
                            ? '#34d399'
                            : traffic.outputs.nsYellow
                            ? '#fbbf24'
                            : traffic.outputs.nsRed
                            ? '#ef4444'
                            : '#475569'
                        }
                        strokeWidth="5"
                      />
                      {traffic.outputs.nsGreen && (
                        <>
                          <LiveWire d="M 24 70 L 296 70" flowing tone="emerald" strokeWidth={3.4} fast />
                          <path d="M 284 62 L 298 70 L 284 78" stroke="#6ee7b7" strokeWidth="2.5" fill="none" />
                          <LiveWire d="M 24 120 L 296 120" flowing tone="emerald" strokeWidth={3.4} fast />
                          <path d="M 284 112 L 298 120 L 284 128" stroke="#6ee7b7" strokeWidth="2.5" fill="none" />
                        </>
                      )}
                      {traffic.outputs.nsYellow && (
                        <LiveWire d="M 24 95 L 146 95" flowing tone="amber" strokeWidth={3} />
                      )}
                      <rect x="122" y="14" width="76" height="24" rx="6" fill="#0B1324" stroke="#334155" />
                      <text x="160" y="30" textAnchor="middle" fill="#fbbf24" fontSize="10.5" fontFamily="monospace" fontWeight="800">
                        {!traffic.masterRun
                          ? 'STOPPED'
                          : traffic.mode === 'night_flash'
                          ? 'FLASH'
                          : `${trafficRemainingSec.toFixed(1)}s`}
                      </text>
                      <text x="160" y="172" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                        1-SIDE ROAD · T1 (GREEN) → T2 (YELLOW) → T3 (RED)
                      </text>
                    </svg>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  {/* Road A (NS) Signal Head */}
                  <div className="sm:col-span-3 flex flex-col items-center gap-2">
                    <span className="text-[11px] font-mono-num font-bold text-slate-300">ROAD A (NS)</span>
                    <div className="w-20 rounded-2xl bg-slate-900 border-2 border-slate-700 p-3 flex flex-col items-center gap-2.5 shadow-inner">
                      <div
                        className={`w-10 h-10 rounded-full border-2 transition-all ${
                          traffic.outputs.nsRed
                            ? 'bg-red-500 border-red-300 shadow-[0_0_18px_rgba(239,68,68,0.85)]'
                            : 'bg-red-950/50 border-slate-700'
                        }`}
                      />
                      <div
                        className={`w-10 h-10 rounded-full border-2 transition-all ${
                          traffic.outputs.nsYellow
                            ? 'bg-amber-400 border-amber-200 shadow-[0_0_18px_rgba(251,191,36,0.85)]'
                            : 'bg-amber-950/50 border-slate-700'
                        }`}
                      />
                      <div
                        className={`w-10 h-10 rounded-full border-2 transition-all ${
                          traffic.outputs.nsGreen
                            ? 'bg-emerald-400 border-emerald-200 shadow-[0_0_18px_rgba(52,211,153,0.85)]'
                            : 'bg-emerald-950/50 border-slate-700'
                        }`}
                      />
                    </div>
                    <span className="text-[11px] font-mono-num font-bold text-amber-300">
                      {!traffic.masterRun
                        ? 'OFF'
                        : traffic.outputs.nsGreen
                        ? 'K3 GREEN'
                        : traffic.outputs.nsYellow
                        ? 'K2 AMBER'
                        : 'K1 RED'}
                    </span>
                  </div>

                  {/* Live Top-Down 2-Way Intersection SVG */}
                  <div className="sm:col-span-6">
                    <svg viewBox="0 0 260 212" className="w-full h-auto" role="img" aria-label="2-Way Traffic Intersection">
                      <rect x="0" y="0" width="260" height="212" rx="12" fill="#0f172a" />
                      <rect x="92" y="0" width="76" height="212" fill="#1e293b" />
                      <line x1="130" y1="0" x2="130" y2="66" stroke="#64748b" strokeDasharray="6 6" strokeWidth="2" />
                      <line x1="130" y1="146" x2="130" y2="212" stroke="#64748b" strokeDasharray="6 6" strokeWidth="2" />
                      <rect x="0" y="68" width="260" height="76" fill="#1e293b" />
                      <line x1="0" y1="106" x2="88" y2="106" stroke="#64748b" strokeDasharray="6 6" strokeWidth="2" />
                      <line x1="172" y1="106" x2="260" y2="106" stroke="#64748b" strokeDasharray="6 6" strokeWidth="2" />

                      <line
                        x1="94"
                        y1="66"
                        x2="166"
                        y2="66"
                        stroke={traffic.outputs.nsGreen ? '#34d399' : traffic.outputs.nsYellow ? '#fbbf24' : traffic.outputs.nsRed ? '#ef4444' : '#475569'}
                        strokeWidth="4"
                      />
                      <line
                        x1="94"
                        y1="146"
                        x2="166"
                        y2="146"
                        stroke={traffic.outputs.nsGreen ? '#34d399' : traffic.outputs.nsYellow ? '#fbbf24' : traffic.outputs.nsRed ? '#ef4444' : '#475569'}
                        strokeWidth="4"
                      />
                      <line
                        x1="90"
                        y1="70"
                        x2="90"
                        y2="142"
                        stroke={traffic.outputs.ewGreen ? '#34d399' : traffic.outputs.ewYellow ? '#fbbf24' : traffic.outputs.ewRed ? '#ef4444' : '#475569'}
                        strokeWidth="4"
                      />
                      <line
                        x1="170"
                        y1="70"
                        x2="170"
                        y2="142"
                        stroke={traffic.outputs.ewGreen ? '#34d399' : traffic.outputs.ewYellow ? '#fbbf24' : traffic.outputs.ewRed ? '#ef4444' : '#475569'}
                        strokeWidth="4"
                      />

                      {traffic.outputs.nsGreen && (
                        <>
                          <LiveWire d="M 114 22 L 114 186" flowing tone="emerald" strokeWidth={3} fast />
                          <path d="M 107 176 L 114 188 L 121 176" stroke="#6ee7b7" strokeWidth="2.4" fill="none" />
                          <LiveWire d="M 146 190 L 146 26" flowing tone="emerald" strokeWidth={3} fast />
                          <path d="M 139 36 L 146 24 L 153 36" stroke="#6ee7b7" strokeWidth="2.4" fill="none" />
                        </>
                      )}
                      {traffic.outputs.ewGreen && (
                        <>
                          <LiveWire d="M 22 90 L 236 90" flowing tone="emerald" strokeWidth={3} fast />
                          <path d="M 226 83 L 238 90 L 226 97" stroke="#6ee7b7" strokeWidth="2.4" fill="none" />
                          <LiveWire d="M 238 122 L 24 122" flowing tone="emerald" strokeWidth={3} fast />
                          <path d="M 34 115 L 22 122 L 34 129" stroke="#6ee7b7" strokeWidth="2.4" fill="none" />
                        </>
                      )}

                      <rect x="103" y="88" width="54" height="36" rx="8" fill="#0B1324" stroke="#334155" />
                      <text x="130" y="103" textAnchor="middle" fill="#94a3b8" fontSize="8" fontFamily="monospace">
                        {!traffic.masterRun ? 'M0 OFF' : traffic.mode === 'auto' ? traffic.phase.replace('_', ' ') : 'FLASH'}
                      </text>
                      <text x="130" y="117" textAnchor="middle" fill="#fbbf24" fontSize="11" fontFamily="monospace" fontWeight="800">
                        {!traffic.masterRun
                          ? 'STOP'
                          : traffic.mode === 'auto'
                          ? `${trafficRemainingSec.toFixed(1)}s`
                          : 'AMBER'}
                      </text>

                      <text x="130" y="15" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="monospace" fontWeight="700">NORTH (A)</text>
                      <text x="130" y="205" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="monospace" fontWeight="700">SOUTH (A)</text>
                      <text x="34" y="61" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="monospace" fontWeight="700">WEST (B)</text>
                      <text x="226" y="61" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="monospace" fontWeight="700">EAST (B)</text>
                    </svg>
                  </div>

                  {/* Road B (EW) Signal Head */}
                  <div className="sm:col-span-3 flex flex-col items-center gap-2">
                    <span className="text-[11px] font-mono-num font-bold text-slate-300">ROAD B (EW)</span>
                    <div className="w-20 rounded-2xl bg-slate-900 border-2 border-slate-700 p-3 flex flex-col items-center gap-2.5 shadow-inner">
                      <div
                        className={`w-10 h-10 rounded-full border-2 transition-all ${
                          traffic.outputs.ewRed
                            ? 'bg-red-500 border-red-300 shadow-[0_0_18px_rgba(239,68,68,0.85)]'
                            : 'bg-red-950/50 border-slate-700'
                        }`}
                      />
                      <div
                        className={`w-10 h-10 rounded-full border-2 transition-all ${
                          traffic.outputs.ewYellow
                            ? 'bg-amber-400 border-amber-200 shadow-[0_0_18px_rgba(251,191,36,0.85)]'
                            : 'bg-amber-950/50 border-slate-700'
                        }`}
                      />
                      <div
                        className={`w-10 h-10 rounded-full border-2 transition-all ${
                          traffic.outputs.ewGreen
                            ? 'bg-emerald-400 border-emerald-200 shadow-[0_0_18px_rgba(52,211,153,0.85)]'
                            : 'bg-emerald-950/50 border-slate-700'
                        }`}
                      />
                    </div>
                    <span className="text-[11px] font-mono-num font-bold text-amber-300">
                      {!traffic.masterRun
                        ? 'OFF'
                        : traffic.outputs.ewGreen
                        ? 'K6 GREEN'
                        : traffic.outputs.ewYellow
                        ? 'K5 AMBER'
                        : 'K4 RED'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Traffic Light Pushbutton & Timer Controls (No E-Stop!) */}
            <div className="xl:col-span-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Pushbutton Latch &amp; Timer Controls
                </p>
                <button
                  type="button"
                  onClick={() => setTraffic((s) => stepTrafficLight(s, { type: 'RESET' }))}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="traffic-pb-start"
                  onClick={() => {
                    flashPushbutton('tl_start');
                    setTraffic((s) => stepTrafficLight(s, { type: 'PB_START' }));
                  }}
                  className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold text-white cursor-pointer ${
                    traffic.masterRun
                      ? 'bg-emerald-600 ring-2 ring-emerald-400/60'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  Start PB (Latch M0)
                </button>
                <button
                  type="button"
                  data-testid="traffic-pb-stop"
                  onClick={() => {
                    flashPushbutton('tl_stop');
                    setTraffic((s) => stepTrafficLight(s, { type: 'PB_STOP' }));
                  }}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold cursor-pointer"
                >
                  Stop PB (Unlatch M0)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="traffic-toggle-run"
                  onClick={() => setTraffic((s) => stepTrafficLight(s, { type: 'TOGGLE_RUN' }))}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0B1F3A] text-amber-300 dark:bg-amber-500 dark:text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {traffic.running && traffic.masterRun ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{traffic.running && traffic.masterRun ? 'Pause Timer' : 'Resume Timer'}</span>
                </button>
                <button
                  type="button"
                  data-testid="traffic-step-phase"
                  onClick={() => setTraffic((s) => stepTrafficLight(s, { type: 'STEP_PHASE' }))}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Step Phase</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTraffic((s) => stepTrafficLight(s, { type: 'SET_MODE', mode: 'auto' }))}
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    traffic.mode === 'auto'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Auto Sequence
                </button>
                <button
                  type="button"
                  data-testid="traffic-night-flash"
                  onClick={() => setTraffic((s) => stepTrafficLight(s, { type: 'SET_MODE', mode: 'night_flash' }))}
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    traffic.mode === 'night_flash'
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Night Caution Flash
                </button>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    <span>Green Timer (T1{traffic.roadMode === 'two_side' ? ' / T3' : ''})</span>
                    <span className="font-mono-num">{traffic.greenDurationSec} s</span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={12}
                    step={1}
                    value={traffic.greenDurationSec}
                    onChange={(e) =>
                      setTraffic((s) =>
                        stepTrafficLight(s, { type: 'SET_TIMERS', greenSec: Number(e.target.value) })
                      )
                    }
                    className="w-full accent-emerald-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    <span>Yellow Timer (T2{traffic.roadMode === 'two_side' ? ' / T4' : ''})</span>
                    <span className="font-mono-num">{traffic.yellowDurationSec} s</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={4}
                    step={1}
                    value={traffic.yellowDurationSec}
                    onChange={(e) =>
                      setTraffic((s) =>
                        stepTrafficLight(s, { type: 'SET_TIMERS', yellowSec: Number(e.target.value) })
                      )
                    }
                    className="w-full accent-amber-500"
                  />
                </div>
                {traffic.roadMode === 'one_side' && (
                  <div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      <span>Red Timer (T3)</span>
                      <span className="font-mono-num">{traffic.redDurationSec} s</span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={12}
                      step={1}
                      value={traffic.redDurationSec}
                      onChange={(e) =>
                        setTraffic((s) =>
                          stepTrafficLight(s, { type: 'SET_TIMERS', redSec: Number(e.target.value) })
                        )
                      }
                      className="w-full accent-red-500"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Live IEC Ladder Diagram (1-Side 4-Rung OR 2-Side 7-Rung) */}
          <div className="rounded-xl bg-[#0B1324] border border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-white">
                {traffic.roadMode === 'one_side'
                  ? '1-Side Road Traffic Light IEC Ladder — NW1 (M0 Latch) + NW2–NW4 (Green / Yellow / Red)'
                  : '2-Side Road Traffic Light IEC Ladder — NW1 (M0 Latch) + NW2–NW7 (NS / EW Interlocked)'}
              </p>
              <span className="text-[11px] font-mono-num text-amber-300">
                Active Timer: {traffic.outputs.activeTimerTag}
              </span>
            </div>

            <div className="w-full overflow-x-auto">
              {traffic.roadMode === 'one_side' ? (
                <svg
                  viewBox="0 0 700 370"
                  className="w-full min-w-[540px] h-auto"
                  role="img"
                  aria-label="1-Side Traffic Light IEC Ladder Diagram"
                >
                  <LiveWire
                    d="M 56 24 L 56 352"
                    flowing={traffic.masterRun}
                    liveStandby={!traffic.masterRun}
                    tone="emerald"
                    strokeWidth={3.2}
                  />
                  <LiveWire
                    d="M 656 24 L 656 352"
                    flowing={traffic.masterRun}
                    tone="emerald"
                    strokeWidth={3.2}
                  />
                  <text x="56" y="16" textAnchor="middle" fill="#fbbf24" fontSize="10" fontFamily="monospace" fontWeight="700">
                    L (+24V)
                  </text>
                  <text x="656" y="16" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace" fontWeight="700">
                    N (0V)
                  </text>

                  {/* NW1: Single Stop PB + Start PB || M0 Latch */}
                  <text x="12" y="64" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">NW1</text>
                  <LiveWire d="M 56 60 L 122 60" flowing={traffic.masterRun} liveStandby={!traffic.masterRun} tone="emerald" />
                  <LadderContact
                    cx={132}
                    cy={60}
                    label="Stop PB"
                    address="I0.0"
                    nc
                    closed={pressedPb !== 'tl_stop'}
                    flowing={traffic.masterRun}
                    blocked={pressedPb === 'tl_stop'}
                    tone="emerald"
                  />
                  <LiveWire d="M 142 60 L 204 60" flowing={traffic.masterRun} liveStandby={!traffic.masterRun} tone="emerald" />
                  <LiveWire
                    d="M 204 60 L 280 60"
                    flowing={pressedPb === 'tl_start' && traffic.masterRun}
                    liveStandby={!(pressedPb === 'tl_start' && traffic.masterRun)}
                    tone="emerald"
                  />
                  <LadderContact
                    cx={290}
                    cy={60}
                    label="Start PB"
                    address="I0.1"
                    closed={pressedPb === 'tl_start'}
                    flowing={pressedPb === 'tl_start' && traffic.masterRun}
                    tone="emerald"
                  />
                  <LiveWire d="M 300 60 L 374 60" flowing={pressedPb === 'tl_start' && traffic.masterRun} tone="emerald" />
                  <LiveWire
                    d="M 204 60 L 204 116 L 280 116"
                    flowing={traffic.masterRun}
                    liveStandby={!traffic.masterRun}
                    tone="emerald"
                  />
                  <LadderContact
                    cx={290}
                    cy={116}
                    label="M0 Latch"
                    address="M0-NO"
                    closed={traffic.masterRun}
                    flowing={traffic.masterRun}
                    tone="emerald"
                    subNote={traffic.masterRun ? 'HOLDING' : undefined}
                  />
                  <LiveWire d="M 300 116 L 374 116 L 374 60" flowing={traffic.masterRun} tone="emerald" />
                  <LiveWire d="M 374 60 L 570 60" flowing={traffic.masterRun} tone="emerald" />
                  <LadderCoil cx={584} cy={60} label="Master" address="M0" active={traffic.masterRun} tone="emerald" subNote={traffic.masterRun ? 'LATCHED' : 'OFF'} />
                  <LiveWire d="M 598 60 L 656 60" flowing={traffic.masterRun} tone="emerald" />

                  {/* NW2: GREEN LAMP (K3) */}
                  <text x="12" y="192" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">NW2</text>
                  <LiveWire d="M 56 188 L 146 188" flowing={traffic.outputs.nsGreen} liveStandby={traffic.masterRun && !traffic.outputs.nsGreen} tone="emerald" />
                  <LadderContact cx={156} cy={188} label="Master" address="M0" closed={traffic.masterRun} flowing={traffic.outputs.nsGreen} tone="emerald" />
                  <LiveWire d="M 166 188 L 280 188" flowing={traffic.outputs.nsGreen} liveStandby={traffic.masterRun && !traffic.outputs.nsGreen} tone="emerald" />
                  <LadderContact
                    cx={290}
                    cy={188}
                    label="T1 Done"
                    address="T1.DN"
                    nc
                    closed={!trafficTimers.t1Done}
                    flowing={traffic.outputs.nsGreen}
                    blocked={traffic.masterRun && trafficTimers.t1Done}
                    tone="emerald"
                  />
                  <LiveWire d="M 300 188 L 570 188" flowing={traffic.outputs.nsGreen} tone="emerald" />
                  <LadderCoil cx={584} cy={188} label="GREEN" address="K3 (T1)" active={traffic.outputs.nsGreen} tone="emerald" subNote={traffic.outputs.nsGreen ? 'GO' : 'OFF'} />
                  <LiveWire d="M 598 188 L 656 188" flowing={traffic.outputs.nsGreen} tone="emerald" />

                  {/* NW3: YELLOW LAMP (K2) */}
                  <text x="12" y="262" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">NW3</text>
                  <LiveWire d="M 56 258 L 146 258" flowing={traffic.outputs.nsYellow} liveStandby={traffic.masterRun && !traffic.outputs.nsYellow} tone="amber" />
                  <LadderContact cx={156} cy={258} label="Master" address="M0" closed={traffic.masterRun} flowing={traffic.outputs.nsYellow} tone="amber" />
                  <LiveWire d="M 166 258 L 280 258" flowing={traffic.outputs.nsYellow} liveStandby={traffic.masterRun && !traffic.outputs.nsYellow} tone="amber" />
                  <LadderContact cx={290} cy={258} label="T1 Done" address="T1.DN" closed={trafficTimers.t1Done} flowing={traffic.outputs.nsYellow} tone="amber" />
                  <LiveWire d="M 300 258 L 414 258" flowing={traffic.outputs.nsYellow} tone="amber" />
                  <LadderContact cx={424} cy={258} label="T2 Done" address="T2.DN" nc closed={!trafficTimers.t2Done} flowing={traffic.outputs.nsYellow} blocked={traffic.masterRun && trafficTimers.t2Done} tone="amber" />
                  <LiveWire d="M 434 258 L 570 258" flowing={traffic.outputs.nsYellow} tone="amber" />
                  <LadderCoil cx={584} cy={258} label="YELLOW" address="K2 (T2)" active={traffic.outputs.nsYellow} tone="amber" subNote={traffic.outputs.nsYellow ? 'WAIT' : 'OFF'} />
                  <LiveWire d="M 598 258 L 656 258" flowing={traffic.outputs.nsYellow} tone="amber" />

                  {/* NW4: RED LAMP (K1) */}
                  <text x="12" y="332" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">NW4</text>
                  <LiveWire d="M 56 328 L 146 328" flowing={traffic.outputs.nsRed} liveStandby={traffic.masterRun && !traffic.outputs.nsRed} tone="red" />
                  <LadderContact cx={156} cy={328} label="Master" address="M0" closed={traffic.masterRun} flowing={traffic.outputs.nsRed} tone="red" />
                  <LiveWire d="M 166 328 L 280 328" flowing={traffic.outputs.nsRed} liveStandby={traffic.masterRun && !traffic.outputs.nsRed} tone="red" />
                  <LadderContact cx={290} cy={328} label="T2 Done" address="T2.DN" closed={trafficTimers.t2Done} flowing={traffic.outputs.nsRed} tone="red" />
                  <LiveWire d="M 300 328 L 414 328" flowing={traffic.outputs.nsRed} tone="red" />
                  <LadderContact cx={424} cy={328} label="T3 Done" address="T3.DN" nc closed={!trafficTimers.t3Done} flowing={traffic.outputs.nsRed} tone="red" />
                  <LiveWire d="M 434 328 L 570 328" flowing={traffic.outputs.nsRed} tone="red" />
                  <LadderCoil cx={584} cy={328} label="RED" address="K1 (T3)" active={traffic.outputs.nsRed} tone="red" subNote={traffic.outputs.nsRed ? 'STOP' : 'OFF'} />
                  <LiveWire d="M 598 328 L 656 328" flowing={traffic.outputs.nsRed} tone="red" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 720 554"
                  className="w-full min-w-[600px] h-auto"
                  role="img"
                  aria-label="2-Side Traffic Light IEC Ladder Diagram"
                >
                  <LiveWire
                    d="M 56 22 L 56 538"
                    flowing={traffic.masterRun}
                    liveStandby={!traffic.masterRun}
                    tone="emerald"
                    strokeWidth={3.2}
                  />
                  <LiveWire
                    d="M 678 22 L 678 538"
                    flowing={traffic.masterRun}
                    tone="emerald"
                    strokeWidth={3.2}
                  />
                  <text x="56" y="14" textAnchor="middle" fill="#fbbf24" fontSize="10" fontFamily="monospace" fontWeight="700">
                    L (+24V)
                  </text>
                  <text x="678" y="14" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace" fontWeight="700">
                    N (0V)
                  </text>

                  {/* NW1: M0 MASTER RUN LATCH (Single Stop PB I0.0 + Start PB I0.1 || M0-NO) */}
                  <text x="12" y="62" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">NW1</text>
                  <LiveWire d="M 56 58 L 122 58" flowing={traffic.masterRun} liveStandby={!traffic.masterRun} tone="emerald" />
                  <LadderContact
                    cx={132}
                    cy={58}
                    label="Stop PB"
                    address="I0.0"
                    nc
                    closed={pressedPb !== 'tl_stop'}
                    flowing={traffic.masterRun}
                    blocked={pressedPb === 'tl_stop'}
                    tone="emerald"
                  />
                  <LiveWire d="M 142 58 L 204 58" flowing={traffic.masterRun} liveStandby={!traffic.masterRun} tone="emerald" />
                  <LiveWire
                    d="M 204 58 L 274 58"
                    flowing={pressedPb === 'tl_start' && traffic.masterRun}
                    liveStandby={!(pressedPb === 'tl_start' && traffic.masterRun)}
                    tone="emerald"
                  />
                  <LadderContact
                    cx={284}
                    cy={58}
                    label="Start PB"
                    address="I0.1"
                    closed={pressedPb === 'tl_start'}
                    flowing={pressedPb === 'tl_start' && traffic.masterRun}
                    tone="emerald"
                  />
                  <LiveWire d="M 294 58 L 364 58" flowing={pressedPb === 'tl_start' && traffic.masterRun} tone="emerald" />
                  <LiveWire
                    d="M 204 58 L 204 114 L 274 114"
                    flowing={traffic.masterRun}
                    liveStandby={!traffic.masterRun}
                    tone="emerald"
                  />
                  <LadderContact
                    cx={284}
                    cy={114}
                    label="M0 Latch"
                    address="M0-NO"
                    closed={traffic.masterRun}
                    flowing={traffic.masterRun}
                    tone="emerald"
                    subNote={traffic.masterRun ? 'HOLDING' : undefined}
                  />
                  <LiveWire d="M 294 114 L 364 114 L 364 58" flowing={traffic.masterRun} tone="emerald" />
                  <LiveWire d="M 364 58 L 592 58" flowing={traffic.masterRun} tone="emerald" />
                  <LadderCoil cx={606} cy={58} label="Master" address="M0" active={traffic.masterRun} tone="emerald" subNote={traffic.masterRun ? 'LATCHED' : 'OFF'} />
                  <LiveWire d="M 620 58 L 678 58" flowing={traffic.masterRun} tone="emerald" />

                  {/* NW2: NS GREEN (K3) */}
                  <text x="12" y="186" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">NW2</text>
                  <LiveWire d="M 56 182 L 138 182" flowing={traffic.outputs.nsGreen} liveStandby={traffic.masterRun && !traffic.outputs.nsGreen} tone="emerald" />
                  <LadderContact cx={148} cy={182} label="Master" address="M0" closed={traffic.masterRun} flowing={traffic.outputs.nsGreen} tone="emerald" />
                  <LiveWire d="M 158 182 L 266 182" flowing={traffic.outputs.nsGreen} liveStandby={traffic.masterRun && !traffic.outputs.nsGreen} tone="emerald" />
                  <LadderContact cx={276} cy={182} label="T1 Done" address="T1.DN" nc closed={!trafficTimers.t1Done} flowing={traffic.outputs.nsGreen} blocked={traffic.masterRun && trafficTimers.t1Done} tone="emerald" />
                  <LiveWire d="M 286 182 L 430 182" flowing={traffic.outputs.nsGreen} tone="emerald" />
                  <LadderContact cx={440} cy={182} label="EW Lock" address="K6-NC" nc closed={!traffic.outputs.ewGreen} flowing={traffic.outputs.nsGreen} blocked={traffic.outputs.ewGreen} tone="emerald" />
                  <LiveWire d="M 450 182 L 592 182" flowing={traffic.outputs.nsGreen} tone="emerald" />
                  <LadderCoil cx={606} cy={182} label="NS-GRN" address="K3" active={traffic.outputs.nsGreen} tone="emerald" />
                  <LiveWire d="M 620 182 L 678 182" flowing={traffic.outputs.nsGreen} tone="emerald" />

                  {/* NW3: NS YELLOW (K2) */}
                  <text x="12" y="252" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">NW3</text>
                  <LiveWire d="M 56 248 L 138 248" flowing={traffic.outputs.nsYellow} liveStandby={traffic.masterRun && !traffic.outputs.nsYellow} tone="amber" />
                  <LadderContact cx={148} cy={248} label="Master" address="M0" closed={traffic.masterRun} flowing={traffic.outputs.nsYellow} tone="amber" />
                  <LiveWire d="M 158 248 L 266 248" flowing={traffic.outputs.nsYellow} liveStandby={traffic.masterRun && !traffic.outputs.nsYellow} tone="amber" />
                  <LadderContact cx={276} cy={248} label="T1 Done" address="T1.DN" closed={trafficTimers.t1Done} flowing={traffic.outputs.nsYellow} tone="amber" />
                  <LiveWire d="M 286 248 L 398 248" flowing={traffic.outputs.nsYellow} tone="amber" />
                  <LadderContact cx={408} cy={248} label="T2 Done" address="T2.DN" nc closed={!trafficTimers.t2Done} flowing={traffic.outputs.nsYellow} blocked={traffic.masterRun && trafficTimers.t2Done} tone="amber" />
                  <LiveWire d="M 418 248 L 592 248" flowing={traffic.outputs.nsYellow} tone="amber" />
                  <LadderCoil cx={606} cy={248} label="NS-YEL" address="K2" active={traffic.outputs.nsYellow} tone="amber" />
                  <LiveWire d="M 620 248 L 678 248" flowing={traffic.outputs.nsYellow} tone="amber" />

                  {/* NW4: NS RED (K1) */}
                  <text x="12" y="318" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">NW4</text>
                  <LiveWire d="M 56 314 L 138 314" flowing={traffic.outputs.nsRed} liveStandby={traffic.masterRun && !traffic.outputs.nsRed} tone="red" />
                  <LadderContact cx={148} cy={314} label="Master" address="M0" closed={traffic.masterRun} flowing={traffic.outputs.nsRed} tone="red" />
                  <LiveWire d="M 158 314 L 266 314" flowing={traffic.outputs.nsRed} liveStandby={traffic.masterRun && !traffic.outputs.nsRed} tone="red" />
                  <LadderContact cx={276} cy={314} label="Not Grn" address="K3-NC" nc closed={!traffic.outputs.nsGreen} flowing={traffic.outputs.nsRed} blocked={traffic.outputs.nsGreen} tone="red" />
                  <LiveWire d="M 286 314 L 398 314" flowing={traffic.outputs.nsRed} tone="red" />
                  <LadderContact cx={408} cy={314} label="Not Yel" address="K2-NC" nc closed={!traffic.outputs.nsYellow} flowing={traffic.outputs.nsRed} blocked={traffic.outputs.nsYellow} tone="red" />
                  <LiveWire d="M 418 314 L 592 314" flowing={traffic.outputs.nsRed} tone="red" />
                  <LadderCoil cx={606} cy={314} label="NS-RED" address="K1" active={traffic.outputs.nsRed} tone="red" />
                  <LiveWire d="M 620 314 L 678 314" flowing={traffic.outputs.nsRed} tone="red" />

                  {/* NW5: EW GREEN (K6) */}
                  <text x="12" y="384" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">NW5</text>
                  <LiveWire d="M 56 380 L 128 380" flowing={traffic.outputs.ewGreen} liveStandby={traffic.masterRun && !traffic.outputs.ewGreen} tone="emerald" />
                  <LadderContact cx={138} cy={380} label="Master" address="M0" closed={traffic.masterRun} flowing={traffic.outputs.ewGreen} tone="emerald" />
                  <LiveWire d="M 148 380 L 234 380" flowing={traffic.outputs.ewGreen} liveStandby={traffic.masterRun && !traffic.outputs.ewGreen} tone="emerald" />
                  <LadderContact cx={244} cy={380} label="Clr 1" address="TC1.DN" closed={trafficTimers.tc1Done} flowing={traffic.outputs.ewGreen} tone="emerald" />
                  <LiveWire d="M 254 380 L 344 380" flowing={traffic.outputs.ewGreen} tone="emerald" />
                  <LadderContact cx={354} cy={380} label="T3 Done" address="T3.DN" nc closed={!trafficTimers.t3Done} flowing={traffic.outputs.ewGreen} blocked={traffic.masterRun && trafficTimers.t3Done} tone="emerald" />
                  <LiveWire d="M 364 380 L 456 380" flowing={traffic.outputs.ewGreen} tone="emerald" />
                  <LadderContact cx={466} cy={380} label="NS Lock" address="K3-NC" nc closed={!traffic.outputs.nsGreen} flowing={traffic.outputs.ewGreen} blocked={traffic.outputs.nsGreen} tone="emerald" />
                  <LiveWire d="M 476 380 L 592 380" flowing={traffic.outputs.ewGreen} tone="emerald" />
                  <LadderCoil cx={606} cy={380} label="EW-GRN" address="K6" active={traffic.outputs.ewGreen} tone="emerald" />
                  <LiveWire d="M 620 380 L 678 380" flowing={traffic.outputs.ewGreen} tone="emerald" />

                  {/* NW6: EW YELLOW (K5) */}
                  <text x="12" y="450" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">NW6</text>
                  <LiveWire d="M 56 446 L 138 446" flowing={traffic.outputs.ewYellow} liveStandby={traffic.masterRun && !traffic.outputs.ewYellow} tone="amber" />
                  <LadderContact cx={148} cy={446} label="Master" address="M0" closed={traffic.masterRun} flowing={traffic.outputs.ewYellow} tone="amber" />
                  <LiveWire d="M 158 446 L 266 446" flowing={traffic.outputs.ewYellow} liveStandby={traffic.masterRun && !traffic.outputs.ewYellow} tone="amber" />
                  <LadderContact cx={276} cy={446} label="T3 Done" address="T3.DN" closed={trafficTimers.t3Done} flowing={traffic.outputs.ewYellow} tone="amber" />
                  <LiveWire d="M 286 446 L 398 446" flowing={traffic.outputs.ewYellow} tone="amber" />
                  <LadderContact cx={408} cy={446} label="T4 Done" address="T4.DN" nc closed={!trafficTimers.t4Done} flowing={traffic.outputs.ewYellow} blocked={traffic.masterRun && trafficTimers.t4Done} tone="amber" />
                  <LiveWire d="M 418 446 L 592 446" flowing={traffic.outputs.ewYellow} tone="amber" />
                  <LadderCoil cx={606} cy={446} label="EW-YEL" address="K5" active={traffic.outputs.ewYellow} tone="amber" />
                  <LiveWire d="M 620 446 L 678 446" flowing={traffic.outputs.ewYellow} tone="amber" />

                  {/* NW7: EW RED (K4) */}
                  <text x="12" y="516" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">NW7</text>
                  <LiveWire d="M 56 512 L 138 512" flowing={traffic.outputs.ewRed} liveStandby={traffic.masterRun && !traffic.outputs.ewRed} tone="red" />
                  <LadderContact cx={148} cy={512} label="Master" address="M0" closed={traffic.masterRun} flowing={traffic.outputs.ewRed} tone="red" />
                  <LiveWire d="M 158 512 L 266 512" flowing={traffic.outputs.ewRed} liveStandby={traffic.masterRun && !traffic.outputs.ewRed} tone="red" />
                  <LadderContact cx={276} cy={512} label="Not Grn" address="K6-NC" nc closed={!traffic.outputs.ewGreen} flowing={traffic.outputs.ewRed} blocked={traffic.outputs.ewGreen} tone="red" />
                  <LiveWire d="M 286 512 L 398 512" flowing={traffic.outputs.ewRed} tone="red" />
                  <LadderContact cx={408} cy={512} label="Not Yel" address="K5-NC" nc closed={!traffic.outputs.ewYellow} flowing={traffic.outputs.ewRed} blocked={traffic.outputs.ewYellow} tone="red" />
                  <LiveWire d="M 418 512 L 592 512" flowing={traffic.outputs.ewRed} tone="red" />
                  <LadderCoil cx={606} cy={512} label="EW-RED" address="K4" active={traffic.outputs.ewRed} tone="red" />
                  <LiveWire d="M 620 512 L 678 512" flowing={traffic.outputs.ewRed} tone="red" />
                </svg>
              )}
            </div>

            <div
              data-testid="traffic-flow-trace"
              className="rounded-lg bg-slate-900/90 border border-white/10 px-3 py-2 text-[11px] font-mono-num text-emerald-300"
            >
              {trafficPathTrace}
            </div>
            <FlowLegendStrip />
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* 5. MUTUAL RELAY INTERLOCK (K1 <-> K2 · SINGLE STOP PB, NO E-STOP)  */}
      {/* ================================================================== */}
      {activePreset === 'mutual_interlock' && (
        <div className="space-y-4">
          <div
            data-testid="relay-interlock-status"
            className={`rounded-xl px-4 py-3 border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
              interlock.lastBlockedTarget
                ? 'bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-700/70 text-red-900 dark:text-red-200'
                : anyInterlockFlow
                ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700/70 text-emerald-900 dark:text-emerald-200'
                : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {interlock.lastBlockedTarget ? (
                <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              )}
              <span>{interlock.statusMessage}</span>
            </div>
            <span className="font-mono-num text-[11px] opacity-80">
              Invariant: K1 · K2 = {interlock.k1Coil && interlock.k2Coil ? '1 (FAULT)' : '0 (SAFE)'}
            </span>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <div className="xl:col-span-7 rounded-xl bg-[#0B1324] border border-slate-800 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-white">
                  IEC Ladder Diagram — Single Stop PB + Pushbutton Latching &amp; Mutual NC Lock
                </p>
                <span className="text-[11px] font-mono-num text-amber-300">
                  {interlock.mode === 'strict_stop_first' ? 'Stop-First Interlock' : 'Direct Swap PB'}
                </span>
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox="0 0 700 326"
                  className="w-full min-w-[540px] h-auto"
                  role="img"
                  aria-label="Live Animated IEC Ladder Mutual Relay Interlock Diagram"
                >
                  <LiveWire
                    d="M 56 24 L 56 308"
                    flowing={anyInterlockFlow}
                    liveStandby={!anyInterlockFlow}
                    tone={interlockActiveTone}
                    strokeWidth={3.4}
                  />
                  <LiveWire
                    d="M 656 24 L 656 308"
                    flowing={anyInterlockFlow}
                    tone={interlockActiveTone}
                    strokeWidth={3.4}
                  />
                  <text x="56" y="16" textAnchor="middle" fill="#fbbf24" fontSize="10" fontFamily="monospace" fontWeight="700">
                    L (+24V)
                  </text>
                  <text x="656" y="16" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace" fontWeight="700">
                    N (0V)
                  </text>

                  {/* ================= NW1: RELAY K1 ================= */}
                  <text x="12" y="72" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                    NW1
                  </text>
                  <LiveWire d="M 56 68 L 130 68" flowing={interlock.k1Coil} liveStandby={!interlock.k1Coil} tone="emerald" />
                  <LadderContact
                    cx={140}
                    cy={68}
                    label="Stop PB"
                    address="I0.0"
                    nc
                    closed={pressedPb !== 'mi_stop'}
                    flowing={interlock.k1Coil}
                    blocked={pressedPb === 'mi_stop'}
                    tone="emerald"
                  />

                  <LiveWire d="M 150 68 L 214 68" flowing={interlock.k1Coil} liveStandby={!interlock.k1Coil} tone="emerald" />
                  <LiveWire
                    d="M 214 68 L 284 68"
                    flowing={pressedPb === 'mi_pb1' && interlock.k1Coil}
                    liveStandby={!(pressedPb === 'mi_pb1' && interlock.k1Coil)}
                    tone="emerald"
                  />
                  <LadderContact
                    cx={294}
                    cy={68}
                    label="PB1 Start"
                    address="I0.1"
                    closed={pressedPb === 'mi_pb1'}
                    flowing={pressedPb === 'mi_pb1' && interlock.k1Coil}
                    blocked={interlock.lastBlockedTarget === 'K1'}
                    tone="emerald"
                  />
                  <LiveWire
                    d="M 304 68 L 368 68"
                    flowing={pressedPb === 'mi_pb1' && interlock.k1Coil}
                    liveStandby={interlock.lastBlockedTarget === 'K1'}
                    tone="emerald"
                  />

                  {/* Parallel Latch Branch: K1-NO */}
                  <LiveWire d="M 214 68 L 214 128 L 284 128" flowing={interlock.k1Coil} liveStandby={!interlock.k1Coil} tone="emerald" />
                  <LadderContact
                    cx={294}
                    cy={128}
                    label="K1 Latch"
                    address="K1-NO"
                    closed={interlock.k1Coil}
                    flowing={interlock.k1Coil}
                    tone="emerald"
                    subNote={interlock.k1Coil ? 'HOLDING' : undefined}
                  />
                  <LiveWire d="M 304 128 L 368 128 L 368 68" flowing={interlock.k1Coil} tone="emerald" />

                  {/* K2-NC Interlock -> K1 Coil */}
                  <LiveWire
                    d="M 368 68 L 448 68"
                    flowing={interlock.k1Coil}
                    liveStandby={interlock.lastBlockedTarget === 'K1'}
                    tone="emerald"
                  />
                  <LadderContact
                    cx={458}
                    cy={68}
                    label="K2 Intlk"
                    address="K2-NC"
                    nc
                    closed={!interlock.k2Coil}
                    flowing={interlock.k1Coil}
                    blocked={interlock.k2Coil}
                    tone="emerald"
                    subNote={interlock.k2Coil ? 'OPEN (LOCKS K1)' : 'CLOSED'}
                  />
                  <LiveWire d="M 468 68 L 570 68" flowing={interlock.k1Coil} tone="emerald" />
                  <LadderCoil
                    cx={584}
                    cy={68}
                    label="Relay 1"
                    address="K1"
                    active={interlock.k1Coil}
                    tone="emerald"
                    subNote={interlock.k1Coil ? 'LATCHED' : 'OFF'}
                  />
                  <LiveWire d="M 598 68 L 656 68" flowing={interlock.k1Coil} tone="emerald" />

                  {/* Mutual Interlock Link */}
                  <line x1="458" y1="96" x2="458" y2="188" stroke="#f59e0b" strokeWidth="1.4" strokeDasharray="4 4" />
                  <rect x="406" y="136" width="104" height="18" rx="4" fill="#0f172a" stroke="#f59e0b" strokeOpacity="0.6" />
                  <text x="458" y="148" textAnchor="middle" fill="#fbbf24" fontSize="8.5" fontFamily="monospace" fontWeight="700">
                    MUTUAL LOCK
                  </text>

                  {/* ================= NW2: RELAY K2 ================= */}
                  <text x="12" y="222" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                    NW2
                  </text>
                  <LiveWire d="M 56 218 L 130 218" flowing={interlock.k2Coil} liveStandby={!interlock.k2Coil} tone="sky" />
                  <LadderContact
                    cx={140}
                    cy={218}
                    label="Stop PB"
                    address="I0.0"
                    nc
                    closed={pressedPb !== 'mi_stop'}
                    flowing={interlock.k2Coil}
                    blocked={pressedPb === 'mi_stop'}
                    tone="sky"
                  />
                  <LiveWire d="M 150 218 L 214 218" flowing={interlock.k2Coil} liveStandby={!interlock.k2Coil} tone="sky" />
                  <LiveWire
                    d="M 214 218 L 284 218"
                    flowing={pressedPb === 'mi_pb2' && interlock.k2Coil}
                    liveStandby={!(pressedPb === 'mi_pb2' && interlock.k2Coil)}
                    tone="sky"
                  />
                  <LadderContact
                    cx={294}
                    cy={218}
                    label="PB2 Start"
                    address="I0.2"
                    closed={pressedPb === 'mi_pb2'}
                    flowing={pressedPb === 'mi_pb2' && interlock.k2Coil}
                    blocked={interlock.lastBlockedTarget === 'K2'}
                    tone="sky"
                  />
                  <LiveWire
                    d="M 304 218 L 368 218"
                    flowing={pressedPb === 'mi_pb2' && interlock.k2Coil}
                    liveStandby={interlock.lastBlockedTarget === 'K2'}
                    tone="sky"
                  />

                  {/* Parallel Latch Branch: K2-NO */}
                  <LiveWire d="M 214 218 L 214 278 L 284 278" flowing={interlock.k2Coil} liveStandby={!interlock.k2Coil} tone="sky" />
                  <LadderContact
                    cx={294}
                    cy={278}
                    label="K2 Latch"
                    address="K2-NO"
                    closed={interlock.k2Coil}
                    flowing={interlock.k2Coil}
                    tone="sky"
                    subNote={interlock.k2Coil ? 'HOLDING' : undefined}
                  />
                  <LiveWire d="M 304 278 L 368 278 L 368 218" flowing={interlock.k2Coil} tone="sky" />

                  <LiveWire
                    d="M 368 218 L 448 218"
                    flowing={interlock.k2Coil}
                    liveStandby={interlock.lastBlockedTarget === 'K2'}
                    tone="sky"
                  />
                  <LadderContact
                    cx={458}
                    cy={218}
                    label="K1 Intlk"
                    address="K1-NC"
                    nc
                    closed={!interlock.k1Coil}
                    flowing={interlock.k2Coil}
                    blocked={interlock.k1Coil}
                    tone="sky"
                    subNote={interlock.k1Coil ? 'OPEN (LOCKS K2)' : 'CLOSED'}
                  />
                  <LiveWire d="M 468 218 L 570 218" flowing={interlock.k2Coil} tone="sky" />
                  <LadderCoil
                    cx={584}
                    cy={218}
                    label="Relay 2"
                    address="K2"
                    active={interlock.k2Coil}
                    tone="sky"
                    subNote={interlock.k2Coil ? 'LATCHED' : 'OFF'}
                  />
                  <LiveWire d="M 598 218 L 656 218" flowing={interlock.k2Coil} tone="sky" />
                </svg>
              </div>

              <div
                data-testid="relay-flow-trace"
                className="rounded-lg bg-slate-900/90 border border-white/10 px-3 py-2 text-[11px] font-mono-num text-emerald-300"
              >
                {interlockPathTrace}
              </div>
              <FlowLegendStrip />
            </div>

            {/* Mutual Interlock Control Panel (Single Stop PB, No E-Stop) */}
            <div className="xl:col-span-5 space-y-4">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Pushbutton Control Station
                  </p>
                  <button
                    type="button"
                    onClick={() => setInterlock((s) => stepMutualInterlock(s, { type: 'RESET' }))}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="interlock-mode-strict"
                    onClick={() =>
                      setInterlock((s) =>
                        stepMutualInterlock(s, { type: 'SET_MODE', mode: 'strict_stop_first' })
                      )
                    }
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition-colors ${
                      interlock.mode === 'strict_stop_first'
                        ? 'bg-[#0B1F3A] text-amber-300 border-[#0B1F3A] dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    Strict (Stop-First)
                  </button>
                  <button
                    type="button"
                    data-testid="interlock-mode-swap"
                    onClick={() =>
                      setInterlock((s) =>
                        stepMutualInterlock(s, { type: 'SET_MODE', mode: 'direct_swap' })
                      )
                    }
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition-colors ${
                      interlock.mode === 'direct_swap'
                        ? 'bg-[#0B1F3A] text-amber-300 border-[#0B1F3A] dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    Direct PB Swap
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    data-testid="relay-pb1-btn"
                    onClick={() => {
                      flashPushbutton('mi_pb1');
                      setInterlock((s) => stepMutualInterlock(s, { type: 'PRESS_PB1' }));
                    }}
                    className={`min-h-[46px] px-3.5 py-2.5 rounded-xl text-xs font-bold text-white cursor-pointer transition-all shadow-xs ${
                      interlock.k1Coil
                        ? 'bg-emerald-600 ring-2 ring-emerald-400/60'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    Press PB1 (Latch K1)
                  </button>
                  <button
                    type="button"
                    data-testid="relay-pb2-btn"
                    onClick={() => {
                      flashPushbutton('mi_pb2');
                      setInterlock((s) => stepMutualInterlock(s, { type: 'PRESS_PB2' }));
                    }}
                    className={`min-h-[46px] px-3.5 py-2.5 rounded-xl text-xs font-bold text-white cursor-pointer transition-all shadow-xs ${
                      interlock.k2Coil
                        ? 'bg-sky-600 ring-2 ring-sky-400/60'
                        : 'bg-sky-600 hover:bg-sky-700'
                    }`}
                  >
                    Press PB2 (Latch K2)
                  </button>
                  <button
                    type="button"
                    data-testid="relay-stop-btn"
                    onClick={() => {
                      flashPushbutton('mi_stop');
                      setInterlock((s) => stepMutualInterlock(s, { type: 'PRESS_STOP' }));
                    }}
                    className="col-span-2 min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Stop PB · I0.0 (Break Active Latch)
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <div
                    data-testid="relay-k1-card"
                    className={`p-3 rounded-xl border ${
                      interlock.k1Coil
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">Relay 1 (K1)</p>
                    <p className="text-sm font-mono-num font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {interlock.k1Coil ? 'LATCHED ON' : 'OFF'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      K1-NC: {interlock.k1Coil ? 'OPEN (Locks K2)' : 'CLOSED'}
                    </p>
                  </div>
                  <div
                    data-testid="relay-k2-card"
                    className={`p-3 rounded-xl border ${
                      interlock.k2Coil
                        ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-400 dark:border-sky-700'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">Relay 2 (K2)</p>
                    <p className="text-sm font-mono-num font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {interlock.k2Coil ? 'LATCHED ON' : 'OFF'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      K2-NC: {interlock.k2Coil ? 'OPEN (Locks K1)' : 'CLOSED'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* 6. SEQUENTIAL CASCADE (K1 -> K2 -> K3 · SINGLE STOP 1 + LATCHING)  */}
      {/* ================================================================== */}
      {activePreset === 'sequential_cascade' && (
        <div className="space-y-4">
          <div
            data-testid="cascade-status-banner"
            className={`rounded-xl px-4 py-3 border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
              cascade.lastBlockedStage
                ? 'bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-700 text-red-900 dark:text-red-200'
                : cascade.k3
                ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <span>{cascade.statusMessage}</span>
            <span className="font-mono-num text-[11px]">
              Active: {Number(cascade.k1) + Number(cascade.k2) + Number(cascade.k3)} / 3 Latched
            </span>
          </div>

          <div className="rounded-xl bg-[#0B1324] border border-slate-800 p-4 space-y-3">
            <p className="text-xs font-bold text-white">
              Sequential Cascade IEC Ladder — Single Stop PB per Stage + Mandatory Latching (K1-NO, K2-NO, K3-NO)
            </p>
            <div className="w-full overflow-x-auto">
              <svg
                viewBox="0 0 700 418"
                className="w-full min-w-[560px] h-auto"
                role="img"
                aria-label="Sequential Relay Cascade IEC Ladder with Pushbutton Latching"
              >
                <LiveWire
                  d="M 56 22 L 56 398"
                  flowing={cascade.k1}
                  liveStandby={!cascade.k1}
                  tone="emerald"
                  strokeWidth={3.4}
                />
                <LiveWire
                  d="M 656 22 L 656 398"
                  flowing={cascade.k1}
                  tone="emerald"
                  strokeWidth={3.4}
                />
                <text x="56" y="14" textAnchor="middle" fill="#fbbf24" fontSize="10" fontFamily="monospace" fontWeight="700">
                  L (+24V)
                </text>
                <text x="656" y="14" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace" fontWeight="700">
                  N (0V)
                </text>

                {/* ================= NW1: STAGE 1 (K1) — ONLY 1 STOP PB! ================= */}
                <text x="12" y="68" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                  NW1
                </text>
                <LiveWire d="M 56 64 L 154 64" flowing={cascade.k1} liveStandby={!cascade.k1} tone="emerald" />
                <LadderContact
                  cx={164}
                  cy={64}
                  label="Stop 1"
                  address="I0.0"
                  nc
                  closed={pressedPb !== 'seq_stop1'}
                  flowing={cascade.k1}
                  blocked={pressedPb === 'seq_stop1'}
                  tone="emerald"
                />
                <LiveWire d="M 174 64 L 274 64" flowing={cascade.k1} liveStandby={!cascade.k1} tone="emerald" />
                <LiveWire
                  d="M 274 64 L 350 64"
                  flowing={pressedPb === 'seq_pb1' && cascade.k1}
                  liveStandby={!(pressedPb === 'seq_pb1' && cascade.k1)}
                  tone="emerald"
                />
                <LadderContact
                  cx={360}
                  cy={64}
                  label="PB1 Start"
                  address="I0.1"
                  closed={pressedPb === 'seq_pb1'}
                  flowing={pressedPb === 'seq_pb1' && cascade.k1}
                  tone="emerald"
                />
                <LiveWire d="M 370 64 L 444 64" flowing={pressedPb === 'seq_pb1' && cascade.k1} tone="emerald" />
                {/* Parallel Latch: K1-NO */}
                <LiveWire d="M 274 64 L 274 122 L 350 122" flowing={cascade.k1} liveStandby={!cascade.k1} tone="emerald" />
                <LadderContact
                  cx={360}
                  cy={122}
                  label="K1 Latch"
                  address="K1-NO"
                  closed={cascade.k1}
                  flowing={cascade.k1}
                  tone="emerald"
                  subNote={cascade.k1 ? 'HOLDING' : undefined}
                />
                <LiveWire d="M 370 122 L 444 122 L 444 64" flowing={cascade.k1} tone="emerald" />
                <LiveWire d="M 444 64 L 570 64" flowing={cascade.k1} tone="emerald" />
                <LadderCoil cx={584} cy={64} label="Stage 1" address="K1" active={cascade.k1} tone="emerald" subNote={cascade.k1 ? 'LATCHED' : 'OFF'} />
                <LiveWire d="M 598 64 L 656 64" flowing={cascade.k1} tone="emerald" />

                {/* ================= NW2: STAGE 2 (K2) ================= */}
                <text x="12" y="198" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                  NW2
                </text>
                <LiveWire d="M 56 194 L 118 194" flowing={cascade.k2} liveStandby={!cascade.k2} tone="emerald" />
                <LadderContact
                  cx={128}
                  cy={194}
                  label="K1 Perm"
                  address="K1-NO"
                  closed={cascade.k1}
                  flowing={cascade.k2}
                  blocked={cascade.lastBlockedStage === 'K2'}
                  tone="emerald"
                  subNote={cascade.k1 ? 'OK' : 'OPEN'}
                />
                <LiveWire d="M 138 194 L 210 194" flowing={cascade.k2} liveStandby={cascade.k1 && !cascade.k2} tone="emerald" />
                <LadderContact
                  cx={220}
                  cy={194}
                  label="Stop 2"
                  address="I0.2"
                  nc
                  closed={pressedPb !== 'seq_stop2'}
                  flowing={cascade.k2}
                  blocked={pressedPb === 'seq_stop2'}
                  tone="emerald"
                />
                <LiveWire d="M 230 194 L 274 194" flowing={cascade.k2} liveStandby={cascade.k1 && !cascade.k2} tone="emerald" />
                <LiveWire
                  d="M 274 194 L 350 194"
                  flowing={pressedPb === 'seq_pb2' && cascade.k2}
                  liveStandby={cascade.k1 && !(pressedPb === 'seq_pb2' && cascade.k2)}
                  tone="emerald"
                />
                <LadderContact
                  cx={360}
                  cy={194}
                  label="PB2 Start"
                  address="I0.3"
                  closed={pressedPb === 'seq_pb2'}
                  flowing={pressedPb === 'seq_pb2' && cascade.k2}
                  tone="emerald"
                />
                <LiveWire d="M 370 194 L 444 194" flowing={pressedPb === 'seq_pb2' && cascade.k2} tone="emerald" />
                {/* Parallel Latch: K2-NO */}
                <LiveWire d="M 274 194 L 274 252 L 350 252" flowing={cascade.k2} liveStandby={cascade.k1 && !cascade.k2} tone="emerald" />
                <LadderContact
                  cx={360}
                  cy={252}
                  label="K2 Latch"
                  address="K2-NO"
                  closed={cascade.k2}
                  flowing={cascade.k2}
                  tone="emerald"
                  subNote={cascade.k2 ? 'HOLDING' : undefined}
                />
                <LiveWire d="M 370 252 L 444 252 L 444 194" flowing={cascade.k2} tone="emerald" />
                <LiveWire d="M 444 194 L 570 194" flowing={cascade.k2} tone="emerald" />
                <LadderCoil cx={584} cy={194} label="Stage 2" address="K2" active={cascade.k2} tone="emerald" subNote={cascade.k2 ? 'LATCHED' : 'OFF'} />
                <LiveWire d="M 598 194 L 656 194" flowing={cascade.k2} tone="emerald" />

                {/* ================= NW3: STAGE 3 (K3) ================= */}
                <text x="12" y="328" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                  NW3
                </text>
                <LiveWire d="M 56 324 L 118 324" flowing={cascade.k3} liveStandby={!cascade.k3} tone="emerald" />
                <LadderContact
                  cx={128}
                  cy={324}
                  label="K2 Perm"
                  address="K2-NO"
                  closed={cascade.k2}
                  flowing={cascade.k3}
                  blocked={cascade.lastBlockedStage === 'K3'}
                  tone="emerald"
                  subNote={cascade.k2 ? 'OK' : 'OPEN'}
                />
                <LiveWire d="M 138 324 L 210 324" flowing={cascade.k3} liveStandby={cascade.k2 && !cascade.k3} tone="emerald" />
                <LadderContact
                  cx={220}
                  cy={324}
                  label="Stop 3"
                  address="I0.4"
                  nc
                  closed={pressedPb !== 'seq_stop3'}
                  flowing={cascade.k3}
                  blocked={pressedPb === 'seq_stop3'}
                  tone="emerald"
                />
                <LiveWire d="M 230 324 L 274 324" flowing={cascade.k3} liveStandby={cascade.k2 && !cascade.k3} tone="emerald" />
                <LiveWire
                  d="M 274 324 L 350 324"
                  flowing={pressedPb === 'seq_pb3' && cascade.k3}
                  liveStandby={cascade.k2 && !(pressedPb === 'seq_pb3' && cascade.k3)}
                  tone="emerald"
                />
                <LadderContact
                  cx={360}
                  cy={324}
                  label="PB3 Start"
                  address="I0.5"
                  closed={pressedPb === 'seq_pb3'}
                  flowing={pressedPb === 'seq_pb3' && cascade.k3}
                  tone="emerald"
                />
                <LiveWire d="M 370 324 L 444 324" flowing={pressedPb === 'seq_pb3' && cascade.k3} tone="emerald" />
                {/* Parallel Latch: K3-NO */}
                <LiveWire d="M 274 324 L 274 382 L 350 382" flowing={cascade.k3} liveStandby={cascade.k2 && !cascade.k3} tone="emerald" />
                <LadderContact
                  cx={360}
                  cy={382}
                  label="K3 Latch"
                  address="K3-NO"
                  closed={cascade.k3}
                  flowing={cascade.k3}
                  tone="emerald"
                  subNote={cascade.k3 ? 'HOLDING' : undefined}
                />
                <LiveWire d="M 370 382 L 444 382 L 444 324" flowing={cascade.k3} tone="emerald" />
                <LiveWire d="M 444 324 L 570 324" flowing={cascade.k3} tone="emerald" />
                <LadderCoil cx={584} cy={324} label="Stage 3" address="K3" active={cascade.k3} tone="emerald" subNote={cascade.k3 ? 'LATCHED' : 'OFF'} />
                <LiveWire d="M 598 324 L 656 324" flowing={cascade.k3} tone="emerald" />
              </svg>
            </div>

            <div className="rounded-lg bg-slate-900/90 border border-white/10 px-3 py-2 text-[11px] font-mono-num text-emerald-300">
              {cascadePathTrace}
            </div>
            <FlowLegendStrip />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              {
                key: 'k1',
                tag: 'Stage 1 · K1',
                desc: 'Feed Blower (Master Permissive)',
                active: cascade.k1,
                permissive: 'Ready (Press PB1)',
                start: () => {
                  flashPushbutton('seq_pb1');
                  setCascade((s) => stepSequentialCascade(s, { type: 'START_K1' }));
                },
                stop: () => {
                  flashPushbutton('seq_stop1');
                  setCascade((s) => stepSequentialCascade(s, { type: 'STOP_K1' }));
                },
                stopLabel: 'Stop 1 (Drops All)',
                startTestId: 'cascade-start-k1',
                stopTestId: 'cascade-stop-k1',
              },
              {
                key: 'k2',
                tag: 'Stage 2 · K2',
                desc: 'Main Conveyor (Needs K1-NO)',
                active: cascade.k2,
                permissive: cascade.k1 ? 'K1-NO CLOSED' : 'LOCKED (K1 OFF)',
                start: () => {
                  flashPushbutton('seq_pb2');
                  setCascade((s) => stepSequentialCascade(s, { type: 'START_K2' }));
                },
                stop: () => {
                  flashPushbutton('seq_stop2');
                  setCascade((s) => stepSequentialCascade(s, { type: 'STOP_K2' }));
                },
                stopLabel: 'Stop 2 (Drops K2, K3)',
                startTestId: 'cascade-start-k2',
                stopTestId: 'cascade-stop-k2',
              },
              {
                key: 'k3',
                tag: 'Stage 3 · K3',
                desc: 'Heater / Filler (Needs K2-NO)',
                active: cascade.k3,
                permissive: cascade.k2 ? 'K2-NO CLOSED' : 'LOCKED (K2 OFF)',
                start: () => {
                  flashPushbutton('seq_pb3');
                  setCascade((s) => stepSequentialCascade(s, { type: 'START_K3' }));
                },
                stop: () => {
                  flashPushbutton('seq_stop3');
                  setCascade((s) => stepSequentialCascade(s, { type: 'STOP_K3' }));
                },
                stopLabel: 'Stop 3',
                startTestId: 'cascade-start-k3',
                stopTestId: 'cascade-stop-k3',
              },
            ].map((stage) => (
              <div
                key={stage.key}
                className={`rounded-xl p-4 border space-y-2.5 ${
                  stage.active
                    ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-400 dark:border-emerald-700'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{stage.tag}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{stage.desc}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10.5px] font-mono-num font-bold ${
                      stage.active
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {stage.active ? 'LATCHED' : 'OFF'}
                  </span>
                </div>
                <p className="text-[11px] font-mono-num text-slate-600 dark:text-slate-400">
                  Permissive: {stage.permissive}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid={stage.startTestId}
                    onClick={stage.start}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Start PB
                  </button>
                  <button
                    type="button"
                    data-testid={stage.stopTestId}
                    onClick={stage.stop}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    {stage.stopLabel}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* 7. GRID / GENERATOR ATS INTERLOCK (415V FLOW + LADDER)             */}
      {/* ================================================================== */}
      {activePreset === 'ats_interlock' && (
        <div className="space-y-4">
          <div
            data-testid="ats-status-banner"
            className={`rounded-xl px-4 py-3 border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
              ats.pendingTarget
                ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                : ats.kGridCoil
                ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                : ats.kGenCoil
                ? 'bg-sky-50 dark:bg-sky-950/35 border-sky-300 dark:border-sky-700 text-sky-900 dark:text-sky-200'
                : 'bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-700 text-red-900 dark:text-red-200'
            }`}
          >
            <span>{ats.statusMessage}</span>
            <span className="font-mono-num text-[11px]">
              {ats.pendingTarget
                ? `Dead-time: ${Math.max(0, ats.transferDelaySec - ats.transferTimerSec).toFixed(1)}s`
                : `K_GRID·K_GEN = ${ats.kGridCoil && ats.kGenCoil ? 'FAULT' : '0 (SAFE)'}`}
            </span>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <div className="xl:col-span-7 rounded-xl bg-[#0B1324] border border-slate-800 p-4 space-y-3">
              <p className="text-xs font-bold text-white">
                ATS Live 415V Power Flow &amp; Latched Interlock Diagram
              </p>
              <div className="w-full overflow-x-auto">
                <svg viewBox="0 0 600 264" className="w-full min-w-[480px] h-auto" role="img" aria-label="Grid and Generator ATS Live Flow Diagram">
                  {/* Utility Grid Source */}
                  <rect
                    x="24"
                    y="22"
                    width="156"
                    height="56"
                    rx="10"
                    fill={ats.gridAvailable ? '#064e3b' : '#1e293b'}
                    stroke={ats.gridAvailable ? '#34d399' : '#64748b'}
                    strokeWidth="2"
                  />
                  <text x="102" y="45" textAnchor="middle" fill="#ffffff" fontSize="11" fontFamily="monospace" fontWeight="700">UTILITY GRID (415V)</text>
                  <text x="102" y="62" textAnchor="middle" fill={ats.gridAvailable ? '#6ee7b7' : '#f87171'} fontSize="9.5" fontFamily="monospace">
                    {ats.gridAvailable ? 'HEALTHY 50Hz' : 'POWER FAILED'}
                  </text>

                  {/* Standby Generator Source */}
                  <rect
                    x="420"
                    y="22"
                    width="156"
                    height="56"
                    rx="10"
                    fill={ats.genAvailable ? '#0c4a6e' : '#1e293b'}
                    stroke={ats.genAvailable ? '#38bdf8' : '#64748b'}
                    strokeWidth="2"
                  />
                  <text x="498" y="45" textAnchor="middle" fill="#ffffff" fontSize="11" fontFamily="monospace" fontWeight="700">GENERATOR (415V)</text>
                  <text x="498" y="62" textAnchor="middle" fill={ats.genAvailable ? '#7dd3fc' : '#f87171'} fontSize="9.5" fontFamily="monospace">
                    {ats.genAvailable ? 'READY / RUNNING' : 'OFF / STOPPED'}
                  </text>

                  {/* Source Feeder Wires */}
                  <LiveWire d="M 102 78 L 102 114" flowing={ats.kGridCoil} liveStandby={ats.gridAvailable && !ats.kGridCoil} tone="emerald" strokeWidth={3.4} fast />
                  <LiveWire d="M 498 78 L 498 114" flowing={ats.kGenCoil} liveStandby={ats.genAvailable && !ats.kGenCoil} tone="sky" strokeWidth={3.4} fast />

                  {/* K_GRID Contactor */}
                  <rect
                    x="56"
                    y="114"
                    width="92"
                    height="46"
                    rx="8"
                    fill={ats.kGridCoil ? '#059669' : '#1e293b'}
                    stroke={ats.kGridCoil ? '#a7f3d0' : '#475569'}
                    strokeWidth="2"
                  />
                  <text x="102" y="135" textAnchor="middle" fill="#ffffff" fontSize="11" fontFamily="monospace" fontWeight="800">K_GRID</text>
                  <text x="102" y="150" textAnchor="middle" fill="#e2e8f0" fontSize="9" fontFamily="monospace">
                    {ats.kGridCoil ? 'CLOSED' : 'OPEN'}
                  </text>

                  {/* K_GEN Contactor */}
                  <rect
                    x="452"
                    y="114"
                    width="92"
                    height="46"
                    rx="8"
                    fill={ats.kGenCoil ? '#0284c7' : '#1e293b'}
                    stroke={ats.kGenCoil ? '#bae6fd' : '#475569'}
                    strokeWidth="2"
                  />
                  <text x="498" y="135" textAnchor="middle" fill="#ffffff" fontSize="11" fontFamily="monospace" fontWeight="800">K_GEN</text>
                  <text x="498" y="150" textAnchor="middle" fill="#e2e8f0" fontSize="9" fontFamily="monospace">
                    {ats.kGenCoil ? 'CLOSED' : 'OPEN'}
                  </text>

                  {/* Mechanical + Electrical Interlock Bar */}
                  <line x1="150" y1="137" x2="450" y2="137" stroke="#f59e0b" strokeDasharray="6 5" strokeWidth="2.2" />
                  <rect x="218" y="123" width="164" height="28" rx="6" fill="#0f172a" stroke="#f59e0b" />
                  <text x="300" y="135" textAnchor="middle" fill="#fde68a" fontSize="8.5" fontFamily="monospace" fontWeight="700">MECH + NC INTERLOCK</text>
                  <text x="300" y="146" textAnchor="middle" fill="#fbbf24" fontSize="8" fontFamily="monospace">
                    {ats.pendingTarget
                      ? `WAIT ${Math.max(0, ats.transferDelaySec - ats.transferTimerSec).toFixed(1)}s`
                      : 'K_GRID · K_GEN = 0'}
                  </text>

                  {/* Busbar Feeds */}
                  <LiveWire d="M 102 160 L 102 188 L 300 188 L 300 202" flowing={ats.kGridCoil} tone="emerald" strokeWidth={3.6} fast />
                  <LiveWire d="M 498 160 L 498 188 L 300 188 L 300 202" flowing={ats.kGenCoil} tone="sky" strokeWidth={3.6} fast />

                  {/* Factory Load Bus */}
                  <rect
                    x="184"
                    y="202"
                    width="232"
                    height="46"
                    rx="10"
                    fill={ats.kGridCoil ? '#065f46' : ats.kGenCoil ? '#075985' : '#1e293b'}
                    stroke={ats.kGridCoil ? '#34d399' : ats.kGenCoil ? '#38bdf8' : '#64748b'}
                    strokeWidth="2"
                  />
                  <text x="300" y="222" textAnchor="middle" fill="#ffffff" fontSize="11" fontFamily="monospace" fontWeight="800">FACTORY MAIN LOAD BUS</text>
                  <text x="300" y="238" textAnchor="middle" fill="#fde68a" fontSize="9.5" fontFamily="monospace">
                    {ats.kGridCoil
                      ? 'ENERGIZED BY UTILITY GRID'
                      : ats.kGenCoil
                      ? 'ENERGIZED BY GENERATOR'
                      : 'ISOLATED (0V DEAD BUS)'}
                  </text>
                </svg>
              </div>
              <FlowLegendStrip />
            </div>

            <div className="xl:col-span-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">ATS Control Panel</p>
                <button
                  type="button"
                  onClick={() => setAts((s) => stepAtsInterlock(s, { type: 'RESET' }))}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="ats-mode-auto"
                  onClick={() => setAts((s) => stepAtsInterlock(s, { type: 'SET_AUTO_MODE', auto: true }))}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    ats.autoMode
                      ? 'bg-[#0B1F3A] text-amber-300 border-[#0B1F3A] dark:bg-amber-500 dark:text-slate-950'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Auto Transfer
                </button>
                <button
                  type="button"
                  data-testid="ats-mode-manual"
                  onClick={() => setAts((s) => stepAtsInterlock(s, { type: 'SET_AUTO_MODE', auto: false }))}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    !ats.autoMode
                      ? 'bg-[#0B1F3A] text-amber-300 border-[#0B1F3A] dark:bg-amber-500 dark:text-slate-950'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Manual PB
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="ats-toggle-grid"
                  onClick={() => setAts((s) => stepAtsInterlock(s, { type: 'TOGGLE_GRID_POWER' }))}
                  className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold cursor-pointer border ${
                    ats.gridAvailable
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-red-600 text-white border-red-600'
                  }`}
                >
                  {ats.gridAvailable ? 'Fail Grid Power' : 'Restore Grid Power'}
                </button>
                <button
                  type="button"
                  data-testid="ats-toggle-gen"
                  onClick={() => setAts((s) => stepAtsInterlock(s, { type: 'TOGGLE_GEN_READY' }))}
                  className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold cursor-pointer border ${
                    ats.genAvailable
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-slate-700 text-white border-slate-700'
                  }`}
                >
                  {ats.genAvailable ? 'Stop Generator' : 'Start Generator'}
                </button>
              </div>

              {!ats.autoMode && (
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setAts((s) => stepAtsInterlock(s, { type: 'MANUAL_SELECT', target: 'GRID' }))}
                    className="min-h-[38px] px-2 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                  >
                    PB Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => setAts((s) => stepAtsInterlock(s, { type: 'MANUAL_SELECT', target: 'OFF' }))}
                    className="min-h-[38px] px-2 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    Stop PB
                  </button>
                  <button
                    type="button"
                    onClick={() => setAts((s) => stepAtsInterlock(s, { type: 'MANUAL_SELECT', target: 'GEN' }))}
                    className="min-h-[38px] px-2 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer"
                  >
                    PB Gen
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
