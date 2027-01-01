import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SUBSTATION_INPUT,
  SubstationDesignInput,
  designSubstation,
} from './substationEngine';
import { round2 } from './calculations';

test('Demo Case (Mirpur 340 kW, PF 0.85->0.98, 11kV/415V): Transformer, Unified Currents & Separate Margins', () => {
  const r = designSubstation(DEFAULT_SUBSTATION_INPUT);

  // 1. Apparent Demand & Transformer Sizing
  assert.equal(r.transformer.apparentPowerKVA, 400);
  assert.equal(r.transformer.requiredAtLoadingLimitKVA, 500);
  assert.equal(r.transformer.selectedKVA, 500);
  assert.equal(r.transformer.actualLoadingPct, 80);
  assert.equal(r.transformer.spareCapacityKVA, 100);
  assert.equal(r.transformer.spareCapacityKW, 85);

  // Separate optional project design margins (1.20x / 1.25x / 1.30x)
  assert.equal(r.transformer.marginComparison.length, 3);
  assert.equal(r.transformer.marginComparison[0].requiredKVA, 480);
  assert.equal(r.transformer.marginComparison[1].requiredKVA, 500);
  assert.equal(r.transformer.marginComparison[2].requiredKVA, 520);

  // Unified HT (11 kV) & LT (415 V) Currents
  assert.equal(r.transformer.htFullLoadCurrentA, 26.24);
  assert.equal(r.transformer.htActualLoadCurrentA, 20.99);
  assert.equal(r.transformer.ltFullLoadCurrentA, 695.6);
  assert.equal(r.transformer.ltActualLoadCurrentA, 556.48);

  // Honest Overall Status: DEMO + unconfirmed fault + Prime Gen warning + unmeasured earth -> never green PASS
  assert.notEqual(r.overallStatus, 'PASS');
  assert.equal(r.sectionHeaders.length, 11);
});

test('Demo Case Generator Critical Fix: Separate Standby (89.47%) vs Prime (99.42%) Ratings', () => {
  const r = designSubstation(DEFAULT_SUBSTATION_INPUT);

  // Standby: 500 kVA * 0.8 = 400 kW -> 5% derating = 380 kW -> 340 / 380 = 89.47%
  assert.equal(r.generator.standbyRatedKW, 400);
  assert.equal(r.generator.standbyDeratedKW, 380);
  assert.equal(r.generator.standbyLoadingDeratedPct, 89.47);
  assert.equal(r.generator.suitableForEmergencyStandby, true);

  // Prime: 450 kVA * 0.8 = 360 kW -> 5% derating = 342 kW -> 340 / 342 = 99.42% (UNSUITABLE for continuous prime!)
  assert.equal(r.generator.primeRatedKW, 360);
  assert.equal(r.generator.primeDeratedKW, 342);
  assert.equal(r.generator.primeLoadingDeratedPct, 99.42);
  assert.equal(r.generator.suitableForContinuousPrime, false);
  assert.equal(r.generator.status, 'WARNING');
});

test('Demo Case IEC 60909 Short-Circuit, APFC, Busbar, Cable Exact Formula & Earthing', () => {
  const r = designSubstation(DEFAULT_SUBSTATION_INPUT);

  // IEC 60909 Short-Circuit consistency
  assert.equal(r.shortCircuit.cMaxFactor, 1.05);
  assert.ok(r.shortCircuit.kTFactor > 0.9 && r.shortCircuit.kTFactor <= 1.05);
  assert.ok(r.shortCircuit.motorContributionKA > 0);
  assert.ok(r.shortCircuit.terminalIscKA > r.shortCircuit.panelEndIscKA);
  assert.ok(r.shortCircuit.peakFaultTerminalKA > r.shortCircuit.terminalIscKA * 1.4);
  assert.notEqual(r.shortCircuit.status, 'PASS'); // unconfirmed utility fault

  // APFC / PFI Capacitor Bank
  assert.equal(r.apfc.requiredKVAR, 141.67);
  assert.equal(r.apfc.selectedBankKVAR, 150);
  assert.equal(r.apfc.capacitorVoltageRatingV, 480);
  assert.ok(r.apfc.capacitorCurrentA > 200);
  assert.ok(r.apfc.ltCurrentAfterA < r.apfc.ltCurrentBeforeA);

  // LT Main Cable: Exact formula Iz = base * kt * ki * kg * ko * runs
  const expectedIz = round2(
    r.cable.perRunBaseAmpacityA *
      r.cable.tempDerating *
      r.cable.installDerating *
      r.cable.groupingDerating *
      r.cable.otherDerating *
      r.cable.parallelRuns
  );
  assert.equal(r.cable.totalDeratedAmpacityA, expectedIz);
  assert.equal(r.cable.formulaConsistencyVerified, true);
  assert.equal(r.cable.ampacityPass, true);
  assert.ok(r.cable.totalDeratedAmpacityA >= r.acb.longTimeSettingIrA);
  assert.ok(r.cable.eccSelectedMm2 >= r.cable.eccTable54_2Mm2);
  assert.ok(r.cable.eccSelectedMm2 >= r.cable.eccAdiabaticMm2);

  // Busbar: Separate area (mm2) vs continuous ampacity (A), Cu & Al both audited
  assert.notEqual(
    r.busbar.copperAudit.areaPerPhaseMm2,
    r.busbar.copperAudit.verifiedContinuousAmpacityA
  );
  assert.ok(r.busbar.copperAudit.verifiedContinuousAmpacityA >= r.acb.longTimeSettingIrA);
  assert.ok(r.busbar.aluminiumAudit.verifiedContinuousAmpacityA >= r.acb.longTimeSettingIrA);

  // Earthing: Mutual coupling factor > 1 (NOT naive R1/n) & 5 separate subsystems
  assert.ok(r.earthing.mutualCouplingFactor > 1);
  assert.ok(
    r.earthing.estimatedRodsOnlyOhm >
      r.earthing.singleRodResistanceOhm / r.earthing.rodCount
  );
  assert.equal(r.earthing.subsystems.length, 5);
  assert.ok(
    r.earthing.status === 'WARNING' ||
      r.earthing.status === 'REQUIRES ENGINEER VERIFICATION'
  );
});

test('Voltage Switching Consistency (415V -> 400V) updates every LT calculation', () => {
  const r415 = designSubstation(DEFAULT_SUBSTATION_INPUT);
  const r400 = designSubstation({ ...DEFAULT_SUBSTATION_INPUT, ltVoltageV: 400 });

  // At 400V, LT FLC increases from 695.60 A to 721.69 A
  assert.equal(r400.transformer.secondaryVoltageV, 400);
  assert.equal(r400.transformer.ltFullLoadCurrentA, 721.69);
  assert.ok(r400.transformer.ltFullLoadCurrentA > r415.transformer.ltFullLoadCurrentA);
  assert.ok(r400.shortCircuit.terminalIscKA > r415.shortCircuit.terminalIscKA);
  assert.ok(r400.apfc.capacitorCurrentA > r415.apfc.capacitorCurrentA);
  assert.ok(r400.generator.standbyCurrentA > r415.generator.standbyCurrentA);
});

test('Failure & Missing-Data Guardrails: Undersized Cable, Missing Utility Fault & Measured Earth', () => {
  // 1. Force 1 parallel run with PVC in conduit -> Iz < Ir -> MUST FAIL (never PASS!)
  const undersizedCableInput: SubstationDesignInput = {
    ...DEFAULT_SUBSTATION_INPUT,
    cableParallelRuns: 1,
    cableInsulation: 'PVC',
    cableInstallMethod: 'conduit_duct',
    cableGroupingFactor: 0.7,
  };
  const rFailCable = designSubstation(undersizedCableInput);
  assert.equal(rFailCable.cable.ampacityPass, false);
  assert.equal(rFailCable.cable.status, 'FAIL');
  assert.equal(rFailCable.acb.exceedsCableCapacity, true);
  assert.equal(rFailCable.acb.status, 'FAIL');
  assert.equal(rFailCable.overallStatus, 'FAIL');

  // 2. Missing upstream utility fault MVA = 0 -> DATA REQUIRED
  const rMissingFault = designSubstation({
    ...DEFAULT_SUBSTATION_INPUT,
    upstreamFaultMVA: 0,
    faultDataConfirmed: false,
  });
  assert.equal(rMissingFault.shortCircuit.status, 'DATA REQUIRED');

  // 3. Site-measured Earth Resistance: 0.75 Ohm -> PASS, 1.50 Ohm -> FAIL
  const rEarthPass = designSubstation({
    ...DEFAULT_SUBSTATION_INPUT,
    earthMeasuredOhm: 0.75,
  });
  assert.equal(rEarthPass.earthing.status, 'PASS');

  const rEarthFail = designSubstation({
    ...DEFAULT_SUBSTATION_INPUT,
    earthMeasuredOhm: 1.5,
  });
  assert.equal(rEarthFail.earthing.status, 'FAIL');
  assert.equal(rEarthFail.overallStatus, 'FAIL');
});

test('Large Custom Commercial Project (750 kW, 1.25x Optional Margin, Confirmed Fault & Earth)', () => {
  const customInput: SubstationDesignInput = {
    ...DEFAULT_SUBSTATION_INPUT,
    isDemoData: false,
    projectName: 'Gulshan 16-Story Corporate HQ Substation',
    maxDemandKW: 750,
    initialPF: 0.85,
    targetPF: 0.98,
    ltVoltageV: 415,
    transformerLoadingLimitPct: 80,
    projectDesignMargin: 1.25,
    upstreamFaultMVA: 350,
    faultDataConfirmed: true,
    siteThdVoltagePct: 4.2,
    genStandbyKVA: 1000,
    genPrimeKVA: 900,
    genEssentialLoadKW: 520,
    earthMeasuredOhm: 0.65,
  };
  const r = designSubstation(customInput);

  // Apparent = 750 / 0.85 = 882.35 kVA -> 80% limit = 1102.94 kVA -> 1.25x = 1102.94 kVA -> Standard 1250 kVA
  assert.equal(r.transformer.apparentPowerKVA, 882.35);
  assert.equal(r.transformer.selectedKVA, 1250);
  assert.ok(r.acb.frameRatingA >= 2000);
  assert.equal(r.generator.suitableForContinuousPrime, true);
  assert.equal(r.generator.suitableForEmergencyStandby, true);
  assert.equal(r.earthing.status, 'PASS');
  assert.equal(r.shortCircuit.status, 'PASS');
  assert.ok(r.cable.parallelRuns >= 3);
});
