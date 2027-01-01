// ============================================================================
// Bangladesh Electricity Bill Calculation Engine (Audited & Configurable)
// Pure TypeScript — zero DOM/React dependencies (safe for node:test).
// ============================================================================

export type BillUtilityId = 'DESCO' | 'DPDC' | 'NESCO' | 'BREB' | 'BPDB' | 'WZPDCL';

export type ConsumerCategory =
  | 'Residential'
  | 'Commercial'
  | 'Industrial'
  | 'Educational'
  | 'Religious'
  | 'Other';

export type BillingType = 'postpaid' | 'prepaid';

export type BillCalcMode = 'appliances' | 'direct_units';

export type DirectEntrySubMode = 'total_units' | 'meter_reading';

export type VatBaseMode =
  | 'energy_plus_demand'
  | 'energy_only'
  | 'energy_demand_meter_fixed'
  | 'all_before_late_fee';

export type PrepaidVatMethod = 'tax_inclusive_recharge' | 'percent_of_recharge' | 'on_billed_energy';

export interface EditableTariffSlab {
  id: string;
  label: string;
  minUnit: number; // Exclusive lower bound after slab 0 (e.g. 0, 75, 200, 300, 400, 600)
  maxUnit: number | null; // Inclusive upper bound (null = infinity)
  rateBdt: number;
}

export interface TariffMetadata {
  isDemoTariff: boolean;
  effectiveDate: string;
  lastUpdatedDate: string;
  sourceReference: string;
  customProfileName?: string;
}

export interface TariffPresetConfig {
  utility: BillUtilityId;
  category: ConsumerCategory;
  demandChargePerKw: number;
  meterRentBdt: number;
  fixedChargeBdt: number;
  serviceChargeBdt: number;
  vatPercent: number;
  vatBaseMode: VatBaseMode;
  lifelineEnabled: boolean;
  lifelineMaxUnits: number;
  lifelineRateBdt: number;
  metadata: TariffMetadata;
  slabs: EditableTariffSlab[];
}

export interface SavedCustomTariff extends TariffPresetConfig {
  id: string;
  name: string;
  savedAt: string;
}

export interface BillApplianceItem {
  id: string;
  name: string;
  watts: number;
  qty: number;
  hoursPerDay: number;
  daysPerMonth: number;
  dutyCyclePercent: number; // 1–100 (%)
  isDemoAssumption?: boolean;
  note?: string;
}

export interface AppliancePreset {
  key: string;
  label: string;
  defaultWatts: number;
  defaultQty: number;
  defaultHoursPerDay: number;
  defaultDaysPerMonth: number;
  defaultDutyCyclePercent: number;
  note: string;
}

export interface PrepaidConfig {
  rechargeAmountBdt: number;
  previousBalanceBdt: number;
  deductDemandCharge: boolean;
  deductMeterRent: boolean;
  deductFixedAndService: boolean;
  vatMethod: PrepaidVatMethod;
}

export interface MonthlyComparisonInput {
  enabled: boolean;
  previousMonthUnits: number | null;
  previousMonthBillBdt: number | null;
}

export interface ElectricityBillInput {
  projectOrConsumerName: string;
  utility: BillUtilityId;
  category: ConsumerCategory;
  customCategoryName?: string;
  billingType: BillingType;
  calcMode: BillCalcMode;
  directSubMode: DirectEntrySubMode;
  billingPeriodDays: number;

  // Mode A: Appliances
  appliances: BillApplianceItem[];

  // Mode B: Direct Units or Meter Readings
  directTotalUnits: number;
  previousMeterReading: number;
  currentMeterReading: number;
  allowMeterRollover: boolean;
  meterMaxReading: number; // e.g., 100000 for 5-digit meter (00000–99999)

  // Tariff & Charges
  sanctionedLoadKW: number;
  demandChargePerKw: number;
  meterRentBdt: number;
  fixedChargeBdt: number;
  serviceChargeBdt: number;
  vatPercent: number;
  vatBaseMode: VatBaseMode;
  latePaymentFeeBdt: number;
  otherChargesBdt: number;
  lifelineEnabled?: boolean;
  lifelineMaxUnits?: number;
  lifelineRateBdt?: number;
  slabs: EditableTariffSlab[];
  tariffMetadata: TariffMetadata;

  // Prepaid & Comparison
  prepaid: PrepaidConfig;
  comparison: MonthlyComparisonInput;
}

export interface ApplianceComputedRow extends BillApplianceItem {
  monthlyUnitsExact: number;
  monthlyUnits: number;
  sharePercent: number;
}

export interface SlabBreakdownItem {
  id: string;
  label: string;
  rangeText: string;
  unitsInSlab: number;
  rateBdt: number;
  amountExact: number;
  amountBdt: number;
}

export interface PrepaidBreakdownResult {
  rechargeAmountBdt: number;
  previousBalanceBdt: number;
  demandDeductionBdt: number;
  meterRentDeductionBdt: number;
  fixedServiceDeductionBdt: number;
  vatDeductionBdt: number;
  otherDeductionBdt: number;
  totalDeductionsBdt: number;
  netRechargeCreditBdt: number;
  estimatedUsableBalanceBdt: number;
  estimatedUnitsCoveredByBalance: number;
  estimatedDaysCoveredByBalance: number | null;
  balanceShortfallOrSurplusBdt: number;
  vatMethodLabel: string;
  deductionFormulaText: string;
}

export interface MonthlyComparisonResult {
  enabled: boolean;
  currentUnits: number;
  previousUnits: number;
  unitDiff: number;
  unitDiffPercent: number | null;
  currentBillBdt: number;
  previousBillBdt: number;
  billDiffBdt: number;
  billDiffPercent: number | null;
}

export interface ElectricityBillReport {
  isValid: boolean;
  validationErrors: string[];
  warnings: string[];

  projectOrConsumerName: string;
  utility: BillUtilityId;
  utilityFullName: string;
  category: ConsumerCategory;
  categoryDisplayName: string;
  billingType: BillingType;
  calcMode: BillCalcMode;
  directSubMode: DirectEntrySubMode;
  billingPeriodDays: number;
  meterRolloverApplied: boolean;
  previousMeterReading: number;
  currentMeterReading: number;
  meterMaxReading: number;

  // Core 7 Dashboard Values
  totalMonthlyUnits: number;
  energyChargeBdt: number;
  demandChargeBdt: number;
  vatBdt: number;
  meterRentAndOtherChargesBdt: number;
  estimatedMonthlyBillBdt: number;
  averageCostPerUnitBdt: number;

  // Granular Charge Components
  sanctionedLoadKW: number;
  demandChargePerKw: number;
  meterRentBdt: number;
  fixedChargeBdt: number;
  serviceChargeBdt: number;
  latePaymentFeeBdt: number;
  otherChargesBdt: number;
  vatPercent: number;
  vatBaseMode: VatBaseMode;
  vatBaseAmountBdt: number;
  vatFormulaText: string;

  // Detailed Breakdowns
  lifelineApplied: boolean;
  lifelineMaxUnits: number;
  lifelineRateBdt: number;
  appliances: ApplianceComputedRow[];
  slabBreakdown: SlabBreakdownItem[];
  tariffMetadata: TariffMetadata;
  prepaidResult: PrepaidBreakdownResult | null;
  comparisonResult: MonthlyComparisonResult | null;

  // Study / Audit Summaries
  formulaSummary: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

export const BD_UTILITY_INFO: Record<
  BillUtilityId,
  { shortName: string; fullName: string; regionNote: string }
> = {
  DESCO: {
    shortName: 'DESCO',
    fullName: 'DESCO — Dhaka Electric Supply Company Ltd.',
    regionNote: 'Northern Dhaka & Tongi',
  },
  DPDC: {
    shortName: 'DPDC',
    fullName: 'DPDC — Dhaka Power Distribution Company Ltd.',
    regionNote: 'Central & Southern Dhaka, Narayanganj',
  },
  NESCO: {
    shortName: 'NESCO',
    fullName: 'NESCO — Northern Electricity Supply Company PLC',
    regionNote: 'Rajshahi & Rangpur Divisions',
  },
  BREB: {
    shortName: 'BREB / Palli Bidyut',
    fullName: 'BREB / Palli Bidyut — Bangladesh Rural Electrification Board',
    regionNote: 'Rural & Semi-Urban PBS Areas Nationwide',
  },
  BPDB: {
    shortName: 'BPDB',
    fullName: 'BPDB — Bangladesh Power Development Board',
    regionNote: 'Chattogram, Sylhet, Cumilla, Mymensingh Urban Areas',
  },
  WZPDCL: {
    shortName: 'WZPDCL',
    fullName: 'WZPDCL — West Zone Power Distribution Company Ltd.',
    regionNote: 'Khulna, Barishal & Greater Faridpur Urban Areas',
  },
};

export const CONSUMER_CATEGORIES: { id: ConsumerCategory; label: string; bnLabel: string }[] = [
  { id: 'Residential', label: 'Residential / Domestic (LT-A)', bnLabel: 'আবাসিক' },
  { id: 'Commercial', label: 'Commercial & Office (LT-E)', bnLabel: 'বাণিজ্যিক ও অফিস' },
  { id: 'Industrial', label: 'Small / Medium Industrial (LT-C1)', bnLabel: 'শিল্প কারখানা' },
  { id: 'Educational', label: 'Educational Institution (LT-D1)', bnLabel: 'শিক্ষা প্রতিষ্ঠান' },
  { id: 'Religious', label: 'Religious / Charitable Institution (LT-D1)', bnLabel: 'ধর্মীয় / দাতব্য প্রতিষ্ঠান' },
  { id: 'Other', label: 'Other / Custom Category', bnLabel: 'অন্যান্য (কাস্টম)' },
];

export const VAT_BASE_OPTIONS: { id: VatBaseMode; label: string; formulaDesc: string }[] = [
  {
    id: 'energy_plus_demand',
    label: 'Energy Charge + Demand Charge (Default)',
    formulaDesc: 'VAT = (Energy Charge + Demand Charge) × VAT%',
  },
  {
    id: 'energy_only',
    label: 'Energy Charge Only',
    formulaDesc: 'VAT = Energy Charge × VAT%',
  },
  {
    id: 'energy_demand_meter_fixed',
    label: 'Energy + Demand + Meter Rent + Fixed + Service',
    formulaDesc: 'VAT = (Energy + Demand + Meter Rent + Fixed + Service) × VAT%',
  },
  {
    id: 'all_before_late_fee',
    label: 'All Charges Before Late Fee',
    formulaDesc: 'VAT = (Energy + Demand + Meter Rent + Fixed + Service + Other) × VAT%',
  },
];

export function formatSlabLabel(minUnit: number, maxUnit: number | null, index: number): string {
  const from = index === 0 ? minUnit : minUnit + 1;
  if (maxUnit === null) return `${from}+ Units`;
  return `${from}–${maxUnit} Units`;
}

// BERC Residential LT-A Progressive Slabs (Effective June 2026 billing month — all rates user-editable)
// Lifeline rule (0–50 total units = ৳4.63/unit for all units) is handled explicitly in calculateElectricityBillAudit.
export function createDemoResidentialSlabs(): EditableTariffSlab[] {
  return [
    { id: 's1', label: '0–75 Units', minUnit: 0, maxUnit: 75, rateBdt: 5.26 },
    { id: 's2', label: '76–200 Units', minUnit: 75, maxUnit: 200, rateBdt: 8.50 },
    { id: 's3', label: '201–300 Units', minUnit: 200, maxUnit: 300, rateBdt: 9.10 },
    { id: 's4', label: '301–400 Units', minUnit: 300, maxUnit: 400, rateBdt: 9.62 },
    { id: 's5', label: '401–600 Units', minUnit: 400, maxUnit: 600, rateBdt: 15.01 },
    { id: 's6', label: '601+ Units', minUnit: 600, maxUnit: null, rateBdt: 17.35 },
  ];
}

export function getDemoTariffPreset(
  utility: BillUtilityId,
  category: ConsumerCategory
): TariffPresetConfig {
  const residentialMeta: TariffMetadata = {
    isDemoTariff: false,
    effectiveDate: 'June 2026 billing month',
    lastUpdatedDate: '2026-06-01',
    sourceReference: `BERC Retail Electricity Tariff — Residential LT-A (${utility}, June 2026 — user-editable)`,
  };

  const nonResMeta: TariffMetadata = {
    isDemoTariff: false,
    effectiveDate: 'June 2026 Reference (Editable)',
    lastUpdatedDate: '2026-06-01',
    sourceReference: `Typical practice / BERC ${utility} reference — verify latest official BERC retail order & edit rates as needed`,
  };

  if (category === 'Residential') {
    return {
      utility,
      category,
      demandChargePerKw: 42,
      meterRentBdt: 0,
      fixedChargeBdt: 0,
      serviceChargeBdt: 0,
      vatPercent: 5,
      vatBaseMode: 'energy_plus_demand',
      lifelineEnabled: true,
      lifelineMaxUnits: 50,
      lifelineRateBdt: 4.63,
      metadata: residentialMeta,
      slabs: createDemoResidentialSlabs(),
    };
  }

  if (category === 'Commercial') {
    return {
      utility,
      category,
      demandChargePerKw: 90,
      meterRentBdt: 0,
      fixedChargeBdt: 0,
      serviceChargeBdt: 0,
      vatPercent: 5,
      vatBaseMode: 'energy_plus_demand',
      lifelineEnabled: false,
      lifelineMaxUnits: 50,
      lifelineRateBdt: 4.63,
      metadata: nonResMeta,
      slabs: [
        { id: 'c1', label: 'All Units (Flat Commercial LT-E — Editable)', minUnit: 0, maxUnit: null, rateBdt: 13.01 },
      ],
    };
  }

  if (category === 'Industrial') {
    return {
      utility,
      category,
      demandChargePerKw: 70,
      meterRentBdt: 0,
      fixedChargeBdt: 0,
      serviceChargeBdt: 0,
      vatPercent: 5,
      vatBaseMode: 'energy_plus_demand',
      lifelineEnabled: false,
      lifelineMaxUnits: 50,
      lifelineRateBdt: 4.63,
      metadata: nonResMeta,
      slabs: [
        { id: 'i1', label: 'All Units (Flat Small Industry LT-C1 — Editable)', minUnit: 0, maxUnit: null, rateBdt: 10.76 },
      ],
    };
  }

  if (category === 'Educational' || category === 'Religious') {
    return {
      utility,
      category,
      demandChargePerKw: 42,
      meterRentBdt: 0,
      fixedChargeBdt: 0,
      serviceChargeBdt: 0,
      vatPercent: 5,
      vatBaseMode: 'energy_plus_demand',
      lifelineEnabled: false,
      lifelineMaxUnits: 50,
      lifelineRateBdt: 4.63,
      metadata: nonResMeta,
      slabs: [
        {
          id: 'ed1',
          label: 'All Units (Institutional LT-D1 — Editable)',
          minUnit: 0,
          maxUnit: null,
          rateBdt: 7.55,
        },
      ],
    };
  }

  // Other / Custom
  return {
    utility,
    category: 'Other',
    demandChargePerKw: 42,
    meterRentBdt: 0,
    fixedChargeBdt: 0,
    serviceChargeBdt: 0,
    vatPercent: 5,
    vatBaseMode: 'energy_plus_demand',
    lifelineEnabled: false,
    lifelineMaxUnits: 50,
    lifelineRateBdt: 4.63,
    metadata: {
      ...nonResMeta,
      sourceReference: `Custom Schedule — Enter your applicable ${utility} / BERC tariff`,
    },
    slabs: createDemoResidentialSlabs(),
  };
}

// 12 Practical Bangladesh Appliance Presets (realistic duty cycles for presets)
export const APPLIANCE_PRESETS: AppliancePreset[] = [
  {
    key: 'ac',
    label: 'Air Conditioner (1.5 Ton Inverter)',
    defaultWatts: 1500,
    defaultQty: 1,
    defaultHoursPerDay: 8,
    defaultDaysPerMonth: 30,
    defaultDutyCyclePercent: 65,
    note: 'Compressor cycles ~65% after room cools; set 100% for continuous full-load estimate.',
  },
  {
    key: 'refrigerator',
    label: 'Refrigerator (Double Door)',
    defaultWatts: 150,
    defaultQty: 1,
    defaultHoursPerDay: 24,
    defaultDaysPerMonth: 30,
    defaultDutyCyclePercent: 45,
    note: 'Typical compressor duty cycle is 40%–55% over 24 hours.',
  },
  {
    key: 'ceiling_fan',
    label: 'Ceiling Fan (AC Motor)',
    defaultWatts: 75,
    defaultQty: 3,
    defaultHoursPerDay: 12,
    defaultDaysPerMonth: 30,
    defaultDutyCyclePercent: 100,
    note: 'BLDC ceiling fans typically draw 28–35W instead of 75–80W.',
  },
  {
    key: 'led_bulb',
    label: 'LED Bulb (15W)',
    defaultWatts: 15,
    defaultQty: 6,
    defaultHoursPerDay: 6,
    defaultDaysPerMonth: 30,
    defaultDutyCyclePercent: 100,
    note: 'Continuous lighting load while switched on.',
  },
  {
    key: 'tv',
    label: 'LED / Smart TV (43")',
    defaultWatts: 85,
    defaultQty: 1,
    defaultHoursPerDay: 5,
    defaultDaysPerMonth: 30,
    defaultDutyCyclePercent: 100,
    note: 'Average active viewing power.',
  },
  {
    key: 'washing_machine',
    label: 'Washing Machine (Automatic)',
    defaultWatts: 500,
    defaultQty: 1,
    defaultHoursPerDay: 1,
    defaultDaysPerMonth: 20,
    defaultDutyCyclePercent: 70,
    note: 'Motor + spin cycle average duty (~70% without hot-water heater).',
  },
  {
    key: 'water_pump',
    label: 'Water Pump (1 HP / 0.75 kW)',
    defaultWatts: 750,
    defaultQty: 1,
    defaultHoursPerDay: 1,
    defaultDaysPerMonth: 30,
    defaultDutyCyclePercent: 100,
    note: 'Overhead tank filling pump.',
  },
  {
    key: 'computer',
    label: 'Desktop Computer / Laptop + Monitor',
    defaultWatts: 150,
    defaultQty: 1,
    defaultHoursPerDay: 6,
    defaultDaysPerMonth: 26,
    defaultDutyCyclePercent: 85,
    note: 'Typical office/home workstation average load.',
  },
  {
    key: 'iron',
    label: 'Electric Iron',
    defaultWatts: 1200,
    defaultQty: 1,
    defaultHoursPerDay: 0.5,
    defaultDaysPerMonth: 20,
    defaultDutyCyclePercent: 60,
    note: 'Thermostat cycles heating element ~60% during ironing.',
  },
  {
    key: 'rice_cooker',
    label: 'Electric Rice Cooker',
    defaultWatts: 700,
    defaultQty: 1,
    defaultHoursPerDay: 1,
    defaultDaysPerMonth: 30,
    defaultDutyCyclePercent: 75,
    note: 'High power during cooking, low during warm mode.',
  },
  {
    key: 'electric_heater',
    label: 'Electric Water Heater (Geyser 30L)',
    defaultWatts: 2000,
    defaultQty: 1,
    defaultHoursPerDay: 1,
    defaultDaysPerMonth: 30,
    defaultDutyCyclePercent: 70,
    note: 'Thermostat cuts off once target temperature is reached.',
  },
  {
    key: 'custom',
    label: 'Custom Appliance',
    defaultWatts: 100,
    defaultQty: 1,
    defaultHoursPerDay: 4,
    defaultDaysPerMonth: 30,
    defaultDutyCyclePercent: 100,
    note: 'Enter custom wattage, runtime, and duty cycle.',
  },
];

// Verification / Regression Demo Home Appliances (exact 513 kWh case)
export function createDemoHomeAppliances(): BillApplianceItem[] {
  return [
    {
      id: 'demo_ac',
      name: 'AC 1.5 Ton',
      watts: 1800,
      qty: 1,
      hoursPerDay: 6,
      daysPerMonth: 30,
      dutyCyclePercent: 100,
      isDemoAssumption: true,
      note: 'Demo continuous load assumption (100% duty)',
    },
    {
      id: 'demo_fan',
      name: 'Ceiling Fan',
      watts: 80,
      qty: 3,
      hoursPerDay: 12,
      daysPerMonth: 30,
      dutyCyclePercent: 100,
    },
    {
      id: 'demo_led',
      name: 'LED Bulb (15W)',
      watts: 15,
      qty: 6,
      hoursPerDay: 6,
      daysPerMonth: 30,
      dutyCyclePercent: 100,
    },
    {
      id: 'demo_fridge',
      name: 'Refrigerator (120W Avg · 100% Demo Assumption)',
      watts: 120,
      qty: 1,
      hoursPerDay: 24,
      daysPerMonth: 30,
      dutyCyclePercent: 100,
      isDemoAssumption: true,
      note: 'Assumes 120W continuous equivalent (100% duty) for demo verification; real compressors cycle ~40–55%.',
    },
  ];
}

export function createDefaultBillInput(): ElectricityBillInput {
  const preset = getDemoTariffPreset('DESCO', 'Residential');
  return {
    projectOrConsumerName: 'Demo Residential Flat (DESCO)',
    utility: 'DESCO',
    category: 'Residential',
    customCategoryName: '',
    billingType: 'postpaid',
    calcMode: 'appliances',
    directSubMode: 'total_units',
    billingPeriodDays: 30,
    appliances: createDemoHomeAppliances(),
    directTotalUnits: 513,
    previousMeterReading: 12450,
    currentMeterReading: 12963,
    allowMeterRollover: false,
    meterMaxReading: 100000,
    sanctionedLoadKW: 2,
    demandChargePerKw: preset.demandChargePerKw,
    meterRentBdt: preset.meterRentBdt,
    fixedChargeBdt: preset.fixedChargeBdt,
    serviceChargeBdt: preset.serviceChargeBdt,
    vatPercent: preset.vatPercent,
    vatBaseMode: preset.vatBaseMode,
    latePaymentFeeBdt: 0,
    otherChargesBdt: 0,
    lifelineEnabled: preset.lifelineEnabled,
    lifelineMaxUnits: preset.lifelineMaxUnits,
    lifelineRateBdt: preset.lifelineRateBdt,
    slabs: preset.slabs,
    tariffMetadata: preset.metadata,
    prepaid: {
      rechargeAmountBdt: 5000,
      previousBalanceBdt: 200,
      deductDemandCharge: true,
      deductMeterRent: true,
      deductFixedAndService: true,
      vatMethod: 'tax_inclusive_recharge',
    },
    comparison: {
      enabled: false,
      previousMonthUnits: 460,
      previousMonthBillBdt: 3980,
    },
  };
}

/**
 * Progressive slab calculation.
 * Never applies the highest slab rate to all consumed units.
 */
export function calculateProgressiveSlabs(
  totalUnits: number,
  rawSlabs: EditableTariffSlab[]
): { breakdown: SlabBreakdownItem[]; energyChargeExact: number } {
  const safeUnits = Math.max(0, totalUnits);
  const sorted = [...rawSlabs].sort((a, b) => a.minUnit - b.minUnit);

  let remaining = safeUnits;
  let energyChargeExact = 0;
  const breakdown: SlabBreakdownItem[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const slab = sorted[i];
    if (remaining <= 0) break;

    const capacity =
      slab.maxUnit === null
        ? remaining
        : Math.max(0, slab.maxUnit - slab.minUnit);

    const unitsInSlab = Math.min(remaining, capacity);
    if (unitsInSlab <= 0) continue;

    const amountExact = unitsInSlab * Math.max(0, slab.rateBdt);
    energyChargeExact += amountExact;

    const rangeText = formatSlabLabel(slab.minUnit, slab.maxUnit, i);
    breakdown.push({
      id: slab.id,
      label: slab.label || rangeText,
      rangeText,
      unitsInSlab: round2(unitsInSlab),
      rateBdt: slab.rateBdt,
      amountExact,
      amountBdt: round2(amountExact),
    });

    remaining -= unitsInSlab;
  }

  // If user configured bounded slabs that don't cover all units, price overflow at last slab rate
  if (remaining > 0.0001 && sorted.length > 0) {
    const last = sorted[sorted.length - 1];
    const amountExact = remaining * Math.max(0, last.rateBdt);
    energyChargeExact += amountExact;
    breakdown.push({
      id: `${last.id}_overflow`,
      label: `Above ${last.maxUnit ?? last.minUnit} Units (Overflow at Last Slab Rate)`,
      rangeText: `${(last.maxUnit ?? last.minUnit) + 1}+ Units`,
      unitsInSlab: round2(remaining),
      rateBdt: last.rateBdt,
      amountExact,
      amountBdt: round2(amountExact),
    });
  }

  return { breakdown, energyChargeExact };
}

/**
 * Inverse progressive slab solver: estimates how many kWh a given usable BDT energy budget can purchase.
 */
export function estimateUnitsForBudget(
  usableEnergyBudgetBdt: number,
  rawSlabs: EditableTariffSlab[]
): number {
  let budgetLeft = Math.max(0, usableEnergyBudgetBdt);
  if (budgetLeft <= 0 || rawSlabs.length === 0) return 0;

  const sorted = [...rawSlabs].sort((a, b) => a.minUnit - b.minUnit);
  let purchasedUnits = 0;

  for (let i = 0; i < sorted.length; i++) {
    const slab = sorted[i];
    const rate = Math.max(0.01, slab.rateBdt);
    if (budgetLeft <= 0) break;

    if (slab.maxUnit === null) {
      purchasedUnits += budgetLeft / rate;
      budgetLeft = 0;
      break;
    }

    const capacity = Math.max(0, slab.maxUnit - slab.minUnit);
    const maxCostForSlab = capacity * rate;
    if (budgetLeft >= maxCostForSlab) {
      purchasedUnits += capacity;
      budgetLeft -= maxCostForSlab;
    } else {
      purchasedUnits += budgetLeft / rate;
      budgetLeft = 0;
    }
  }

  if (budgetLeft > 0 && sorted.length > 0) {
    const lastRate = Math.max(0.01, sorted[sorted.length - 1].rateBdt);
    purchasedUnits += budgetLeft / lastRate;
  }

  return round2(purchasedUnits);
}

/**
 * Main Audited Electricity Bill Calculation Engine.
 */
export function calculateElectricityBillAudit(input: ElectricityBillInput): ElectricityBillReport {
  const validationErrors: string[] = [];
  const warnings: string[] = [];

  const utilityMeta = BD_UTILITY_INFO[input.utility] ?? BD_UTILITY_INFO.DESCO;
  const categoryObj = CONSUMER_CATEGORIES.find((c) => c.id === input.category);
  const categoryDisplayName =
    input.category === 'Other' && input.customCategoryName?.trim()
      ? input.customCategoryName.trim()
      : categoryObj?.label ?? input.category;

  const billingPeriodDays = Number.isFinite(input.billingPeriodDays) && input.billingPeriodDays > 0
    ? input.billingPeriodDays
    : 30;

  if (!Number.isFinite(input.sanctionedLoadKW) || input.sanctionedLoadKW < 0) {
    validationErrors.push('Sanctioned load (kW) must be zero or positive.');
  }
  if (!Number.isFinite(input.demandChargePerKw) || input.demandChargePerKw < 0) {
    validationErrors.push('Demand charge rate (BDT/kW) must be zero or positive.');
  }
  if (!Number.isFinite(input.vatPercent) || input.vatPercent < 0 || input.vatPercent > 100) {
    validationErrors.push('VAT (%) must be between 0 and 100.');
  }
  if (!input.slabs || input.slabs.length === 0) {
    validationErrors.push('At least one tariff slab is required.');
  }

  // 1. Compute Total Monthly Units
  let totalUnitsExact = 0;
  let meterRolloverApplied = false;
  let computedAppliances: ApplianceComputedRow[] = [];

  if (input.calcMode === 'appliances') {
    if (!input.appliances || input.appliances.length === 0) {
      validationErrors.push('Add at least one appliance or switch to Direct Units mode.');
    } else {
      const prelim = input.appliances.map((item) => {
        const watts = Math.max(0, Number.isFinite(item.watts) ? item.watts : 0);
        const qty = Math.max(0, Number.isFinite(item.qty) ? item.qty : 0);
        const hrs = Math.max(0, Math.min(24, Number.isFinite(item.hoursPerDay) ? item.hoursPerDay : 0));
        const days = Math.max(0, Number.isFinite(item.daysPerMonth) ? item.daysPerMonth : 0);
        const duty = Math.max(0, Math.min(100, Number.isFinite(item.dutyCyclePercent) ? item.dutyCyclePercent : 100));
        const unitsExact = (watts * qty * hrs * days * (duty / 100)) / 1000;
        return {
          ...item,
          watts,
          qty,
          hoursPerDay: hrs,
          daysPerMonth: days,
          dutyCyclePercent: duty,
          monthlyUnitsExact: unitsExact,
          monthlyUnits: round2(unitsExact),
          sharePercent: 0,
        };
      });

      totalUnitsExact = prelim.reduce((sum, a) => sum + a.monthlyUnitsExact, 0);
      computedAppliances = prelim.map((a) => ({
        ...a,
        sharePercent: totalUnitsExact > 0 ? round2((a.monthlyUnitsExact / totalUnitsExact) * 100) : 0,
      }));

      if (totalUnitsExact <= 0) {
        validationErrors.push('Total appliance energy consumption must be greater than 0 kWh.');
      }

      // Check for continuous 24h 100% duty refrigerator assumption warning
      const fullDutyFridge = computedAppliances.find(
        (a) =>
          /fridge|refrigerator/i.test(a.name) &&
          a.hoursPerDay >= 24 &&
          a.dutyCyclePercent >= 95
      );
      if (fullDutyFridge) {
        warnings.push(
          `Refrigerator "${fullDutyFridge.name}" is calculated at ${fullDutyFridge.dutyCyclePercent}% duty cycle for ${fullDutyFridge.hoursPerDay}h/day (continuous-average demo assumption). Real refrigerator compressors typically cycle at 40%–55% duty unless nameplate average watts are entered.`
        );
      }
    }
  } else {
    // Direct Units Mode
    if (input.directSubMode === 'total_units') {
      if (!Number.isFinite(input.directTotalUnits) || input.directTotalUnits < 0) {
        validationErrors.push('Total monthly units (kWh) must be a valid non-negative number.');
      } else if (input.directTotalUnits === 0) {
        warnings.push('Zero monthly units entered — only demand/fixed charges will apply.');
        totalUnitsExact = 0;
      } else {
        totalUnitsExact = input.directTotalUnits;
      }
    } else {
      // Meter Reading Sub-Mode
      const prev = input.previousMeterReading;
      const curr = input.currentMeterReading;
      const maxDial = input.meterMaxReading;

      if (!Number.isFinite(prev) || prev < 0 || !Number.isFinite(curr) || curr < 0) {
        validationErrors.push('Previous and current meter readings must be valid non-negative numbers.');
      } else if (curr < prev) {
        if (!input.allowMeterRollover) {
          validationErrors.push(
            `Current meter reading (${curr}) cannot be lower than previous reading (${prev}). Enable "Meter Rollover" only if the meter dial rolled over past its maximum limit.`
          );
        } else if (!Number.isFinite(maxDial) || maxDial <= prev) {
          validationErrors.push(
            `Meter rollover maximum (${maxDial}) must be greater than the previous meter reading (${prev}).`
          );
        } else {
          totalUnitsExact = maxDial - prev + curr;
          meterRolloverApplied = true;
          warnings.push(
            `Meter rollover calculation applied: (${maxDial} − ${prev}) + ${curr} = ${round2(totalUnitsExact)} kWh.`
          );
        }
      } else {
        totalUnitsExact = curr - prev;
      }
    }
  }

  // Tariff DEMO Warning
  if (input.tariffMetadata.isDemoTariff) {
    warnings.push(
      `DEMO TARIFF ACTIVE (${input.utility} · ${categoryDisplayName}): Rates shown are editable demonstration values. Verify against the latest official BERC / ${input.utility} tariff schedule before formal billing.`
    );
  }

  const totalMonthlyUnits = round2(totalUnitsExact);

  // 2. Lifeline Check (Residential LT-A: applies ONLY when total monthly units <= lifelineMaxUnits) & Progressive Slabs
  const lifelineEnabled = input.lifelineEnabled ?? (input.category === 'Residential');
  const lifelineMaxUnits = Math.max(0, Number.isFinite(input.lifelineMaxUnits) ? (input.lifelineMaxUnits as number) : 50);
  const lifelineRateBdt = Math.max(0, Number.isFinite(input.lifelineRateBdt) ? (input.lifelineRateBdt as number) : 4.63);
  const lifelineApplied =
    input.category === 'Residential' &&
    lifelineEnabled &&
    totalUnitsExact > 0 &&
    totalUnitsExact <= lifelineMaxUnits;

  let slabBreakdown: SlabBreakdownItem[];
  let energyChargeExact: number;

  if (lifelineApplied) {
    energyChargeExact = totalUnitsExact * lifelineRateBdt;
    slabBreakdown = [
      {
        id: 'lifeline',
        label: `0–${lifelineMaxUnits} Units (Lifeline Rate — All Units)`,
        rangeText: `0–${lifelineMaxUnits} Units (Lifeline)`,
        unitsInSlab: round2(totalUnitsExact),
        rateBdt: lifelineRateBdt,
        amountExact: energyChargeExact,
        amountBdt: round2(energyChargeExact),
      },
    ];
  } else {
    const prog = calculateProgressiveSlabs(totalUnitsExact, input.slabs);
    slabBreakdown = prog.breakdown;
    energyChargeExact = prog.energyChargeExact;
  }
  const energyChargeBdt = round2(energyChargeExact);

  // 3. Demand Charge (always on Sanctioned Load, never on Maximum Demand) & Additional Charges
  const sanctionedLoadKW = Math.max(0, Number.isFinite(input.sanctionedLoadKW) ? input.sanctionedLoadKW : 0);
  const demandChargePerKw = Math.max(0, Number.isFinite(input.demandChargePerKw) ? input.demandChargePerKw : 0);
  const demandChargeExact = sanctionedLoadKW * demandChargePerKw;
  const demandChargeBdt = round2(demandChargeExact);

  // Sanctioned-load exceedance check (appliances connected peak or implied average kW)
  if (sanctionedLoadKW > 0) {
    const peakApplianceKW =
      input.calcMode === 'appliances'
        ? round2(computedAppliances.reduce((s, a) => s + (a.watts * a.qty) / 1000, 0))
        : 0;
    const avgImpliedKW = round2(totalUnitsExact / (billingPeriodDays * 24));
    if (peakApplianceKW > sanctionedLoadKW) {
      warnings.push(
        `Sanctioned Load Check: Simultaneous connected appliance load (${peakApplianceKW} kW) exceeds your Sanctioned Load (${sanctionedLoadKW} kW). If sustained demand exceeds sanctioned load, ${input.utility} may impose load-violation penalties or trip smart prepaid meters — consider applying for load enhancement.`
      );
    } else if (avgImpliedKW > sanctionedLoadKW) {
      warnings.push(
        `Sanctioned Load Check: Average continuous demand (${avgImpliedKW} kW) exceeds Sanctioned Load (${sanctionedLoadKW} kW). Verify your sanctioned kW on your electricity bill.`
      );
    }
  }

  const meterRentBdt = round2(Math.max(0, Number.isFinite(input.meterRentBdt) ? input.meterRentBdt : 0));
  const fixedChargeBdt = round2(Math.max(0, Number.isFinite(input.fixedChargeBdt) ? input.fixedChargeBdt : 0));
  const serviceChargeBdt = round2(Math.max(0, Number.isFinite(input.serviceChargeBdt) ? input.serviceChargeBdt : 0));
  const latePaymentFeeBdt = round2(Math.max(0, Number.isFinite(input.latePaymentFeeBdt) ? input.latePaymentFeeBdt : 0));
  const otherChargesBdt = round2(Number.isFinite(input.otherChargesBdt) ? input.otherChargesBdt : 0);

  // 4. Configurable VAT Calculation
  const vatPercent = Math.max(0, Number.isFinite(input.vatPercent) ? input.vatPercent : 0);
  let vatBaseExact = 0;
  let vatFormulaText = '';

  switch (input.vatBaseMode) {
    case 'energy_only':
      vatBaseExact = energyChargeExact;
      vatFormulaText = `VAT = ${vatPercent}% × Energy Charge (৳${energyChargeBdt.toFixed(2)})`;
      break;
    case 'energy_demand_meter_fixed':
      vatBaseExact = energyChargeExact + demandChargeExact + meterRentBdt + fixedChargeBdt + serviceChargeBdt;
      vatFormulaText = `VAT = ${vatPercent}% × (Energy ৳${energyChargeBdt.toFixed(2)} + Demand ৳${demandChargeBdt.toFixed(2)} + Meter/Fixed/Service ৳${round2(meterRentBdt + fixedChargeBdt + serviceChargeBdt).toFixed(2)})`;
      break;
    case 'all_before_late_fee':
      vatBaseExact =
        energyChargeExact +
        demandChargeExact +
        meterRentBdt +
        fixedChargeBdt +
        serviceChargeBdt +
        otherChargesBdt;
      vatFormulaText = `VAT = ${vatPercent}% × (All Charges Before Late Fee: ৳${round2(vatBaseExact).toFixed(2)})`;
      break;
    case 'energy_plus_demand':
    default:
      vatBaseExact = energyChargeExact + demandChargeExact;
      vatFormulaText = `VAT = ${vatPercent}% × (Energy Charge ৳${energyChargeBdt.toFixed(2)} + Demand Charge ৳${demandChargeBdt.toFixed(2)})`;
      break;
  }

  const vatExact = Math.max(0, vatBaseExact) * (vatPercent / 100);
  const vatBaseAmountBdt = round2(Math.max(0, vatBaseExact));
  const vatBdt = round2(vatExact);

  const meterRentAndOtherChargesBdt = round2(
    meterRentBdt + fixedChargeBdt + serviceChargeBdt + otherChargesBdt + latePaymentFeeBdt
  );

  // Postpaid Total Payable (sum of rounded invoice components so invoice rows reconcile exactly)
  const estimatedMonthlyBillBdt = round2(
    energyChargeBdt +
      demandChargeBdt +
      vatBdt +
      meterRentBdt +
      fixedChargeBdt +
      serviceChargeBdt +
      otherChargesBdt +
      latePaymentFeeBdt
  );

  const averageCostPerUnitBdt =
    totalUnitsExact > 0 ? round2(estimatedMonthlyBillBdt / totalUnitsExact) : 0;

  // 5. Prepaid Mode Breakdown
  let prepaidResult: PrepaidBreakdownResult | null = null;
  if (input.billingType === 'prepaid') {
    const recharge = Math.max(0, Number.isFinite(input.prepaid.rechargeAmountBdt) ? input.prepaid.rechargeAmountBdt : 0);
    const prevBal = Math.max(0, Number.isFinite(input.prepaid.previousBalanceBdt) ? input.prepaid.previousBalanceBdt : 0);

    const demandDeduction = input.prepaid.deductDemandCharge ? demandChargeBdt : 0;
    const meterRentDeduction = input.prepaid.deductMeterRent ? meterRentBdt : 0;
    const fixedServiceDeduction = input.prepaid.deductFixedAndService
      ? round2(fixedChargeBdt + serviceChargeBdt)
      : 0;
    const otherDeduction = otherChargesBdt > 0 ? otherChargesBdt : 0;

    let vatDeduction = 0;
    let vatMethodLabel = '';
    let deductionFormulaText = '';

    if (input.prepaid.vatMethod === 'tax_inclusive_recharge') {
      // Standard BD smart prepaid vending formula: VAT = Recharge − (Recharge / (1 + VAT%))
      const vatFraction = vatPercent / 100;
      vatDeduction = vatFraction > 0 ? round2(recharge - recharge / (1 + vatFraction)) : 0;
      vatMethodLabel = `Tax-Inclusive Vending VAT (${vatPercent}% extracted from recharge)`;
      deductionFormulaText = `Prepaid VAT = ৳${recharge.toFixed(2)} − (৳${recharge.toFixed(2)} / ${(1 + vatFraction).toFixed(2)}) = ৳${vatDeduction.toFixed(2)}`;
    } else if (input.prepaid.vatMethod === 'percent_of_recharge') {
      vatDeduction = round2(recharge * (vatPercent / 100));
      vatMethodLabel = `Direct ${vatPercent}% of Recharge Amount`;
      deductionFormulaText = `Prepaid VAT = ${vatPercent}% × ৳${recharge.toFixed(2)} = ৳${vatDeduction.toFixed(2)}`;
    } else {
      vatDeduction = vatBdt;
      vatMethodLabel = `Utility Energy+Demand VAT (${vatPercent}%)`;
      deductionFormulaText = `Prepaid VAT = Calculated Monthly VAT = ৳${vatDeduction.toFixed(2)}`;
    }

    const totalDeductionsBdt = round2(
      demandDeduction + meterRentDeduction + fixedServiceDeduction + vatDeduction + otherDeduction
    );
    const netRechargeCreditBdt = round2(Math.max(0, recharge - totalDeductionsBdt));
    const estimatedUsableBalanceBdt = round2(prevBal + netRechargeCreditBdt);
    const estimatedUnitsCoveredByBalance = estimateUnitsForBudget(
      estimatedUsableBalanceBdt,
      input.slabs
    );

    const dailyEnergyCost = energyChargeExact > 0 ? energyChargeExact / billingPeriodDays : 0;
    const estimatedDaysCoveredByBalance =
      dailyEnergyCost > 0 ? round2(estimatedUsableBalanceBdt / dailyEnergyCost) : null;

    const balanceShortfallOrSurplusBdt = round2(estimatedUsableBalanceBdt - energyChargeBdt);

    if (recharge < totalDeductionsBdt) {
      warnings.push(
        `Prepaid recharge amount (৳${recharge.toFixed(2)}) is lower than configured deductions (৳${totalDeductionsBdt.toFixed(2)}). Increase recharge amount to add usable meter credit.`
      );
    }

    prepaidResult = {
      rechargeAmountBdt: round2(recharge),
      previousBalanceBdt: round2(prevBal),
      demandDeductionBdt: demandDeduction,
      meterRentDeductionBdt: meterRentDeduction,
      fixedServiceDeductionBdt: fixedServiceDeduction,
      vatDeductionBdt: vatDeduction,
      otherDeductionBdt: otherDeduction,
      totalDeductionsBdt,
      netRechargeCreditBdt,
      estimatedUsableBalanceBdt,
      estimatedUnitsCoveredByBalance,
      estimatedDaysCoveredByBalance,
      balanceShortfallOrSurplusBdt,
      vatMethodLabel,
      deductionFormulaText,
    };
  }

  // 6. Monthly Comparison
  let comparisonResult: MonthlyComparisonResult | null = null;
  if (input.comparison.enabled) {
    const prevUnits = Math.max(0, input.comparison.previousMonthUnits ?? 0);
    const prevBill = Math.max(0, input.comparison.previousMonthBillBdt ?? 0);
    const unitDiff = round2(totalMonthlyUnits - prevUnits);
    const unitDiffPercent = prevUnits > 0 ? round2((unitDiff / prevUnits) * 100) : null;
    const billDiffBdt = round2(estimatedMonthlyBillBdt - prevBill);
    const billDiffPercent = prevBill > 0 ? round2((billDiffBdt / prevBill) * 100) : null;

    comparisonResult = {
      enabled: true,
      currentUnits: totalMonthlyUnits,
      previousUnits: round2(prevUnits),
      unitDiff,
      unitDiffPercent,
      currentBillBdt: estimatedMonthlyBillBdt,
      previousBillBdt: round2(prevBill),
      billDiffBdt,
      billDiffPercent,
    };
  }

  // 7. Audit Steps & Practical Recommendations
  const steps: string[] = [];
  if (input.calcMode === 'appliances') {
    steps.push(
      `1. Appliance Consumption: Σ (Watt × Qty × Hours × Days × Duty%) / 1000 = ${totalMonthlyUnits} kWh`
    );
  } else if (input.directSubMode === 'meter_reading') {
    steps.push(
      meterRolloverApplied
        ? `1. Meter Consumption (Rollover): (${input.meterMaxReading} − ${input.previousMeterReading}) + ${input.currentMeterReading} = ${totalMonthlyUnits} kWh`
        : `1. Meter Consumption: ${input.currentMeterReading} − ${input.previousMeterReading} = ${totalMonthlyUnits} kWh`
    );
  } else {
    steps.push(`1. Direct Monthly Consumption: ${totalMonthlyUnits} kWh (${billingPeriodDays} days)`);
  }

  const slabExpr = slabBreakdown
    .map((s) => `${s.unitsInSlab}×৳${s.rateBdt.toFixed(2)}`)
    .join(' + ');
  steps.push(
    lifelineApplied
      ? `2. Lifeline Residential Rate (≤ ${lifelineMaxUnits} u): ${totalMonthlyUnits} × ৳${lifelineRateBdt.toFixed(2)} = ৳${energyChargeBdt.toFixed(2)}`
      : `2. Progressive Slab Energy Charge${input.category === 'Residential' && lifelineEnabled ? ` (> ${lifelineMaxUnits} u → Lifeline OFF)` : ''}: ${slabExpr || '0'} = ৳${energyChargeBdt.toFixed(2)}`
  );
  steps.push(
    `3. Demand Charge (on Sanctioned Load): ${sanctionedLoadKW} kW × ৳${demandChargePerKw}/kW = ৳${demandChargeBdt.toFixed(2)}`
  );
  steps.push(
    `4. ${vatFormulaText} = ৳${vatBdt.toFixed(2)}`
  );
  if (meterRentAndOtherChargesBdt !== 0) {
    steps.push(
      `5. Meter Rent, Fixed, Service, Late & Other Charges = ৳${meterRentAndOtherChargesBdt.toFixed(2)}`
    );
  }
  steps.push(
    `${meterRentAndOtherChargesBdt !== 0 ? '6' : '5'}. Total Estimated Bill = ৳${estimatedMonthlyBillBdt.toFixed(2)} | Average Cost = ৳${averageCostPerUnitBdt.toFixed(2)}/kWh`
  );

  // Energy efficiency advice tailored to consumption & highest slab
  const highestSlab = slabBreakdown.length > 0 ? slabBreakdown[slabBreakdown.length - 1] : null;
  let recommendationEn = '';
  let recommendationBn = '';

  if (input.category === 'Residential' && totalMonthlyUnits > 400) {
    recommendationEn = `Consumption (${totalMonthlyUnits} kWh) reaches the high progressive slab (${highestSlab?.rangeText ?? '401+'} at ৳${highestSlab?.rateBdt.toFixed(2) ?? '12.67'}/kWh). Setting AC temperature to 25–26°C, using inverter ACs, and switching to BLDC fans can trim units out of the highest tariff slab for immediate savings.`;
    recommendationBn = `মাসিক ব্যবহার (${totalMonthlyUnits} ইউনিট) উচ্চ স্ল্যাবে (${highestSlab?.rangeText ?? '৪০১+'} — ৳${highestSlab?.rateBdt.toFixed(2)}/ইউনিট) পৌঁছেছে। এসি ২৫–২৬°C তাপমাত্রায় চালানো এবং বিএলডিসি ফ্যান ব্যবহার করলে উচ্চ স্ল্যাবের ইউনিট কমে উল্লেখযোগ্য বিল সাশ্রয় হবে।`;
  } else if (input.category === 'Residential' && totalMonthlyUnits > 200) {
    recommendationEn = `Moderate household consumption (${totalMonthlyUnits} kWh, average ৳${averageCostPerUnitBdt.toFixed(2)}/kWh). Keeping monthly usage below 300 kWh avoids steep upper residential tariff jumps.`;
    recommendationBn = `মাঝারি আবাসিক বিদ্যুৎ ব্যবহার (${totalMonthlyUnits} ইউনিট, গড় ৳${averageCostPerUnitBdt.toFixed(2)}/ইউনিট)। মাসিক ব্যবহার ৩০০ ইউনিটের নিচে রাখলে উচ্চতর স্ল্যাবের বাড়তি রেট এড়ানো যায়।`;
  } else {
    recommendationEn = `Estimated ${input.utility} (${categoryDisplayName}) monthly bill is ৳${estimatedMonthlyBillBdt.toFixed(2)} for ${totalMonthlyUnits} kWh (average ৳${averageCostPerUnitBdt.toFixed(2)}/kWh). Always cross-check tariff slabs and fixed charges against your latest utility bill.`;
    recommendationBn = `${input.utility} (${categoryDisplayName}) এর আনুমানিক মাসিক বিল ৳${estimatedMonthlyBillBdt.toFixed(2)} (${totalMonthlyUnits} ইউনিট, গড় ৳${averageCostPerUnitBdt.toFixed(2)}/ইউনিট)। সর্বশেষ বিলের সাথে স্ল্যাব রেট ও ফিক্সড চার্জ মিলিয়ে নিন।`;
  }

  return {
    isValid: validationErrors.length === 0,
    validationErrors,
    warnings,
    projectOrConsumerName: input.projectOrConsumerName.trim() || `${input.utility} Consumer`,
    utility: input.utility,
    utilityFullName: utilityMeta.fullName,
    category: input.category,
    categoryDisplayName,
    billingType: input.billingType,
    calcMode: input.calcMode,
    directSubMode: input.directSubMode,
    billingPeriodDays,
    meterRolloverApplied,
    previousMeterReading: input.previousMeterReading,
    currentMeterReading: input.currentMeterReading,
    meterMaxReading: input.meterMaxReading,
    totalMonthlyUnits,
    energyChargeBdt,
    demandChargeBdt,
    vatBdt,
    meterRentAndOtherChargesBdt,
    estimatedMonthlyBillBdt,
    averageCostPerUnitBdt,
    sanctionedLoadKW,
    demandChargePerKw,
    meterRentBdt,
    fixedChargeBdt,
    serviceChargeBdt,
    latePaymentFeeBdt,
    otherChargesBdt,
    vatPercent,
    vatBaseMode: input.vatBaseMode,
    vatBaseAmountBdt,
    vatFormulaText,
    lifelineApplied,
    lifelineMaxUnits,
    lifelineRateBdt,
    appliances: computedAppliances,
    slabBreakdown,
    tariffMetadata: input.tariffMetadata,
    prepaidResult,
    comparisonResult,
    formulaSummary: lifelineApplied
      ? `Lifeline (≤${lifelineMaxUnits}u): Energy = ${totalMonthlyUnits} × ৳${lifelineRateBdt.toFixed(2)} = ৳${energyChargeBdt.toFixed(2)} | Demand = ${sanctionedLoadKW}kW × ৳${demandChargePerKw} = ৳${demandChargeBdt.toFixed(2)} | VAT ${vatPercent}% = ৳${vatBdt.toFixed(2)} | Total = ৳${estimatedMonthlyBillBdt.toFixed(2)}`
      : `Energy = Σ(Slab Units × Rate) = ৳${energyChargeBdt.toFixed(2)} | Demand = ${sanctionedLoadKW}kW × ৳${demandChargePerKw} = ৳${demandChargeBdt.toFixed(2)} | VAT ${vatPercent}% = ৳${vatBdt.toFixed(2)} | Total = ৳${estimatedMonthlyBillBdt.toFixed(2)}`,
    steps,
    recommendationEn,
    recommendationBn,
  };
}

export interface PerFlatVsSingleMeterResult {
  numFlats: number;
  unitsPerFlat: number;
  totalUnits: number;
  sanctionedPerFlatKW: number;
  totalSanctionedKW: number;
  perFlatBillEachBdt: number;
  totalSeparateMetersBdt: number;
  singleMeterTotalBdt: number;
  monthlySavingsWithSeparateBdt: number;
  annualSavingsWithSeparateBdt: number;
  formulaText: string;
}

/**
 * Compares N individual residential flat meters vs 1 combined single building meter
 * under progressive BERC slabs (shows why separate flat meters save significant money in BD).
 */
export function comparePerFlatVsSingleMeter(params: {
  baseInput: ElectricityBillInput;
  numFlats: number;
  unitsPerFlat: number;
  sanctionedPerFlatKW: number;
}): PerFlatVsSingleMeterResult {
  const numFlats = Math.max(2, Math.round(params.numFlats || 2));
  const unitsPerFlat = Math.max(1, params.unitsPerFlat || 100);
  const sanctionedPerFlatKW = Math.max(0.5, params.sanctionedPerFlatKW || 2);
  const totalUnits = round2(numFlats * unitsPerFlat);
  const totalSanctionedKW = round2(numFlats * sanctionedPerFlatKW);

  const flatReport = calculateElectricityBillAudit({
    ...params.baseInput,
    calcMode: 'direct_units',
    directSubMode: 'total_units',
    directTotalUnits: unitsPerFlat,
    sanctionedLoadKW: sanctionedPerFlatKW,
  });

  const singleReport = calculateElectricityBillAudit({
    ...params.baseInput,
    calcMode: 'direct_units',
    directSubMode: 'total_units',
    directTotalUnits: totalUnits,
    sanctionedLoadKW: totalSanctionedKW,
  });

  const perFlatBillEachBdt = flatReport.estimatedMonthlyBillBdt;
  const totalSeparateMetersBdt = round2(perFlatBillEachBdt * numFlats);
  const singleMeterTotalBdt = singleReport.estimatedMonthlyBillBdt;
  const monthlySavingsWithSeparateBdt = round2(singleMeterTotalBdt - totalSeparateMetersBdt);
  const annualSavingsWithSeparateBdt = round2(monthlySavingsWithSeparateBdt * 12);

  return {
    numFlats,
    unitsPerFlat,
    totalUnits,
    sanctionedPerFlatKW,
    totalSanctionedKW,
    perFlatBillEachBdt,
    totalSeparateMetersBdt,
    singleMeterTotalBdt,
    monthlySavingsWithSeparateBdt,
    annualSavingsWithSeparateBdt,
    formulaText: `Separate (${numFlats} × ${unitsPerFlat}u @ ৳${perFlatBillEachBdt.toFixed(2)}) = ৳${totalSeparateMetersBdt.toFixed(2)} vs Single Meter (${totalUnits}u) = ৳${singleMeterTotalBdt.toFixed(2)} → Difference = ৳${monthlySavingsWithSeparateBdt.toFixed(2)}/mo`,
  };
}

// ============================================================================
// LocalStorage Custom Tariff Persistence (Safely guarded for Node tests)
// ============================================================================
const CUSTOM_TARIFFS_STORAGE_KEY = 'electrocalc_bd_custom_tariffs_v1';

export function loadSavedCustomTariffs(): SavedCustomTariff[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_TARIFFS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomTariffProfile(
  name: string,
  config: TariffPresetConfig
): SavedCustomTariff[] {
  const existing = loadSavedCustomTariffs();
  const nextItem: SavedCustomTariff = {
    ...config,
    id: `tariff_${Date.now()}`,
    name: name.trim() || `${config.utility} ${config.category} Custom`,
    savedAt: new Date().toISOString().slice(0, 10),
    metadata: {
      ...config.metadata,
      customProfileName: name.trim() || `${config.utility} ${config.category} Custom`,
      lastUpdatedDate: new Date().toISOString().slice(0, 10),
    },
  };
  const updated = [nextItem, ...existing].slice(0, 25);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(CUSTOM_TARIFFS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore quota errors
    }
  }
  return updated;
}

export function deleteCustomTariffProfile(id: string): SavedCustomTariff[] {
  const updated = loadSavedCustomTariffs().filter((t) => t.id !== id);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(CUSTOM_TARIFFS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage errors
    }
  }
  return updated;
}
