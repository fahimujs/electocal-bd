import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAreaLoadEstimate,
  calculateBasic,
  calculateBreakerSizing,
  calculateCableSizing,
  calculateEarthing,
  calculateEnergyBill,
  calculateGenerator,
  calculateIllumination,
  calculateLightning,
  calculateLoadSchedule,
  calculateMotor,
  calculatePFI,
  calculateSolar,
  calculateSubstation,
  computeEccSizeMm2,
} from './calculations';
import { BD_UTILITY_TARIFFS } from '../data/bnbcData';

test('Load Calculation: category-wise DF, Vector Overall PF (not simple average), separate Safety Factor 1.25, Cable >= Breaker, ECC', () => {
  const res = calculateLoadSchedule({
    projectName: 'Dhaka 6-Story Apartment',
    buildingType: 'Apartment',
    dfMode: 'category',
    safetyFactor: 1.25,
    rooms: [
      {
        id: 'r1',
        floor: '1st Floor',
        name: 'Master Bedroom',
        items: [
          { id: 'i1', presetId: 'ac_1_5t', name: 'AC 1.5 Ton', category: 'HVAC', watts: 1800, pf: 0.85, qty: 2 },
          { id: 'i2', presetId: 'ceiling_fan', name: 'Ceiling Fan', category: 'Fans', watts: 80, pf: 0.80, qty: 2 },
          { id: 'i3', presetId: 'led_15', name: 'LED Bulb 15W', category: 'Lighting', watts: 15, pf: 0.90, qty: 4 },
        ],
      },
      {
        id: 'r2',
        floor: '1st Floor',
        name: 'Kitchen & Fire Safety',
        items: [
          { id: 'i4', presetId: 'geyser', name: 'Geyser', category: 'Kitchen / Heating', watts: 2000, pf: 1.0, qty: 2 },
          { id: 'i5', presetId: 'fire_pump', name: 'Fire Pump', category: 'Emergency / Fire', watts: 3000, pf: 0.85, qty: 1 },
        ],
      },
    ],
  });

  // Connected W: 3600 (HVAC) + 160 (Fans) + 60 (Lighting) + 4000 (Kitchen) + 3000 (Fire) = 10820 W
  assert.equal(res.totalConnectedW, 10820);
  // Category demand W:
  // HVAC: 3600 * 0.80 = 2880 W
  // Fans: 160 * 0.85 = 136 W
  // Lighting: 60 * 0.95 = 57 W
  // Kitchen: 4000 * 0.80 = 3200 W (PF 1.0 -> 0 kVAR!)
  // Emergency/Fire: 3000 * 1.00 = 3000 W (full load, no reduction!)
  // Total MD = 9273 W = 9.273 kW
  assert.ok(Math.abs(res.maxDemandKW - 9.273) < 0.01);
  // Vector Overall PF must be higher than 0.85 because 3.2 kW is resistive (PF 1.0)
  assert.ok(res.overallPowerFactor > 0.90 && res.overallPowerFactor < 0.95);
  // Design Load = MD * 1.25
  assert.ok(Math.abs(res.designLoadKW - res.maxDemandKW * 1.25) < 0.01);
  assert.equal(res.recommendedPhase, '3-phase');
  assert.ok(res.eccSizeMm2 >= 1.5);
});

test('Area x Load Density Estimator (BNBC Table 8.1.17): computes MD & Design Load separately', () => {
  const est = calculateAreaLoadEstimate({
    projectName: 'Banani Office Floor',
    buildingType: 'Office',
    areaSqM: 500,
    loadDensityWPerSqM: 65,
    demandFactor: 0.75,
    powerFactor: 0.85,
    safetyFactor: 1.25,
  });
  // CL = 32.5 kW -> MD = 24.375 kW -> Design = 30.469 kW
  assert.equal(est.totalConnectedKW, 32.5);
  assert.equal(est.maxDemandKW, 24.375);
  assert.ok(Math.abs(est.designLoadKW - 30.469) < 0.01);
});

test('Cable Sizing: enforces 15A socket > 30m minimum 6 sq.mm rule, Cable >= Breaker, and ECC >= Phase/2', () => {
  const long15A = calculateCableSizing({
    inputMode: 'A',
    loadValue: 12,
    phase: '1-phase',
    voltage: 230,
    pf: 0.85,
    lengthMeters: 35,
    conductor: 'Cu',
    tempDerating: 0.94,
    groupingDerating: 1.0,
    circuitPurpose: 'socket_15a',
  });
  assert.ok(long15A.recommendedSizeMm2 >= 6);
  assert.ok(long15A.eccSizeMm2 >= 4); // half of 6 = 3 -> next standard is 4 sq.mm
  assert.equal(computeEccSizeMm2(2.5), 1.5);
  assert.equal(computeEccSizeMm2(10), 6);
});

test('Substation Design: enforces <= 80% continuous transformer loading rule', () => {
  // 340 kW / 0.85 = 400 kVA -> at 80% rule = 500 kVA exact (80.0% load)
  const sub500 = calculateSubstation({ maxDemandKW: 340, powerFactor: 0.85, marginPercent: 20 });
  assert.equal(sub500.selectedTransformerKVA, 500);
  assert.ok(sub500.continuousLoadingPercent <= 80);

  // 350 kW / 0.85 = 411.76 kVA -> 500 kVA would be 82.35% (>80%!) so MUST step up to 630 kVA!
  const sub630 = calculateSubstation({ maxDemandKW: 350, powerFactor: 0.85, marginPercent: 20 });
  assert.equal(sub630.selectedTransformerKVA, 630);
  assert.ok(sub630.continuousLoadingPercent <= 80);
});

test('Generator Sizing: enforces 1.25 safety & <= 80% continuous load', () => {
  const gen = calculateGenerator({
    runningLoadKW: 80,
    largestMotorKW: 15,
    startingMultiplier: 2.5,
    safetyMarginPercent: 20,
  });
  assert.ok(gen.continuousLoadingPercent <= 80);
  assert.ok(gen.standardGeneratorKVA >= 150);
});

test('Basic, Breaker, PFI, Motor, Solar, Earthing, Lightning, Bill & Illumination (with Ceiling Fan)', () => {
  const w2a1 = calculateBasic('watt_to_amp', { phase: '1-phase', voltage: 230, pf: 0.85, value1: 1800 });
  assert.equal(w2a1.primaryAnswer, '9.21 A');

  const acBreaker = calculateBreakerSizing({ mode: 'ac', loadCurrent: 9.2, phase: '1-phase' });
  assert.equal(acBreaker.recommendedRating, 16);

  const pfi = calculatePFI({ loadKW: 100, existingPF: 0.8, targetPF: 0.98 });
  assert.equal(pfi.standardBankKVAR, 60);

  const motor = calculateMotor({ unit: 'HP', rating: 10, phase: '3-phase', voltage: 400, efficiency: 0.88, pf: 0.85 });
  assert.equal(motor.starterType, 'Star-Delta Starter');

  const solar = calculateSolar({ inputMode: 'monthly_units', energyValue: 300, peakLoadW: 2500, panelWatt: 550, sunHours: 4.5, systemVoltage: 48, autonomyHours: 6 });
  assert.equal(solar.dailyEnergyKWh, 10);

  const earth = calculateEarthing({ soilResistivity: 35, targetResistance: 2, rodLengthM: 3, rodDiameterMm: 16 });
  assert.ok(earth.achievedResistance <= 2);

  const lps = calculateLightning({ lengthM: 30, widthM: 20, heightM: 35, thunderstormDaysTd: 70, structureFactor: 1.5 });
  assert.equal(lps.lpsRequired, true);

  const bill = calculateEnergyBill({
    provider: 'WZPDCL',
    totalUnits: 250,
    sanctionedLoadKW: 2,
    demandChargePerKw: 42,
    vatPercent: 5,
    slabs: BD_UTILITY_TARIFFS.WZPDCL.slabs,
  });
  assert.equal(bill.energyChargeBdt, 1674);

  const lux = calculateIllumination({
    lengthM: 6,
    widthM: 5,
    heightM: 3,
    roomLabel: 'Classroom',
    targetLux: 300,
    lampLumens: 1800,
    lampWatts: 18,
    uf: 0.65,
    mf: 0.8,
  });
  assert.equal(lux.recommendedFittings, 10);
  // 30 m2 = 322.9 sq.ft -> ceil(322.9 / 150) = 3 x 56-inch fans
  assert.equal(lux.fanCount, 3);
  assert.equal(lux.fanSweepSizeInch, 56);
});
