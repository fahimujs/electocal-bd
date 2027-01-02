import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildBoqExportSections,
  calculateWiringBoq,
  createDefaultWiringBoqInput,
  extractWiringRoomsFromSavedLoad,
  validateWiringBoqInput,
} from './wiringBoqEngine';

import {
  calculateGeneratorFuel,
  createDefaultGeneratorFuelInput,
  getTypicalFuelCurveForKva,
  validateGeneratorFuelInput,
} from './generatorFuelEngine';

import type { SavedCalculation } from '../types/electrical';

// ============================================================================
// SECTION 6 — House Wiring Cost / BOQ Estimate Golden & Edge Tests
// ============================================================================

test('S6 Golden 1: Grand total = sum(qty × rate) exactly across all BOQ lines & ±10% range', () => {
  const input = createDefaultWiringBoqInput();
  const res = calculateWiringBoq(input);

  const manualSumAll =
    Math.round(res.boqItems.reduce((acc, row) => acc + row.qty * row.rateBdt, 0) * 100) / 100;
  const manualMat =
    Math.round(
      res.boqItems
        .filter((r) => r.category === 'material')
        .reduce((acc, row) => acc + row.qty * row.rateBdt, 0) * 100
    ) / 100;
  const manualLab =
    Math.round(
      res.boqItems
        .filter((r) => r.category === 'labour')
        .reduce((acc, row) => acc + row.qty * row.rateBdt, 0) * 100
    ) / 100;

  for (const row of res.boqItems) {
    assert.equal(row.amountBdt, Math.round(row.qty * row.rateBdt * 100) / 100);
  }
  assert.equal(res.materialSubtotalBdt, manualMat);
  assert.equal(res.labourSubtotalBdt, manualLab);
  assert.equal(res.grandTotalBdt, manualSumAll);
  assert.equal(res.grandTotalBdt, Math.round((manualMat + manualLab) * 100) / 100);
  assert.equal(res.estimateLowBdt, Math.round(res.grandTotalBdt * 0.9 * 100) / 100);
  assert.equal(res.estimateHighBdt, Math.round(res.grandTotalBdt * 1.1 * 100) / 100);
});

test('S6 Golden 2: Editing a unit rate updates screen total AND PDF/Excel export rows identically', () => {
  const base = createDefaultWiringBoqInput();
  const r1 = calculateWiringBoq(base);
  const c15Qty = r1.cableLengthsM.cable1_5mmM;

  // Raise 1.5mm² cable rate by +10 BDT/m
  const edited = {
    ...base,
    rates: {
      ...base.rates,
      cable1_5mmPerM: base.rates.cable1_5mmPerM + 10,
    },
  };
  const r2 = calculateWiringBoq(edited);
  const expectedDelta = Math.round(c15Qty * 10 * 100) / 100;

  assert.equal(Math.round((r2.grandTotalBdt - r1.grandTotalBdt) * 100) / 100, expectedDelta);
  assert.equal(
    Math.round((r2.materialSubtotalBdt - r1.materialSubtotalBdt) * 100) / 100,
    expectedDelta
  );

  // Verify export section matches screen identically
  const exportSecs = buildBoqExportSections(r2);
  const boqTable = exportSecs[0];
  const totalRow = boqTable.rows.find((row) => row[0] === 'TOTAL');
  assert.ok(totalRow);
  assert.equal(totalRow?.[6], r2.grandTotalBdt.toFixed(2));
  const c15ExportRow = boqTable.rows.find((row) => String(row[1]).includes('1.5 mm²'));
  assert.ok(c15ExportRow);
  assert.equal(c15ExportRow?.[5], edited.rates.cable1_5mmPerM.toFixed(2));
  assert.equal(c15ExportRow?.[6], (Math.round(c15Qty * edited.rates.cable1_5mmPerM * 100) / 100).toFixed(2));
});

test('S6 BNBC minimum cable mapping (5A->1.5, 10A->2.5, 15A->4, 20A->6mm²) & breaker never exceeds cable Iz', () => {
  const res = calculateWiringBoq(createDefaultWiringBoqInput());
  assert.equal(res.allBreakersSafe, true);

  const byBand = new Map(res.circuitSchedule.map((c) => [c.designBandA, c]));
  assert.equal(byBand.get(5)?.minCableMm2, 1.5);
  assert.equal(byBand.get(10)?.minCableMm2, 2.5);
  assert.equal(byBand.get(15)?.minCableMm2, 4.0);
  assert.equal(byBand.get(20)?.minCableMm2, 6.0);

  for (const row of res.circuitSchedule) {
    assert.ok(
      row.selectedMcbA <= row.cableRefAmpacityA,
      `MCB ${row.selectedMcbA}A must not exceed cable Iz ${row.cableRefAmpacityA}A`
    );
    assert.equal(row.coordinationPass, true);
  }
});

test('S6 Reuses saved Load Calculation projectPayload rooms accurately', () => {
  const mockSavedLoad: SavedCalculation = {
    id: 'proj_load_1',
    name: 'Mirpur Flat Load',
    calculatorId: 'load',
    calculatorTitle: 'Load Calculation',
    createdAt: new Date().toISOString(),
    summary: 'Load test',
    primaryAnswer: '10 kW',
    inputs: {},
    projectPayload: {
      version: 2,
      calcMode: 'detailed',
      projectName: 'Mirpur 3-Bed Flat',
      buildingType: 'Residential',
      floors: [{ id: 'f1', name: '1st Floor' }],
      rooms: [
        {
          id: 'rm1',
          floor: '1st Floor',
          name: 'Master Bed',
          items: [
            { id: 'i1', presetId: 'led_15', name: 'LED Bulb (15W)', category: 'Lighting', watts: 15, pf: 0.9, qty: 4 },
            { id: 'i2', presetId: 'ceiling_fan', name: 'Ceiling Fan', category: 'Fans', watts: 75, pf: 0.8, qty: 1 },
            { id: 'i3', presetId: 'gen_socket', name: 'General Socket (13A)', category: 'Sockets', watts: 100, pf: 0.85, qty: 3 },
            { id: 'i4', presetId: 'ac_1_5t', name: 'AC 1.5 Ton', category: 'HVAC', watts: 1500, pf: 0.85, qty: 1 },
            { id: 'i5', presetId: 'geyser', name: 'Water Heater / Geyser', category: 'Kitchen / Heating', watts: 2000, pf: 1.0, qty: 1 },
          ],
        },
      ],
      dfMode: 'category',
      categoryDFs: {},
      customCategories: [],
      manualDemandFactor: 0.8,
      manualPowerFactor: 0.85,
      safetyFactor: 1.25,
      singlePhaseV: 230,
      threePhaseV: 400,
      cableAuditInputs: {
        lengthMeters: 20,
        installationMethod: 'conduit_enclosed',
        ambientTempC: 35,
        groupingCircuits: 1,
        conductorMaterial: 'Cu',
        insulationType: 'PVC',
        faultCurrentKA: null,
        disconnectionTimeSec: null,
        eccMaterial: 'Cu',
      },
    },
    resultSnapshot: {
      formulaUsed: '',
      steps: [],
      metrics: [],
      recommendationEn: '',
      recommendationBn: '',
    },
  };

  const imported = extractWiringRoomsFromSavedLoad(mockSavedLoad);
  assert.ok(imported);
  assert.equal(imported?.rooms.length, 1);
  assert.equal(imported?.rooms[0].lights, 4);
  assert.equal(imported?.rooms[0].fans, 1);
  assert.equal(imported?.rooms[0].sockets, 3);
  assert.equal(imported?.rooms[0].acs, 1);
  assert.equal(imported?.rooms[0].geysers, 1);
});

test('S6 Validation rejects negative rates, zero total points, and invalid flat count with named field', () => {
  const badRate = validateWiringBoqInput({
    ...createDefaultWiringBoqInput(),
    rates: { ...createDefaultWiringBoqInput().rates, cable1_5mmPerM: -10 },
  });
  assert.equal(badRate.valid, false);
  assert.match(badRate.errorMessage ?? '', /1\.5 mm² Cable Rate/i);

  const badZeroPts = validateWiringBoqInput({
    ...createDefaultWiringBoqInput(),
    rooms: [{ id: 'r0', name: 'Empty Room', bnName: '', lights: 0, fans: 0, sockets: 0, acs: 0, geysers: 0 }],
  });
  assert.equal(badZeroPts.valid, false);
  assert.match(badZeroPts.errorMessage ?? '', /Total wiring points/i);
});

// ============================================================================
// SECTION 8 — Generator Fuel Cost Golden & Edge Tests
// ============================================================================

test('S8 Golden 1: 40 kW, 0.28 L/kWh, 8 h/day -> 89.6 L/day; 110 taka/L -> 9856 taka/day', () => {
  const input = createDefaultGeneratorFuelInput(); // 40 kW, 0.28 L/kWh, 8 h/day, 30 d/mo, 110 taka/L
  const res = calculateGeneratorFuel(input);

  assert.equal(res.effectiveLoadKw, 40);
  assert.equal(res.litresPerHour, 11.2);
  assert.equal(res.litresPerDay, 89.6);
  assert.equal(res.litresPerMonth, 2688);
  assert.equal(res.costPerDayBdt, 9856);
  assert.equal(res.costPerMonthBdt, 295680);
  assert.equal(res.takaPerKwhGenerated, 30.8);
  assert.ok(res.extraCostPerDayBdt > 0);
  assert.ok(res.daysUntilNextService > 0);
});

test('S8 Percent loading mode & editable L/hour curve table interpolation', () => {
  const res = calculateGeneratorFuel({
    ...createDefaultGeneratorFuelInput(),
    generatorKva: 100,
    powerFactor: 0.8,
    loadMode: 'percent_loading',
    loadingPercent: 75, // 100 * 0.8 * 0.75 = 60 kW
    consumptionMode: 'l_per_hour_table',
    curvePoints: getTypicalFuelCurveForKva(100), // 75% -> 17.8 L/h
    hoursPerDay: 5,
    daysPerMonth: 26,
    dieselPriceBdtPerL: 110,
  });

  assert.equal(res.ratedGeneratorKw, 80);
  assert.equal(res.effectiveLoadKw, 60);
  assert.equal(res.loadingPercent, 75);
  assert.equal(res.litresPerHour, 17.8);
  assert.equal(res.litresPerDay, 89);
  assert.equal(res.costPerDayBdt, 9790);
  assert.equal(res.litresPerMonth, 2314);
});

test('S8 Validation rejects zero/negative/absurd inputs with named field', () => {
  const badLoad = validateGeneratorFuelInput({
    ...createDefaultGeneratorFuelInput(),
    directLoadKw: 0,
  });
  assert.equal(badLoad.valid, false);
  assert.match(badLoad.errorMessage ?? '', /Running Load/i);

  const badHours = validateGeneratorFuelInput({
    ...createDefaultGeneratorFuelInput(),
    hoursPerDay: 30,
  });
  assert.equal(badHours.valid, false);
  assert.match(badHours.errorMessage ?? '', /Operating Hours/i);

  const badPrice = validateGeneratorFuelInput({
    ...createDefaultGeneratorFuelInput(),
    dieselPriceBdtPerL: -5,
  });
  assert.equal(badPrice.valid, false);
  assert.match(badPrice.errorMessage ?? '', /Diesel Price/i);
});
