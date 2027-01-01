import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialAtsState,
  createInitialDolState,
  createInitialFwdRevState,
  createInitialMutualInterlockState,
  createInitialSequentialState,
  createInitialStarDeltaState,
  createInitialTankPumpState,
  createInitialTrafficLightState,
  deriveTrafficTimerContacts,
  stepAtsInterlock,
  stepDolStarter,
  stepFwdRev,
  stepMutualInterlock,
  stepSequentialCascade,
  stepStarDelta,
  stepTankPump,
  stepTrafficLight,
} from './relaySimEngine';

test('DOL starter + TON auto-off timer: latches on Start, auto-stops at preset, drops on Stop & OLR', () => {
  let state = createInitialDolState();
  assert.equal(state.km1Coil, false);
  assert.equal(state.olrHealthy, true);
  assert.equal(state.timerEnabled, true);

  state = stepDolStarter(state, { type: 'SET_TIMER_PRESET', sec: 5 });
  state = stepDolStarter(state, { type: 'PRESS_START' });
  assert.equal(state.km1Coil, true);

  // Tick 4s -> still running
  state = stepDolStarter(state, { type: 'TICK', deltaSec: 4 });
  assert.equal(state.km1Coil, true);
  assert.equal(state.timerDone, false);

  // Tick 1s -> hits 5s preset and auto-stops
  state = stepDolStarter(state, { type: 'TICK', deltaSec: 1 });
  assert.equal(state.km1Coil, false);
  assert.equal(state.timerDone, true);

  // Continuous mode without timer stays latched until Stop PB
  state = stepDolStarter(state, { type: 'TOGGLE_TIMER_MODE' });
  state = stepDolStarter(state, { type: 'PRESS_START' });
  state = stepDolStarter(state, { type: 'TICK', deltaSec: 20 });
  assert.equal(state.km1Coil, true);

  // Single Stop PB breaks latch
  state = stepDolStarter(state, { type: 'PRESS_STOP' });
  assert.equal(state.km1Coil, false);

  // OLR trip blocks start until reset
  state = stepDolStarter(state, { type: 'TOGGLE_OLR' });
  assert.equal(state.olrHealthy, false);
  state = stepDolStarter(state, { type: 'PRESS_START' });
  assert.equal(state.km1Coil, false);
});

test('Forward / Reverse starter: mutual NC interlock prevents simultaneous coils & respects coast timer', () => {
  let state = createInitialFwdRevState();
  state = stepFwdRev(state, { type: 'PRESS_FWD' });
  assert.equal(state.fwdCoil, true);
  assert.equal(state.revCoil, false);

  // Pressing REV while FWD is latched must be blocked by KM_F-NC
  state = stepFwdRev(state, { type: 'PRESS_REV' });
  assert.equal(state.fwdCoil, true);
  assert.equal(state.revCoil, false);
  assert.equal(state.lastBlockedDir, 'REV');

  // Stop PB drops FWD and activates coast-down timer (2s)
  state = stepFwdRev(state, { type: 'PRESS_STOP' });
  assert.equal(state.fwdCoil, false);
  assert.equal(state.revCoil, false);
  assert.equal(state.cooldownRemainingSec, 2);

  // Premature REV blocked while coasting
  state = stepFwdRev(state, { type: 'PRESS_REV' });
  assert.equal(state.revCoil, false);

  // Finish coast-down -> REV latches safely
  state = stepFwdRev(state, { type: 'TICK', deltaSec: 2 });
  assert.equal(state.cooldownRemainingSec, 0);
  state = stepFwdRev(state, { type: 'PRESS_REV' });
  assert.equal(state.fwdCoil, false);
  assert.equal(state.revCoil, true);

  // OLR drops active REV coil
  state = stepFwdRev(state, { type: 'TOGGLE_OLR' });
  assert.equal(state.revCoil, false);
});

test('Star–Delta starter: runs STAR -> dead-time -> DELTA and never closes Star + Delta together', () => {
  let state = createInitialStarDeltaState();
  state = stepStarDelta(state, { type: 'SET_TIMER_SEC', sec: 4 });
  state = stepStarDelta(state, { type: 'PRESS_START' });
  assert.equal(state.phase, 'STAR_START');
  assert.equal(state.mainCoil, true);
  assert.equal(state.starCoil, true);
  assert.equal(state.deltaCoil, false);

  // Tick through Star timing into dead-time transition
  for (let i = 0; i < 20; i += 1) {
    state = stepStarDelta(state, { type: 'TICK', deltaSec: 0.2 });
    assert.equal(state.starCoil && state.deltaCoil, false, 'Star and Delta must NEVER close simultaneously');
  }
  assert.equal(state.phase, 'TRANSITION_DEAD');
  assert.equal(state.mainCoil, true);
  assert.equal(state.starCoil, false);
  assert.equal(state.deltaCoil, false);

  // Finish 0.4s break-before-make arc-clear dead-time -> Delta closes
  state = stepStarDelta(state, { type: 'TICK', deltaSec: 0.2 });
  state = stepStarDelta(state, { type: 'TICK', deltaSec: 0.2 });
  assert.equal(state.phase, 'DELTA_RUN');
  assert.equal(state.mainCoil, true);
  assert.equal(state.starCoil, false);
  assert.equal(state.deltaCoil, true);

  // Single Stop PB drops all 3 contactors
  state = stepStarDelta(state, { type: 'PRESS_STOP' });
  assert.equal(state.phase, 'STOPPED');
  assert.equal(state.mainCoil, false);
  assert.equal(state.starCoil, false);
  assert.equal(state.deltaCoil, false);
});

test('mutual interlock (strict stop-first & direct swap): single Stop PB, no E-Stop, K1*K2 = 0', () => {
  let state = createInitialMutualInterlockState('strict_stop_first');
  assert.equal(state.k1Coil, false);
  assert.equal(state.k2Coil, false);

  // Turn K1 ON
  state = stepMutualInterlock(state, { type: 'PRESS_PB1' });
  assert.equal(state.k1Coil, true);
  assert.equal(state.k2Coil, false);

  // Attempt K2 while K1 is ON -> blocked by K1-NC
  state = stepMutualInterlock(state, { type: 'PRESS_PB2' });
  assert.equal(state.k1Coil, true);
  assert.equal(state.k2Coil, false);
  assert.equal(state.lastBlockedTarget, 'K2');

  // Single Stop PB breaks latch
  state = stepMutualInterlock(state, { type: 'PRESS_STOP' });
  assert.equal(state.k1Coil, false);
  assert.equal(state.k2Coil, false);

  // Turn K2 ON & verify K1 blocked
  state = stepMutualInterlock(state, { type: 'PRESS_PB2' });
  assert.equal(state.k2Coil, true);
  state = stepMutualInterlock(state, { type: 'PRESS_PB1' });
  assert.equal(state.k1Coil, false);
  assert.equal(state.lastBlockedTarget, 'K1');

  // Switch to Direct Swap mode -> pressing PB1 drops K2 and latches K1
  state = stepMutualInterlock(state, { type: 'SET_MODE', mode: 'direct_swap' });
  state = stepMutualInterlock(state, { type: 'PRESS_PB1' });
  assert.equal(state.k1Coil, true);
  assert.equal(state.k2Coil, false);
});

test('traffic light 1-side road cycles Green -> Yellow -> Red and obeys M0 latch start/stop', () => {
  let state = createInitialTrafficLightState('one_side');
  assert.equal(state.roadMode, 'one_side');
  assert.equal(state.outputs.nsGreen, true);
  assert.equal(state.outputs.ewRed, false);

  // Single Stop PB breaks M0 latch
  state = stepTrafficLight(state, { type: 'PB_STOP' });
  assert.equal(state.masterRun, false);
  assert.equal(state.outputs.nsGreen, false);

  // Start PB re-latches M0
  state = stepTrafficLight(state, { type: 'PB_START' });
  assert.equal(state.masterRun, true);
  assert.equal(state.outputs.nsGreen, true);

  // Advance full 1-side cycle (6s Green + 2s Yellow + 5s Red = 13s)
  const seen = new Set<string>([state.phase]);
  for (let i = 0; i < 30; i += 1) {
    state = stepTrafficLight(state, { type: 'TICK', deltaSec: 0.5 });
    const litCount = Number(state.outputs.nsGreen) + Number(state.outputs.nsYellow) + Number(state.outputs.nsRed);
    assert.equal(litCount, 1, 'Exactly one lamp must be lit in 1-side auto mode');
    seen.add(state.phase);
  }
  assert.equal(seen.size, 3);
});

test('traffic light 2-side road cycles all 6 phases, respects M0 latch, and never shows dual green', () => {
  let state = createInitialTrafficLightState('two_side');
  assert.equal(state.masterRun, true);
  assert.equal(state.phase, 'NS_GREEN');
  assert.equal(state.outputs.nsGreen, true);
  assert.equal(state.outputs.ewRed, true);

  const seenPhases = new Set<string>([state.phase]);
  for (let i = 0; i < 40; i += 1) {
    state = stepTrafficLight(state, { type: 'TICK', deltaSec: 0.5 });
    const t = deriveTrafficTimerContacts(state.phase, state.masterRun);
    assert.equal(state.outputs.nsGreen && state.outputs.ewGreen, false, 'NS and EW must never both be green');
    assert.equal(state.outputs.nsGreen, state.masterRun && !t.t1Done && !state.outputs.ewGreen);
    assert.equal(state.outputs.nsYellow, state.masterRun && t.t1Done && !t.t2Done);
    assert.equal(state.outputs.ewGreen, state.masterRun && t.tc1Done && !t.t3Done && !state.outputs.nsGreen);
    assert.equal(state.outputs.ewYellow, state.masterRun && t.t3Done && !t.t4Done);
    seenPhases.add(state.phase);
  }
  assert.equal(seenPhases.size, 6);

  // Night flash toggles amber on tick
  state = stepTrafficLight(state, { type: 'SET_MODE', mode: 'night_flash' });
  assert.equal(state.outputs.nsYellow, true);
  state = stepTrafficLight(state, { type: 'TICK', deltaSec: 0.6 });
  assert.equal(state.outputs.nsYellow, false);
});

test('sequential relay cascade enforces K1 -> K2 -> K3 order and drops downstream on single Stop 1', () => {
  let state = createInitialSequentialState();

  state = stepSequentialCascade(state, { type: 'START_K2' });
  assert.equal(state.k2, false);
  assert.equal(state.lastBlockedStage, 'K2');

  state = stepSequentialCascade(state, { type: 'START_K1' });
  state = stepSequentialCascade(state, { type: 'START_K2' });
  state = stepSequentialCascade(state, { type: 'START_K3' });
  assert.equal(state.k1, true);
  assert.equal(state.k2, true);
  assert.equal(state.k3, true);

  state = stepSequentialCascade(state, { type: 'STOP_K2' });
  assert.equal(state.k1, true);
  assert.equal(state.k2, false);
  assert.equal(state.k3, false);

  state = stepSequentialCascade(state, { type: 'START_K2' });
  state = stepSequentialCascade(state, { type: 'START_K3' });
  state = stepSequentialCascade(state, { type: 'STOP_K1' });
  assert.equal(state.k1, false);
  assert.equal(state.k2, false);
  assert.equal(state.k3, false);
});

test('ATS interlock executes break-before-make delay and never parallels Grid + Generator', () => {
  let state = createInitialAtsState();
  assert.equal(state.kGridCoil, true);
  assert.equal(state.kGenCoil, false);

  state = stepAtsInterlock(state, { type: 'TOGGLE_GRID_POWER' });
  assert.equal(state.kGridCoil, false);
  assert.equal(state.kGenCoil, false);
  assert.equal(state.pendingTarget, 'GEN');

  state = stepAtsInterlock(state, { type: 'TICK', deltaSec: 1.0 });
  assert.equal(state.kGridCoil, false);
  assert.equal(state.kGenCoil, false);

  state = stepAtsInterlock(state, { type: 'TICK', deltaSec: 1.0 });
  assert.equal(state.kGridCoil, false);
  assert.equal(state.kGenCoil, true);
});

test('Auto Water Tank Pump: latches at <=20%, stops at >=95%, and drops on sump dry-run', () => {
  let state = createInitialTankPumpState();
  assert.equal(state.pumpCoil, false);

  // Drop level to 18% -> Low Float auto-latches pump
  state = stepTankPump(state, { type: 'SET_LEVEL', pct: 18 });
  assert.equal(state.pumpCoil, true);

  // Tick until tank reaches 95% -> High Float breaks latch
  for (let i = 0; i < 40; i += 1) {
    state = stepTankPump(state, { type: 'TICK', deltaSec: 0.2 });
  }
  assert.equal(state.waterLevelPct, 95);
  assert.equal(state.pumpCoil, false);

  // Dry-run protection blocks pump start
  state = stepTankPump(state, { type: 'SET_LEVEL', pct: 40 });
  state = stepTankPump(state, { type: 'TOGGLE_SUMP_OK' });
  state = stepTankPump(state, { type: 'PRESS_START' });
  assert.equal(state.pumpCoil, false);
});
