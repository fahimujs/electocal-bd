// ============================================================================
// SECTION 8 — Generator Fuel Cost Calculator (Bangladesh Diesel Gensets)
// Pure TypeScript — zero DOM/React dependencies (safe for node:test).
// ============================================================================

import { round2, round3 } from './calculations';

export type GeneratorLoadInputMode = 'direct_kw' | 'percent_loading';
export type FuelConsumptionMode = 'l_per_kwh' | 'l_per_hour_table';

export interface GeneratorFuelCurvePoints {
  lph25: number; // Litres/hour at 25% load
  lph50: number; // Litres/hour at 50% load
  lph75: number; // Litres/hour at 75% load
  lph100: number; // Litres/hour at 100% load
}

export interface GeneratorFuelInput {
  generatorKva: number;
  powerFactor: number; // Default 0.80
  loadMode: GeneratorLoadInputMode;
  directLoadKw: number; // Used in direct_kw mode (golden: 40 kW)
  loadingPercent: number; // Used in percent_loading mode (e.g., 75%)
  hoursPerDay: number; // Golden: 8 h/day
  daysPerMonth: number; // Default: 30 days/month
  dieselPriceBdtPerL: number; // Golden: 110 taka/L (editable + dated)
  dieselPriceDateLabel: string;
  consumptionMode: FuelConsumptionMode;
  litresPerKwhFactor: number; // Golden: 0.28 L/kWh (editable)
  curvePoints: GeneratorFuelCurvePoints; // Editable L/h table at 25/50/75/100%
  gridRateBdtPerKwh: number; // Editable grid comparison rate (default 9.10 BDT/kWh)
  serviceIntervalHours: number; // Default 250 hours (lube oil & filter change)
}

export interface GeneratorFuelResult {
  ratedGeneratorKw: number;
  effectiveLoadKw: number;
  loadingPercent: number;
  effectiveLitresPerKwh: number;
  litresPerHour: number;
  litresPerDay: number;
  litresPerMonth: number;
  kwhPerDay: number;
  kwhPerMonth: number;
  costPerHourBdt: number;
  costPerDayBdt: number;
  costPerMonthBdt: number;
  takaPerKwhGenerated: number;
  gridCostPerDayBdt: number;
  gridCostPerMonthBdt: number;
  extraCostPerDayBdt: number;
  extraCostPerMonthBdt: number;
  costMultiplierVsGrid: number;
  hoursPerMonth: number;
  daysUntilNextService: number;
  servicesPerMonth: number;
  loadingWarningEn: string | null;
  loadingWarningBn: string | null;
  maintenanceReminderEn: string;
  maintenanceReminderBn: string;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export interface GeneratorFuelValidationOutcome {
  valid: boolean;
  errorField?: string;
  errorMessage?: string;
}

export const DEFAULT_DIESEL_PRICE_LABEL =
  'Sample Bangladesh diesel rate (June 2026 — edit with current BPC / pump price)';

/**
 * Typical diesel generator L/hr consumption table (reference — always verify with OEM datasheet).
 * User can edit any of the 4 load points directly in the UI.
 */
export const TYPICAL_DIESEL_CURVES_BY_KVA: Record<number, GeneratorFuelCurvePoints> = {
  20: { lph25: 1.6, lph50: 2.8, lph75: 4.1, lph100: 5.4 },
  30: { lph25: 2.3, lph50: 4.1, lph75: 6.0, lph100: 7.9 },
  50: { lph25: 3.6, lph50: 6.4, lph75: 9.4, lph100: 12.6 },
  63: { lph25: 4.4, lph50: 7.8, lph75: 11.4, lph100: 15.2 },
  100: { lph25: 6.8, lph50: 12.1, lph75: 17.8, lph100: 23.6 },
  150: { lph25: 10.0, lph50: 17.8, lph75: 26.2, lph100: 34.8 },
  200: { lph25: 13.2, lph50: 23.5, lph75: 34.5, lph100: 46.0 },
  250: { lph25: 16.4, lph50: 29.2, lph75: 42.8, lph100: 57.0 },
  315: { lph25: 20.5, lph50: 36.5, lph75: 53.5, lph100: 71.5 },
  500: { lph25: 32.0, lph50: 57.5, lph75: 84.0, lph100: 112.0 },
};

export function getTypicalFuelCurveForKva(kva: number): GeneratorFuelCurvePoints {
  const safeKva = Math.max(5, kva);
  const exact = TYPICAL_DIESEL_CURVES_BY_KVA[safeKva];
  if (exact) return { ...exact };
  // Linear scaling from typical 100 kVA reference (editable by user)
  const scale = safeKva / 100;
  return {
    lph25: round2(6.8 * scale),
    lph50: round2(12.1 * scale),
    lph75: round2(17.8 * scale),
    lph100: round2(23.6 * scale),
  };
}

export function createDefaultGeneratorFuelInput(): GeneratorFuelInput {
  return {
    generatorKva: 63,
    powerFactor: 0.8,
    loadMode: 'direct_kw',
    directLoadKw: 40, // Matches Golden test: 40 kW
    loadingPercent: 79.37,
    hoursPerDay: 8, // Matches Golden test: 8 h/day
    daysPerMonth: 30,
    dieselPriceBdtPerL: 110, // Matches Golden test: 110 taka/L
    dieselPriceDateLabel: DEFAULT_DIESEL_PRICE_LABEL,
    consumptionMode: 'l_per_kwh',
    litresPerKwhFactor: 0.28, // Matches Golden test: 0.28 L/kWh
    curvePoints: getTypicalFuelCurveForKva(63),
    gridRateBdtPerKwh: 9.1,
    serviceIntervalHours: 250,
  };
}

/**
 * Piecewise-linear interpolation of L/hour from editable 25% / 50% / 75% / 100% curve points.
 */
export function interpolateLitresPerHourFromCurve(
  loadingPct: number,
  curve: GeneratorFuelCurvePoints
): number {
  const p = Math.max(0, Math.min(125, loadingPct));
  const lerp = (x0: number, y0: number, x1: number, y1: number, x: number) =>
    y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);

  if (p <= 25) {
    // At 0% no-load diesel gensets still consume ~35–45% of 25%-load fuel
    const noLoadLph = curve.lph25 * 0.45;
    return round2(lerp(0, noLoadLph, 25, curve.lph25, p));
  }
  if (p <= 50) return round2(lerp(25, curve.lph25, 50, curve.lph50, p));
  if (p <= 75) return round2(lerp(50, curve.lph50, 75, curve.lph75, p));
  return round2(lerp(75, curve.lph75, 100, curve.lph100, p));
}

export function validateGeneratorFuelInput(
  input: GeneratorFuelInput
): GeneratorFuelValidationOutcome {
  if (!Number.isFinite(input.generatorKva) || input.generatorKva <= 0 || input.generatorKva > 10000) {
    return {
      valid: false,
      errorField: 'Generator Rating (kVA)',
      errorMessage: 'Generator Rating (kVA) must be greater than 0 and at most 10,000 kVA.',
    };
  }
  if (!Number.isFinite(input.powerFactor) || input.powerFactor < 0.5 || input.powerFactor > 1.0) {
    return {
      valid: false,
      errorField: 'Generator Power Factor (PF)',
      errorMessage: 'Generator Power Factor (PF) must be between 0.50 and 1.00.',
    };
  }

  if (input.loadMode === 'direct_kw') {
    if (!Number.isFinite(input.directLoadKw) || input.directLoadKw <= 0 || input.directLoadKw > 10000) {
      return {
        valid: false,
        errorField: 'Running Load (kW)',
        errorMessage: 'Running Load (kW) must be greater than 0 and at most 10,000 kW.',
      };
    }
  } else {
    if (!Number.isFinite(input.loadingPercent) || input.loadingPercent <= 0 || input.loadingPercent > 110) {
      return {
        valid: false,
        errorField: 'Generator Loading (%)',
        errorMessage: 'Generator Loading (%) must be greater than 0% and at most 110%.',
      };
    }
  }

  if (!Number.isFinite(input.hoursPerDay) || input.hoursPerDay <= 0 || input.hoursPerDay > 24) {
    return {
      valid: false,
      errorField: 'Operating Hours / Day',
      errorMessage: 'Operating Hours / Day must be greater than 0 and at most 24 hours.',
    };
  }
  if (!Number.isFinite(input.daysPerMonth) || input.daysPerMonth <= 0 || input.daysPerMonth > 31) {
    return {
      valid: false,
      errorField: 'Operating Days / Month',
      errorMessage: 'Operating Days / Month must be greater than 0 and at most 31 days.',
    };
  }
  if (!Number.isFinite(input.dieselPriceBdtPerL) || input.dieselPriceBdtPerL <= 0 || input.dieselPriceBdtPerL > 1000) {
    return {
      valid: false,
      errorField: 'Diesel Price (BDT/L)',
      errorMessage: 'Diesel Price (BDT/L) must be greater than 0 and at most 1,000 BDT/L.',
    };
  }

  if (input.consumptionMode === 'l_per_kwh') {
    if (
      !Number.isFinite(input.litresPerKwhFactor) ||
      input.litresPerKwhFactor <= 0.05 ||
      input.litresPerKwhFactor > 1.5
    ) {
      return {
        valid: false,
        errorField: 'Fuel Consumption Factor (L/kWh)',
        errorMessage: 'Fuel Consumption Factor (L/kWh) must be between 0.05 and 1.50 L/kWh.',
      };
    }
  } else {
    const pts: [string, number][] = [
      ['25% Load L/h', input.curvePoints.lph25],
      ['50% Load L/h', input.curvePoints.lph50],
      ['75% Load L/h', input.curvePoints.lph75],
      ['100% Load L/h', input.curvePoints.lph100],
    ];
    for (const [label, v] of pts) {
      if (!Number.isFinite(v) || v <= 0 || v > 5000) {
        return {
          valid: false,
          errorField: label,
          errorMessage: `${label} must be greater than 0 and at most 5,000 L/h.`,
        };
      }
    }
  }

  if (!Number.isFinite(input.gridRateBdtPerKwh) || input.gridRateBdtPerKwh < 0 || input.gridRateBdtPerKwh > 200) {
    return {
      valid: false,
      errorField: 'Grid Electricity Rate (BDT/kWh)',
      errorMessage: 'Grid Electricity Rate (BDT/kWh) must be between 0 and 200 BDT/kWh.',
    };
  }
  if (!Number.isFinite(input.serviceIntervalHours) || input.serviceIntervalHours < 50 || input.serviceIntervalHours > 2000) {
    return {
      valid: false,
      errorField: 'Maintenance Service Interval (Hours)',
      errorMessage: 'Maintenance Service Interval must be between 50 and 2,000 hours.',
    };
  }

  return { valid: true };
}

export function calculateGeneratorFuel(input: GeneratorFuelInput): GeneratorFuelResult {
  const check = validateGeneratorFuelInput(input);
  if (!check.valid) {
    throw new Error(check.errorMessage || 'Invalid Generator Fuel input.');
  }

  const ratedGeneratorKw = round2(input.generatorKva * input.powerFactor);
  const effectiveLoadKw =
    input.loadMode === 'direct_kw'
      ? round2(input.directLoadKw)
      : round2((ratedGeneratorKw * input.loadingPercent) / 100);

  const loadingPercent =
    ratedGeneratorKw > 0 ? round2((effectiveLoadKw / ratedGeneratorKw) * 100) : 0;

  let litresPerHour: number;
  let effectiveLitresPerKwh: number;
  if (input.consumptionMode === 'l_per_kwh') {
    litresPerHour = round2(effectiveLoadKw * input.litresPerKwhFactor);
    effectiveLitresPerKwh = round3(input.litresPerKwhFactor);
  } else {
    litresPerHour = interpolateLitresPerHourFromCurve(loadingPercent, input.curvePoints);
    effectiveLitresPerKwh = effectiveLoadKw > 0 ? round3(litresPerHour / effectiveLoadKw) : 0;
  }

  const litresPerDay = round2(litresPerHour * input.hoursPerDay);
  const litresPerMonth = round2(litresPerDay * input.daysPerMonth);

  const kwhPerDay = round2(effectiveLoadKw * input.hoursPerDay);
  const kwhPerMonth = round2(kwhPerDay * input.daysPerMonth);

  const costPerHourBdt = round2(litresPerHour * input.dieselPriceBdtPerL);
  const costPerDayBdt = round2(litresPerDay * input.dieselPriceBdtPerL);
  const costPerMonthBdt = round2(litresPerMonth * input.dieselPriceBdtPerL);
  const takaPerKwhGenerated = kwhPerDay > 0 ? round2(costPerDayBdt / kwhPerDay) : 0;

  // Grid vs Generator comparison
  const gridCostPerDayBdt = round2(kwhPerDay * input.gridRateBdtPerKwh);
  const gridCostPerMonthBdt = round2(kwhPerMonth * input.gridRateBdtPerKwh);
  const extraCostPerDayBdt = round2(costPerDayBdt - gridCostPerDayBdt);
  const extraCostPerMonthBdt = round2(costPerMonthBdt - gridCostPerMonthBdt);
  const costMultiplierVsGrid =
    input.gridRateBdtPerKwh > 0 ? round2(takaPerKwhGenerated / input.gridRateBdtPerKwh) : 0;

  // Maintenance reminder
  const hoursPerMonth = round2(input.hoursPerDay * input.daysPerMonth);
  const daysUntilNextService = Math.max(1, Math.floor(input.serviceIntervalHours / input.hoursPerDay));
  const servicesPerMonth = round2(hoursPerMonth / input.serviceIntervalHours);

  let loadingWarningEn: string | null = null;
  let loadingWarningBn: string | null = null;
  if (loadingPercent > 100) {
    loadingWarningEn = `OVERLOAD ALERT: Running load (${effectiveLoadKw} kW) exceeds rated generator capacity (${ratedGeneratorKw} kW @ ${input.generatorKva} kVA, PF ${input.powerFactor}). Increase generator kVA rating or shed non-essential loads.`;
    loadingWarningBn = `ওভারলোড সতর্কতা: চলমান লোড (${effectiveLoadKw} kW) জেনারেটরের সর্বোচ্চ ক্ষমতা (${ratedGeneratorKw} kW) অতিক্রম করেছে! বড় জেনারেটর নিন বা অপ্রয়োজনীয় লোড কমান।`;
  } else if (loadingPercent > 80) {
    loadingWarningEn = `HIGH LOADING (${loadingPercent}%): Typical continuous operation should stay ≤ 80% of prime rating for longevity and motor-starting headroom.`;
    loadingWarningBn = `উচ্চ লোডিং (${loadingPercent}%): জেনারেটরের দীর্ঘায়ুর জন্য একটানা লোড সাধারণত ৮০%-এর নিচে রাখা নিরাপদ।`;
  } else if (loadingPercent < 30) {
    loadingWarningEn = `LOW LOAD / WET-STACKING WARNING (${loadingPercent}%): Running a diesel genset below 30% load wastes fuel per kWh and causes carbon wet-stacking in the exhaust.`;
    loadingWarningBn = `কম লোড সতর্কতা (${loadingPercent}%): ৩০%-এর কম লোডে ডিজেল জেনারেটর চালালে প্রতি ইউনিটে তেল বেশি পোড়ে এবং ইঞ্জিনে কার্বন (wet-stacking) জমে।`;
  }

  const maintenanceReminderEn = `Maintenance Reminder (Typical OEM practice — verify engine manual): At ${input.hoursPerDay} h/day (${hoursPerMonth} h/month), change engine lube oil, oil filter, and fuel filter every ${input.serviceIntervalHours} hours (~every ${daysUntilNextService} operating days; ${servicesPerMonth} service/month). Also inspect coolant, air filter, radiator fins, and cranking battery weekly.`;
  const maintenanceReminderBn = `মেইনটেন্যান্স রিমাইন্ডার (ইঞ্জিন ম্যানুয়াল দেখে নিশ্চিত হোন): দৈনিক ${input.hoursPerDay} ঘণ্টা (${hoursPerMonth} ঘণ্টা/মাস) চালালে প্রতি ${input.serviceIntervalHours} ঘণ্টা পরপর (প্রায় প্রতি ${daysUntilNextService} দিন পর) ইঞ্জিন অয়েল, অয়েল ফিল্টার ও ফুয়েল ফিল্টার পরিবর্তন করুন। সাপ্তাহিক কুল্যান্ট, এয়ার ফিল্টার ও ব্যাটারি চেক করুন।`;

  const formulaUsed =
    input.consumptionMode === 'l_per_kwh'
      ? 'L/h = Load kW × (L/kWh)  |  L/day = L/h × h/day  |  Cost/day = L/day × Price  |  BDT/kWh = Cost/day / (kW × h/day)'
      : 'L/h = Interpolated Curve(Load %)  |  L/day = L/h × h/day  |  Cost/day = L/day × Price  |  BDT/kWh = Cost/day / (kW × h/day)';

  const steps: string[] = [
    `1. Rated Generator Active Capacity = ${input.generatorKva} kVA × PF ${input.powerFactor} = ${ratedGeneratorKw} kW | Running Load = ${effectiveLoadKw} kW (${loadingPercent}% load)`,
    input.consumptionMode === 'l_per_kwh'
      ? `2. Hourly Fuel Consumption = ${effectiveLoadKw} kW × ${input.litresPerKwhFactor} L/kWh = ${litresPerHour} L/hour`
      : `2. Hourly Fuel Consumption (Interpolated from editable ${input.generatorKva} kVA table @ ${loadingPercent}%) = ${litresPerHour} L/hour (Effective ${effectiveLitresPerKwh} L/kWh)`,
    `3. Daily Fuel Consumption = ${litresPerHour} L/h × ${input.hoursPerDay} h/day = ${litresPerDay} L/day`,
    `4. Monthly Fuel Consumption = ${litresPerDay} L/day × ${input.daysPerMonth} days = ${litresPerMonth} L/month`,
    `5. Daily Fuel Cost = ${litresPerDay} L/day × ৳${input.dieselPriceBdtPerL}/L = ৳${costPerDayBdt.toFixed(2)}/day`,
    `6. Monthly Fuel Cost = ${litresPerMonth} L/month × ৳${input.dieselPriceBdtPerL}/L = ৳${costPerMonthBdt.toFixed(2)}/month`,
    `7. Generation Cost per kWh = ৳${costPerDayBdt.toFixed(2)} / (${effectiveLoadKw} kW × ${input.hoursPerDay} h = ${kwhPerDay} kWh) = ৳${takaPerKwhGenerated.toFixed(2)}/kWh`,
    `8. Grid Comparison (@ ৳${input.gridRateBdtPerKwh}/kWh): Grid = ৳${gridCostPerDayBdt.toFixed(2)}/day (৳${gridCostPerMonthBdt.toFixed(2)}/mo) → Generator costs ৳${extraCostPerDayBdt.toFixed(2)}/day more (${costMultiplierVsGrid}× grid rate)`,
  ];

  const recommendationEn = `At ${effectiveLoadKw} kW for ${input.hoursPerDay} h/day (${input.daysPerMonth} d/mo), your diesel generator uses ${litresPerDay} L/day (${litresPerMonth} L/month), costing ৳${costPerDayBdt.toFixed(2)}/day (৳${costPerMonthBdt.toFixed(2)}/month) or ৳${takaPerKwhGenerated.toFixed(2)}/kWh — ${costMultiplierVsGrid}× the entered grid tariff of ৳${input.gridRateBdtPerKwh}/kWh. Note: excludes lube oil, filters, and operator costs.`;

  const recommendationBn = `${effectiveLoadKw} kW লোডে দৈনিক ${input.hoursPerDay} ঘণ্টা চালালে জেনারেটরে দিনে ${litresPerDay} লিটার (মাসে ${litresPerMonth} লিটার) ডিজেল লাগবে। দৈনিক তেল খরচ ৳${costPerDayBdt.toFixed(2)} (মাসে ৳${costPerMonthBdt.toFixed(2)}) এবং প্রতি ইউনিট (kWh) উৎপাদন খরচ ৳${takaPerKwhGenerated.toFixed(2)}, যা গ্রিড বিদ্যুতের (৳${input.gridRateBdtPerKwh}) চেয়ে ${costMultiplierVsGrid} গুণ।`;

  return {
    ratedGeneratorKw,
    effectiveLoadKw,
    loadingPercent,
    effectiveLitresPerKwh,
    litresPerHour,
    litresPerDay,
    litresPerMonth,
    kwhPerDay,
    kwhPerMonth,
    costPerHourBdt,
    costPerDayBdt,
    costPerMonthBdt,
    takaPerKwhGenerated,
    gridCostPerDayBdt,
    gridCostPerMonthBdt,
    extraCostPerDayBdt,
    extraCostPerMonthBdt,
    costMultiplierVsGrid,
    hoursPerMonth,
    daysUntilNextService,
    servicesPerMonth,
    loadingWarningEn,
    loadingWarningBn,
    maintenanceReminderEn,
    maintenanceReminderBn,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}
