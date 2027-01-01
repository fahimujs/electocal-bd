import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getDefaultCategoryDFMap } from './calculations';
import { calculateAuditedLoad, computeIec60364Ecc } from './loadAuditEngine';
import { calculateMultiLoadGenerator, createDefaultGeneratorLoads } from './generatorEngine';
import { RoomEntry } from '../types/electrical';

function createSection11DemoRooms(): RoomEntry[] {
  return [
    {
      id: 'demo_r1',
      floor: '1st Floor',
      name: 'Flat A — Bedrooms (3 Nos)',
      defaultPhase: 'R',
      items: [
        { id: 'd1', presetId: 'led_15', name: 'LED Bulb (15W)', category: 'Lighting', watts: 15, pf: 0.9, qty: 9 },
        { id: 'd2', presetId: 'ceiling_fan', name: 'Ceiling Fan', category: 'Fans', watts: 80, pf: 0.8, qty: 4 },
        { id: 'd3', presetId: 'ac_1_5t', name: 'AC 1.5 Ton', category: 'HVAC', watts: 1800, pf: 0.85, qty: 3 },
        { id: 'd4', presetId: 'gen_socket', name: 'General Socket (13A 3-Pin)', category: 'Sockets', watts: 100, pf: 0.85, qty: 6 },
      ],
    },
    {
      id: 'demo_r2',
      floor: '1st Floor',
      name: 'Flat A — Living, Dining & Kitchen',
      defaultPhase: 'Y',
      items: [
        { id: 'd5', presetId: 'panel_18', name: 'LED Panel Light (18W)', category: 'Lighting', watts: 18, pf: 0.9, qty: 6 },
        { id: 'd6', presetId: 'ac_2t', name: 'AC 2.0 Ton', category: 'HVAC', watts: 2400, pf: 0.85, qty: 1 },
        { id: 'd7', presetId: 'fridge', name: 'Refrigerator', category: 'Appliances', watts: 200, pf: 0.8, qty: 1 },
        { id: 'd8', presetId: 'microwave', name: 'Microwave Oven', category: 'Kitchen / Heating', watts: 1200, pf: 0.95, qty: 1 },
        { id: 'd9', presetId: 'geyser', name: 'Water Heater / Geyser', category: 'Kitchen / Heating', watts: 2000, pf: 1.0, qty: 2 },
        { id: 'd10', presetId: 'washing', name: 'Washing Machine', category: 'Appliances', watts: 650, pf: 0.8, qty: 1 },
      ],
    },
    {
      id: 'demo_r3',
      floor: '2nd Floor',
      name: 'Flat B — Complete Unit',
      defaultPhase: 'B',
      items: [
        { id: 'd11', presetId: 'led_15', name: 'LED Bulb (15W)', category: 'Lighting', watts: 15, pf: 0.9, qty: 12 },
        { id: 'd12', presetId: 'ceiling_fan', name: 'Ceiling Fan', category: 'Fans', watts: 80, pf: 0.8, qty: 5 },
        { id: 'd13', presetId: 'ac_1_5t', name: 'AC 1.5 Ton', category: 'HVAC', watts: 1800, pf: 0.85, qty: 3 },
        { id: 'd14', presetId: 'fridge', name: 'Refrigerator', category: 'Appliances', watts: 200, pf: 0.8, qty: 1 },
        { id: 'd15', presetId: 'geyser', name: 'Water Heater / Geyser', category: 'Kitchen / Heating', watts: 2000, pf: 1.0, qty: 2 },
        { id: 'd16', presetId: 'ips', name: 'IPS / Inverter Charger', category: 'Appliances', watts: 600, pf: 0.85, qty: 1 },
      ],
    },
    {
      id: 'demo_r4',
      floor: 'Ground & Roof',
      name: 'Common Area, Lift, Pump & Fire Safety',
      defaultPhase: 'R',
      items: [
        { id: 'd17', presetId: 'tube_18', name: 'LED Tube Light (18W)', category: 'Lighting', watts: 18, pf: 0.9, qty: 10 },
        { id: 'd18', presetId: 'pump_1hp', name: 'Water Pump (1 HP)', category: 'Motor / Pump', watts: 746, pf: 0.8, qty: 2 },
        { id: 'd19', presetId: 'lift_motor', name: 'Passenger Lift Motor', category: 'Lift', watts: 7500, pf: 0.85, qty: 1, phase: '3-Phase' },
        { id: 'd20', presetId: 'fire_pump', name: 'Fire Fighting Pump / Alarm', category: 'Emergency / Fire', watts: 3730, pf: 0.85, qty: 1, phase: '3-Phase' },
      ],
    },
  ];
}

describe('Load Audit Engine — Section 11 Final Regression Test Case', () => {
  it('independently computes exact expected Demo Apartment values without hardcoding', () => {
    const res = calculateAuditedLoad({
      projectName: 'Uttara 6-Story Residential Apartment',
      buildingType: 'Apartment',
      mode: 'detailed',
      rooms: createSection11DemoRooms(),
      dfMode: 'category',
      categoryDFs: getDefaultCategoryDFMap(),
      manualDemandFactor: 0.65,
      manualPowerFactor: 0.85,
      safetyFactor: 1.25,
      singlePhaseV: 230,
      threePhaseV: 400,
      cableAuditInputs: {
        lengthMeters: 25,
        installationMethod: 'conduit_enclosed',
        ambientTempC: 35,
        groupingCircuits: 1,
        conductorMaterial: 'Cu',
        insulationType: 'XLPE',
        faultCurrentKA: 10,
        disconnectionTimeSec: 0.1,
        eccMaterial: 'Cu',
      },
    });

    assert.equal(res.totalConnectedKW, 38.695);
    assert.equal(res.maxDemandKW, 31.019);
    assert.equal(res.maxDemandKVA, 34.549);
    assert.equal(res.effectiveDF, 0.802);
    assert.equal(res.overallVectorPF, 0.898);
    assert.equal(res.finalDesignKW, 38.774);
    assert.equal(res.finalDesignKVA, 43.186);
    assert.equal(res.mdCurrent3PhaseA, 49.87);
    assert.equal(res.designCurrent3PhaseA, 62.33);

    // Audit check: 62.33 A is 98.9% of 63A MCB -> must flag 63A warning and upsize to 80A MCCB!
    assert.ok(res.breakerCableAudit.breaker63AWarning !== null);
    assert.equal(res.breakerCableAudit.breakerRatingInA, 80);
    assert.equal(res.breakerCableAudit.breakerType, 'MCCB');
    assert.equal(res.breakerCableAudit.coordinationPass, true);
  });
});

describe('Phase Balancing — Independent Per-Phase Vector PF', () => {
  it('calculates each phase current using its own vector PF instead of one global PF', () => {
    const rooms: RoomEntry[] = [
      {
        id: 'r_res',
        floor: '1F',
        name: 'Resistive Heating Room',
        defaultPhase: 'R',
        items: [
          { id: '1', presetId: 'geyser', name: 'Heater', category: 'Kitchen / Heating', watts: 10000, pf: 1.0, qty: 1, phase: 'R' },
        ],
      },
      {
        id: 'y_ind',
        floor: '1F',
        name: 'Inductive Motor Room',
        defaultPhase: 'Y',
        items: [
          { id: '2', presetId: 'pump', name: 'Motor', category: 'Motor / Pump', watts: 10000, pf: 0.7, qty: 1, phase: 'Y' },
        ],
      },
      {
        id: 'b_mix',
        floor: '1F',
        name: 'Lighting Room',
        defaultPhase: 'B',
        items: [
          { id: '3', presetId: 'led', name: 'LED', category: 'Lighting', watts: 10000, pf: 0.9, qty: 1, phase: 'B' },
        ],
      },
    ];

    const res = calculateAuditedLoad({
      projectName: 'PF Test',
      buildingType: 'Commercial',
      mode: 'detailed',
      rooms,
      dfMode: 'manual',
      categoryDFs: getDefaultCategoryDFMap(),
      manualDemandFactor: 1.0,
      manualPowerFactor: 0, // preserve item PFs
      safetyFactor: 1.0,
    });

    assert.equal(res.phaseBalanceAudit.R.vectorPF, 1.0);
    assert.equal(res.phaseBalanceAudit.Y.vectorPF, 0.7);
    assert.equal(res.phaseBalanceAudit.B.vectorPF, 0.9);
    // Phase Y has much higher current than Phase R despite identical 10 kW active power!
    assert.ok(res.phaseBalanceAudit.Y.demandCurrentA > res.phaseBalanceAudit.R.demandCurrentA * 1.35);
  });
});

describe('Cable & ECC Audit — DATA REQUIRED & IEC 60364-5-54', () => {
  it('marks DATA REQUIRED when cable length, ambient temp, fault current or disconnection time is missing', () => {
    const res = calculateAuditedLoad({
      projectName: 'Incomplete Data Test',
      buildingType: 'Residential',
      mode: 'detailed',
      rooms: createSection11DemoRooms(),
      dfMode: 'category',
      categoryDFs: getDefaultCategoryDFMap(),
      manualDemandFactor: 0.65,
      manualPowerFactor: 0.85,
      safetyFactor: 1.25,
      cableAuditInputs: {
        lengthMeters: null,
        installationMethod: '',
        ambientTempC: null,
        groupingCircuits: null,
        conductorMaterial: 'Cu',
        insulationType: '',
        faultCurrentKA: null,
        disconnectionTimeSec: null,
        eccMaterial: 'Cu',
      },
    });

    assert.equal(res.breakerCableAudit.status, 'DATA REQUIRED');
    assert.equal(res.verificationStatus, 'DATA REQUIRED');
    assert.ok(res.breakerCableAudit.missingParameters.length >= 5);
    assert.equal(res.breakerCableAudit.eccAudit.status, 'DATA REQUIRED');
  });

  it('never assumes 10 mm² ECC for 16 mm² Cu phase cable; enforces IEC 60364-5-54 Table 54.2 & Adiabatic', () => {
    // Table 54.2 for 16 mm² Cu phase -> 16 mm² Cu ECC
    const eccNormal = computeIec60364Ecc({
      phaseSizeMm2: 16,
      phaseMaterial: 'Cu',
      eccMaterial: 'Cu',
      insulation: 'XLPE',
      faultCurrentKA: 6,
      disconnectionTimeSec: 0.1,
    });
    assert.equal(eccNormal.table54_2SizeMm2, 16);
    assert.equal(eccNormal.selectedEccSizeMm2, 16); // NOT 10 mm²!

    // High fault current Ik = 10 kA, t = 0.2 s, Cu XLPE k = 143 -> S_ad = 10000*sqrt(0.2)/143 = 31.27 mm² -> 35 mm²!
    const eccHighFault = computeIec60364Ecc({
      phaseSizeMm2: 16,
      phaseMaterial: 'Cu',
      eccMaterial: 'Cu',
      insulation: 'XLPE',
      faultCurrentKA: 10,
      disconnectionTimeSec: 0.2,
    });
    assert.equal(eccHighFault.adiabaticSizeMm2, 35);
    assert.equal(eccHighFault.selectedEccSizeMm2, 35);
  });
});

describe('Multi-Load Diesel Generator Sizing Engine (Section 8)', () => {
  it('distinguishes Essential vs All loads and accounts for DOL vs VFD motor starting dip', () => {
    const loads = createDefaultGeneratorLoads();
    const resEssential = calculateMultiLoadGenerator({
      loads,
      includeNonEssential: false,
      systemVoltageV: 400,
      genRatedPF: 0.8,
      maxContinuousLoadingPct: 80,
      maxAllowedVoltageDipPct: 20,
      alternatorXdpp: 0.14,
      ambientDeratingFactor: 1.0,
    });

    const resAll = calculateMultiLoadGenerator({
      loads,
      includeNonEssential: true,
      systemVoltageV: 400,
      genRatedPF: 0.8,
      maxContinuousLoadingPct: 80,
      maxAllowedVoltageDipPct: 20,
      alternatorXdpp: 0.14,
      ambientDeratingFactor: 1.0,
    });

    assert.ok(resAll.totalRunningKW > resEssential.totalRunningKW);
    assert.ok(resEssential.standardGeneratorKVA >= 80);
    assert.equal(resEssential.voltageDipPass, true);
    assert.ok(resEssential.recommendedAtsAmps >= resEssential.generatorFLCAmps);

    // Changing a heavy 30 kW motor from VFD to DOL must dramatically increase starting kVA & required genset size
    const dolTest = calculateMultiLoadGenerator({
      loads: [
        {
          id: 'm1',
          name: 'Chiller Compressor Motor',
          powerValue: 30,
          powerUnit: 'kW',
          pf: 0.82,
          qty: 1,
          startingMethod: 'DOL',
          lockedRotorMultiplier: 6.0,
          startingPF: 0.35,
          priority: 'Essential',
          loadStep: 1,
          demandFactor: 1.0,
        },
      ],
      includeNonEssential: false,
      systemVoltageV: 400,
      genRatedPF: 0.8,
      maxContinuousLoadingPct: 80,
      maxAllowedVoltageDipPct: 15,
      alternatorXdpp: 0.14,
      ambientDeratingFactor: 1.0,
    });

    const vfdTest = calculateMultiLoadGenerator({
      loads: [
        {
          id: 'm1',
          name: 'Chiller Compressor Motor',
          powerValue: 30,
          powerUnit: 'kW',
          pf: 0.82,
          qty: 1,
          startingMethod: 'VFD',
          lockedRotorMultiplier: 1.3,
          startingPF: 0.85,
          priority: 'Essential',
          loadStep: 1,
          demandFactor: 1.0,
        },
      ],
      includeNonEssential: false,
      systemVoltageV: 400,
      genRatedPF: 0.8,
      maxContinuousLoadingPct: 80,
      maxAllowedVoltageDipPct: 15,
      alternatorXdpp: 0.14,
      ambientDeratingFactor: 1.0,
    });

    assert.ok(dolTest.largestMotorStartingKVA > vfdTest.largestMotorStartingKVA * 3);
    assert.ok(dolTest.standardGeneratorKVA > vfdTest.standardGeneratorKVA);
    assert.equal(dolTest.governingCriterion, 'Motor Starting Voltage Dip (SkVA)');
  });
});
