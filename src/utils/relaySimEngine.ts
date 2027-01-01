// Pure Deterministic Relay Control Logic & Simulation Engine
// Covers:
// 1. DOL Starter + Optional Auto-Off TON Timer
// 2. Forward / Reverse Motor Starter (Interlocked + Latch)
// 3. Star–Delta Motor Starter with Live TON Timer & Anti-Short Interlock
// 4. Traffic Light Controller (1-Side Single Road & 2-Side NS/EW Intersection)
// 5. Mutual Relay Interlock (K1 / K2)
// 6. Sequential Relay Cascade (K1 -> K2 -> K3 with Latching)
// 7. Grid / Generator ATS Interlock (Break-Before-Make)
// 8. Automatic Water Tank Pump Control (Low/High Float Switch Latch)

export type RelaySimPresetId =
  | 'dol_starter'
  | 'fwd_rev'
  | 'star_delta'
  | 'traffic_light'
  | 'mutual_interlock'
  | 'sequential_cascade'
  | 'ats_interlock'
  | 'tank_level';

function appendLog(log: string[], entry: string): string[] {
  return [entry, ...log].slice(0, 6);
}

// ============================================================================
// 1. DOL STARTER + OPTIONAL AUTO-OFF TON TIMER
// ============================================================================

export interface DolStarterState {
  km1Coil: boolean;
  olrHealthy: boolean; // NC 95-96: true = normal/closed, false = tripped/open
  timerEnabled: boolean; // Optional auto-stop TON timer
  timerPresetSec: number;
  timerElapsedSec: number;
  timerDone: boolean;
  statusMessage: string;
  eventLog: string[];
}

export type DolStarterAction =
  | { type: 'PRESS_START' }
  | { type: 'PRESS_STOP' }
  | { type: 'TOGGLE_OLR' }
  | { type: 'TOGGLE_TIMER_MODE' }
  | { type: 'SET_TIMER_PRESET'; sec: number }
  | { type: 'TICK'; deltaSec: number }
  | { type: 'RESET' };

export function createInitialDolState(): DolStarterState {
  return {
    km1Coil: false,
    olrHealthy: true,
    timerEnabled: true,
    timerPresetSec: 10,
    timerElapsedSec: 0,
    timerDone: false,
    statusMessage: 'STOPPED — Press Start PB (I0.1) to latch KM1 motor contactor.',
    eventLog: ['DOL Starter ready. Single Stop PB (I0.0) & OLR (95-96) closed.'],
  };
}

export function stepDolStarter(state: DolStarterState, action: DolStarterAction): DolStarterState {
  switch (action.type) {
    case 'RESET':
      return createInitialDolState();
    case 'SET_TIMER_PRESET':
      return {
        ...state,
        timerPresetSec: Math.max(3, Math.min(60, Math.round(action.sec))),
        timerElapsedSec: 0,
        timerDone: false,
      };
    case 'TOGGLE_TIMER_MODE': {
      const nextEnabled = !state.timerEnabled;
      return {
        ...state,
        timerEnabled: nextEnabled,
        timerElapsedSec: 0,
        timerDone: false,
        statusMessage: nextEnabled
          ? `Auto-Off Timer ENABLED (${state.timerPresetSec}s TON T1 active when KM1 runs).`
          : 'Auto-Off Timer DISABLED — Standard continuous DOL latch running.',
        eventLog: appendLog(
          state.eventLog,
          nextEnabled ? `Auto-Off TON T1 enabled (${state.timerPresetSec}s).` : 'Switched to continuous DOL mode.'
        ),
      };
    }
    case 'TOGGLE_OLR': {
      const nextHealthy = !state.olrHealthy;
      if (!nextHealthy) {
        return {
          ...state,
          olrHealthy: false,
          km1Coil: false,
          timerElapsedSec: 0,
          timerDone: false,
          statusMessage: 'OVERLOAD TRIPPED — OLR (95-96) opened; KM1 motor coil dropped immediately.',
          eventLog: appendLog(state.eventLog, 'OLR 95-96 tripped: KM1 de-energized, Fault Lamp H2 ON.'),
        };
      }
      return {
        ...state,
        olrHealthy: true,
        statusMessage: 'OLR Reset (95-96 closed) — Ready to start motor via Start PB (I0.1).',
        eventLog: appendLog(state.eventLog, 'Overload relay reset.'),
      };
    }
    case 'PRESS_STOP':
      return {
        ...state,
        km1Coil: false,
        timerElapsedSec: 0,
        timerDone: false,
        statusMessage: 'STOPPED — Stop PB (I0.0) broke KM1-NO seal-in latch.',
        eventLog: appendLog(state.eventLog, 'Stop PB (I0.0) pressed: KM1 latch broken.'),
      };
    case 'PRESS_START':
      if (!state.olrHealthy) {
        return {
          ...state,
          statusMessage: 'BLOCKED — Reset Overload Relay (OLR 95-96) before starting.',
          eventLog: appendLog(state.eventLog, 'Start blocked: OLR 95-96 contact is OPEN.'),
        };
      }
      return {
        ...state,
        km1Coil: true,
        timerElapsedSec: 0,
        timerDone: false,
        statusMessage: state.timerEnabled
          ? `MOTOR RUNNING (KM1 LATCHED) — TON T1 counting to auto-stop at ${state.timerPresetSec}s.`
          : 'MOTOR RUNNING — KM1 latched ON via parallel KM1-NO holding contact.',
        eventLog: appendLog(state.eventLog, 'Start PB (I0.1) pressed: KM1 energized & latched.'),
      };
    case 'TICK': {
      if (!state.km1Coil || !state.timerEnabled) return state;
      const nextElapsed = Number((state.timerElapsedSec + action.deltaSec).toFixed(2));
      if (nextElapsed >= state.timerPresetSec) {
        return {
          ...state,
          km1Coil: false,
          timerElapsedSec: state.timerPresetSec,
          timerDone: true,
          statusMessage: `AUTO-STOPPED — TON T1 reached ${state.timerPresetSec}s; T1.DN NC opened KM1 latch.`,
          eventLog: appendLog(state.eventLog, `TON T1 done (${state.timerPresetSec}s): KM1 auto-stopped.`),
        };
      }
      return {
        ...state,
        timerElapsedSec: nextElapsed,
      };
    }
  }
}

// ============================================================================
// 2. FORWARD / REVERSE MOTOR STARTER (LATCH + NC INTERLOCK + OPTIONAL DWELL)
// ============================================================================

export interface FwdRevState {
  fwdCoil: boolean;
  revCoil: boolean;
  olrHealthy: boolean;
  stopDelaySec: number; // Optional coast-down / anti-plugging timer before reverse
  cooldownRemainingSec: number;
  lastBlockedDir: 'FWD' | 'REV' | null;
  statusMessage: string;
  eventLog: string[];
}

export type FwdRevAction =
  | { type: 'PRESS_FWD' }
  | { type: 'PRESS_REV' }
  | { type: 'PRESS_STOP' }
  | { type: 'TOGGLE_OLR' }
  | { type: 'SET_COOLDOWN_SEC'; sec: number }
  | { type: 'TICK'; deltaSec: number }
  | { type: 'RESET' };

export function createInitialFwdRevState(): FwdRevState {
  return {
    fwdCoil: false,
    revCoil: false,
    olrHealthy: true,
    stopDelaySec: 2,
    cooldownRemainingSec: 0,
    lastBlockedDir: null,
    statusMessage: 'MOTOR STOPPED — Press PB-FWD (I0.1) or PB-REV (I0.2) to latch direction.',
    eventLog: ['Forward/Reverse starter ready. Single Stop PB (I0.0) & OLR healthy.'],
  };
}

export function stepFwdRev(state: FwdRevState, action: FwdRevAction): FwdRevState {
  switch (action.type) {
    case 'RESET':
      return createInitialFwdRevState();
    case 'SET_COOLDOWN_SEC':
      return {
        ...state,
        stopDelaySec: Math.max(0, Math.min(10, Math.round(action.sec))),
        cooldownRemainingSec: 0,
      };
    case 'TOGGLE_OLR': {
      const nextHealthy = !state.olrHealthy;
      if (!nextHealthy) {
        return {
          ...state,
          olrHealthy: false,
          fwdCoil: false,
          revCoil: false,
          cooldownRemainingSec: 0,
          lastBlockedDir: null,
          statusMessage: 'OVERLOAD TRIPPED — OLR (95-96) opened; both KM_F & KM_R dropped.',
          eventLog: appendLog(state.eventLog, 'OLR 95-96 tripped: motor stopped.'),
        };
      }
      return {
        ...state,
        olrHealthy: true,
        lastBlockedDir: null,
        statusMessage: 'OLR Reset — Ready to start Forward or Reverse.',
        eventLog: appendLog(state.eventLog, 'Overload relay reset.'),
      };
    }
    case 'PRESS_STOP': {
      const wasRunning = state.fwdCoil || state.revCoil;
      const nextCooldown = wasRunning ? state.stopDelaySec : 0;
      return {
        ...state,
        fwdCoil: false,
        revCoil: false,
        cooldownRemainingSec: nextCooldown,
        lastBlockedDir: null,
        statusMessage:
          nextCooldown > 0
            ? `STOPPED — Anti-plugging coast timer (${nextCooldown}s) active before restart.`
            : 'STOPPED — Stop PB (I0.0) broke active direction latch.',
        eventLog: appendLog(state.eventLog, 'Stop PB (I0.0) pressed: motor de-energized.'),
      };
    }
    case 'TICK': {
      if (state.cooldownRemainingSec <= 0) return state;
      const nextRem = Math.max(0, Number((state.cooldownRemainingSec - action.deltaSec).toFixed(2)));
      return {
        ...state,
        cooldownRemainingSec: nextRem,
        statusMessage:
          nextRem === 0
            ? 'COAST TIMER DONE — Motor at standstill; ready to start FWD or REV.'
            : state.statusMessage,
      };
    }
    case 'PRESS_FWD':
      if (!state.olrHealthy) {
        return {
          ...state,
          lastBlockedDir: 'FWD',
          statusMessage: 'BLOCKED — Reset OLR (95-96) before starting Forward.',
        };
      }
      if (state.revCoil) {
        return {
          ...state,
          lastBlockedDir: 'FWD',
          statusMessage: 'INTERLOCK BLOCKED — KM_R is ON so KM_R-NC is OPEN. Press Stop PB first.',
          eventLog: appendLog(state.eventLog, 'PB-FWD blocked by open KM_R-NC interlock.'),
        };
      }
      if (state.cooldownRemainingSec > 0) {
        return {
          ...state,
          lastBlockedDir: 'FWD',
          statusMessage: `WAIT COAST TIMER — ${state.cooldownRemainingSec.toFixed(1)}s left before safe restart.`,
        };
      }
      return {
        ...state,
        fwdCoil: true,
        revCoil: false,
        lastBlockedDir: null,
        statusMessage: 'FORWARD RUNNING (CW) — KM_F latched ON; KM_F-NC locks KM_R OFF.',
        eventLog: appendLog(state.eventLog, 'PB-FWD pressed: KM_F latched, KM_F-NC opened.'),
      };
    case 'PRESS_REV':
      if (!state.olrHealthy) {
        return {
          ...state,
          lastBlockedDir: 'REV',
          statusMessage: 'BLOCKED — Reset OLR (95-96) before starting Reverse.',
        };
      }
      if (state.fwdCoil) {
        return {
          ...state,
          lastBlockedDir: 'REV',
          statusMessage: 'INTERLOCK BLOCKED — KM_F is ON so KM_F-NC is OPEN. Press Stop PB first.',
          eventLog: appendLog(state.eventLog, 'PB-REV blocked by open KM_F-NC interlock.'),
        };
      }
      if (state.cooldownRemainingSec > 0) {
        return {
          ...state,
          lastBlockedDir: 'REV',
          statusMessage: `WAIT COAST TIMER — ${state.cooldownRemainingSec.toFixed(1)}s left before safe restart.`,
        };
      }
      return {
        ...state,
        fwdCoil: false,
        revCoil: true,
        lastBlockedDir: null,
        statusMessage: 'REVERSE RUNNING (CCW) — KM_R latched ON; KM_R-NC locks KM_F OFF.',
        eventLog: appendLog(state.eventLog, 'PB-REV pressed: KM_R latched, KM_R-NC opened.'),
      };
  }
}

// ============================================================================
// 3. STAR-DELTA MOTOR STARTER (LIVE TON TIMER + ANTI-SHORT INTERLOCK)
// ============================================================================

export type StarDeltaPhase = 'STOPPED' | 'STAR_START' | 'TRANSITION_DEAD' | 'DELTA_RUN';

export interface StarDeltaState {
  phase: StarDeltaPhase;
  mainCoil: boolean;
  starCoil: boolean;
  deltaCoil: boolean;
  olrHealthy: boolean;
  timerPresetSec: number;
  timerElapsedSec: number;
  transitionElapsedSec: number;
  timerDone: boolean;
  statusMessage: string;
  eventLog: string[];
}

export type StarDeltaAction =
  | { type: 'PRESS_START' }
  | { type: 'PRESS_STOP' }
  | { type: 'TOGGLE_OLR' }
  | { type: 'SET_TIMER_SEC'; sec: number }
  | { type: 'TICK'; deltaSec: number }
  | { type: 'RESET' };

export function createInitialStarDeltaState(): StarDeltaState {
  return {
    phase: 'STOPPED',
    mainCoil: false,
    starCoil: false,
    deltaCoil: false,
    olrHealthy: true,
    timerPresetSec: 6,
    timerElapsedSec: 0,
    transitionElapsedSec: 0,
    timerDone: false,
    statusMessage: 'STOPPED — Press Start PB (I0.1) to start in STAR (Y) and auto-switch to DELTA (Δ).',
    eventLog: ['Star–Delta starter ready (TON T1 = 6s, KM_STAR · KM_DELTA = 0 safety lock).'],
  };
}

export function stepStarDelta(state: StarDeltaState, action: StarDeltaAction): StarDeltaState {
  switch (action.type) {
    case 'RESET':
      return createInitialStarDeltaState();
    case 'SET_TIMER_SEC':
      return {
        ...state,
        timerPresetSec: Math.max(2, Math.min(15, Math.round(action.sec))),
        timerElapsedSec: 0,
      };
    case 'TOGGLE_OLR': {
      const nextHealthy = !state.olrHealthy;
      if (!nextHealthy) {
        return {
          ...state,
          olrHealthy: false,
          phase: 'STOPPED',
          mainCoil: false,
          starCoil: false,
          deltaCoil: false,
          timerElapsedSec: 0,
          transitionElapsedSec: 0,
          timerDone: false,
          statusMessage: 'OVERLOAD TRIPPED — OLR (95-96) opened; Main, Star & Delta coils dropped.',
          eventLog: appendLog(state.eventLog, 'OLR 95-96 tripped: Star–Delta stopped.'),
        };
      }
      return {
        ...state,
        olrHealthy: true,
        statusMessage: 'OLR Reset — Ready to start Star–Delta sequence.',
        eventLog: appendLog(state.eventLog, 'Overload relay reset.'),
      };
    }
    case 'PRESS_STOP':
      return {
        ...state,
        phase: 'STOPPED',
        mainCoil: false,
        starCoil: false,
        deltaCoil: false,
        timerElapsedSec: 0,
        transitionElapsedSec: 0,
        timerDone: false,
        statusMessage: 'STOPPED — Stop PB (I0.0) broke KM_MAIN latch; all contactors open.',
        eventLog: appendLog(state.eventLog, 'Stop PB (I0.0) pressed: KM_MAIN, KM_STAR, KM_DELTA OFF.'),
      };
    case 'PRESS_START':
      if (!state.olrHealthy) {
        return {
          ...state,
          statusMessage: 'BLOCKED — Reset Overload Relay (OLR 95-96) before starting.',
        };
      }
      if (state.mainCoil) return state;
      return {
        ...state,
        phase: 'STAR_START',
        mainCoil: true,
        starCoil: true,
        deltaCoil: false,
        timerElapsedSec: 0,
        transitionElapsedSec: 0,
        timerDone: false,
        statusMessage: `STAR STARTING (Y · 33% I_start) — KM_MAIN + KM_STAR ON; TON T1 timing (${state.timerPresetSec}s).`,
        eventLog: appendLog(state.eventLog, `Start PB pressed: KM_MAIN latched + KM_STAR ON (TON ${state.timerPresetSec}s).`),
      };
    case 'TICK': {
      if (!state.mainCoil) return state;
      if (state.phase === 'STAR_START') {
        const nextElapsed = Number((state.timerElapsedSec + action.deltaSec).toFixed(2));
        if (nextElapsed >= state.timerPresetSec) {
          // Safe break-before-make dead-time (~0.4s) before Delta closes
          return {
            ...state,
            phase: 'TRANSITION_DEAD',
            mainCoil: true,
            starCoil: false,
            deltaCoil: false,
            timerElapsedSec: state.timerPresetSec,
            transitionElapsedSec: 0,
            timerDone: true,
            statusMessage: 'CHANGEOVER DEAD-TIME — T1.DN opened KM_STAR; waiting arc-clear before KM_DELTA closes.',
            eventLog: appendLog(state.eventLog, 'TON T1 done: KM_STAR opened (break-before-make delay).'),
          };
        }
        return {
          ...state,
          timerElapsedSec: nextElapsed,
        };
      }
      if (state.phase === 'TRANSITION_DEAD') {
        const nextTrans = Number((state.transitionElapsedSec + action.deltaSec).toFixed(2));
        if (nextTrans >= 0.4) {
          return {
            ...state,
            phase: 'DELTA_RUN',
            mainCoil: true,
            starCoil: false,
            deltaCoil: true,
            transitionElapsedSec: 0.4,
            timerDone: true,
            statusMessage: 'DELTA RUNNING (Δ · 100% Torque) — KM_MAIN + KM_DELTA latched; KM_DELTA-NC locks KM_STAR OFF.',
            eventLog: appendLog(state.eventLog, 'Changeover complete: KM_DELTA closed (full voltage run).'),
          };
        }
        return {
          ...state,
          transitionElapsedSec: nextTrans,
        };
      }
      return state;
    }
  }
}

// ============================================================================
// 4. MUTUAL RELAY INTERLOCK (K1 <-> K2 EXCLUSIVE LOCK · SINGLE STOP PB)
// ============================================================================

export type InterlockMode = 'strict_stop_first' | 'direct_swap';

export interface MutualInterlockState {
  mode: InterlockMode;
  k1Coil: boolean;
  k2Coil: boolean;
  lastBlockedTarget: 'K1' | 'K2' | null;
  statusMessage: string;
  eventLog: string[];
}

export type MutualInterlockAction =
  | { type: 'PRESS_PB1' }
  | { type: 'PRESS_PB2' }
  | { type: 'PRESS_STOP' }
  | { type: 'SET_MODE'; mode: InterlockMode }
  | { type: 'RESET' };

export function createInitialMutualInterlockState(
  mode: InterlockMode = 'strict_stop_first'
): MutualInterlockState {
  return {
    mode,
    k1Coil: false,
    k2Coil: false,
    lastBlockedTarget: null,
    statusMessage: 'STANDBY — Press PB1 (Latch K1) or PB2 (Latch K2).',
    eventLog: ['Control rail energized. Single Stop PB (I0.0) closed; K1 & K2 OFF.'],
  };
}

export function stepMutualInterlock(
  state: MutualInterlockState,
  action: MutualInterlockAction
): MutualInterlockState {
  if (action.type === 'RESET') {
    return createInitialMutualInterlockState(state.mode);
  }

  if (action.type === 'SET_MODE') {
    const label =
      action.mode === 'strict_stop_first'
        ? 'Strict Interlock (Stop-First)'
        : 'Direct Swap (Cross-Wired Pushbuttons)';
    return {
      ...state,
      mode: action.mode,
      lastBlockedTarget: null,
      statusMessage: `Switched to ${label}.`,
      eventLog: appendLog(state.eventLog, `Mode changed: ${label}.`),
    };
  }

  if (action.type === 'PRESS_STOP') {
    return {
      ...state,
      k1Coil: false,
      k2Coil: false,
      lastBlockedTarget: null,
      statusMessage: 'STOPPED — Stop PB (I0.0) broke active latch; both K1 & K2 OFF.',
      eventLog: appendLog(state.eventLog, 'Stop PB (I0.0) pressed: K1 & K2 released.'),
    };
  }

  if (action.type === 'PRESS_PB1') {
    if (state.k1Coil) {
      return {
        ...state,
        lastBlockedTarget: null,
        statusMessage: 'K1 is already latched ON — K1-NC holds K2 locked OFF.',
      };
    }
    if (state.k2Coil) {
      if (state.mode === 'strict_stop_first') {
        return {
          ...state,
          k1Coil: false,
          k2Coil: true,
          lastBlockedTarget: 'K1',
          statusMessage:
            'BLOCKED BY INTERLOCK — K2 is ON, so K2-NC is OPEN. Press Stop PB before starting K1.',
          eventLog: appendLog(state.eventLog, 'PB1 pressed while K2 ON -> blocked by K2-NC.'),
        };
      }
      return {
        ...state,
        k1Coil: true,
        k2Coil: false,
        lastBlockedTarget: null,
        statusMessage: 'SWAPPED TO K1 — K2 dropped and K1 latched ON (K1-NC locks K2).',
        eventLog: appendLog(state.eventLog, 'Direct swap via PB1: K2 dropped -> K1 latched.'),
      };
    }

    return {
      ...state,
      k1Coil: true,
      k2Coil: false,
      lastBlockedTarget: null,
      statusMessage: 'K1 LATCHED ON — K1-NO holds coil; K1-NC OPEN locks K2 OFF.',
      eventLog: appendLog(state.eventLog, 'PB1 pressed: K1 latched, K1-NC opened.'),
    };
  }

  // PRESS_PB2
  if (state.k2Coil) {
    return {
      ...state,
      lastBlockedTarget: null,
      statusMessage: 'K2 is already latched ON — K2-NC holds K1 locked OFF.',
    };
  }

  if (state.k1Coil) {
    if (state.mode === 'strict_stop_first') {
      return {
        ...state,
        k1Coil: true,
        k2Coil: false,
        lastBlockedTarget: 'K2',
        statusMessage:
          'BLOCKED BY INTERLOCK — K1 is ON, so K1-NC is OPEN. Press Stop PB before starting K2.',
        eventLog: appendLog(state.eventLog, 'PB2 pressed while K1 ON -> blocked by K1-NC.'),
      };
    }
    return {
      ...state,
      k1Coil: false,
      k2Coil: true,
      lastBlockedTarget: null,
      statusMessage: 'SWAPPED TO K2 — K1 dropped and K2 latched ON (K2-NC locks K1).',
      eventLog: appendLog(state.eventLog, 'Direct swap via PB2: K1 dropped -> K2 latched.'),
    };
  }

  return {
    ...state,
    k1Coil: false,
    k2Coil: true,
    lastBlockedTarget: null,
    statusMessage: 'K2 LATCHED ON — K2-NO holds coil; K2-NC OPEN locks K1 OFF.',
    eventLog: appendLog(state.eventLog, 'PB2 pressed: K2 latched, K2-NC opened.'),
  };
}

// ============================================================================
// 5. TRAFFIC LIGHT CONTROLLER (1-SIDE SINGLE ROAD & 2-SIDE NS/EW ROAD)
// ============================================================================

export type TrafficRoadMode = 'one_side' | 'two_side';

export type TrafficPhaseId =
  | 'NS_GREEN'
  | 'NS_YELLOW'
  | 'ALL_RED_1'
  | 'EW_GREEN'
  | 'EW_YELLOW'
  | 'ALL_RED_2';

export type TrafficRunMode = 'auto' | 'night_flash';

export interface TrafficLightOutputs {
  nsRed: boolean;
  nsYellow: boolean;
  nsGreen: boolean;
  ewRed: boolean;
  ewYellow: boolean;
  ewGreen: boolean;
  activeTimerTag: string;
}

export interface TrafficTimerContacts {
  t1Done: boolean; // NS Green (or 1-Side Green) finished
  t2Done: boolean; // NS Yellow (or 1-Side Yellow) finished
  tc1Done: boolean; // All-Red 1 finished (2-side)
  t3Done: boolean; // EW Green (or 1-Side Red) finished
  t4Done: boolean; // EW Yellow finished (2-side)
}

export interface TrafficLightState {
  roadMode: TrafficRoadMode;
  masterRun: boolean; // M0 Master Run Latch coil (latched by PB_START, dropped by single PB_STOP)
  running: boolean;
  mode: TrafficRunMode;
  phase: TrafficPhaseId;
  elapsedSec: number;
  greenDurationSec: number;
  yellowDurationSec: number;
  redDurationSec: number; // Used in 1-side road mode
  allRedDurationSec: number; // Used in 2-side road mode
  flashOn: boolean;
  outputs: TrafficLightOutputs;
  statusMessage: string;
}

export type TrafficLightAction =
  | { type: 'TICK'; deltaSec: number }
  | { type: 'PB_START' }
  | { type: 'PB_STOP' }
  | { type: 'TOGGLE_RUN' }
  | { type: 'STEP_PHASE' }
  | { type: 'SET_ROAD_MODE'; roadMode: TrafficRoadMode }
  | { type: 'SET_MODE'; mode: TrafficRunMode }
  | { type: 'SET_TIMERS'; greenSec?: number; yellowSec?: number; redSec?: number }
  | { type: 'RESET' };

const ONE_SIDE_PHASE_ORDER: TrafficPhaseId[] = ['NS_GREEN', 'NS_YELLOW', 'ALL_RED_1'];

const TWO_SIDE_PHASE_ORDER: TrafficPhaseId[] = [
  'NS_GREEN',
  'NS_YELLOW',
  'ALL_RED_1',
  'EW_GREEN',
  'EW_YELLOW',
  'ALL_RED_2',
];

export function deriveTrafficTimerContacts(
  phase: TrafficPhaseId,
  masterRun: boolean
): TrafficTimerContacts {
  if (!masterRun) {
    return { t1Done: false, t2Done: false, tc1Done: false, t3Done: false, t4Done: false };
  }
  switch (phase) {
    case 'NS_GREEN':
      return { t1Done: false, t2Done: false, tc1Done: false, t3Done: false, t4Done: false };
    case 'NS_YELLOW':
      return { t1Done: true, t2Done: false, tc1Done: false, t3Done: false, t4Done: false };
    case 'ALL_RED_1':
      return { t1Done: true, t2Done: true, tc1Done: false, t3Done: false, t4Done: false };
    case 'EW_GREEN':
      return { t1Done: true, t2Done: true, tc1Done: true, t3Done: false, t4Done: false };
    case 'EW_YELLOW':
      return { t1Done: true, t2Done: true, tc1Done: true, t3Done: true, t4Done: false };
    case 'ALL_RED_2':
      return { t1Done: true, t2Done: true, tc1Done: true, t3Done: true, t4Done: true };
  }
}

export function getTrafficPhaseDuration(
  phase: TrafficPhaseId,
  greenSec: number,
  yellowSec: number,
  allRedSec: number,
  roadMode: TrafficRoadMode = 'two_side',
  redSec = 5
): number {
  if (roadMode === 'one_side') {
    if (phase === 'NS_GREEN') return greenSec;
    if (phase === 'NS_YELLOW') return yellowSec;
    return redSec;
  }
  switch (phase) {
    case 'NS_GREEN':
    case 'EW_GREEN':
      return greenSec;
    case 'NS_YELLOW':
    case 'EW_YELLOW':
      return yellowSec;
    case 'ALL_RED_1':
    case 'ALL_RED_2':
      return allRedSec;
  }
}

export function deriveTrafficOutputs(
  mode: TrafficRunMode,
  phase: TrafficPhaseId,
  flashOn: boolean,
  masterRun = true,
  roadMode: TrafficRoadMode = 'two_side'
): TrafficLightOutputs {
  if (!masterRun) {
    return {
      nsRed: false,
      nsYellow: false,
      nsGreen: false,
      ewRed: false,
      ewYellow: false,
      ewGreen: false,
      activeTimerTag: 'STOPPED (M0 OFF)',
    };
  }

  if (mode === 'night_flash') {
    return {
      nsRed: false,
      nsYellow: flashOn,
      nsGreen: false,
      ewRed: false,
      ewYellow: roadMode === 'two_side' ? flashOn : false,
      ewGreen: false,
      activeTimerTag: 'KT_FLASH',
    };
  }

  if (roadMode === 'one_side') {
    if (phase === 'NS_GREEN') {
      return {
        nsRed: false,
        nsYellow: false,
        nsGreen: true,
        ewRed: false,
        ewYellow: false,
        ewGreen: false,
        activeTimerTag: 'T1 (Green)',
      };
    }
    if (phase === 'NS_YELLOW') {
      return {
        nsRed: false,
        nsYellow: true,
        nsGreen: false,
        ewRed: false,
        ewYellow: false,
        ewGreen: false,
        activeTimerTag: 'T2 (Yellow)',
      };
    }
    return {
      nsRed: true,
      nsYellow: false,
      nsGreen: false,
      ewRed: false,
      ewYellow: false,
      ewGreen: false,
      activeTimerTag: 'T3 (Red)',
    };
  }

  switch (phase) {
    case 'NS_GREEN':
      return {
        nsRed: false,
        nsYellow: false,
        nsGreen: true,
        ewRed: true,
        ewYellow: false,
        ewGreen: false,
        activeTimerTag: 'T1 (NS Green)',
      };
    case 'NS_YELLOW':
      return {
        nsRed: false,
        nsYellow: true,
        nsGreen: false,
        ewRed: true,
        ewYellow: false,
        ewGreen: false,
        activeTimerTag: 'T2 (NS Yellow)',
      };
    case 'ALL_RED_1':
      return {
        nsRed: true,
        nsYellow: false,
        nsGreen: false,
        ewRed: true,
        ewYellow: false,
        ewGreen: false,
        activeTimerTag: 'TC1 (All Red)',
      };
    case 'EW_GREEN':
      return {
        nsRed: true,
        nsYellow: false,
        nsGreen: false,
        ewRed: false,
        ewYellow: false,
        ewGreen: true,
        activeTimerTag: 'T3 (EW Green)',
      };
    case 'EW_YELLOW':
      return {
        nsRed: true,
        nsYellow: false,
        nsGreen: false,
        ewRed: false,
        ewYellow: true,
        ewGreen: false,
        activeTimerTag: 'T4 (EW Yellow)',
      };
    case 'ALL_RED_2':
      return {
        nsRed: true,
        nsYellow: false,
        nsGreen: false,
        ewRed: true,
        ewYellow: false,
        ewGreen: false,
        activeTimerTag: 'TC2 (All Red)',
      };
  }
}

function getTrafficStatusMessage(
  mode: TrafficRunMode,
  phase: TrafficPhaseId,
  running: boolean,
  masterRun: boolean,
  roadMode: TrafficRoadMode
): string {
  if (!masterRun) {
    return 'STOPPED (M0 UNLATCHED) — Press Start PB (I0.1) to latch M0 and run traffic cycle.';
  }
  if (mode === 'night_flash') {
    return 'NIGHT CAUTION MODE — Flasher relay KT_FLASH pulsing Amber lamps.';
  }
  const runPrefix = running ? 'M0 LATCHED · AUTO RUNNING' : 'M0 LATCHED · PAUSED';
  if (roadMode === 'one_side') {
    if (phase === 'NS_GREEN') return `${runPrefix} (1-Side Road) — GREEN (K3) ON via T1.DN NC.`;
    if (phase === 'NS_YELLOW') return `${runPrefix} (1-Side Road) — YELLOW (K2) ON via T1.DN NO + T2.DN NC.`;
    return `${runPrefix} (1-Side Road) — RED (K1) ON via T2.DN NO + T3.DN NC.`;
  }
  switch (phase) {
    case 'NS_GREEN':
      return `${runPrefix} (2-Side Road) — Road A (NS) GREEN · Road B (EW) RED (K3-NC locks K6 OFF).`;
    case 'NS_YELLOW':
      return `${runPrefix} (2-Side Road) — Road A (NS) AMBER · Road B (EW) RED.`;
    case 'ALL_RED_1':
      return `${runPrefix} (2-Side Road) — ALL-RED clearance before Road B (EW) release.`;
    case 'EW_GREEN':
      return `${runPrefix} (2-Side Road) — Road B (EW) GREEN · Road A (NS) RED (K6-NC locks K3 OFF).`;
    case 'EW_YELLOW':
      return `${runPrefix} (2-Side Road) — Road B (EW) AMBER · Road A (NS) RED.`;
    case 'ALL_RED_2':
      return `${runPrefix} (2-Side Road) — ALL-RED clearance before Road A (NS) release.`;
  }
}

export function createInitialTrafficLightState(
  roadMode: TrafficRoadMode = 'two_side'
): TrafficLightState {
  const mode: TrafficRunMode = 'auto';
  const phase: TrafficPhaseId = 'NS_GREEN';
  return {
    roadMode,
    masterRun: true,
    running: true,
    mode,
    phase,
    elapsedSec: 0,
    greenDurationSec: 6,
    yellowDurationSec: 2,
    redDurationSec: 5,
    allRedDurationSec: 1,
    flashOn: true,
    outputs: deriveTrafficOutputs(mode, phase, true, true, roadMode),
    statusMessage: getTrafficStatusMessage(mode, phase, true, true, roadMode),
  };
}

export function stepTrafficLight(
  state: TrafficLightState,
  action: TrafficLightAction
): TrafficLightState {
  if (action.type === 'RESET') {
    return createInitialTrafficLightState(state.roadMode);
  }

  if (action.type === 'SET_ROAD_MODE') {
    return createInitialTrafficLightState(action.roadMode);
  }

  if (action.type === 'PB_START') {
    const nextPhase: TrafficPhaseId = state.masterRun ? state.phase : 'NS_GREEN';
    const outputs = deriveTrafficOutputs(state.mode, nextPhase, true, true, state.roadMode);
    return {
      ...state,
      masterRun: true,
      running: true,
      phase: nextPhase,
      elapsedSec: state.masterRun ? state.elapsedSec : 0,
      outputs,
      statusMessage: getTrafficStatusMessage(state.mode, nextPhase, true, true, state.roadMode),
    };
  }

  if (action.type === 'PB_STOP') {
    const outputs = deriveTrafficOutputs('auto', 'NS_GREEN', false, false, state.roadMode);
    return {
      ...state,
      masterRun: false,
      running: false,
      mode: 'auto',
      phase: 'NS_GREEN',
      elapsedSec: 0,
      outputs,
      statusMessage: getTrafficStatusMessage('auto', 'NS_GREEN', false, false, state.roadMode),
    };
  }

  if (action.type === 'SET_TIMERS') {
    const greenDurationSec =
      action.greenSec !== undefined
        ? Math.max(3, Math.min(15, Math.round(action.greenSec)))
        : state.greenDurationSec;
    const yellowDurationSec =
      action.yellowSec !== undefined
        ? Math.max(1, Math.min(5, Math.round(action.yellowSec)))
        : state.yellowDurationSec;
    const redDurationSec =
      action.redSec !== undefined
        ? Math.max(3, Math.min(15, Math.round(action.redSec)))
        : state.redDurationSec;
    return {
      ...state,
      greenDurationSec,
      yellowDurationSec,
      redDurationSec,
      elapsedSec: 0,
    };
  }

  if (action.type === 'SET_MODE') {
    const nextFlash = action.mode === 'night_flash' ? true : state.flashOn;
    const outputs = deriveTrafficOutputs(action.mode, state.phase, nextFlash, true, state.roadMode);
    return {
      ...state,
      masterRun: true,
      mode: action.mode,
      running: true,
      elapsedSec: 0,
      flashOn: nextFlash,
      outputs,
      statusMessage: getTrafficStatusMessage(action.mode, state.phase, true, true, state.roadMode),
    };
  }

  if (action.type === 'TOGGLE_RUN') {
    if (!state.masterRun) {
      const outputs = deriveTrafficOutputs('auto', 'NS_GREEN', true, true, state.roadMode);
      return {
        ...state,
        masterRun: true,
        mode: 'auto',
        phase: 'NS_GREEN',
        running: true,
        elapsedSec: 0,
        outputs,
        statusMessage: getTrafficStatusMessage('auto', 'NS_GREEN', true, true, state.roadMode),
      };
    }
    const nextRunning = !state.running;
    return {
      ...state,
      running: nextRunning,
      statusMessage: getTrafficStatusMessage(
        state.mode,
        state.phase,
        nextRunning,
        state.masterRun,
        state.roadMode
      ),
    };
  }

  const phaseOrder = state.roadMode === 'one_side' ? ONE_SIDE_PHASE_ORDER : TWO_SIDE_PHASE_ORDER;

  if (action.type === 'STEP_PHASE') {
    const idx = Math.max(0, phaseOrder.indexOf(state.phase));
    const nextPhase = phaseOrder[(idx + 1) % phaseOrder.length];
    const outputs = deriveTrafficOutputs('auto', nextPhase, state.flashOn, true, state.roadMode);
    return {
      ...state,
      masterRun: true,
      mode: 'auto',
      phase: nextPhase,
      elapsedSec: 0,
      outputs,
      statusMessage: getTrafficStatusMessage('auto', nextPhase, state.running, true, state.roadMode),
    };
  }

  // TICK
  if (!state.masterRun) return state;
  if (!state.running && state.mode !== 'night_flash') return state;

  if (state.mode === 'night_flash') {
    const nextElapsed = state.elapsedSec + action.deltaSec;
    if (nextElapsed >= 0.6) {
      const nextFlash = !state.flashOn;
      return {
        ...state,
        elapsedSec: 0,
        flashOn: nextFlash,
        outputs: deriveTrafficOutputs('night_flash', state.phase, nextFlash, true, state.roadMode),
      };
    }
    return { ...state, elapsedSec: Number(nextElapsed.toFixed(2)) };
  }

  const phaseLimit = getTrafficPhaseDuration(
    state.phase,
    state.greenDurationSec,
    state.yellowDurationSec,
    state.allRedDurationSec,
    state.roadMode,
    state.redDurationSec
  );
  const nextElapsed = Number((state.elapsedSec + action.deltaSec).toFixed(2));
  if (nextElapsed >= phaseLimit) {
    const idx = Math.max(0, phaseOrder.indexOf(state.phase));
    const nextPhase = phaseOrder[(idx + 1) % phaseOrder.length];
    return {
      ...state,
      phase: nextPhase,
      elapsedSec: 0,
      outputs: deriveTrafficOutputs('auto', nextPhase, state.flashOn, true, state.roadMode),
      statusMessage: getTrafficStatusMessage('auto', nextPhase, state.running, true, state.roadMode),
    };
  }

  return {
    ...state,
    elapsedSec: nextElapsed,
  };
}

// ============================================================================
// 6. SEQUENTIAL RELAY CASCADE (K1 -> K2 -> K3 WITH MANDATORY LATCHING)
// ============================================================================

export interface SequentialCascadeState {
  k1: boolean;
  k2: boolean;
  k3: boolean;
  lastBlockedStage: 'K2' | 'K3' | null;
  statusMessage: string;
  eventLog: string[];
}

export type SequentialCascadeAction =
  | { type: 'START_K1' }
  | { type: 'START_K2' }
  | { type: 'START_K3' }
  | { type: 'STOP_K1' }
  | { type: 'STOP_K2' }
  | { type: 'STOP_K3' }
  | { type: 'STOP_ALL' };

export function createInitialSequentialState(): SequentialCascadeState {
  return {
    k1: false,
    k2: false,
    k3: false,
    lastBlockedStage: null,
    statusMessage: 'STANDBY — Press PB1 (Start K1) to latch Stage 1 and close K1-NO permissive.',
    eventLog: ['Sequential cascade ready: K1 -> K2 -> K3 (each stage latched).'],
  };
}

export function stepSequentialCascade(
  state: SequentialCascadeState,
  action: SequentialCascadeAction
): SequentialCascadeState {
  switch (action.type) {
    case 'STOP_ALL':
    case 'STOP_K1':
      return {
        k1: false,
        k2: false,
        k3: false,
        lastBlockedStage: null,
        statusMessage: 'CASCADE STOP — Stop 1 PB opened K1 latch & K1-NO permissive, dropping K1, K2, and K3.',
        eventLog: appendLog(state.eventLog, 'Stop 1 pressed: K1 dropped -> K2 & K3 cascaded OFF.'),
      };
    case 'START_K1':
      return {
        ...state,
        k1: true,
        lastBlockedStage: null,
        statusMessage: 'K1 LATCHED ON — K1-NO permissive CLOSED; Stage 2 (PB2) ready.',
        eventLog: appendLog(state.eventLog, 'PB1 pressed: K1 latched via K1-NO.'),
      };
    case 'START_K2':
      if (!state.k1) {
        return {
          ...state,
          lastBlockedStage: 'K2',
          statusMessage: 'BLOCKED — K1 must be latched ON first (K1-NO permissive is OPEN).',
          eventLog: appendLog(state.eventLog, 'PB2 blocked: K1-NO permissive OPEN.'),
        };
      }
      return {
        ...state,
        k2: true,
        lastBlockedStage: null,
        statusMessage: 'K1 + K2 LATCHED ON — K2-NO permissive CLOSED; Stage 3 (PB3) ready.',
        eventLog: appendLog(state.eventLog, 'PB2 pressed: K2 latched via K2-NO.'),
      };
    case 'START_K3':
      if (!state.k2) {
        return {
          ...state,
          lastBlockedStage: 'K3',
          statusMessage: 'BLOCKED — K2 must be latched ON first (K2-NO permissive is OPEN).',
          eventLog: appendLog(state.eventLog, 'PB3 blocked: K2-NO permissive OPEN.'),
        };
      }
      return {
        ...state,
        k3: true,
        lastBlockedStage: null,
        statusMessage: 'FULL SEQUENCE RUNNING — K1, K2, and K3 all latched ON.',
        eventLog: appendLog(state.eventLog, 'PB3 pressed: K3 latched via K3-NO.'),
      };
    case 'STOP_K2':
      return {
        ...state,
        k2: false,
        k3: false,
        lastBlockedStage: null,
        statusMessage: 'K2 STOPPED — K2-NO opened, automatically dropping Stage 3 (K3); K1 stays latched.',
        eventLog: appendLog(state.eventLog, 'Stop 2 pressed: K2 & K3 dropped; K1 remains ON.'),
      };
    case 'STOP_K3':
      return {
        ...state,
        k3: false,
        lastBlockedStage: null,
        statusMessage: 'K3 STOPPED — Upstream K1 & K2 remain latched ON.',
        eventLog: appendLog(state.eventLog, 'Stop 3 pressed: K3 stopped independently.'),
      };
  }
}

// ============================================================================
// 7. GRID / GENERATOR ATS INTERLOCK (BREAK-BEFORE-MAKE DEAD TIME)
// ============================================================================

export interface AtsInterlockState {
  autoMode: boolean;
  gridAvailable: boolean;
  genAvailable: boolean;
  kGridCoil: boolean;
  kGenCoil: boolean;
  transferDelaySec: number;
  transferTimerSec: number;
  pendingTarget: 'GRID' | 'GEN' | null;
  statusMessage: string;
  eventLog: string[];
}

export type AtsInterlockAction =
  | { type: 'TOGGLE_GRID_POWER' }
  | { type: 'TOGGLE_GEN_READY' }
  | { type: 'SET_AUTO_MODE'; auto: boolean }
  | { type: 'MANUAL_SELECT'; target: 'GRID' | 'GEN' | 'OFF' }
  | { type: 'TICK'; deltaSec: number }
  | { type: 'RESET' };

export function createInitialAtsState(): AtsInterlockState {
  return {
    autoMode: true,
    gridAvailable: true,
    genAvailable: true,
    kGridCoil: true,
    kGenCoil: false,
    transferDelaySec: 2,
    transferTimerSec: 0,
    pendingTarget: null,
    statusMessage: 'LOAD ON GRID — K_GRID latched closed; K_GRID-NC locks K_GEN OFF.',
    eventLog: ['ATS Auto Mode active: Load supplied by Utility Grid.'],
  };
}

export function stepAtsInterlock(
  state: AtsInterlockState,
  action: AtsInterlockAction
): AtsInterlockState {
  if (action.type === 'RESET') {
    return createInitialAtsState();
  }

  if (action.type === 'SET_AUTO_MODE') {
    return {
      ...state,
      autoMode: action.auto,
      pendingTarget: null,
      transferTimerSec: 0,
      statusMessage: action.auto
        ? 'ATS switched to AUTO — Automatic Grid-priority transfer enabled.'
        : 'ATS switched to MANUAL — Operate PB Grid / PB Gen manually (interlock active).',
      eventLog: appendLog(state.eventLog, `ATS Mode set to ${action.auto ? 'AUTO' : 'MANUAL'}.`),
    };
  }

  if (action.type === 'TOGGLE_GRID_POWER') {
    const nextGrid = !state.gridAvailable;
    if (!nextGrid) {
      if (state.autoMode && state.genAvailable) {
        return {
          ...state,
          gridAvailable: false,
          kGridCoil: false,
          kGenCoil: false,
          transferTimerSec: 0,
          pendingTarget: 'GEN',
          statusMessage: `GRID FAILED — K_GRID opened. Waiting ${state.transferDelaySec}s dead-time before K_GEN closes.`,
          eventLog: appendLog(state.eventLog, `Grid failed: starting ${state.transferDelaySec}s ATS transfer timer.`),
        };
      }
      return {
        ...state,
        gridAvailable: false,
        kGridCoil: false,
        pendingTarget: null,
        transferTimerSec: 0,
        statusMessage: 'GRID FAILED — K_GRID opened.',
        eventLog: appendLog(state.eventLog, 'Grid failed: K_GRID opened.'),
      };
    }

    if (state.autoMode && !state.kGridCoil) {
      return {
        ...state,
        gridAvailable: true,
        kGridCoil: false,
        kGenCoil: false,
        transferTimerSec: 0,
        pendingTarget: 'GRID',
        statusMessage: `GRID RESTORED — K_GEN opened first. Waiting ${state.transferDelaySec}s before K_GRID re-closes.`,
        eventLog: appendLog(state.eventLog, `Grid restored: starting ${state.transferDelaySec}s return delay.`),
      };
    }

    return {
      ...state,
      gridAvailable: true,
      statusMessage: 'Utility Grid supply healthy.',
      eventLog: appendLog(state.eventLog, 'Utility Grid restored.'),
    };
  }

  if (action.type === 'TOGGLE_GEN_READY') {
    const nextGen = !state.genAvailable;
    if (!nextGen) {
      return {
        ...state,
        genAvailable: false,
        kGenCoil: false,
        pendingTarget: state.pendingTarget === 'GEN' ? null : state.pendingTarget,
        transferTimerSec: 0,
        statusMessage: state.kGridCoil
          ? 'Generator standby OFF — Load remains safely on Grid.'
          : 'Generator OFF — K_GEN opened; Load bus dead.',
        eventLog: appendLog(state.eventLog, 'Generator set to OFF.'),
      };
    }

    if (state.autoMode && !state.gridAvailable && !state.kGenCoil) {
      return {
        ...state,
        genAvailable: true,
        kGridCoil: false,
        kGenCoil: false,
        pendingTarget: 'GEN',
        transferTimerSec: 0,
        statusMessage: `GENERATOR READY — Starting ${state.transferDelaySec}s ATS transfer delay.`,
        eventLog: appendLog(state.eventLog, 'Generator ready while Grid failed -> starting ATS timer.'),
      };
    }

    return {
      ...state,
      genAvailable: true,
      statusMessage: 'Generator Ready (415V 50Hz standby healthy).',
      eventLog: appendLog(state.eventLog, 'Generator marked READY.'),
    };
  }

  if (action.type === 'MANUAL_SELECT') {
    if (action.target === 'OFF') {
      return {
        ...state,
        kGridCoil: false,
        kGenCoil: false,
        pendingTarget: null,
        transferTimerSec: 0,
        statusMessage: 'LOAD ISOLATED — Both K_GRID and K_GEN open.',
        eventLog: appendLog(state.eventLog, 'Stop PB pressed: both ATS contactors opened.'),
      };
    }
    if (action.target === 'GRID') {
      if (!state.gridAvailable) {
        return {
          ...state,
          statusMessage: 'BLOCKED — Utility Grid is unavailable.',
          eventLog: appendLog(state.eventLog, 'PB Grid blocked: Grid unavailable.'),
        };
      }
      if (state.kGenCoil) {
        return {
          ...state,
          statusMessage: 'INTERLOCK BLOCKED — K_GEN-NC is OPEN. Press Stop first.',
          eventLog: appendLog(state.eventLog, 'PB Grid blocked by K_GEN-NC interlock.'),
        };
      }
      return {
        ...state,
        kGridCoil: true,
        kGenCoil: false,
        pendingTarget: null,
        transferTimerSec: 0,
        statusMessage: 'LOAD ON GRID — K_GRID latched ON (K_GRID-NC locks K_GEN OFF).',
        eventLog: appendLog(state.eventLog, 'PB Grid pressed: K_GRID latched.'),
      };
    }

    if (!state.genAvailable) {
      return {
        ...state,
        statusMessage: 'BLOCKED — Generator is OFF / not ready.',
        eventLog: appendLog(state.eventLog, 'PB Gen blocked: Generator unavailable.'),
      };
    }
    if (state.kGridCoil) {
      return {
        ...state,
        statusMessage: 'INTERLOCK BLOCKED — K_GRID-NC is OPEN. Press Stop first.',
        eventLog: appendLog(state.eventLog, 'PB Gen blocked by K_GRID-NC interlock.'),
      };
    }
    return {
      ...state,
      kGridCoil: false,
      kGenCoil: true,
      pendingTarget: null,
      transferTimerSec: 0,
      statusMessage: 'LOAD ON GENERATOR — K_GEN latched ON (K_GEN-NC locks K_GRID OFF).',
      eventLog: appendLog(state.eventLog, 'PB Gen pressed: K_GEN latched.'),
    };
  }

  if (!state.pendingTarget) return state;

  const nextTimer = Number((state.transferTimerSec + action.deltaSec).toFixed(2));
  if (nextTimer < state.transferDelaySec) {
    return { ...state, transferTimerSec: nextTimer };
  }

  if (state.pendingTarget === 'GEN' && state.genAvailable && !state.kGridCoil) {
    return {
      ...state,
      kGridCoil: false,
      kGenCoil: true,
      pendingTarget: null,
      transferTimerSec: 0,
      statusMessage: 'LOAD ON GENERATOR — Break-before-make complete; K_GEN closed.',
      eventLog: appendLog(state.eventLog, 'ATS timer done: K_GEN latched ON.'),
    };
  }

  if (state.pendingTarget === 'GRID' && state.gridAvailable && !state.kGenCoil) {
    return {
      ...state,
      kGridCoil: true,
      kGenCoil: false,
      pendingTarget: null,
      transferTimerSec: 0,
      statusMessage: 'LOAD BACK ON GRID — Break-before-make complete; K_GRID closed.',
      eventLog: appendLog(state.eventLog, 'ATS timer done: K_GRID latched ON.'),
    };
  }

  return { ...state, pendingTarget: null, transferTimerSec: 0 };
}

// ============================================================================
// 8. AUTO WATER TANK PUMP CONTROLLER (FLOAT SWITCH LATCH + DRY-RUN GUARD)
// ============================================================================

export interface TankPumpState {
  waterLevelPct: number; // 0 - 100%
  pumpCoil: boolean;
  sumpWaterOk: boolean; // Dry-run protection float in underground tank
  autoFill: boolean;
  draining: boolean;
  statusMessage: string;
}

export type TankPumpAction =
  | { type: 'PRESS_START' }
  | { type: 'PRESS_STOP' }
  | { type: 'TOGGLE_SUMP_OK' }
  | { type: 'TOGGLE_DRAIN' }
  | { type: 'SET_LEVEL'; pct: number }
  | { type: 'TICK'; deltaSec: number }
  | { type: 'RESET' };

export function createInitialTankPumpState(): TankPumpState {
  return {
    waterLevelPct: 35,
    pumpCoil: false,
    sumpWaterOk: true,
    autoFill: true,
    draining: false,
    statusMessage: 'STANDBY (35%) — Press Start PB or let level drop ≤20% (Low Float) to latch pump.',
  };
}

export function stepTankPump(state: TankPumpState, action: TankPumpAction): TankPumpState {
  switch (action.type) {
    case 'RESET':
      return createInitialTankPumpState();
    case 'TOGGLE_DRAIN':
      return {
        ...state,
        draining: !state.draining,
      };
    case 'TOGGLE_SUMP_OK': {
      const nextOk = !state.sumpWaterOk;
      if (!nextOk) {
        return {
          ...state,
          sumpWaterOk: false,
          pumpCoil: false,
          statusMessage: 'DRY-RUN PROTECTION — Underground sump empty (FS_DRY open); Pump K_PUMP dropped.',
        };
      }
      return {
        ...state,
        sumpWaterOk: true,
        statusMessage: 'Sump water healthy (FS_DRY closed) — Pump ready.',
      };
    }
    case 'PRESS_STOP':
      return {
        ...state,
        pumpCoil: false,
        statusMessage: 'STOPPED — Stop PB (I0.0) broke K_PUMP latch.',
      };
    case 'PRESS_START':
      if (!state.sumpWaterOk) {
        return {
          ...state,
          statusMessage: 'BLOCKED — Sump tank empty (FS_DRY open).',
        };
      }
      if (state.waterLevelPct >= 95) {
        return {
          ...state,
          pumpCoil: false,
          statusMessage: 'TANK FULL — High Float (FS_HIGH NC) is OPEN; pump blocked from overfilling.',
        };
      }
      return {
        ...state,
        pumpCoil: true,
        statusMessage: 'PUMP RUNNING — K_PUMP latched ON; filling overhead tank to 95%.',
      };
    case 'SET_LEVEL': {
      const pct = Math.max(0, Math.min(100, Math.round(action.pct)));
      let pumpCoil = state.pumpCoil;
      let msg = state.statusMessage;
      if (!state.sumpWaterOk || pct >= 95) {
        pumpCoil = false;
        msg = pct >= 95 ? 'TANK FULL (95%) — High Float (FS_HIGH NC) opened and stopped pump.' : msg;
      } else if (pct <= 20) {
        pumpCoil = true;
        msg = 'LOW LEVEL (≤20%) — Low Float (FS_LOW NO) closed and latched K_PUMP ON.';
      }
      return { ...state, waterLevelPct: pct, pumpCoil, statusMessage: msg };
    }
    case 'TICK': {
      let nextLevel = state.waterLevelPct;
      if (state.pumpCoil && state.sumpWaterOk) {
        nextLevel += action.deltaSec * 12;
      }
      if (state.draining) {
        nextLevel -= action.deltaSec * 8;
      }
      nextLevel = Math.max(0, Math.min(100, Number(nextLevel.toFixed(1))));
      if (nextLevel >= 95 && state.pumpCoil) {
        return {
          ...state,
          waterLevelPct: 95,
          pumpCoil: false,
          statusMessage: 'TANK FULL (95%) — High Float (FS_HIGH NC) opened and broke K_PUMP latch.',
        };
      }
      if (nextLevel <= 20 && !state.pumpCoil && state.sumpWaterOk) {
        return {
          ...state,
          waterLevelPct: nextLevel,
          pumpCoil: true,
          statusMessage: 'AUTO START (≤20%) — Low Float (FS_LOW NO) closed and latched K_PUMP ON.',
        };
      }
      return { ...state, waterLevelPct: nextLevel };
    }
  }
}
