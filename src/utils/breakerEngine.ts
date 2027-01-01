import { ConductorType, PhaseType } from '../types/electrical';
import { SQRT3, nextStandardRating, round2, round3 } from './calculations';
import {
  CableConstructionCode,
  CableInstallMethodCode,
  CableInsulationType,
  CableTypeMode,
  IEC_CABLE_REFERENCE_TABLE,
  STANDARD_CABLE_SIZES_MM2,
  formatCableSizeBd,
  getBdStrandingTag,
} from './cableEngine';

// ============================================================
// TYPES & STANDARD DATABASE (IEC 60898-1 / 60947-2 / 61008-1 / 61009-1)
// ============================================================

export type BreakerTabMode = 'general' | 'ac' | 'motor' | 'main';
export type PowerInputUnit = 'A' | 'W' | 'kW' | 'kVA';
export type PhasePreset = '1-phase-230' | '3-phase-400' | '3-phase-415' | 'custom';
export type BreakerDeviceFamily = 'MCB' | 'MCCB' | 'ACB' | 'MPCB';
export type TripCurveType = 'B' | 'C' | 'D' | 'Thermal-Magnetic' | 'Electronic LSIG' | 'Magnetic-Only (MA)';
export type VerificationStatus =
  | 'PASS'
  | 'FAIL'
  | 'PRELIMINARY'
  | 'DATA REQUIRED'
  | 'ENGINEERING REVIEW REQUIRED';

export type LoadCategoryId =
  | 'lighting_resistive'
  | 'lighting_led'
  | 'sockets_general'
  | 'sockets_13a_15a'
  | 'water_heater'
  | 'electric_oven'
  | 'ceiling_fan'
  | 'ac_inverter'
  | 'ac_non_inverter'
  | 'refrigerator'
  | 'small_appliances'
  | 'custom_load'
  | 'induction_motor'
  | 'water_pump'
  | 'elevator'
  | 'welding_machine'
  | 'ups_it'
  | 'ev_charger'
  | 'solar_pv'
  | 'capacitor_bank'
  | 'transformer_primary'
  | 'general_distribution'
  | 'main_db_incomer';

export type MotorStarterType = 'DOL' | 'Star-Delta' | 'Soft Starter' | 'VFD';
export type RccbProtectionMode = 'none' | 'rccb_with_ocpd' | 'rccb_only' | 'rcbo' | 'elr_cbct';
export type RccbTypeCode = 'auto' | 'AC' | 'A' | 'F' | 'B';
export type RccbPurpose = 'shock_30mA' | 'equipment_100mA' | 'fire_300mA' | 'special_electronic';
export type DbPhaseSlot = 'R' | 'Y' | 'B' | '3-Phase';

export interface LoadCategoryMeta {
  id: LoadCategoryId;
  label: string;
  defaultPf: number;
  defaultDemandFactor: number;
  defaultCurve: 'B' | 'C' | 'D';
  recommendedRcdType: 'AC' | 'A' | 'F' | 'B';
  recommendedRcdPurpose: RccbPurpose;
  inrushRatioTypical: number;
  notes: string;
}

export const LOAD_CATEGORIES: LoadCategoryMeta[] = [
  {
    id: 'lighting_resistive',
    label: 'Lighting — Resistive / Incandescent',
    defaultPf: 1.0,
    defaultDemandFactor: 0.9,
    defaultCurve: 'B',
    recommendedRcdType: 'AC',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 1.2,
    notes: 'Purely resistive or minimal inrush — IEC 60898-1 Type B (3–5× In) provides fast fault clearing.',
  },
  {
    id: 'lighting_led',
    label: 'Lighting — LED / SMPS Drivers',
    defaultPf: 0.9,
    defaultDemandFactor: 0.9,
    defaultCurve: 'C',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 5.0,
    notes: 'Capacitive driver switch-on surge — Type C (5–10× In) avoids nuisance tripping; Type A RCD handles pulsating DC.',
  },
  {
    id: 'sockets_general',
    label: 'General Sockets (Plug Outlets)',
    defaultPf: 0.9,
    defaultDemandFactor: 0.5,
    defaultCurve: 'C',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 4.0,
    notes: 'Mixed plug-in appliances; 30 mA Type A RCD/RCBO mandatory for personal shock protection.',
  },
  {
    id: 'sockets_13a_15a',
    label: '13A / 15A Power Sockets',
    defaultPf: 0.9,
    defaultDemandFactor: 0.6,
    defaultCurve: 'C',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 4.5,
    notes: 'Dedicated 13A/15A utility power sockets; Type C MCB + 30 mA Type A RCD/RCBO required.',
  },
  {
    id: 'water_heater',
    label: 'Heaters / Water Heater / Geyser (Resistive)',
    defaultPf: 1.0,
    defaultDemandFactor: 1.0,
    defaultCurve: 'B',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 1.0,
    notes: 'Continuous resistive heating load; Type B curve + 30 mA wet-area shock protection.',
  },
  {
    id: 'electric_oven',
    label: 'Electric Ovens / Kitchen Cookers',
    defaultPf: 1.0,
    defaultDemandFactor: 0.8,
    defaultCurve: 'B',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 1.2,
    notes: 'Predominantly resistive heating elements — Type B curve (3–5× In) + 30 mA Type A RCD.',
  },
  {
    id: 'ceiling_fan',
    label: 'Fans (Ceiling / Exhaust / Pedestal)',
    defaultPf: 0.85,
    defaultDemandFactor: 0.85,
    defaultCurve: 'C',
    recommendedRcdType: 'AC',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 3.5,
    notes: 'Single-phase inductive fan motors — Type C curve prevents nuisance tripping on simultaneous switching.',
  },
  {
    id: 'ac_inverter',
    label: 'Air Conditioner — Inverter',
    defaultPf: 0.92,
    defaultDemandFactor: 0.85,
    defaultCurve: 'C',
    recommendedRcdType: 'F',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 2.2,
    notes: 'Soft-ramped VFD compressor — Type C curve is adequate; Type F or Type A RCD required for mixed-frequency leakage.',
  },
  {
    id: 'ac_non_inverter',
    label: 'Air Conditioner — Non-Inverter (Fixed Speed)',
    defaultPf: 0.85,
    defaultDemandFactor: 0.85,
    defaultCurve: 'C',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 5.5,
    notes: 'Locked-rotor compressor start (~4–6× FLC) — Type C (5–10× In) standard; verify LRA vs curve.',
  },
  {
    id: 'refrigerator',
    label: 'Refrigerators / Cold Storage / Chiller',
    defaultPf: 0.85,
    defaultDemandFactor: 0.8,
    defaultCurve: 'C',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 5.0,
    notes: 'Compressor cycling load — Type C curve.',
  },
  {
    id: 'small_appliances',
    label: 'Small Electrical Appliances (Microwave, Kettle, Iron)',
    defaultPf: 0.92,
    defaultDemandFactor: 0.65,
    defaultCurve: 'C',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 3.5,
    notes: 'Mixed domestic/office appliances — Type C MCB + 30 mA Type A RCD/RCBO.',
  },
  {
    id: 'custom_load',
    label: 'Custom Load (User Defined)',
    defaultPf: 0.85,
    defaultDemandFactor: 0.85,
    defaultCurve: 'C',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 4.5,
    notes: 'Custom user-defined load — verify exact inrush waveform, curve, and RCD type from equipment datasheet.',
  },
  {
    id: 'induction_motor',
    label: 'Induction Motor',
    defaultPf: 0.85,
    defaultDemandFactor: 0.85,
    defaultCurve: 'C',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'equipment_100mA',
    inrushRatioTypical: 6.5,
    notes: 'Curve depends on starter (DOL vs Star-Delta vs Soft Starter vs VFD) and actual LRA / run-up time.',
  },
  {
    id: 'water_pump',
    label: 'Water Pump / Submersible Pump',
    defaultPf: 0.85,
    defaultDemandFactor: 0.85,
    defaultCurve: 'C',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 6.0,
    notes: 'Inductive wet-location motor; verify starting current and use MPCB/OLR + 30 mA / 100 mA RCD.',
  },
  {
    id: 'elevator',
    label: 'Elevator / Lift Feeder',
    defaultPf: 0.85,
    defaultDemandFactor: 0.8,
    defaultCurve: 'C',
    recommendedRcdType: 'B',
    recommendedRcdPurpose: 'equipment_100mA',
    inrushRatioTypical: 3.5,
    notes: 'Modern VVVF lift drives require Type B RCD (smooth DC fault detection) if RCD is installed; verify lift vendor spec.',
  },
  {
    id: 'welding_machine',
    label: 'Welding Machine',
    defaultPf: 0.7,
    defaultDemandFactor: 0.6,
    defaultCurve: 'D',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 10.0,
    notes: 'Severe arc/transformer magnetizing inrush — Type D (10–20× In) or adjustable magnetic MCCB.',
  },
  {
    id: 'ups_it',
    label: 'UPS / IT / Server Rack',
    defaultPf: 0.9,
    defaultDemandFactor: 0.9,
    defaultCurve: 'C',
    recommendedRcdType: 'B',
    recommendedRcdPurpose: 'equipment_100mA',
    inrushRatioTypical: 6.0,
    notes: 'Rectifier/SMPS DC components and high earth-leakage current — Type A/B RCD; confirm UPS manufacturer recommendation.',
  },
  {
    id: 'ev_charger',
    label: 'EV Charger (Mode 3 AC)',
    defaultPf: 0.98,
    defaultDemandFactor: 1.0,
    defaultCurve: 'C',
    recommendedRcdType: 'B',
    recommendedRcdPurpose: 'shock_30mA',
    inrushRatioTypical: 1.5,
    notes: 'IEC 61851 requires 30 mA Type B RCD (or Type A + built-in 6 mA DC RDC-DD) per charging point.',
  },
  {
    id: 'solar_pv',
    label: 'Solar PV / Grid-Tie Inverter AC Feeder',
    defaultPf: 0.99,
    defaultDemandFactor: 1.0,
    defaultCurve: 'C',
    recommendedRcdType: 'B',
    recommendedRcdPurpose: 'equipment_100mA',
    inrushRatioTypical: 1.2,
    notes: 'Continuous bidirectional inverter current; Type B RCD (or per inverter OEM) if transformerless.',
  },
  {
    id: 'capacitor_bank',
    label: 'Capacitor Bank / PFI Step',
    defaultPf: 1.0,
    defaultDemandFactor: 1.0,
    defaultCurve: 'D',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'fire_300mA',
    inrushRatioTypical: 12.0,
    notes: 'IEC 60831 requires ≥ 1.43× In thermal sizing (harmonics + voltage tolerance) and high magnetic withstand (Type D / MCCB).',
  },
  {
    id: 'transformer_primary',
    label: 'Transformer Feeder',
    defaultPf: 0.85,
    defaultDemandFactor: 1.0,
    defaultCurve: 'D',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'fire_300mA',
    inrushRatioTypical: 10.0,
    notes: 'High magnetizing inrush (8–12× In) — Type D or adjustable magnetic/LSIG MCCB/ACB.',
  },
  {
    id: 'general_distribution',
    label: 'Sub-Main / General Distribution',
    defaultPf: 0.85,
    defaultDemandFactor: 0.8,
    defaultCurve: 'C',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'fire_300mA',
    inrushRatioTypical: 4.0,
    notes: 'Mixed distribution feeder; verify selectivity with downstream final circuit breakers.',
  },
  {
    id: 'main_db_incomer',
    label: 'Main DB Incomer / Mixed Building Load',
    defaultPf: 0.85,
    defaultDemandFactor: 0.8,
    defaultCurve: 'C',
    recommendedRcdType: 'A',
    recommendedRcdPurpose: 'fire_300mA',
    inrushRatioTypical: 4.5,
    notes: 'Main panel incomer — MCCB/ACB with adjustable Ir, short-time delay (selectivity), and 300 mA fire/earth-fault protection.',
  },
];

export function getLoadCategoryMeta(id: LoadCategoryId): LoadCategoryMeta {
  return LOAD_CATEGORIES.find((c) => c.id === id) ?? LOAD_CATEGORIES[16];
}

// Configurable Standard Rating Database (IEC Standards vs Manufacturer-Specific Notes)
export interface BreakerStandardDatabase {
  mcb: {
    standard: string;
    ratingsA: number[];
    curves: ('B' | 'C' | 'D')[];
    standardIcnKA: number[];
    standardScopeNote: string;
    manufacturerNote: string;
  };
  mccb: {
    standard: string;
    framesA: number[];
    adjustableIrMinRatio: number;
    adjustableIrMaxRatio: number;
    standardIcuKA: number[];
    standardScopeNote: string;
    manufacturerNote: string;
  };
  acb: {
    standard: string;
    framesA: number[];
    standardIcuKA: number[];
    lsigNote: string;
    manufacturerNote: string;
  };
  rccbRcbo: {
    rccbStandard: string;
    rcboStandard: string;
    rccbRatingsA: number[];
    rcboRatingsA: number[];
    sensitivitiesMA: number[];
    types: ('AC' | 'A' | 'F' | 'B')[];
    standardScopeNote: string;
    manufacturerNote: string;
  };
}

export const STANDARD_BREAKER_DATABASE: BreakerStandardDatabase = {
  mcb: {
    standard: 'IEC 60898-1 (Household/Similar) & IEC 60947-2 (Industrial MCB)',
    ratingsA: [6, 10, 16, 20, 25, 32, 40, 50, 63],
    curves: ['B', 'C', 'D'],
    standardIcnKA: [6, 10, 15],
    standardScopeNote:
      'IEC 60898-1 defines Type B (3–5× In), Type C (5–10× In), and Type D (10–20× In) instantaneous magnetic trip ranges up to 63 A (125 A industrial variants exist under IEC 60947-2).',
    manufacturerNote:
      'Exact Icn/Ics ratings, ambient temperature derating above 30°C, and cascading/back-up tables are manufacturer-specific (verify ABB, Schneider, Siemens, LS, or Chint catalog).',
  },
  mccb: {
    standard: 'IEC 60947-2 (Molded Case Circuit Breakers)',
    framesA: [63, 100, 125, 160, 250, 400, 630, 800, 1000, 1250, 1600],
    adjustableIrMinRatio: 0.4,
    adjustableIrMaxRatio: 1.0,
    standardIcuKA: [25, 36, 50, 65, 70, 100],
    standardScopeNote:
      'IEC 60947-2 distinguishes Frame Current (Inm), Rated Current (In), Thermal/Long-Time Trip Setting (Ir), Ultimate Breaking Capacity (Icu), and Service Breaking Capacity (Ics % of Icu).',
    manufacturerNote:
      'Thermal-magnetic vs Microprocessor Electronic Trip Units (LSI/LSIG), 0.4–1.0× vs 0.7–1.0× Ir adjustment steps, and Ics = 50%/75%/100% Icu vary by manufacturer series.',
  },
  acb: {
    standard: 'IEC 60947-2 (Air Circuit Breakers — Utilization Category B)',
    framesA: [800, 1000, 1250, 1600, 2000, 2500, 3200, 4000],
    standardIcuKA: [50, 65, 85, 100],
    lsigNote:
      'Electronic LSIG protection: Ir (Long-time overload 0.4–1.0× In), Isd (Short-time delay 1.5–10× Ir for selectivity), Ii (Instantaneous 2–15× In), Ig (Ground-fault 0.2–1.0× In), and Icw (1s short-time withstand).',
    manufacturerNote:
      'Draw-out vs Fixed chassis dimensions, motorized charging spring, shunt/UVR coils, and zone-selective interlocking (ZSI) are manufacturer-specific.',
  },
  rccbRcbo: {
    rccbStandard: 'IEC 61008-1 (RCCB — Residual Current Only, NO Overcurrent Protection)',
    rcboStandard: 'IEC 61009-1 (RCBO — Combined Residual Current + Overcurrent Protection)',
    rccbRatingsA: [25, 40, 63, 80, 100, 125],
    rcboRatingsA: [6, 10, 16, 20, 25, 32, 40, 50, 63],
    sensitivitiesMA: [30, 100, 300],
    types: ['AC', 'A', 'F', 'B'],
    standardScopeNote:
      'RCCBs MUST be paired with an upstream/series overcurrent protective device (MCB/MCCB/Fuse) rated ≤ RCCB In (or per manufacturer conditional short-circuit rating Inc). Type AC detects pure AC only; Type A adds pulsating DC; Type F adds composite frequencies (1Φ inverters); Type B adds smooth DC (3Φ VFDs, EV, Solar).',
    manufacturerNote:
      'Earth Leakage Relays (ELR + CBCT + MCCB/ACB Shunt Trip) are used for circuits > 100–125 A; verify minimum operating voltage and nuisance-tripping immunity (Super-Immunized / SI) from vendor catalog.',
  },
};

// ============================================================
// SHARED SUB-CONFIGS (CABLE COORDINATION, SHORT CIRCUIT, RCCB)
// ============================================================

export interface CableCoordinationConfig {
  mode: 'auto' | 'manual';
  manualSizeMm2: number;
  manualParallelRuns: number;
  conductor: ConductorType;
  insulation: CableInsulationType;
  cableType: CableTypeMode;
  construction: CableConstructionCode;
  installMethod: CableInstallMethodCode;
  oneWayLengthM: number;
  ambientTempC: number;
  groupingFactor: number;
  maxVDropPercent: number;
  disconnectionTimeS: number;
}

export const DEFAULT_CABLE_COORD_CONFIG: CableCoordinationConfig = {
  mode: 'auto',
  manualSizeMm2: 16,
  manualParallelRuns: 1,
  conductor: 'Cu',
  insulation: 'XLPE',
  cableType: 'single_core',
  construction: 'auto',
  installMethod: 'tray_perforated',
  oneWayLengthM: 25,
  ambientTempC: 35,
  groupingFactor: 1.0,
  maxVDropPercent: 5.0,
  disconnectionTimeS: 0.2,
};

export interface ShortCircuitConfig {
  mode: 'direct' | 'transformer';
  directFaultKA: number | null; // null or <= 0 => DATA REQUIRED
  transformerKVA: number;
  transformerImpedancePercent: number;
  upstreamFaultMVA: number;
  includeCableImpedance: boolean;
  // Optional manual override to check a specific installed breaker Icu (e.g., Test I)
  manualBreakerIcuKA: number | null;
}

export const DEFAULT_SHORT_CIRCUIT_CONFIG: ShortCircuitConfig = {
  mode: 'direct',
  directFaultKA: 10,
  transformerKVA: 500,
  transformerImpedancePercent: 5,
  upstreamFaultMVA: 250,
  includeCableImpedance: false,
  manualBreakerIcuKA: null,
};

export interface RccbConfig {
  protectionMode: RccbProtectionMode;
  rcdType: RccbTypeCode;
  purpose: RccbPurpose;
  manualSensitivityMA: 30 | 100 | 300 | null;
}

export const DEFAULT_RCCB_CONFIG: RccbConfig = {
  protectionMode: 'rccb_with_ocpd',
  rcdType: 'auto',
  purpose: 'shock_30mA',
  manualSensitivityMA: null,
};

// ============================================================
// MULTIPLE LOAD ITEM MODELS
// ============================================================

export interface GeneralLoadItem {
  id: string;
  name: string;
  category: LoadCategoryId;
  value: number;
  unit: PowerInputUnit;
  quantity: number;
  phase: PhaseType;
  voltageV: number;
  pf: number;
  demandFactor: number; // 0.1 - 1.0
  notes: string;
}

export interface AcUnitItem {
  id: string;
  name: string;
  manufacturerModel: string;
  capacityMode: 'ton' | 'btu' | 'kw' | 'amp';
  capacityValue: number; // e.g. 1.5 Ton, 18000 BTU/h, 1.8 kW, or 9.2 A
  copEer: number; // e.g. 3.2 COP (W_cooling / W_electric)
  ratedInputPowerW?: number | null; // Optional nameplate electrical input power (W)
  ratedCurrentOverrideA: number | null; // Manufacturer nameplate rated current (highest priority)
  isInverter: boolean;
  lraAmps: number | null; // Optional Locked Rotor Amps
  phase: PhaseType;
  voltageV: number;
  pf: number;
  quantity: number;
  demandFactor: number;
  notes: string;
}

export interface MotorLoadItem {
  id: string;
  name: string;
  ratingMode: 'kW' | 'HP' | 'A';
  ratingValue: number;
  phase: PhaseType;
  voltageV: number;
  pf: number;
  efficiencyPercent: number; // e.g. 88%
  ratedCurrentOverrideA: number | null;
  starterType: MotorStarterType;
  startingCurrentMultiplier: number | null; // e.g. 6.5x DOL, 2.5x Star-Delta, 3.0x Soft Starter, 1.5x VFD
  startingTimeS: number; // e.g. 5s normal, 15s heavy inertia
  serviceFactor: number; // e.g. 1.0 or 1.15
  quantity: number;
  demandFactor: number;
  notes: string;
}

export interface DbCircuitItem {
  id: string;
  name: string;
  category: LoadCategoryId;
  value: number;
  unit: PowerInputUnit;
  quantity: number;
  demandFactor: number;
  phaseSlot: DbPhaseSlot; // 'R' | 'Y' | 'B' | '3-Phase'
  voltageV: number;
  pf: number;
  manualBreakerA: number | null;
  manualCableMm2: number | null;
  notes: string;
}

// ============================================================
// CORE ELECTRICAL CURRENT & FAULT MATH
// ============================================================

export function computeSingleItemElectricals(params: {
  value: number;
  unit: PowerInputUnit;
  phase: PhaseType;
  voltageV: number;
  pf: number;
  quantity?: number;
  demandFactor?: number;
}): {
  unitCurrentA: number;
  connectedCurrentA: number;
  demandCurrentA: number;
  connectedKW: number;
  demandKW: number;
  connectedKVA: number;
  demandKVA: number;
  formulaUsed: string;
} {
  const qty = Math.max(1, params.quantity ?? 1);
  const df = Math.min(1, Math.max(0.05, params.demandFactor ?? 1));
  const v = Math.max(1, params.voltageV);
  const pf = Math.min(1, Math.max(0.1, params.pf));
  const phaseMult = params.phase === '3-phase' ? SQRT3 : 1;

  let unitCurrentA = 0;
  let unitKW = 0;
  let unitKVA = 0;
  let formulaUsed = '';

  if (params.unit === 'A') {
    // CRITICAL RULE: Current input is NEVER recalculated from PF!
    unitCurrentA = params.value;
    unitKVA = (phaseMult * v * unitCurrentA) / 1000;
    unitKW = unitKVA * pf;
    formulaUsed = `Direct Current Input: I = ${round2(unitCurrentA)} A (not altered by PF)`;
  } else if (params.unit === 'kVA') {
    // kVA -> I does NOT divide by PF!
    unitKVA = params.value;
    unitCurrentA = (params.value * 1000) / (phaseMult * v);
    unitKW = unitKVA * pf;
    formulaUsed =
      params.phase === '3-phase'
        ? `3Φ kVA: I = (kVA × 1000) / (√3 × V) = (${params.value} × 1000) / (1.732 × ${v}) = ${round2(unitCurrentA)} A`
        : `1Φ kVA: I = (kVA × 1000) / V = (${params.value} × 1000) / ${v} = ${round2(unitCurrentA)} A`;
  } else if (params.unit === 'W') {
    unitKW = params.value / 1000;
    unitCurrentA = params.value / (phaseMult * v * pf);
    unitKVA = unitKW / pf;
    formulaUsed =
      params.phase === '3-phase'
        ? `3Φ Watt: I = W / (√3 × V × PF) = ${params.value} / (1.732 × ${v} × ${pf}) = ${round2(unitCurrentA)} A`
        : `1Φ Watt: I = W / (V × PF) = ${params.value} / (${v} × ${pf}) = ${round2(unitCurrentA)} A`;
  } else {
    // kW
    unitKW = params.value;
    unitCurrentA = (params.value * 1000) / (phaseMult * v * pf);
    unitKVA = unitKW / pf;
    formulaUsed =
      params.phase === '3-phase'
        ? `3Φ kW: I = (kW × 1000) / (√3 × V × PF) = (${params.value} × 1000) / (1.732 × ${v} × ${pf}) = ${round2(unitCurrentA)} A`
        : `1Φ kW: I = (kW × 1000) / (V × PF) = (${params.value} × 1000) / (${v} × ${pf}) = ${round2(unitCurrentA)} A`;
  }

  return {
    unitCurrentA: round2(unitCurrentA),
    connectedCurrentA: round2(unitCurrentA * qty),
    demandCurrentA: round2(unitCurrentA * qty * df),
    connectedKW: round3(unitKW * qty),
    demandKW: round3(unitKW * qty * df),
    connectedKVA: round3(unitKVA * qty),
    demandKVA: round3(unitKVA * qty * df),
    formulaUsed,
  };
}

export function calculateProspectiveFaultKA(params: {
  sc: ShortCircuitConfig;
  voltageV: number;
  phase: PhaseType;
  cableSizeMm2?: number;
  cableRuns?: number;
  cableLengthM?: number;
  conductor?: ConductorType;
}): {
  faultKA: number | null;
  methodDescription: string;
  formulaUsed: string;
} {
  const { sc, voltageV, phase } = params;
  if (sc.mode === 'direct') {
    if (sc.directFaultKA === null || isNaN(sc.directFaultKA) || sc.directFaultKA <= 0) {
      return {
        faultKA: null,
        methodDescription: 'Prospective fault current not provided',
        formulaUsed: 'Ik = Not Entered (DATA REQUIRED)',
      };
    }
    return {
      faultKA: round2(sc.directFaultKA),
      methodDescription: `Direct user-entered prospective fault current: ${round2(sc.directFaultKA)} kA`,
      formulaUsed: `Ik (Direct Input) = ${round2(sc.directFaultKA)} kA`,
    };
  }

  // Transformer-derived prospective 3-phase symmetrical fault current (IEC 60909 simplified)
  const sKVA = Math.max(10, sc.transformerKVA || 500);
  const zPct = Math.max(1, sc.transformerImpedancePercent || 5);
  const uFaultMVA = Math.max(10, sc.upstreamFaultMVA || 250);
  const vLL = phase === '3-phase' ? Math.max(100, voltageV) : 400; // Transformer secondary L-L voltage

  // Z_source (upstream grid reflected to LT) = V^2 / S_sc_upstream
  const zUpstreamOhm = (vLL * vLL) / (uFaultMVA * 1e6);
  // Z_tx = (Z% / 100) * (V^2 / S_tx)
  const zTxOhm = (zPct / 100) * ((vLL * vLL) / (sKVA * 1000));

  let zCableOhm = 0;
  let cableNote = '';
  if (
    sc.includeCableImpedance &&
    params.cableSizeMm2 &&
    params.cableLengthM &&
    params.cableLengthM > 0
  ) {
    const entry =
      IEC_CABLE_REFERENCE_TABLE.find((c) => c.sizeMm2 === params.cableSizeMm2) ??
      IEC_CABLE_REFERENCE_TABLE[0];
    const runs = Math.max(1, params.cableRuns ?? 1);
    const r20 = (params.conductor ?? 'Cu') === 'Cu' ? entry.cuR20OhmPerKm : entry.alR20OhmPerKm;
    const x = entry.reactanceOhmPerKm;
    const rTotal = ((r20 * params.cableLengthM) / 1000) / runs;
    const xTotal = ((x * params.cableLengthM) / 1000) / runs;
    zCableOhm = Math.hypot(rTotal, xTotal);
    cableNote = ` + Z_cable (${round3(zCableOhm)} Ω over ${params.cableLengthM} m)`;
  }

  const zTotalOhm = zUpstreamOhm + zTxOhm + zCableOhm;
  // c_max = 1.05 voltage factor (IEC 60909 LV max fault)
  const cMax = 1.05;
  const ik3PhaseA = (cMax * vLL) / (SQRT3 * zTotalOhm);
  const faultKA = round2(ik3PhaseA / 1000);

  return {
    faultKA,
    methodDescription: `Calculated from ${sKVA} kVA transformer (%Z = ${zPct}%, Upstream ${uFaultMVA} MVA${cableNote})`,
    formulaUsed: `Ik = (1.05 × ${vLL} V) / (√3 × Z_total) = ${round2(ik3PhaseA)} A = ${faultKA} kA (Z_src=${round3(zUpstreamOhm)} Ω, Z_tx=${round3(zTxOhm)} Ω${cableNote})`,
  };
}

// ============================================================
// CABLE COORDINATION CHECKER (IB <= In <= Iz)
// ============================================================

function getInstallFactor(method: CableInstallMethodCode): { factor: number; refTempC: number; label: string } {
  switch (method) {
    case 'tray_perforated':
      return { factor: 1.0, refTempC: 30, label: 'Perforated Tray / Free Air (Method E/F)' };
    case 'clipped_direct':
      return { factor: 0.94, refTempC: 30, label: 'Clipped Direct (Method C)' };
    case 'conduit_wall':
      return { factor: 0.78, refTempC: 30, label: 'Enclosed Conduit / Trunking (Method B)' };
    case 'buried_ground':
      return { factor: 0.88, refTempC: 20, label: 'Direct Buried / Duct (Method D)' };
  }
}

function getParallelKp(runs: number, method: CableInstallMethodCode): number {
  if (runs <= 1) return 1.0;
  if (method === 'tray_perforated') {
    const map: Record<number, number> = { 2: 0.88, 3: 0.82, 4: 0.78, 5: 0.75, 6: 0.72, 7: 0.7, 8: 0.68 };
    return map[runs] ?? 0.65;
  }
  const map: Record<number, number> = { 2: 0.8, 3: 0.7, 4: 0.65, 5: 0.6, 6: 0.57, 7: 0.54, 8: 0.52 };
  return map[runs] ?? 0.5;
}

export interface CableCoordinationResult {
  mode: 'auto' | 'manual';
  dataComplete: boolean;
  sizeMm2PerRun: number;
  sizeDisplayPerRun: string;
  strandingTag: 're' | 'rm';
  parallelRuns: number;
  totalAreaMm2: number;
  baseAmpacityPerRunA: number;
  totalDeratingFactor: number;
  deratingBreakdown: {
    kT: number;
    kInstall: number;
    kType: number;
    kG: number;
    kP: number;
    formula: string;
  };
  deratedAmpacityPerRunA: number;
  totalDeratedAmpacityA: number; // Iz
  vDropV: number;
  vDropPercent: number;
  vDropPass: boolean;
  ampacityPass: boolean; // IB <= In/Ir <= Iz
  scThermalPass: boolean | null;
  eccDisplay: string;
  arrangementSummary: string;
  recommendedAlternativeDisplay: string | null;
  failureWarning: string | null;
}

export function evaluateCableCoordination(params: {
  loadCurrentA: number; // IB
  breakerTripA: number; // In / Ir
  phase: PhaseType;
  voltageV: number;
  pf: number;
  faultKA: number | null;
  config: CableCoordinationConfig;
}): CableCoordinationResult {
  const { loadCurrentA, breakerTripA, phase, voltageV, pf, faultKA, config } = params;

  const dataComplete =
    config.oneWayLengthM > 0 &&
    config.ambientTempC > 0 &&
    config.ambientTempC < (config.insulation === 'XLPE' ? 90 : 70) &&
    config.groupingFactor > 0 &&
    config.groupingFactor <= 1;

  const maxTempC = config.insulation === 'XLPE' ? 90 : 70;
  const install = getInstallFactor(config.installMethod);
  // Derating factors must reduce (or at most preserve, <= 1.0) capacity for hotter/grouped conditions
  const kT = Math.min(
    1.0,
    round3(Math.sqrt(Math.max(5, maxTempC - config.ambientTempC) / (maxTempC - install.refTempC)))
  );
  const kType = config.cableType === 'single_core' ? 1.0 : 0.93;
  const kG = Math.min(1.0, Math.max(0.35, config.groupingFactor || 1));

  const cableK = config.conductor === 'Cu' ? (config.insulation === 'XLPE' ? 143 : 115) : config.insulation === 'XLPE' ? 94 : 76;
  const minScAreaMm2 =
    faultKA !== null && faultKA > 0 && config.disconnectionTimeS > 0
      ? round2(((faultKA * 1000) * Math.sqrt(config.disconnectionTimeS)) / cableK)
      : null;

  const alpha20 = config.conductor === 'Cu' ? 0.00393 : 0.00403;
  const sinPhi = Math.sqrt(Math.max(0, 1 - pf * pf));
  const vDropFactor = phase === '3-phase' ? SQRT3 : 2;

  const evalEntry = (sizeMm2: number, runs: number) => {
    const entry =
      IEC_CABLE_REFERENCE_TABLE.find((c) => c.sizeMm2 === sizeMm2) ??
      IEC_CABLE_REFERENCE_TABLE[IEC_CABLE_REFERENCE_TABLE.length - 1];
    const kP = getParallelKp(runs, config.installMethod);
    const totalDerating = Math.min(1.0, round3(kT * install.factor * kType * kG * kP));
    const baseA =
      config.conductor === 'Cu'
        ? config.insulation === 'XLPE'
          ? entry.cuXlpeA
          : entry.cuPvcA
        : config.insulation === 'XLPE'
        ? entry.alXlpeA
        : entry.alPvcA;
    const deratedPerRun = round2(baseA * totalDerating);
    const totalIz = round2(deratedPerRun * runs);

    const r20 = config.conductor === 'Cu' ? entry.cuR20OhmPerKm : entry.alR20OhmPerKm;
    const rOp = r20 * (1 + alpha20 * (maxTempC - 20));
    const x = entry.reactanceOhmPerKm;
    const currentPerRun = loadCurrentA / runs;
    const vDropV = round2(
      (vDropFactor * currentPerRun * Math.max(0, config.oneWayLengthM) * (rOp * pf + x * sinPhi)) / 1000
    );
    const vDropPercent = round2((vDropV / Math.max(1, voltageV)) * 100);
    const totalAreaMm2 = entry.sizeMm2 * runs;

    const ampacityPass = totalIz >= breakerTripA && breakerTripA >= loadCurrentA;
    const vDropPass = config.oneWayLengthM > 0 ? vDropPercent <= config.maxVDropPercent : false;
    const scThermalPass = minScAreaMm2 === null ? null : totalAreaMm2 >= minScAreaMm2;

    return {
      entry,
      runs,
      totalDerating,
      baseA,
      deratedPerRun,
      totalIz,
      vDropV,
      vDropPercent,
      totalAreaMm2,
      ampacityPass,
      vDropPass,
      scThermalPass,
    };
  };

  // Helper to find smallest compliant cable
  const findCompliantCable = () => {
    for (let runs = 1; runs <= 8; runs++) {
      for (const entry of IEC_CABLE_REFERENCE_TABLE) {
        if (runs > 1 && entry.sizeMm2 < 70) continue;
        const c = evalEntry(entry.sizeMm2, runs);
        if (c.ampacityPass && (config.oneWayLengthM <= 0 || c.vDropPass) && c.scThermalPass !== false) {
          return c;
        }
      }
    }
    return evalEntry(300, 8);
  };

  const autoMatch = findCompliantCable();
  const chosen =
    config.mode === 'manual'
      ? evalEntry(config.manualSizeMm2, Math.max(1, config.manualParallelRuns))
      : autoMatch;

  const sizeDisplayPerRun = formatCableSizeBd(chosen.entry.sizeMm2, config.construction);
  const strandingTag = getBdStrandingTag(chosen.entry.sizeMm2, config.construction);

  // ECC per run (IEC 60364-5-54 Table 54.2 + adiabatic)
  const rawEcc =
    chosen.entry.sizeMm2 <= 16
      ? chosen.entry.sizeMm2
      : chosen.entry.sizeMm2 <= 35
      ? 16
      : chosen.entry.sizeMm2 / 2;
  const eccPerRunMm2 = nextStandardRating(Math.max(1.5, rawEcc), STANDARD_CABLE_SIZES_MM2);
  const eccDisplay =
    chosen.runs > 1
      ? `${chosen.runs} × ${formatCableSizeBd(eccPerRunMm2, config.construction)} ${config.conductor} PE`
      : `1 × ${formatCableSizeBd(eccPerRunMm2, config.construction)} ${config.conductor} PE`;

  const coreLabel =
    config.cableType === 'single_core'
      ? phase === '3-phase'
        ? '1-Core (3P+N)'
        : '1-Core (P+N)'
      : phase === '3-phase'
      ? '3.5/4-Core'
      : '2-Core';

  const arrangementSummary = `${chosen.runs} run${chosen.runs > 1 ? 's' : ''}/phase × ${sizeDisplayPerRun} ${config.conductor} ${config.insulation} (${coreLabel}) + ${eccDisplay}`;

  let failureWarning: string | null = null;
  let recommendedAlternativeDisplay: string | null = null;

  if (!chosen.ampacityPass) {
    failureWarning = `WARNING: SELECTED CABLE IS NOT SUITABLE FOR THIS BREAKER. Derated cable ampacity Iz (${chosen.totalIz} A) is lower than breaker trip rating In/Ir (${breakerTripA} A). Violates IEC 60364-4-43 rule IB (${loadCurrentA} A) ≤ In (${breakerTripA} A) ≤ Iz (${chosen.totalIz} A).`;
    recommendedAlternativeDisplay = `${autoMatch.runs} run${autoMatch.runs > 1 ? 's' : ''}/phase × ${formatCableSizeBd(autoMatch.entry.sizeMm2, config.construction)} ${config.conductor} ${config.insulation} (Iz = ${autoMatch.totalIz} A, ΔV = ${autoMatch.vDropPercent}%)`;
  } else if (!chosen.vDropPass && config.oneWayLengthM > 0) {
    recommendedAlternativeDisplay = `${autoMatch.runs} run${autoMatch.runs > 1 ? 's' : ''}/phase × ${formatCableSizeBd(autoMatch.entry.sizeMm2, config.construction)} ${config.conductor} ${config.insulation} (ΔV = ${autoMatch.vDropPercent}%)`;
  }

  const chosenKp = getParallelKp(chosen.runs, config.installMethod);
  const deratingFormula =
    chosen.runs > 1
      ? `Iz = It × Kt × Ki × Ktype × Kg × Kp × runs = ${chosen.baseA} × ${kT} × ${install.factor} × ${kType} × ${kG} × ${chosenKp} × ${chosen.runs} = ${chosen.totalIz} A`
      : `Iz = It × Kt × Ki × Ktype × Kg = ${chosen.baseA} × ${kT} × ${install.factor} × ${kType} × ${kG} = ${chosen.totalIz} A`;

  return {
    mode: config.mode,
    dataComplete,
    sizeMm2PerRun: chosen.entry.sizeMm2,
    sizeDisplayPerRun,
    strandingTag,
    parallelRuns: chosen.runs,
    totalAreaMm2: chosen.totalAreaMm2,
    baseAmpacityPerRunA: chosen.baseA,
    totalDeratingFactor: chosen.totalDerating,
    deratingBreakdown: {
      kT,
      kInstall: install.factor,
      kType,
      kG,
      kP: chosenKp,
      formula: deratingFormula,
    },
    deratedAmpacityPerRunA: chosen.deratedPerRun,
    totalDeratedAmpacityA: chosen.totalIz,
    vDropV: chosen.vDropV,
    vDropPercent: chosen.vDropPercent,
    vDropPass: chosen.vDropPass,
    ampacityPass: chosen.ampacityPass,
    scThermalPass: chosen.scThermalPass,
    eccDisplay,
    arrangementSummary,
    recommendedAlternativeDisplay,
    failureWarning,
  };
}

// ============================================================
// CORE INTELLIGENT BREAKER + RCCB/RCBO SELECTOR
// ============================================================

export interface BreakerSelectionReport {
  verificationStatus: VerificationStatus;
  statusReasons: string[];
  warnings: string[];

  // 15 Section-12 Fields
  recommendedBreaker: string;
  breakerType: BreakerDeviceFamily;
  frameRatingA: number;
  ratedCurrentInA: number;
  tripSettingIrA: number;
  tripSettingDetail: string;
  poles: string;
  tripCurve: TripCurveType;
  tripCurveReason: string;
  loadCurrentIB: number;
  designCurrentA: number;
  marginPercentApplied: number;
  cable: CableCoordinationResult;
  rccb: {
    mode: RccbProtectionMode;
    required: boolean;
    deviceLabel: string;
    rcdType: 'AC' | 'A' | 'F' | 'B' | 'None';
    sensitivityMA: number | null;
    ratedCurrentA: number | null;
    poles: string;
    upstreamOcpdVerified: boolean;
    warning: string | null;
    explanation: string;
  };
  shortCircuit: {
    prospectiveFaultKA: number | null;
    breakerIcuKA: number;
    breakerIcsKA: number;
    breakerIcwKA: number | null;
    pass: boolean | null;
    methodDescription: string;
    formulaUsed: string;
  };
  selectionExplanation: string;
  formulaUsed: string;
  steps: string[];
  assumptions: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function selectProtectiveDevice(params: {
  loadCurrentIB: number;
  marginPercent: number; // e.g., 25 => +25% => 1.25x
  phase: PhaseType;
  voltageV: number;
  pf: number;
  category: LoadCategoryId;
  preferAcbAbove800A?: boolean;
  forceMccb?: boolean;
  isMotorCircuit?: boolean;
  motorStarter?: MotorStarterType;
  startingCurrentRatio?: number;
  startingTimeS?: number;
  cableConfig: CableCoordinationConfig;
  scConfig: ShortCircuitConfig;
  rccbConfig: RccbConfig;
  extraFormulas?: string[];
  extraSteps?: string[];
  extraAssumptions?: string[];
}): BreakerSelectionReport {
  const {
    loadCurrentIB,
    marginPercent,
    phase,
    voltageV,
    pf,
    category,
    preferAcbAbove800A = false,
    forceMccb = false,
    isMotorCircuit = false,
    motorStarter,
    startingCurrentRatio,
    startingTimeS,
    cableConfig,
    scConfig,
    rccbConfig,
  } = params;

  const warnings: string[] = [];
  const statusReasons: string[] = [];
  const assumptions: string[] = [...(params.extraAssumptions ?? [])];
  const catMeta = getLoadCategoryMeta(category);

  // 1. Design Current Calculation (NEVER divide by arbitrary constants or clamp down!)
  const safeMarginPct = Math.max(0, marginPercent);
  // Capacitor banks per IEC 60831 require >= 43% thermal margin
  const effectiveMarginPct =
    category === 'capacitor_bank' && safeMarginPct < 43 ? 43 : safeMarginPct;
  if (category === 'capacitor_bank' && safeMarginPct < 43) {
    warnings.push(
      `Capacitor bank continuous harmonic/overvoltage margin automatically raised from ${safeMarginPct}% to 43% (1.43× In per IEC 60831).`
    );
  }

  const designCurrentA = round2(loadCurrentIB * (1 + effectiveMarginPct / 100));

  // Single-phase high-load advisory (preserve user's phase, never auto-switch!)
  if (phase === '1-phase' && loadCurrentIB > 63) {
    warnings.push(
      `HIGH SINGLE-PHASE LOAD ADVISORY: ${loadCurrentIB} A on ${voltageV} V 1-Phase exceeds standard 63 A domestic single-phase service limits. Your 1-Phase selection is preserved — verify utility sanction or consider 3-Phase 400 V / 415 V distribution.`
    );
  }

  // 2. Short-Circuit Fault Level (Preliminary before cable impedance, refined if needed)
  const scResult = calculateProspectiveFaultKA({
    sc: scConfig,
    voltageV,
    phase,
    cableSizeMm2: cableConfig.mode === 'manual' ? cableConfig.manualSizeMm2 : undefined,
    cableRuns: cableConfig.mode === 'manual' ? cableConfig.manualParallelRuns : undefined,
    cableLengthM: cableConfig.oneWayLengthM,
    conductor: cableConfig.conductor,
  });
  const faultKA = scResult.faultKA;

  // 3. Automatic Device Family Selection (MCB vs MCCB vs ACB)
  let breakerType: BreakerDeviceFamily;
  let frameRatingA: number;
  let ratedCurrentInA: number;
  let tripSettingIrA: number;
  let tripSettingDetail: string;
  let defaultIcuKA: number;
  let defaultIcsKA: number;
  let defaultIcwKA: number | null = null;

  const faultExceedsMcb = faultKA !== null && faultKA > 15;
  const mustUseMccbOrAcb = designCurrentA > 63 || forceMccb || faultExceedsMcb;

  if (!mustUseMccbOrAcb) {
    // IEC 60898-1 MCB (6A - 63A)
    breakerType = 'MCB';
    ratedCurrentInA = nextStandardRating(designCurrentA, STANDARD_BREAKER_DATABASE.mcb.ratingsA);
    frameRatingA = ratedCurrentInA;
    tripSettingIrA = ratedCurrentInA;
    tripSettingDetail = `Fixed thermal-magnetic trip (In = ${ratedCurrentInA} A per IEC 60898-1)`;
    defaultIcuKA = faultKA !== null && faultKA > 10 ? 15 : 10;
    defaultIcsKA = defaultIcuKA === 15 ? 10 : 7.5;
  } else if (
    designCurrentA <= 1600 &&
    !(preferAcbAbove800A && designCurrentA > 800) &&
    !(faultKA !== null && faultKA > 70)
  ) {
    // IEC 60947-2 MCCB (63A - 1600A frames)
    breakerType = 'MCCB';
    const validFrames = STANDARD_BREAKER_DATABASE.mccb.framesA.filter((f) => f >= designCurrentA);
    frameRatingA = validFrames.length > 0 ? validFrames[0] : 1600;
    ratedCurrentInA = frameRatingA;
    // Adjustable trip Ir in 0.05× steps (0.4× to 1.0× Frame) so Ir >= designCurrentA (and >= IB)
    const minRatio = Math.max(0.4, Math.min(1.0, Math.ceil((designCurrentA / frameRatingA) * 20) / 20));
    tripSettingIrA = round2(frameRatingA * minRatio);
    if (tripSettingIrA < designCurrentA) {
      tripSettingIrA = frameRatingA;
    }
    const isElectronic = frameRatingA >= 400;
    tripSettingDetail = isElectronic
      ? `Electronic LSI/LSIG Trip: Ir = ${round2(tripSettingIrA / frameRatingA)} × ${frameRatingA} A = ${tripSettingIrA} A (Frame ${frameRatingA} A)`
      : `Adjustable Thermal-Magnetic Trip: Ir = ${round2(tripSettingIrA / frameRatingA)} × ${frameRatingA} A = ${tripSettingIrA} A (Frame ${frameRatingA} A)`;

    if (frameRatingA <= 160) {
      defaultIcuKA = 25;
      defaultIcsKA = 25;
    } else if (frameRatingA <= 250) {
      defaultIcuKA = 36;
      defaultIcsKA = 36;
    } else if (frameRatingA <= 630) {
      defaultIcuKA = 50;
      defaultIcsKA = 50;
    } else {
      defaultIcuKA = 65;
      defaultIcsKA = 65;
    }

    // Step up standard breaking capacity if fault requires higher standard class (only when not manually overridden)
    if (scConfig.manualBreakerIcuKA === null && faultKA !== null && faultKA > defaultIcuKA) {
      const higher = STANDARD_BREAKER_DATABASE.mccb.standardIcuKA.find((k) => k >= faultKA);
      if (higher) {
        defaultIcuKA = higher;
        defaultIcsKA = higher;
      }
    }
  } else {
    // IEC 60947-2 ACB (800A - 4000A)
    breakerType = 'ACB';
    const validFrames = STANDARD_BREAKER_DATABASE.acb.framesA.filter((f) => f >= designCurrentA);
    frameRatingA = validFrames.length > 0 ? validFrames[0] : 4000;
    ratedCurrentInA = frameRatingA;
    const minRatio = Math.max(0.4, Math.min(1.0, Math.ceil((designCurrentA / frameRatingA) * 20) / 20));
    tripSettingIrA = round2(frameRatingA * minRatio);
    if (tripSettingIrA < designCurrentA) tripSettingIrA = frameRatingA;

    const isdA = round2(tripSettingIrA * 6);
    const iiA = round2(frameRatingA * 10);
    const igA = round2(frameRatingA * 0.25);
    tripSettingDetail = `Draw-out Electronic LSIG: Ir = ${tripSettingIrA} A, Isd ≈ ${isdA} A (0.2s), Ii ≈ ${iiA} A, Ig ≈ ${igA} A`;

    defaultIcuKA = frameRatingA <= 1600 ? 65 : 85;
    defaultIcsKA = defaultIcuKA;
    defaultIcwKA = frameRatingA <= 1600 ? 50 : 65;
    if (scConfig.manualBreakerIcuKA === null && faultKA !== null && faultKA > defaultIcuKA) {
      const higher = STANDARD_BREAKER_DATABASE.acb.standardIcuKA.find((k) => k >= faultKA);
      if (higher) {
        defaultIcuKA = higher;
        defaultIcsKA = higher;
        defaultIcwKA = Math.min(higher, 85);
      }
    }
  }

  // Respect manual Icu override (allows testing Test I: fault > breaker Icu => FAIL)
  const breakerIcuKA =
    scConfig.manualBreakerIcuKA !== null && scConfig.manualBreakerIcuKA > 0
      ? scConfig.manualBreakerIcuKA
      : defaultIcuKA;
  const breakerIcsKA =
    scConfig.manualBreakerIcuKA !== null && scConfig.manualBreakerIcuKA > 0
      ? round2(scConfig.manualBreakerIcuKA * (breakerType === 'MCB' ? 0.75 : 1.0))
      : defaultIcsKA;

  // 4. Intelligent Poles Selection
  let poles: string;
  if (phase === '1-phase') {
    if (breakerType === 'MCB' && ratedCurrentInA <= 32 && category !== 'main_db_incomer') {
      poles = '1P+N / 2-Pole (DP)';
    } else {
      poles = '2-Pole (DP)';
    }
  } else {
    if (isMotorCircuit || category === 'induction_motor' || category === 'water_pump' || category === 'capacitor_bank') {
      poles = '3-Pole (3P)';
    } else {
      poles = '4-Pole (4P / TPN)';
    }
  }

  // 5. Intelligent Curve Selection (DO NOT assume every motor needs Type D!)
  let tripCurve: TripCurveType;
  let tripCurveReason: string;
  if (breakerType === 'ACB') {
    tripCurve = 'Electronic LSIG';
    tripCurveReason =
      'ACB uses microprocessor LSIG protection (adjustable Ir, short-time delay Isd for downstream selectivity, instantaneous Ii, and ground-fault Ig).';
  } else if (breakerType === 'MCCB') {
    tripCurve = frameRatingA >= 400 ? 'Electronic LSIG' : 'Thermal-Magnetic';
    tripCurveReason =
      frameRatingA >= 400
        ? `MCCB ≥ 400 A uses Electronic trip unit (adjustable Ir = ${tripSettingIrA} A and magnetic/short-time pickup) — IEC 60898 B/C/D curves do not apply to MCCBs.`
        : `MCCB uses IEC 60947-2 adjustable Thermal-Magnetic trip (Ir = ${tripSettingIrA} A, Im ≈ 8–10× In) — IEC 60898 B/C/D curves apply only to MCBs.`;
  } else {
    // MCB (IEC 60898-1): decide B / C / D using actual load & starting physics
    if (isMotorCircuit || category === 'induction_motor' || category === 'water_pump') {
      const startMult = startingCurrentRatio ?? 6.5;
      const startTime = startingTimeS ?? 5;
      if (motorStarter === 'VFD' || motorStarter === 'Soft Starter') {
        tripCurve = 'C';
        tripCurveReason = `Type C (5–10× In) selected because ${motorStarter} limits starting current to ~${startMult}× FLC — Type D is unnecessary and would raise earth-fault loop impedance requirements.`;
      } else if (motorStarter === 'Star-Delta' && startMult <= 3.5) {
        tripCurve = 'C';
        tripCurveReason = `Type C (5–10× In) selected because Star-Delta reduces starting current to ~${startMult}× FLC (within Type C magnetic hold threshold).`;
      } else if (startMult >= 7.5 || startTime >= 10) {
        tripCurve = 'D';
        tripCurveReason = `Type D (10–20× In) selected for high-inrush ${motorStarter ?? 'DOL'} motor (${startMult}× FLC, ${startTime}s start). Verify low earth-fault loop impedance Zs for 0.4 s disconnection.`;
      } else {
        tripCurve = 'C';
        tripCurveReason = `Type C (5–10× In) selected for standard ${motorStarter ?? 'DOL'} start (${startMult}× FLC, ${startTime}s); upgrade to MPCB (motor protection circuit breaker) or Type D only if locked-rotor peak exceeds 8× In.`;
      }
    } else {
      tripCurve = catMeta.defaultCurve;
      tripCurveReason = catMeta.notes;
    }
  }

  // 6. Cable & Breaker Coordination (IB <= In/Ir <= Iz)
  const cable = evaluateCableCoordination({
    loadCurrentA: loadCurrentIB,
    breakerTripA: tripSettingIrA,
    phase,
    voltageV,
    pf,
    faultKA,
    config: cableConfig,
  });

  // 7. RCCB / RCD / RCBO Protection Analysis (IEC 61008-1 / 61009-1)
  const resolvedRcdType: 'AC' | 'A' | 'F' | 'B' =
    rccbConfig.rcdType === 'auto' ? catMeta.recommendedRcdType : rccbConfig.rcdType;
  const resolvedSensMA: 30 | 100 | 300 =
    rccbConfig.manualSensitivityMA ??
    (rccbConfig.purpose === 'shock_30mA'
      ? 30
      : rccbConfig.purpose === 'equipment_100mA' || rccbConfig.purpose === 'special_electronic'
      ? 100
      : 300);

  const rcdPoles = phase === '1-phase' ? '2-Pole (1P+N)' : '4-Pole (3P+N)';
  let rccbDeviceLabel = 'None Selected';
  let rccbRatedA: number | null = null;
  let rccbUpstreamOcpdVerified = true;
  let rccbWarning: string | null = null;
  let rccbExplanation = '';

  if (rccbConfig.protectionMode === 'none') {
    rccbDeviceLabel = 'Not Included (Overcurrent Only)';
    rccbExplanation =
      'No residual current protection selected. Add 30 mA RCD/RCBO for socket outlets, wet areas, and personal shock protection per BNBC/IEC 60364-4-41.';
    if (
      category === 'sockets_general' ||
      category === 'water_heater' ||
      category === 'ev_charger'
    ) {
      rccbWarning = `Shock Protection Advisory: ${catMeta.label} normally requires 30 mA RCD/RCBO personal shock protection.`;
      warnings.push(rccbWarning);
    }
  } else if (rccbConfig.protectionMode === 'rccb_only') {
    // CRITICAL SAFETY RULE (Test H): RCCB has NO overcurrent/short-circuit protection!
    rccbRatedA = nextStandardRating(
      Math.max(25, tripSettingIrA),
      STANDARD_BREAKER_DATABASE.rccbRcbo.rccbRatingsA
    );
    rccbUpstreamOcpdVerified = false;
    rccbDeviceLabel = `${rccbRatedA} A ${rcdPoles} RCCB, ${resolvedSensMA} mA, Type ${resolvedRcdType} (UNPROTECTED — NO UPSTREAM OCPD)`;
    rccbWarning =
      'CRITICAL PROTECTION WARNING: An RCCB (IEC 61008-1) provides ONLY earth-leakage/residual-current protection and has NO overload or short-circuit protection. Using an RCCB without a coordinated upstream MCB/MCCB/Fuse is UNSAFE — add upstream overcurrent protection or switch to an RCBO.';
    rccbExplanation =
      'Standalone RCCB selected without upstream overcurrent protective device. Upstream MCB/MCCB rated ≤ RCCB In is mandatory.';
    warnings.push(rccbWarning);
  } else if (rccbConfig.protectionMode === 'rcbo') {
    if (tripSettingIrA <= 63) {
      rccbRatedA = nextStandardRating(tripSettingIrA, STANDARD_BREAKER_DATABASE.rccbRcbo.rcboRatingsA);
      rccbDeviceLabel = `${rccbRatedA} A ${rcdPoles} RCBO, Curve ${tripCurve === 'B' || tripCurve === 'C' || tripCurve === 'D' ? tripCurve : 'C'}, ${resolvedSensMA} mA, Type ${resolvedRcdType} (IEC 61009-1)`;
      rccbExplanation = `Combined Overcurrent + Residual Current protection in one unit (Type ${resolvedRcdType}, ${resolvedSensMA} mA).`;
    } else {
      rccbRatedA = null;
      rccbDeviceLabel = `Use ${frameRatingA} A MCCB + External ELR (${resolvedSensMA} mA, Type ${resolvedRcdType}) + CBCT + Shunt Trip`;
      rccbExplanation = `Design current (${designCurrentA} A) exceeds standard 63 A RCBO range — switched to MCCB + Earth Leakage Relay (ELR) + Core Balance CT.`;
    }
  } else if (rccbConfig.protectionMode === 'elr_cbct' || tripSettingIrA > 125) {
    rccbRatedA = frameRatingA;
    rccbDeviceLabel = `Earth Leakage Relay (ELR) + CBCT + Shunt Trip on ${frameRatingA} A ${breakerType} (${resolvedSensMA} mA, Type ${resolvedRcdType})`;
    rccbExplanation = `Circuit rating (${tripSettingIrA} A) exceeds standard 125 A RCCB frame — use separate ELR + CBCT coordinated with ${breakerType} shunt trip.`;
  } else {
    // rccb_with_ocpd
    rccbRatedA = nextStandardRating(
      Math.max(25, tripSettingIrA),
      STANDARD_BREAKER_DATABASE.rccbRcbo.rccbRatingsA
    );
    rccbDeviceLabel = `${rccbRatedA} A ${rcdPoles} RCCB, ${resolvedSensMA} mA, Type ${resolvedRcdType} (IEC 61008-1) — Protected by ${tripSettingIrA} A ${breakerType}`;
    rccbExplanation = `RCCB rated current (${rccbRatedA} A) ≥ upstream ${breakerType} rating (${tripSettingIrA} A). Type ${resolvedRcdType} matches ${catMeta.label} fault waveform.`;
  }

  // Warn if Type AC manually forced on electronic/inverter loads
  if (
    rccbConfig.protectionMode !== 'none' &&
    resolvedRcdType === 'AC' &&
    ['ac_inverter', 'ev_charger', 'solar_pv', 'ups_it', 'elevator'].includes(category)
  ) {
    warnings.push(
      `RCD Type Mismatch Warning: Type AC RCD cannot reliably detect pulsating/smooth DC earth faults from ${catMeta.label}. Use Type ${catMeta.recommendedRcdType} RCD instead.`
    );
  }

  // 8. Short-Circuit Breaking Capacity Check (Test I)
  const scBreakingPass = faultKA === null ? null : breakerIcuKA >= faultKA;
  if (scBreakingPass === false) {
    warnings.push(
      `SHORT-CIRCUIT BREAKING CAPACITY FAIL: Prospective fault current (${faultKA} kA) exceeds selected ${breakerType} breaking capacity Icu (${breakerIcuKA} kA). Upgrade breaker breaking capacity or review fault current.`
    );
  }
  if (cable.failureWarning) {
    warnings.push(cable.failureWarning);
  }
  if (cable.dataComplete && !cable.vDropPass) {
    warnings.push(
      `Voltage Drop Advisory: Selected cable voltage drop is ${cable.vDropPercent}% (${cable.vDropV} V), exceeding ${cableConfig.maxVDropPercent}% limit.`
    );
  }
  if (cable.scThermalPass === false) {
    warnings.push(
      `Cable Short-Circuit Thermal Withstand FAIL: Cable phase area (${cable.totalAreaMm2} mm²) is insufficient for ${faultKA} kA over ${cableConfig.disconnectionTimeS} s.`
    );
  }

  // 9. Strict Verification Status Determination
  let verificationStatus: VerificationStatus;
  const hardFail =
    !cable.ampacityPass ||
    scBreakingPass === false ||
    cable.scThermalPass === false ||
    !rccbUpstreamOcpdVerified;

  const missingData = faultKA === null || !cable.dataComplete;

  if (hardFail) {
    verificationStatus = 'FAIL';
    if (!cable.ampacityPass) {
      statusReasons.push('Cable ampacity Iz < Breaker trip setting In/Ir (IB ≤ In ≤ Iz violated).');
    }
    if (scBreakingPass === false) {
      statusReasons.push(`Prospective fault current (${faultKA} kA) > Breaker Icu (${breakerIcuKA} kA).`);
    }
    if (cable.scThermalPass === false) {
      statusReasons.push('Cable thermal short-circuit withstand S ≥ I√t/k failed.');
    }
    if (!rccbUpstreamOcpdVerified) {
      statusReasons.push('RCCB-only selected without upstream overcurrent protection (unsafe per IEC 61008-1).');
    }
  } else if (missingData) {
    verificationStatus = 'DATA REQUIRED';
    if (faultKA === null) {
      statusReasons.push('Prospective short-circuit fault current (kA) is missing — breaking capacity cannot be marked PASS.');
    }
    if (!cable.dataComplete) {
      statusReasons.push('Cable installation parameters (length, ambient temp, grouping) are incomplete.');
    }
  } else if (
    (phase === '1-phase' && loadCurrentIB > 63) ||
    !cable.vDropPass ||
    designCurrentA > 1600
  ) {
    verificationStatus = 'ENGINEERING REVIEW REQUIRED';
    if (phase === '1-phase' && loadCurrentIB > 63) {
      statusReasons.push(`Single-phase load (${loadCurrentIB} A) exceeds 63 A typical service limit — review supply phase system.`);
    }
    if (!cable.vDropPass) {
      statusReasons.push(`Voltage drop (${cable.vDropPercent}%) exceeds configured ${cableConfig.maxVDropPercent}% limit.`);
    }
    if (designCurrentA > 1600) {
      statusReasons.push('High-current ACB switchgear (> 1600 A) requires full selectivity & busbar thermal study.');
    }
  } else {
    verificationStatus = 'PASS';
    statusReasons.push(
      `All checks passed: IB (${loadCurrentIB} A) ≤ In/Ir (${tripSettingIrA} A) ≤ Iz (${cable.totalDeratedAmpacityA} A), Icu (${breakerIcuKA} kA) ≥ Ik (${faultKA} kA), ΔV = ${cable.vDropPercent}% ≤ ${cableConfig.maxVDropPercent}%.`
    );
  }

  // Build primary recommendation string
  const recommendedBreaker =
    breakerType === 'MCB'
      ? `${ratedCurrentInA} A ${poles} MCB (Type ${tripCurve}, ${breakerIcuKA} kA)`
      : breakerType === 'MCCB'
      ? `${frameRatingA} A Frame ${poles} MCCB (Trip Ir = ${tripSettingIrA} A, Icu = ${breakerIcuKA} kA)`
      : `${frameRatingA} A Frame ${poles} ACB (Draw-out, LSIG Ir = ${tripSettingIrA} A, Icu = ${breakerIcuKA} kA)`;

  const selectionExplanation =
    breakerType === 'MCB'
      ? `Design current ${designCurrentA} A (IB ${loadCurrentIB} A + ${effectiveMarginPct}% margin) falls within IEC 60898-1 MCB range (≤ 63 A). Selected ${ratedCurrentInA} A Type ${tripCurve} MCB (${poles}) satisfying IB (${loadCurrentIB} A) ≤ In (${ratedCurrentInA} A) ≤ Iz (${cable.totalDeratedAmpacityA} A).`
      : breakerType === 'MCCB'
      ? `Design current ${designCurrentA} A exceeds standard 63 A MCB range (or high fault level applies). Automatically selected IEC 60947-2 ${frameRatingA} A Frame MCCB with adjustable trip setting Ir = ${tripSettingIrA} A (${poles}, Icu = ${breakerIcuKA} kA) coordinated with ${cable.arrangementSummary}.`
      : `High-current feeder (${designCurrentA} A) requires IEC 60947-2 Air Circuit Breaker (${frameRatingA} A Frame ACB, Electronic LSIG Ir = ${tripSettingIrA} A, Icu = ${breakerIcuKA} kA, Icw = ${defaultIcwKA} kA) for thermal durability and discrimination.`;

  const baseFormula = `I_design = IB × (1 + Margin%) = ${loadCurrentIB} × ${round2(1 + effectiveMarginPct / 100)} = ${designCurrentA} A;  Coordination: IB (${loadCurrentIB} A) ≤ In/Ir (${tripSettingIrA} A) ≤ Iz (${cable.totalDeratedAmpacityA} A)`;
  const formulaUsed =
    params.extraFormulas && params.extraFormulas.length > 0
      ? `${params.extraFormulas.join('  |  ')}  |  ${baseFormula}`
      : baseFormula;

  const steps: string[] = [
    ...(params.extraSteps ?? []),
    `Step A — Load & Design Current: IB = ${loadCurrentIB} A; with +${effectiveMarginPct}% design margin → I_design = ${loadCurrentIB} × ${round2(1 + effectiveMarginPct / 100)} = ${designCurrentA} A.`,
    `Step B — Protective Device Family: ${
      breakerType === 'MCB'
        ? `I_design (${designCurrentA} A) ≤ 63 A → IEC 60898-1 MCB selected: ${ratedCurrentInA} A ${poles}, Curve Type ${tripCurve}.`
        : breakerType === 'MCCB'
        ? `I_design (${designCurrentA} A) > 63 A → IEC 60947-2 MCCB selected: ${frameRatingA} A Frame, Trip Setting Ir = ${tripSettingIrA} A (${poles}).`
        : `High-current / Main Incomer (${designCurrentA} A) → IEC 60947-2 ACB selected: ${frameRatingA} A Frame, LSIG Ir = ${tripSettingIrA} A (${poles}).`
    }`,
    `Step C — Cable Coordination (IB ≤ In ≤ Iz): ${cable.arrangementSummary} → Base = ${cable.baseAmpacityPerRunA} A/run, Total Derating = ${cable.totalDeratingFactor}, Total Derated Iz = ${cable.totalDeratedAmpacityA} A (${cable.ampacityPass ? 'PASS' : 'FAIL'}).`,
    `Step D — Short-Circuit Check: ${scResult.formulaUsed}; Breaker Icu = ${breakerIcuKA} kA (${scBreakingPass === null ? 'DATA REQUIRED' : scBreakingPass ? 'PASS: Icu ≥ Ik' : 'FAIL: Ik > Icu'}).`,
    `Step E — Residual Current (RCCB/RCBO): ${rccbDeviceLabel}.`,
  ];

  assumptions.push(
    `Supply: ${phase === '3-phase' ? '3-Phase' : '1-Phase'} ${voltageV} V, 50 Hz, PF = ${pf}.`,
    `Ambient Temp = ${cableConfig.ambientTempC}°C, Grouping = ${cableConfig.groupingFactor}, Route Length = ${cableConfig.oneWayLengthM} m (${cableConfig.conductor} ${cableConfig.insulation}).`,
    `Verify exact time-current curves, Ics%, and back-up/selectivity tables from manufacturer catalog & BNBC 2020.`
  );

  const recommendationEn =
    verificationStatus === 'PASS'
      ? `Verified Design (${verificationStatus}): Install ${recommendedBreaker} with ${cable.arrangementSummary}. Residual protection: ${rccbDeviceLabel}.`
      : `Status: ${verificationStatus}. ${statusReasons.join(' ')} Proposed device: ${recommendedBreaker}.`;

  const recommendationBn =
    verificationStatus === 'PASS'
      ? `যাচাইকৃত ডিজাইন (PASS): ${recommendedBreaker} এবং ক্যাবল ${cable.arrangementSummary} ব্যবহার করুন। আর্থ-লিকেজ সুরক্ষা: ${rccbDeviceLabel}।`
      : `স্ট্যাটাস: ${verificationStatus}। ${
          !cable.ampacityPass
            ? 'সতর্কতা: নির্বাচিত ক্যাবলের অ্যাম্পাসিটি ব্রেকারের চেয়ে কম — বড় ক্যাবল ব্যবহার করুন।'
            : !rccbUpstreamOcpdVerified
            ? 'সতর্কতা: শুধু RCCB ওভারলোড/শর্ট-সার্কিট প্রোটেকশন দেয় না — আপস্ট্রিম MCB/MCCB বা RCBO ব্যবহার করুন।'
            : scBreakingPass === false
            ? 'সতর্কতা: ফল্ট কারেন্ট ব্রেকারের ব্রেকিং ক্যাপাসিটি (Icu)-এর চেয়ে বেশি।'
            : 'চূড়ান্ত ডিজাইনের আগে ফল্ট লেভেল, ভোল্টেজ ড্রপ ও ক্যাটালগ যাচাই করুন।'
        }`;

  return {
    verificationStatus,
    statusReasons,
    warnings,
    recommendedBreaker,
    breakerType,
    frameRatingA,
    ratedCurrentInA,
    tripSettingIrA,
    tripSettingDetail,
    poles,
    tripCurve,
    tripCurveReason,
    loadCurrentIB,
    designCurrentA,
    marginPercentApplied: effectiveMarginPct,
    cable,
    rccb: {
      mode: rccbConfig.protectionMode,
      required: rccbConfig.protectionMode !== 'none',
      deviceLabel: rccbDeviceLabel,
      rcdType: rccbConfig.protectionMode === 'none' ? 'None' : resolvedRcdType,
      sensitivityMA: rccbConfig.protectionMode === 'none' ? null : resolvedSensMA,
      ratedCurrentA: rccbRatedA,
      poles: rcdPoles,
      upstreamOcpdVerified: rccbUpstreamOcpdVerified,
      warning: rccbWarning,
      explanation: rccbExplanation,
    },
    shortCircuit: {
      prospectiveFaultKA: faultKA,
      breakerIcuKA,
      breakerIcsKA,
      breakerIcwKA: defaultIcwKA,
      pass: scBreakingPass,
      methodDescription: scResult.methodDescription,
      formulaUsed: scResult.formulaUsed,
    },
    selectionExplanation,
    formulaUsed,
    steps,
    assumptions,
    recommendationEn,
    recommendationBn,
  };
}

// ============================================================
// SECTION 1: GENERAL MCB / MCCB (SINGLE OR MULTI-LOAD)
// ============================================================

export interface GeneralBreakerInput {
  entryMode: 'single' | 'multi';
  // Single load inputs
  singleValue: number;
  singleUnit: PowerInputUnit;
  phase: PhaseType;
  voltageV: number;
  pf: number;
  category: LoadCategoryId;
  marginPercent: number; // e.g. 25 => +25%
  // Multi-load schedule
  loads: GeneralLoadItem[];
  overallDiversityFactor: number; // 0.3 - 1.0 (applied to multi-load total)
  cableConfig: CableCoordinationConfig;
  scConfig: ShortCircuitConfig;
  rccbConfig: RccbConfig;
}

export interface GeneralLoadComputedRow {
  item: GeneralLoadItem;
  unitCurrentA: number;
  connectedCurrentA: number;
  demandCurrentA: number;
  connectedKW: number;
  demandKW: number;
  connectedKVA: number;
  demandKVA: number;
  individualBreakerLabel: string;
  individualCableLabel: string;
}

export interface GeneralBreakerResult {
  entryMode: 'single' | 'multi';
  rows: GeneralLoadComputedRow[];
  totalConnectedKW: number;
  totalDemandKW: number;
  totalConnectedKVA: number;
  totalDemandKVA: number;
  diversifiedDemandKW: number;
  diversifiedDemandKVA: number;
  effectivePF: number;
  report: BreakerSelectionReport;
}

export function evaluateGeneralBreaker(input: GeneralBreakerInput): GeneralBreakerResult {
  if (input.entryMode === 'single') {
    const calc = computeSingleItemElectricals({
      value: input.singleValue,
      unit: input.singleUnit,
      phase: input.phase,
      voltageV: input.voltageV,
      pf: input.pf,
      quantity: 1,
      demandFactor: 1,
    });

    const report = selectProtectiveDevice({
      loadCurrentIB: calc.unitCurrentA,
      marginPercent: input.marginPercent,
      phase: input.phase,
      voltageV: input.voltageV,
      pf: input.pf,
      category: input.category,
      cableConfig: input.cableConfig,
      scConfig: input.scConfig,
      rccbConfig: input.rccbConfig,
      extraFormulas: [calc.formulaUsed],
      extraSteps: [`Input Calculation: ${calc.formulaUsed} (${calc.connectedKW} kW / ${calc.connectedKVA} kVA)`],
    });

    return {
      entryMode: 'single',
      rows: [],
      totalConnectedKW: calc.connectedKW,
      totalDemandKW: calc.demandKW,
      totalConnectedKVA: calc.connectedKVA,
      totalDemandKVA: calc.demandKVA,
      diversifiedDemandKW: calc.demandKW,
      diversifiedDemandKVA: calc.demandKVA,
      effectivePF: input.pf,
      report,
    };
  }

  // Multi-load schedule mode
  const diversity = Math.min(1, Math.max(0.2, input.overallDiversityFactor || 1));
  const rows: GeneralLoadComputedRow[] = input.loads.map((item) => {
    const calc = computeSingleItemElectricals({
      value: item.value,
      unit: item.unit,
      phase: item.phase,
      voltageV: item.voltageV,
      pf: item.pf,
      quantity: item.quantity,
      demandFactor: item.demandFactor,
    });
    const indDesignA = round2(calc.demandCurrentA * 1.25);
    const cat = getLoadCategoryMeta(item.category);
    let indTripA: number;
    let indLabel: string;
    if (indDesignA <= 63) {
      indTripA = nextStandardRating(indDesignA, STANDARD_BREAKER_DATABASE.mcb.ratingsA);
      indLabel = `${indTripA}A ${item.phase === '3-phase' ? '3P/4P' : '1P/2P'} MCB (Type ${cat.defaultCurve})`;
    } else {
      indTripA = nextStandardRating(indDesignA, STANDARD_BREAKER_DATABASE.mccb.framesA);
      indLabel = `${indTripA}A ${item.phase === '3-phase' ? '4P' : '2P'} MCCB`;
    }
    const indCable = evaluateCableCoordination({
      loadCurrentA: calc.demandCurrentA,
      breakerTripA: indTripA,
      phase: item.phase,
      voltageV: item.voltageV,
      pf: item.pf,
      faultKA: null,
      config: { ...input.cableConfig, mode: 'auto', oneWayLengthM: Math.min(25, input.cableConfig.oneWayLengthM || 20) },
    });
    return {
      item,
      unitCurrentA: calc.unitCurrentA,
      connectedCurrentA: calc.connectedCurrentA,
      demandCurrentA: calc.demandCurrentA,
      connectedKW: calc.connectedKW,
      demandKW: calc.demandKW,
      connectedKVA: calc.connectedKVA,
      demandKVA: calc.demandKVA,
      individualBreakerLabel: indLabel,
      individualCableLabel: `${indCable.parallelRuns} × ${indCable.sizeDisplayPerRun} ${input.cableConfig.conductor}`,
    };
  });

  const totalConnectedKW = round3(rows.reduce((s, r) => s + r.connectedKW, 0));
  const totalDemandKW = round3(rows.reduce((s, r) => s + r.demandKW, 0));
  const totalConnectedKVA = round3(rows.reduce((s, r) => s + r.connectedKVA, 0));
  const totalDemandKVA = round3(rows.reduce((s, r) => s + r.demandKVA, 0));

  const diversifiedDemandKW = round3(totalDemandKW * diversity);
  const diversifiedDemandKVA = round3(totalDemandKVA * diversity);
  const effectivePF =
    diversifiedDemandKVA > 0
      ? round3(Math.min(1, Math.max(0.5, diversifiedDemandKW / diversifiedDemandKVA)))
      : input.pf;

  const phaseMult = input.phase === '3-phase' ? SQRT3 : 1;
  const feederCurrentIB = round2((diversifiedDemandKVA * 1000) / (phaseMult * Math.max(1, input.voltageV)));

  const report = selectProtectiveDevice({
    loadCurrentIB: feederCurrentIB,
    marginPercent: input.marginPercent,
    phase: input.phase,
    voltageV: input.voltageV,
    pf: effectivePF,
    category: input.category,
    cableConfig: input.cableConfig,
    scConfig: input.scConfig,
    rccbConfig: input.rccbConfig,
    extraFormulas: [
      `Multi-Load Total (${rows.length} entries): Connected = ${totalConnectedKW} kW (${totalConnectedKVA} kVA); Demand × Diversity (${diversity}) = ${diversifiedDemandKW} kW (${diversifiedDemandKVA} kVA); Feeder IB = ${feederCurrentIB} A`,
    ],
    extraSteps: [
      `Multi-Load Aggregation (${rows.length} loads): Connected = ${totalConnectedKW} kW / ${totalConnectedKVA} kVA; after individual Demand Factors = ${totalDemandKW} kW; after Group Diversity (${diversity}) = ${diversifiedDemandKW} kW (${diversifiedDemandKVA} kVA).`,
      `Feeder Current on ${input.phase === '3-phase' ? '3Φ' : '1Φ'} ${input.voltageV} V: IB = (${diversifiedDemandKVA} × 1000) / (${input.phase === '3-phase' ? '√3 × ' : ''}${input.voltageV}) = ${feederCurrentIB} A.`,
    ],
    extraAssumptions: [
      `Group Diversity Factor = ${diversity} applied to ${rows.length} aggregated loads.`,
    ],
  });

  return {
    entryMode: 'multi',
    rows,
    totalConnectedKW,
    totalDemandKW,
    totalConnectedKVA,
    totalDemandKVA,
    diversifiedDemandKW,
    diversifiedDemandKVA,
    effectivePF,
    report,
  };
}

// ============================================================
// SECTION 2: AC BREAKER (MULTIPLE AC UNITS + INDIVIDUAL + GROUP FEEDER)
// ============================================================

export interface AcUnitComputedRow {
  unit: AcUnitItem;
  coolingBtuPerH: number;
  coolingTons: number;
  estimatedInputKW: number;
  runningCurrentPerUnitA: number;
  currentSource: 'Manufacturer Rated Current' | 'Rated Input kW' | 'Estimated from BTU/Ton & COP';
  estimatedLraA: number;
  totalConnectedCurrentA: number;
  demandCurrentA: number;
  individualBreaker: string;
  individualCurve: 'C' | 'D';
  individualRcd: string;
  individualCable: string;
}

export interface AcScheduleInput {
  units: AcUnitItem[];
  feederPhase: PhaseType;
  feederVoltageV: number;
  groupDiversityFactor: number;
  marginPercent: number;
  cableConfig: CableCoordinationConfig;
  scConfig: ShortCircuitConfig;
  rccbConfig: RccbConfig;
}

export interface AcScheduleResult {
  rows: AcUnitComputedRow[];
  totalCoolingTons: number;
  totalConnectedKW: number;
  totalDemandKW: number;
  diversifiedFeederCurrentA: number;
  groupFeederReport: BreakerSelectionReport;
}

export function evaluateAcBreakerSchedule(input: AcScheduleInput): AcScheduleResult {
  const diversity = Math.min(1, Math.max(0.3, input.groupDiversityFactor || 0.85));

  const rows: AcUnitComputedRow[] = input.units.map((unit) => {
    const v = Math.max(1, unit.voltageV);
    const pf = Math.min(1, Math.max(0.5, unit.pf || (unit.isInverter ? 0.92 : 0.85)));
    const phaseMult = unit.phase === '3-phase' ? SQRT3 : 1;
    const cop = Math.max(1.5, unit.copEer || (unit.isInverter ? 3.5 : 2.9));

    let coolingBtuPerH = 18000;
    let coolingTons = 1.5;
    let estimatedInputKW = 1.6;
    let runningCurrentPerUnitA = 0;
    let currentSource: AcUnitComputedRow['currentSource'] = 'Estimated from BTU/Ton & COP';

    if (unit.capacityMode === 'ton') {
      coolingTons = unit.capacityValue;
      coolingBtuPerH = round2(unit.capacityValue * 12000);
      // 1 Ton = 3.517 kW thermal -> Electrical Input kW = (Tons * 3.517) / COP
      estimatedInputKW = round3((unit.capacityValue * 3.517) / cop);
    } else if (unit.capacityMode === 'btu') {
      coolingBtuPerH = unit.capacityValue;
      coolingTons = round2(unit.capacityValue / 12000);
      estimatedInputKW = round3((coolingTons * 3.517) / cop);
    } else if (unit.capacityMode === 'kw') {
      estimatedInputKW = round3(unit.capacityValue);
      coolingTons = round2((unit.capacityValue * cop) / 3.517);
      coolingBtuPerH = round2(coolingTons * 12000);
      currentSource = 'Rated Input kW';
    } else {
      // Direct amp input
      runningCurrentPerUnitA = round2(unit.capacityValue);
      estimatedInputKW = round3((phaseMult * v * runningCurrentPerUnitA * pf) / 1000);
      coolingTons = round2((estimatedInputKW * cop) / 3.517);
      coolingBtuPerH = round2(coolingTons * 12000);
      currentSource = 'Manufacturer Rated Current';
    }

    // Priority: 1. Manufacturer Rated Current (A) -> 2. Rated Input Power (W or kW) -> 3. BTU/Ton + COP (Preliminary Estimate)
    if (unit.ratedCurrentOverrideA !== null && unit.ratedCurrentOverrideA > 0) {
      runningCurrentPerUnitA = round2(unit.ratedCurrentOverrideA);
      estimatedInputKW =
        unit.ratedInputPowerW !== undefined && unit.ratedInputPowerW !== null && unit.ratedInputPowerW > 0
          ? round3(unit.ratedInputPowerW / 1000)
          : round3((phaseMult * v * runningCurrentPerUnitA * pf) / 1000);
      currentSource = 'Manufacturer Rated Current';
    } else if (unit.ratedInputPowerW !== undefined && unit.ratedInputPowerW !== null && unit.ratedInputPowerW > 0) {
      estimatedInputKW = round3(unit.ratedInputPowerW / 1000);
      runningCurrentPerUnitA = round2(unit.ratedInputPowerW / (phaseMult * v * pf));
      currentSource = 'Rated Input kW';
    } else if (unit.capacityMode !== 'amp') {
      runningCurrentPerUnitA = round2((estimatedInputKW * 1000) / (phaseMult * v * pf));
    }

    const estimatedLraA =
      unit.lraAmps !== null && unit.lraAmps > 0
        ? round2(unit.lraAmps)
        : round2(runningCurrentPerUnitA * (unit.isInverter ? 2.0 : 5.2));

    // Individual AC circuit breaker sizing (25% margin for Inverter, 35% for Non-Inverter compressor)
    const indMargin = unit.isInverter ? 1.25 : 1.35;
    const indDesignA = round2(runningCurrentPerUnitA * indMargin);
    const lraRatio = runningCurrentPerUnitA > 0 ? estimatedLraA / runningCurrentPerUnitA : 2;
    const individualCurve: 'C' | 'D' = !unit.isInverter && lraRatio >= 7.5 ? 'D' : 'C';

    let individualBreaker: string;
    let indTripA: number;
    if (indDesignA <= 63) {
      indTripA = nextStandardRating(indDesignA, STANDARD_BREAKER_DATABASE.mcb.ratingsA);
      // Enforce minimum 16A for 1.5T+ AC, 20A for 2T+ AC if close
      individualBreaker = `${indTripA} A ${unit.phase === '3-phase' ? '3P/4P' : '2P (DP)'} MCB (Type ${individualCurve})`;
    } else {
      const frame = nextStandardRating(indDesignA, STANDARD_BREAKER_DATABASE.mccb.framesA);
      indTripA = round2(frame * Math.min(1, Math.max(0.4, Math.ceil((indDesignA / frame) * 20) / 20)));
      individualBreaker = `${frame} A Frame ${unit.phase === '3-phase' ? '4P' : '2P'} MCCB (Ir = ${indTripA} A)`;
    }

    const rcdType = unit.isInverter ? 'Type F / Type A' : 'Type A';
    const individualRcd =
      indTripA <= 63
        ? `30 mA ${rcdType} RCBO / RCCB`
        : `100 mA ${rcdType} ELR + CBCT`;

    const indCableCoord = evaluateCableCoordination({
      loadCurrentA: runningCurrentPerUnitA,
      breakerTripA: indTripA,
      phase: unit.phase,
      voltageV: v,
      pf,
      faultKA: null,
      config: { ...input.cableConfig, mode: 'auto', oneWayLengthM: Math.min(25, input.cableConfig.oneWayLengthM || 20) },
    });

    const qty = Math.max(1, unit.quantity);
    const df = Math.min(1, Math.max(0.2, unit.demandFactor || 1));

    return {
      unit,
      coolingBtuPerH,
      coolingTons,
      estimatedInputKW,
      runningCurrentPerUnitA,
      currentSource,
      estimatedLraA,
      totalConnectedCurrentA: round2(runningCurrentPerUnitA * qty),
      demandCurrentA: round2(runningCurrentPerUnitA * qty * df),
      individualBreaker,
      individualCurve,
      individualRcd,
      individualCable: `${indCableCoord.parallelRuns} × ${indCableCoord.sizeDisplayPerRun} ${input.cableConfig.conductor} ${input.cableConfig.insulation}`,
    };
  });

  const totalCoolingTons = round2(rows.reduce((s, r) => s + r.coolingTons * Math.max(1, r.unit.quantity), 0));
  const totalConnectedKW = round3(rows.reduce((s, r) => s + r.estimatedInputKW * Math.max(1, r.unit.quantity), 0));
  const totalDemandKW = round3(
    rows.reduce((s, r) => s + r.estimatedInputKW * Math.max(1, r.unit.quantity) * Math.min(1, Math.max(0.2, r.unit.demandFactor)), 0)
  );

  // Compute group feeder kVA and current on feeder phase/voltage
  const totalDemandKVA = round3(
    rows.reduce((s, r) => {
      const pf = Math.min(1, Math.max(0.5, r.unit.pf || 0.88));
      return s + (r.estimatedInputKW * Math.max(1, r.unit.quantity) * Math.min(1, Math.max(0.2, r.unit.demandFactor))) / pf;
    }, 0)
  );
  const diversifiedKVA = round3(totalDemandKVA * diversity);
  const diversifiedKW = round3(totalDemandKW * diversity);
  const avgPf = diversifiedKVA > 0 ? round3(Math.min(1, Math.max(0.6, diversifiedKW / diversifiedKVA))) : 0.88;
  const feederMult = input.feederPhase === '3-phase' ? SQRT3 : 1;
  const diversifiedFeederCurrentA = round2((diversifiedKVA * 1000) / (feederMult * Math.max(1, input.feederVoltageV)));

  const hasInverter = input.units.some((u) => u.isInverter);
  const groupFeederReport = selectProtectiveDevice({
    loadCurrentIB: diversifiedFeederCurrentA,
    marginPercent: input.marginPercent,
    phase: input.feederPhase,
    voltageV: input.feederVoltageV,
    pf: avgPf,
    category: hasInverter ? 'ac_inverter' : 'ac_non_inverter',
    cableConfig: input.cableConfig,
    scConfig: input.scConfig,
    rccbConfig: input.rccbConfig,
    extraFormulas: [
      `AC Group (${rows.length} line items, ${totalCoolingTons} Ton total): Demand = ${totalDemandKW} kW × Diversity ${diversity} = ${diversifiedKW} kW (${diversifiedKVA} kVA); Group Feeder IB = ${diversifiedFeederCurrentA} A`,
    ],
    extraSteps: [
      `Individual AC Units: ${rows.map((r) => `${r.unit.name} (${r.runningCurrentPerUnitA} A × ${r.unit.quantity} → ${r.individualBreaker})`).join('; ')}.`,
      `Group AC Feeder: Total Demand = ${diversifiedKW} kW (${diversifiedKVA} kVA at PF ${avgPf}, Diversity = ${diversity}) → Group IB = ${diversifiedFeederCurrentA} A on ${input.feederPhase} ${input.feederVoltageV} V.`,
    ],
    extraAssumptions: [
      `Cooling-to-Electrical conversion uses 1 Ton = 12,000 BTU/h = 3.517 kW_th divided by COP/EER unless manufacturer rated current (A) or input kW is specified.`,
      `Group AC Diversity Factor = ${diversity}.`,
    ],
  });

  // If any AC unit relied purely on BTU/Ton estimation (no manufacturer rated current or rated input power),
  // explicitly flag the overall schedule as PRELIMINARY rather than verified PASS.
  const preliminaryAcUnits = rows.filter((r) => r.currentSource === 'Estimated from BTU/Ton & COP');
  if (preliminaryAcUnits.length > 0) {
    groupFeederReport.warnings.push(
      `PRELIMINARY AC ESTIMATE: ${preliminaryAcUnits.map((r) => r.unit.name).join(', ')} calculated from cooling capacity (BTU/Ton & COP) without nameplate Rated Current (A) or Rated Input Power (W). Verify manufacturer datasheet before final breaker installation.`
    );
    if (groupFeederReport.verificationStatus === 'PASS') {
      groupFeederReport.verificationStatus = 'PRELIMINARY';
      groupFeederReport.statusReasons.unshift(
        `One or more AC units use estimated BTU/Ton-to-Amp conversion — enter manufacturer Rated Current (A) or Rated Input Power (W) for verified PASS.`
      );
    }
  }

  return {
    rows,
    totalCoolingTons,
    totalConnectedKW,
    totalDemandKW,
    diversifiedFeederCurrentA,
    groupFeederReport,
  };
}

// ============================================================
// SECTION 3: MOTOR BREAKER (MPCB/MCCB + OLR + CONTACTOR + CABLE)
// ============================================================

const STANDARD_CONTACTOR_AC3_A = [9, 12, 18, 25, 32, 40, 50, 65, 80, 95, 115, 150, 185, 225, 265, 330, 400, 500, 630, 800];
const STANDARD_MPCB_FRAMES_A = [1.6, 2.5, 4, 6.3, 10, 14, 18, 25, 32, 40, 50, 63, 80, 100];

export interface MotorComputedRow {
  motor: MotorLoadItem;
  shaftPowerKW: number;
  electricalInputKW: number;
  flcAmps: number; // Full Load Current
  startingMultiplierUsed: number;
  startingCurrentA: number;
  shortCircuitDevice: string;
  overloadRelayRange: string;
  overloadSettingA: number;
  contactorRating: string;
  feederCable: string;
  curveAndStarterNote: string;
  individualDesignA: number;
}

export interface MotorScheduleInput {
  motors: MotorLoadItem[];
  feederPhase: PhaseType;
  feederVoltageV: number;
  groupDiversityFactor: number;
  cableConfig: CableCoordinationConfig;
  scConfig: ShortCircuitConfig;
  rccbConfig: RccbConfig;
}

export interface MotorScheduleResult {
  rows: MotorComputedRow[];
  totalShaftKW: number;
  totalElectricalInputKW: number;
  groupFeederCurrentA: number;
  primaryReport: BreakerSelectionReport;
}

export function getDefaultStartingMultiplier(starter: MotorStarterType): number {
  switch (starter) {
    case 'DOL':
      return 6.5;
    case 'Star-Delta':
      return 2.5;
    case 'Soft Starter':
      return 3.0;
    case 'VFD':
      return 1.5;
  }
}

export function evaluateMotorBreakerSchedule(input: MotorScheduleInput): MotorScheduleResult {
  const diversity = Math.min(1, Math.max(0.3, input.groupDiversityFactor || 0.85));

  const rows: MotorComputedRow[] = input.motors.map((motor) => {
    const v = Math.max(1, motor.voltageV);
    const pf = Math.min(1, Math.max(0.4, motor.pf || 0.85));
    const eta = Math.min(0.99, Math.max(0.5, (motor.efficiencyPercent || 88) / 100));
    const phaseMult = motor.phase === '3-phase' ? SQRT3 : 1;

    let shaftPowerKW = 0;
    let electricalInputKW = 0;
    let flcAmps = 0;

    if (motor.ratingMode === 'kW') {
      shaftPowerKW = round3(motor.ratingValue);
      electricalInputKW = round3(shaftPowerKW / eta);
      flcAmps = round2((shaftPowerKW * 1000) / (phaseMult * v * pf * eta));
    } else if (motor.ratingMode === 'HP') {
      shaftPowerKW = round3(motor.ratingValue * 0.7457);
      electricalInputKW = round3(shaftPowerKW / eta);
      flcAmps = round2((shaftPowerKW * 1000) / (phaseMult * v * pf * eta));
    } else {
      flcAmps = round2(motor.ratingValue);
      electricalInputKW = round3((phaseMult * v * flcAmps * pf) / 1000);
      shaftPowerKW = round3(electricalInputKW * eta);
    }

    if (motor.ratedCurrentOverrideA !== null && motor.ratedCurrentOverrideA > 0) {
      flcAmps = round2(motor.ratedCurrentOverrideA);
      electricalInputKW = round3((phaseMult * v * flcAmps * pf) / 1000);
    }

    const startMult =
      motor.startingCurrentMultiplier !== null && motor.startingCurrentMultiplier > 0
        ? motor.startingCurrentMultiplier
        : getDefaultStartingMultiplier(motor.starterType);
    const startingCurrentA = round2(flcAmps * startMult);

    const sf = Math.max(1.0, motor.serviceFactor || 1.0);
    const overloadSettingA = round2(flcAmps * (sf >= 1.15 ? 1.05 : 1.0));
    const olrMin = round2(flcAmps * 0.8);
    const olrMax = round2(flcAmps * 1.2);
    const overloadRelayRange =
      motor.starterType === 'VFD'
        ? `Built-in VFD Electronic Thermal Overload (Set to ${overloadSettingA} A)`
        : motor.starterType === 'Soft Starter'
        ? `Built-in Electronic OLR / Class 10A (${olrMin}–${olrMax} A, set ${overloadSettingA} A)`
        : `Thermal / Electronic OLR Class ${motor.startingTimeS > 10 ? '20' : '10A'} (${olrMin}–${olrMax} A, set ${overloadSettingA} A)`;

    // Contactor AC-3 sizing
    const contactorTargetA =
      motor.starterType === 'Star-Delta' ? round2(flcAmps * 0.58 * 1.1) : round2(flcAmps * 1.15);
    const contactorA = nextStandardRating(contactorTargetA, STANDARD_CONTACTOR_AC3_A);
    const contactorRating =
      motor.starterType === 'VFD'
        ? `Line Isolation Contactor (optional): ${nextStandardRating(flcAmps * 1.15, STANDARD_CONTACTOR_AC3_A)} A AC-1/AC-3`
        : motor.starterType === 'Star-Delta'
        ? `Main & Delta: 2 × ${contactorA} A AC-3 + Star: ${nextStandardRating(flcAmps * 0.35, STANDARD_CONTACTOR_AC3_A)} A AC-3`
        : `${contactorA} A AC-3 Contactor (${motor.phase === '3-phase' ? '3P' : '2P'})`;

    // Short-circuit protective device (MPCB for <= 63A DOL/Star-Delta, MCCB for > 63A or VFD)
    const individualDesignA = round2(flcAmps * 1.25);
    let shortCircuitDevice: string;
    let scTripA: number;
    let curveAndStarterNote: string;

    if (motor.starterType === 'VFD') {
      if (individualDesignA <= 63) {
        scTripA = nextStandardRating(individualDesignA, STANDARD_BREAKER_DATABASE.mcb.ratingsA);
        shortCircuitDevice = `${scTripA} A ${motor.phase === '3-phase' ? '3P' : '2P'} MCB (Type C) / MCCB (per VFD manual)`;
      } else {
        const frame = nextStandardRating(individualDesignA, STANDARD_BREAKER_DATABASE.mccb.framesA);
        scTripA = round2(frame * Math.min(1, Math.max(0.4, Math.ceil((individualDesignA / frame) * 20) / 20)));
        shortCircuitDevice = `${frame} A Frame 3P MCCB (Ir = ${scTripA} A)`;
      }
      curveAndStarterNote = `VFD limits inrush to ~${startMult}× FLC (${startingCurrentA} A). Type C MCB or standard MCCB is suitable; Type D is NOT required. Use Type B RCD if earth-leakage protection is installed.`;
    } else if (flcAmps <= 63) {
      const mpcbFrame = nextStandardRating(flcAmps * 1.1, STANDARD_MPCB_FRAMES_A);
      scTripA = Math.max(mpcbFrame, nextStandardRating(individualDesignA, STANDARD_BREAKER_DATABASE.mcb.ratingsA));
      shortCircuitDevice = `${mpcbFrame} A MPCB (Motor Protection Circuit Breaker, Mag ~13× In, Set ${overloadSettingA} A) or ${nextStandardRating(individualDesignA, STANDARD_BREAKER_DATABASE.mcb.ratingsA)} A Type ${startMult >= 7.5 || motor.startingTimeS >= 10 ? 'D' : 'C'} MCB + OLR`;
      curveAndStarterNote =
        motor.starterType === 'DOL'
          ? `DOL starting current ≈ ${startMult}× FLC (${startingCurrentA} A) for ${motor.startingTimeS} s. MPCB provides IEC 60947-4-1 Type-2 coordination with magnetic trip (~12–14× In) without blind Type D oversizing.`
          : `${motor.starterType} limits start current to ~${startMult}× FLC (${startingCurrentA} A) — Type C magnetic trip or MPCB handles start cleanly.`;
    } else {
      const frame = nextStandardRating(individualDesignA, STANDARD_BREAKER_DATABASE.mccb.framesA);
      scTripA = round2(frame * Math.min(1, Math.max(0.4, Math.ceil((individualDesignA / frame) * 20) / 20)));
      shortCircuitDevice = `${frame} A Frame 3P Motor-Duty MCCB (Magnetic/Electronic Trip Ir = ${scTripA} A, Im ≈ 10–12× FLC)`;
      curveAndStarterNote = `Motor FLC (${flcAmps} A) > 63 A requires IEC 60947-2 Motor-Duty MCCB with separate Overload Relay (Class ${motor.startingTimeS > 10 ? '20' : '10A'}) and ${contactorA} A AC-3 Contactor.`;
    }

    const cableCheck = evaluateCableCoordination({
      loadCurrentA: flcAmps,
      breakerTripA: Math.max(individualDesignA, scTripA),
      phase: motor.phase,
      voltageV: v,
      pf,
      faultKA: null,
      config: { ...input.cableConfig, mode: 'auto' },
    });

    return {
      motor,
      shaftPowerKW,
      electricalInputKW,
      flcAmps,
      startingMultiplierUsed: startMult,
      startingCurrentA,
      shortCircuitDevice,
      overloadRelayRange,
      overloadSettingA,
      contactorRating,
      feederCable: `${cableCheck.parallelRuns} × ${cableCheck.sizeDisplayPerRun} ${input.cableConfig.conductor} ${input.cableConfig.insulation}`,
      curveAndStarterNote,
      individualDesignA,
    };
  });

  const totalShaftKW = round3(rows.reduce((s, r) => s + r.shaftPowerKW * Math.max(1, r.motor.quantity), 0));
  const totalElectricalInputKW = round3(
    rows.reduce((s, r) => s + r.electricalInputKW * Math.max(1, r.motor.quantity), 0)
  );

  // If single motor (qty 1), evaluate primaryReport directly for that motor; if multiple motors, evaluate Group MCC Feeder
  const isSingleMotor = rows.length === 1 && rows[0].motor.quantity === 1;
  let groupFeederCurrentA: number;
  let primaryReport: BreakerSelectionReport;

  if (isSingleMotor) {
    const r = rows[0];
    groupFeederCurrentA = r.flcAmps;
    primaryReport = selectProtectiveDevice({
      loadCurrentIB: r.flcAmps,
      marginPercent: 25, // IEC/NEC motor feeder 125% continuous thermal base
      phase: r.motor.phase,
      voltageV: r.motor.voltageV,
      pf: r.motor.pf,
      category: 'induction_motor',
      isMotorCircuit: true,
      motorStarter: r.motor.starterType,
      startingCurrentRatio: r.startingMultiplierUsed,
      startingTimeS: r.motor.startingTimeS,
      cableConfig: input.cableConfig,
      scConfig: input.scConfig,
      rccbConfig: input.rccbConfig,
      extraFormulas: [
        `Motor FLC: I = (${r.shaftPowerKW} kW × 1000) / (${r.motor.phase === '3-phase' ? '√3 × ' : ''}${r.motor.voltageV} V × ${r.motor.pf} × ${round2((r.motor.efficiencyPercent || 88) / 100)}) = ${r.flcAmps} A; Starting I_start = ${r.startingMultiplierUsed} × ${r.flcAmps} = ${r.startingCurrentA} A`,
      ],
      extraSteps: [
        `Motor Nameplate / Calculated FLC: ${r.shaftPowerKW} kW shaft (${r.electricalInputKW} kW electrical at ${r.motor.efficiencyPercent}% eff., PF ${r.motor.pf}) → FLC = ${r.flcAmps} A.`,
        `Starter & Protection Coordination (${r.motor.starterType}): Starting Current ≈ ${r.startingCurrentA} A (${r.startingMultiplierUsed}× FLC, ${r.motor.startingTimeS} s) → Short-Circuit: ${r.shortCircuitDevice}; Overload Relay: ${r.overloadRelayRange}; Contactor: ${r.contactorRating}.`,
      ],
      extraAssumptions: [
        `Motor Service Factor = ${r.motor.serviceFactor}; Starter = ${r.motor.starterType}; Run-up Time = ${r.motor.startingTimeS} s.`,
      ],
    });
  } else {
    // Group MCC Feeder: largest motor at 125% + remaining motors with demand & diversity (IEC/NEC 430.24)
    const largestFlc = rows.reduce((max, r) => Math.max(max, r.flcAmps), 0);
    const totalFlcSum = rows.reduce(
      (s, r) => s + r.flcAmps * Math.max(1, r.motor.quantity) * Math.min(1, Math.max(0.2, r.motor.demandFactor)),
      0
    );
    const diversifiedRest = Math.max(0, totalFlcSum - largestFlc) * diversity;
    groupFeederCurrentA = round2(largestFlc + diversifiedRest);
    const designMarginPct = groupFeederCurrentA > 0 ? round2(((0.25 * largestFlc) / groupFeederCurrentA) * 100) : 25;

    primaryReport = selectProtectiveDevice({
      loadCurrentIB: groupFeederCurrentA,
      marginPercent: Math.max(15, designMarginPct),
      phase: input.feederPhase,
      voltageV: input.feederVoltageV,
      pf: 0.85,
      category: 'induction_motor',
      isMotorCircuit: true,
      motorStarter: 'DOL',
      startingCurrentRatio: 4.5,
      cableConfig: input.cableConfig,
      scConfig: input.scConfig,
      rccbConfig: input.rccbConfig,
      extraFormulas: [
        `MCC Group Feeder: Largest Motor (${largestFlc} A) + Diversified Other Motors (${round2(diversifiedRest)} A) = ${groupFeederCurrentA} A; +25% Largest Motor Headroom`,
      ],
      extraSteps: [
        `Motor Group (${rows.length} motors, ${totalShaftKW} kW total shaft): Largest motor FLC = ${largestFlc} A; Group IB = ${groupFeederCurrentA} A (Diversity = ${diversity}).`,
      ],
      extraAssumptions: [
        `Group MCC feeder sized per largest-motor + diversified-group method (Diversity = ${diversity}).`,
      ],
    });
  }

  return {
    rows,
    totalShaftKW,
    totalElectricalInputKW,
    groupFeederCurrentA,
    primaryReport,
  };
}

// ============================================================
// SECTION 4: MAIN DB BREAKER (UNLIMITED CIRCUITS + R/Y/B PHASE BALANCING)
// ============================================================

export interface DbCircuitComputedRow {
  circuit: DbCircuitItem;
  connectedKW: number;
  demandKW: number;
  connectedKVA: number;
  demandKVA: number;
  demandCurrentA: number;
  phaseCurrentR: number;
  phaseCurrentY: number;
  phaseCurrentB: number;
  recommendedBreaker: string;
  recommendedCable: string;
}

export interface PhaseBalanceSuggestion {
  circuitId: string;
  circuitName: string;
  fromPhase: 'R' | 'Y' | 'B';
  toPhase: 'R' | 'Y' | 'B';
  currentA: number;
}

export interface MainDbInput {
  panelName: string;
  supplyPhase: PhaseType; // typically '3-phase'
  lineVoltageV: number; // 400 or 415 (or 230 if 1-phase DB)
  overallDiversityFactor: number; // 0.5 - 1.0
  marginPercent: number;
  preferAcbAbove800A: boolean;
  circuits: DbCircuitItem[];
  cableConfig: CableCoordinationConfig;
  scConfig: ShortCircuitConfig;
  rccbConfig: RccbConfig;
}

export interface MainDbResult {
  rows: DbCircuitComputedRow[];
  totalConnectedKW: number;
  totalDemandKW: number;
  diversifiedDemandKW: number;
  totalConnectedKVA: number;
  diversifiedDemandKVA: number;
  effectivePF: number;
  // Actual per-phase demand currents (after group diversity)
  phaseCurrentsA: {
    R: number;
    Y: number;
    B: number;
    average: number;
    max: number;
    min: number;
    imbalancePercent: number; // max deviation from average / average * 100
    isBalanced: boolean; // <= 10%
  };
  // Automatic LPT phase balancing result
  balancing: {
    suggestions: PhaseBalanceSuggestion[];
    projectedPhaseCurrentsA: { R: number; Y: number; B: number };
    projectedImbalancePercent: number;
    optimizedAssignments: Record<string, DbPhaseSlot>;
  };
  busbarDesignCurrentA: number;
  neutralCurrentNote: string;
  incomerReport: BreakerSelectionReport;
}

export function evaluateMainDbSchedule(input: MainDbInput): MainDbResult {
  const diversity = Math.min(1, Math.max(0.3, input.overallDiversityFactor || 0.8));
  const vPhaseDefault = input.supplyPhase === '3-phase' ? round2(input.lineVoltageV / SQRT3) : input.lineVoltageV;

  const rows: DbCircuitComputedRow[] = input.circuits.map((circuit) => {
    const is3P = circuit.phaseSlot === '3-Phase';
    const effPhase: PhaseType = is3P ? '3-phase' : '1-phase';
    const effVoltage =
      circuit.voltageV > 0 ? circuit.voltageV : is3P ? input.lineVoltageV : vPhaseDefault;

    const calc = computeSingleItemElectricals({
      value: circuit.value,
      unit: circuit.unit,
      phase: effPhase,
      voltageV: effVoltage,
      pf: circuit.pf,
      quantity: circuit.quantity,
      demandFactor: circuit.demandFactor,
    });

    let rA = 0;
    let yA = 0;
    let bA = 0;
    if (circuit.phaseSlot === '3-Phase') {
      rA = calc.demandCurrentA;
      yA = calc.demandCurrentA;
      bA = calc.demandCurrentA;
    } else if (circuit.phaseSlot === 'R') {
      rA = calc.demandCurrentA;
    } else if (circuit.phaseSlot === 'Y') {
      yA = calc.demandCurrentA;
    } else {
      bA = calc.demandCurrentA;
    }

    const cat = getLoadCategoryMeta(circuit.category);
    const cktDesignA = round2(calc.demandCurrentA * 1.25);
    let brkRatingA: number;
    let recommendedBreaker: string;
    if (circuit.manualBreakerA && circuit.manualBreakerA > 0) {
      brkRatingA = circuit.manualBreakerA;
      recommendedBreaker = `${brkRatingA} A ${is3P ? '3P/4P' : '1P/2P'} ${brkRatingA <= 63 ? `MCB (Type ${cat.defaultCurve})` : 'MCCB'} (Manual)`;
    } else if (cktDesignA <= 63) {
      brkRatingA = nextStandardRating(cktDesignA, STANDARD_BREAKER_DATABASE.mcb.ratingsA);
      recommendedBreaker = `${brkRatingA} A ${is3P ? '3P/4P' : '1P/2P'} MCB (Type ${cat.defaultCurve})`;
    } else {
      brkRatingA = nextStandardRating(cktDesignA, STANDARD_BREAKER_DATABASE.mccb.framesA);
      recommendedBreaker = `${brkRatingA} A ${is3P ? '4P' : '2P'} MCCB`;
    }

    let recommendedCable: string;
    if (circuit.manualCableMm2 && circuit.manualCableMm2 > 0) {
      recommendedCable = `${formatCableSizeBd(circuit.manualCableMm2, input.cableConfig.construction)} ${input.cableConfig.conductor} (Manual)`;
    } else {
      const cCoord = evaluateCableCoordination({
        loadCurrentA: calc.demandCurrentA,
        breakerTripA: brkRatingA,
        phase: effPhase,
        voltageV: effVoltage,
        pf: circuit.pf,
        faultKA: null,
        config: { ...input.cableConfig, mode: 'auto', oneWayLengthM: 20 },
      });
      recommendedCable = `${cCoord.parallelRuns} × ${cCoord.sizeDisplayPerRun} ${input.cableConfig.conductor}`;
    }

    return {
      circuit,
      connectedKW: calc.connectedKW,
      demandKW: calc.demandKW,
      connectedKVA: calc.connectedKVA,
      demandKVA: calc.demandKVA,
      demandCurrentA: calc.demandCurrentA,
      phaseCurrentR: round2(rA),
      phaseCurrentY: round2(yA),
      phaseCurrentB: round2(bA),
      recommendedBreaker,
      recommendedCable,
    };
  });

  const totalConnectedKW = round3(rows.reduce((s, r) => s + r.connectedKW, 0));
  const totalDemandKW = round3(rows.reduce((s, r) => s + r.demandKW, 0));
  const totalConnectedKVA = round3(rows.reduce((s, r) => s + r.connectedKVA, 0));
  const totalDemandKVA = round3(rows.reduce((s, r) => s + r.demandKVA, 0));

  const diversifiedDemandKW = round3(totalDemandKW * diversity);
  const diversifiedDemandKVA = round3(totalDemandKVA * diversity);
  const effectivePF =
    diversifiedDemandKVA > 0
      ? round3(Math.min(1, Math.max(0.5, diversifiedDemandKW / diversifiedDemandKVA)))
      : 0.85;

  // Per-phase currents (after overall diversity factor)
  const rawR = rows.reduce((s, r) => s + r.phaseCurrentR, 0) * diversity;
  const rawY = rows.reduce((s, r) => s + r.phaseCurrentY, 0) * diversity;
  const rawB = rows.reduce((s, r) => s + r.phaseCurrentB, 0) * diversity;

  const R = round2(rawR);
  const Y = round2(rawY);
  const B = round2(rawB);
  const avg = round2((R + Y + B) / 3);
  const maxPh = round2(Math.max(R, Y, B));
  const minPh = round2(Math.min(R, Y, B));
  const imbalancePercent =
    avg > 0
      ? round2((Math.max(Math.abs(R - avg), Math.abs(Y - avg), Math.abs(B - avg)) / avg) * 100)
      : 0;
  const isBalanced = imbalancePercent <= 10;

  // Automatic Phase Balancing (Longest-Processing-Time greedy bin packing on 1-phase circuits)
  const threePhaseBase = round2(
    rows
      .filter((r) => r.circuit.phaseSlot === '3-Phase')
      .reduce((s, r) => s + r.demandCurrentA, 0) * diversity
  );
  const singlePhaseRows = rows
    .filter((r) => r.circuit.phaseSlot !== '3-Phase')
    .slice()
    .sort((a, b) => b.demandCurrentA - a.demandCurrentA);

  const bins: Record<'R' | 'Y' | 'B', number> = {
    R: threePhaseBase,
    Y: threePhaseBase,
    B: threePhaseBase,
  };
  const optimizedAssignments: Record<string, DbPhaseSlot> = {};
  const suggestions: PhaseBalanceSuggestion[] = [];

  for (const r of rows) {
    if (r.circuit.phaseSlot === '3-Phase') {
      optimizedAssignments[r.circuit.id] = '3-Phase';
    }
  }

  for (const r of singlePhaseRows) {
    // Pick phase with minimum current
    const targetPhase: 'R' | 'Y' | 'B' =
      bins.R <= bins.Y && bins.R <= bins.B ? 'R' : bins.Y <= bins.B ? 'Y' : 'B';
    bins[targetPhase] = round2(bins[targetPhase] + r.demandCurrentA * diversity);
    optimizedAssignments[r.circuit.id] = targetPhase;

    if (r.circuit.phaseSlot !== targetPhase) {
      suggestions.push({
        circuitId: r.circuit.id,
        circuitName: r.circuit.name,
        fromPhase: r.circuit.phaseSlot as 'R' | 'Y' | 'B',
        toPhase: targetPhase,
        currentA: round2(r.demandCurrentA * diversity),
      });
    }
  }

  const projAvg = (bins.R + bins.Y + bins.B) / 3;
  const projectedImbalancePercent =
    projAvg > 0
      ? round2(
          (Math.max(
            Math.abs(bins.R - projAvg),
            Math.abs(bins.Y - projAvg),
            Math.abs(bins.B - projAvg)
          ) /
            projAvg) *
            100
        )
      : 0;

  // Main Incomer sizing MUST use the heaviest loaded phase current (maxPh) for 3-phase unbalanced DB!
  const incomerLoadCurrentA =
    input.supplyPhase === '3-phase'
      ? Math.max(maxPh, round2((diversifiedDemandKVA * 1000) / (SQRT3 * Math.max(1, input.lineVoltageV))))
      : round2((diversifiedDemandKVA * 1000) / Math.max(1, input.lineVoltageV));

  const incomerReport = selectProtectiveDevice({
    loadCurrentIB: incomerLoadCurrentA,
    marginPercent: input.marginPercent,
    phase: input.supplyPhase,
    voltageV: input.lineVoltageV,
    pf: effectivePF,
    category: 'main_db_incomer',
    preferAcbAbove800A: input.preferAcbAbove800A,
    cableConfig: input.cableConfig,
    scConfig: input.scConfig,
    rccbConfig: input.rccbConfig,
    extraFormulas: [
      `Main DB (${rows.length} circuits): Connected = ${totalConnectedKW} kW, Max Demand = ${diversifiedDemandKW} kW (${diversifiedDemandKVA} kVA, DF×Div = ${diversity}); Phase Currents R=${R} A, Y=${Y} A, B=${B} A (Max = ${maxPh} A, Imbalance = ${imbalancePercent}%)`,
    ],
    extraSteps: [
      `Circuit Aggregation (${rows.length} outgoing circuits): Total Connected = ${totalConnectedKW} kW (${totalConnectedKVA} kVA); Max Demand after diversity (${diversity}) = ${diversifiedDemandKW} kW (${diversifiedDemandKVA} kVA).`,
      `Phase Distribution: R = ${R} A, Y = ${Y} A, B = ${B} A → Average = ${avg} A, Peak Phase = ${maxPh} A, Imbalance = ${imbalancePercent}% (${isBalanced ? 'Within 10% limit' : 'Exceeds 10% — apply Phase Balancing!'}).`,
      `Main Incomer Sizing uses peak phase current IB = ${incomerLoadCurrentA} A so the heaviest phase never nuisance-trips.`,
    ],
    extraAssumptions: [
      `Panel: ${input.panelName || 'Main Distribution Board'}, Overall Diversity Factor = ${diversity}.`,
      `Per-phase currents reflect actual circuit assignments (R / Y / B / 3-Phase) rather than idealized equal division.`,
    ],
  });

  if (!isBalanced && input.supplyPhase === '3-phase') {
    incomerReport.warnings.push(
      `PHASE IMBALANCE WARNING: Current imbalance is ${imbalancePercent}% (R=${R} A, Y=${Y} A, B=${B} A), exceeding the recommended 10% limit. Use "Apply Auto Phase Balance" to reduce imbalance to ${projectedImbalancePercent}%.`
    );
    if (incomerReport.verificationStatus === 'PASS') {
      incomerReport.verificationStatus = 'ENGINEERING REVIEW REQUIRED';
      incomerReport.statusReasons.unshift(
        `3-Phase imbalance (${imbalancePercent}%) exceeds the 10% engineering limit — rebalance single-phase circuits before final approval.`
      );
    }
  }

  // Busbar Design Current (standard copper busbar rating >= 1.25× Main Incomer Frame or next standard busbar)
  const standardBusbarsA = [100, 125, 160, 200, 250, 320, 400, 630, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000];
  const busbarDesignCurrentA = nextStandardRating(
    Math.max(incomerReport.frameRatingA, round2(incomerLoadCurrentA * 1.25)),
    standardBusbarsA
  );

  // Neutral Current vector magnitude for 120° balanced angles: I_N = sqrt(R^2 + Y^2 + B^2 - RY - YB - BR)
  const neutralUnbalanceA = round2(
    Math.sqrt(Math.max(0, R * R + Y * Y + B * B - R * Y - Y * B - B * R))
  );
  const hasNonLinearLoads = rows.some((r) =>
    ['lighting_led', 'ups_it', 'ac_inverter', 'ev_charger', 'solar_pv'].includes(r.circuit.category)
  );
  const neutralCurrentNote = hasNonLinearLoads
    ? `Fundamental unbalance neutral current ≈ ${neutralUnbalanceA} A. Because LED/UPS/Inverter non-linear loads are present, triplen (3rd) harmonics add in the neutral — size Neutral Busbar & Neutral Conductor to 100% of phase rating (1.0× In).`
    : `Fundamental unbalance neutral current ≈ ${neutralUnbalanceA} A (from R/Y/B imbalance). Provide full 100% Neutral bar (${busbarDesignCurrentA} A rating) for 4-Pole TPN Main DB.`;

  return {
    rows,
    totalConnectedKW,
    totalDemandKW,
    diversifiedDemandKW,
    totalConnectedKVA,
    diversifiedDemandKVA,
    effectivePF,
    phaseCurrentsA: {
      R,
      Y,
      B,
      average: avg,
      max: maxPh,
      min: minPh,
      imbalancePercent,
      isBalanced,
    },
    balancing: {
      suggestions,
      projectedPhaseCurrentsA: bins,
      projectedImbalancePercent,
      optimizedAssignments,
    },
    busbarDesignCurrentA,
    neutralCurrentNote,
    incomerReport,
  };
}

// ============================================================
// CSV / JSON IMPORT & EXPORT HELPERS
// ============================================================

export function exportLoadsToCsv<T extends Record<string, unknown>>(items: T[]): string {
  if (items.length === 0) return '';
  const keys = Object.keys(items[0]);
  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return [keys.join(','), ...items.map((item) => keys.map((k) => escape(item[k])).join(','))].join('\n');
}

export function parseCsvRows(csvText: string): Record<string, string>[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = parseLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cols = parseLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}

// ============================================================
// REALISTIC PRESET SCHEDULES FOR ONE-CLICK TESTING
// ============================================================

export const PRESET_GENERAL_MULTI_LOADS: GeneralLoadItem[] = [
  { id: 'gl_1', name: 'AC-01 (Conference)', category: 'ac_inverter', value: 2.0, unit: 'kW', quantity: 2, phase: '1-phase', voltageV: 230, pf: 0.92, demandFactor: 0.85, notes: '1.5T Inverter Split AC' },
  { id: 'gl_2', name: 'Lighting-01 (Office LED)', category: 'lighting_led', value: 1500, unit: 'W', quantity: 1, phase: '1-phase', voltageV: 230, pf: 0.9, demandFactor: 0.9, notes: 'Panel LED fittings' },
  { id: 'gl_3', name: 'Motor-01 (Booster Pump)', category: 'induction_motor', value: 5.5, unit: 'kW', quantity: 1, phase: '3-phase', voltageV: 415, pf: 0.85, demandFactor: 0.85, notes: 'Roof water pump' },
  { id: 'gl_4', name: 'Socket-01 (Workstations)', category: 'sockets_general', value: 2.0, unit: 'kW', quantity: 2, phase: '1-phase', voltageV: 230, pf: 0.95, demandFactor: 0.6, notes: '13A duplex sockets' },
];

// Section 10A Test Preset: 10 diverse general loads (Lighting, LED, Sockets, Heaters, Oven, Fans, Fridge, Appliances)
export const PRESET_GENERAL_10_LOADS: GeneralLoadItem[] = [
  { id: 'g10_1', name: 'Hallway Lighting (Resistive)', category: 'lighting_resistive', value: 800, unit: 'W', quantity: 1, phase: '1-phase', voltageV: 230, pf: 1.0, demandFactor: 0.9, notes: 'Type B Lighting' },
  { id: 'g10_2', name: 'Office LED Panels', category: 'lighting_led', value: 1200, unit: 'W', quantity: 2, phase: '1-phase', voltageV: 230, pf: 0.9, demandFactor: 0.9, notes: 'SMPS LED Drivers' },
  { id: 'g10_3', name: 'General Plug Sockets (Zone A)', category: 'sockets_general', value: 2.0, unit: 'kW', quantity: 2, phase: '1-phase', voltageV: 230, pf: 0.9, demandFactor: 0.5, notes: '30mA RCBO' },
  { id: 'g10_4', name: '13A / 15A Power Sockets (Utility)', category: 'sockets_13a_15a', value: 2.5, unit: 'kW', quantity: 2, phase: '1-phase', voltageV: 230, pf: 0.9, demandFactor: 0.6, notes: 'Heavy sockets' },
  { id: 'g10_5', name: 'Washroom Water Heater / Geyser', category: 'water_heater', value: 3.0, unit: 'kW', quantity: 2, phase: '1-phase', voltageV: 230, pf: 1.0, demandFactor: 0.85, notes: 'Resistive Heater' },
  { id: 'g10_6', name: 'Pantry Electric Oven', category: 'electric_oven', value: 3.5, unit: 'kW', quantity: 1, phase: '1-phase', voltageV: 230, pf: 1.0, demandFactor: 0.8, notes: 'Dedicated 20A/25A' },
  { id: 'g10_7', name: 'Ceiling & Exhaust Fans (12 pcs)', category: 'ceiling_fan', value: 75, unit: 'W', quantity: 12, phase: '1-phase', voltageV: 230, pf: 0.85, demandFactor: 0.85, notes: 'Inductive Fans' },
  { id: 'g10_8', name: 'Commercial Double-Door Fridge', category: 'refrigerator', value: 650, unit: 'W', quantity: 2, phase: '1-phase', voltageV: 230, pf: 0.85, demandFactor: 0.8, notes: 'Compressor cycling' },
  { id: 'g10_9', name: 'Small Pantry Appliances (Microwave + Kettle)', category: 'small_appliances', value: 2.2, unit: 'kW', quantity: 1, phase: '1-phase', voltageV: 230, pf: 0.95, demandFactor: 0.65, notes: 'Intermittent' },
  { id: 'g10_10', name: 'Custom Lab Equipment Bench', category: 'custom_load', value: 4.5, unit: 'kW', quantity: 1, phase: '3-phase', voltageV: 400, pf: 0.88, demandFactor: 0.85, notes: '3-Phase Bench' },
];

export const PRESET_AC_UNITS_TEST_E: AcUnitItem[] = [
  {
    id: 'ac_1',
    name: 'AC-01 (Master Bedroom)',
    manufacturerModel: 'Gree 1.5T Inverter',
    capacityMode: 'ton',
    capacityValue: 1.5,
    copEer: 3.6,
    ratedInputPowerW: 1520,
    ratedCurrentOverrideA: 7.4,
    isInverter: true,
    lraAmps: 15,
    phase: '1-phase',
    voltageV: 230,
    pf: 0.92,
    quantity: 1,
    demandFactor: 0.85,
    notes: 'Inverter split AC',
  },
  {
    id: 'ac_2',
    name: 'AC-02 (Living Room)',
    manufacturerModel: 'General 2.0T Fixed-Speed',
    capacityMode: 'ton',
    capacityValue: 2.0,
    copEer: 2.9,
    ratedInputPowerW: 2380,
    ratedCurrentOverrideA: 12.2,
    isInverter: false,
    lraAmps: 62,
    phase: '1-phase',
    voltageV: 230,
    pf: 0.85,
    quantity: 1,
    demandFactor: 0.85,
    notes: 'Non-inverter high LRA',
  },
  {
    id: 'ac_3',
    name: 'AC-03 (Hall Cassette)',
    manufacturerModel: 'Daikin 4.0T 3-Phase Cassette',
    capacityMode: 'ton',
    capacityValue: 4.0,
    copEer: 3.3,
    ratedInputPowerW: 5480,
    ratedCurrentOverrideA: 8.6,
    isInverter: true,
    lraAmps: 18,
    phase: '3-phase',
    voltageV: 400,
    pf: 0.92,
    quantity: 1,
    demandFactor: 0.9,
    notes: '3-Phase ceiling cassette',
  },
];

export const PRESET_MOTOR_TEST_D: MotorLoadItem[] = [
  {
    id: 'mot_1',
    name: 'Pump Motor M-01 (DOL)',
    ratingMode: 'kW',
    ratingValue: 5.5,
    phase: '3-phase',
    voltageV: 415,
    pf: 0.85,
    efficiencyPercent: 88,
    ratedCurrentOverrideA: null,
    starterType: 'DOL',
    startingCurrentMultiplier: 6.5,
    startingTimeS: 5,
    serviceFactor: 1.15,
    quantity: 1,
    demandFactor: 1.0,
    notes: '3-Phase 415V 50Hz IE2 Induction Motor (DOL)',
  },
];

// Section 10C Test Preset: Multi-Motor Schedule (DOL + Star-Delta + VFD)
export const PRESET_MOTORS_MULTI_TEST_C: MotorLoadItem[] = [
  {
    id: 'mot_c1',
    name: 'M-01 Booster Pump (DOL)',
    ratingMode: 'kW',
    ratingValue: 5.5,
    phase: '3-phase',
    voltageV: 415,
    pf: 0.85,
    efficiencyPercent: 88,
    ratedCurrentOverrideA: null,
    starterType: 'DOL',
    startingCurrentMultiplier: 6.5,
    startingTimeS: 5,
    serviceFactor: 1.15,
    quantity: 1,
    demandFactor: 1.0,
    notes: 'Direct-On-Line Starter',
  },
  {
    id: 'mot_c2',
    name: 'M-02 Chiller Water Pump (Star-Delta)',
    ratingMode: 'kW',
    ratingValue: 15,
    phase: '3-phase',
    voltageV: 415,
    pf: 0.86,
    efficiencyPercent: 91,
    ratedCurrentOverrideA: null,
    starterType: 'Star-Delta',
    startingCurrentMultiplier: 2.5,
    startingTimeS: 8,
    serviceFactor: 1.15,
    quantity: 1,
    demandFactor: 0.9,
    notes: 'Reduced-voltage Star-Delta',
  },
  {
    id: 'mot_c3',
    name: 'M-03 AHU Supply Blower (VFD)',
    ratingMode: 'kW',
    ratingValue: 11,
    phase: '3-phase',
    voltageV: 400,
    pf: 0.92,
    efficiencyPercent: 90,
    ratedCurrentOverrideA: null,
    starterType: 'VFD',
    startingCurrentMultiplier: 1.5,
    startingTimeS: 10,
    serviceFactor: 1.0,
    quantity: 1,
    demandFactor: 0.85,
    notes: 'Variable Frequency Drive — Type B RCD recommended',
  },
];

export const PRESET_MAIN_DB_TEST_F: DbCircuitItem[] = [
  { id: 'db_1', name: 'L-01 Ground Floor LED Lighting', category: 'lighting_led', value: 2.4, unit: 'kW', quantity: 1, demandFactor: 0.9, phaseSlot: 'R', voltageV: 230, pf: 0.9, manualBreakerA: null, manualCableMm2: null, notes: 'LED Panels' },
  { id: 'db_2', name: 'L-02 First Floor LED Lighting', category: 'lighting_led', value: 2.2, unit: 'kW', quantity: 1, demandFactor: 0.9, phaseSlot: 'Y', voltageV: 230, pf: 0.9, manualBreakerA: null, manualCableMm2: null, notes: 'LED Panels' },
  { id: 'db_3', name: 'S-01 General 13A Sockets (Zone A)', category: 'sockets_general', value: 3.5, unit: 'kW', quantity: 1, demandFactor: 0.6, phaseSlot: 'R', voltageV: 230, pf: 0.9, manualBreakerA: null, manualCableMm2: null, notes: '30mA RCBO' },
  { id: 'db_4', name: 'S-02 General 13A Sockets (Zone B)', category: 'sockets_general', value: 3.2, unit: 'kW', quantity: 1, demandFactor: 0.6, phaseSlot: 'B', voltageV: 230, pf: 0.9, manualBreakerA: null, manualCableMm2: null, notes: '30mA RCBO' },
  { id: 'db_5', name: 'AC-01 Executive Office (2T)', category: 'ac_inverter', value: 2.2, unit: 'kW', quantity: 2, demandFactor: 0.85, phaseSlot: 'R', voltageV: 230, pf: 0.92, manualBreakerA: null, manualCableMm2: null, notes: '2 × 2T Inverter' },
  { id: 'db_6', name: 'AC-02 Meeting Room (2T)', category: 'ac_non_inverter', value: 2.5, unit: 'kW', quantity: 2, demandFactor: 0.85, phaseSlot: 'R', voltageV: 230, pf: 0.85, manualBreakerA: null, manualCableMm2: null, notes: 'Unbalanced on R intentionally' },
  { id: 'db_7', name: 'WH-01 Pantry & Washroom Geysers', category: 'water_heater', value: 3.0, unit: 'kW', quantity: 2, demandFactor: 0.8, phaseSlot: 'Y', voltageV: 230, pf: 1.0, manualBreakerA: null, manualCableMm2: null, notes: 'Resistive' },
  { id: 'db_8', name: 'UPS-01 Server Room 10kVA', category: 'ups_it', value: 10, unit: 'kVA', quantity: 1, demandFactor: 0.85, phaseSlot: '3-Phase', voltageV: 400, pf: 0.9, manualBreakerA: null, manualCableMm2: null, notes: '3-Phase Online UPS' },
  { id: 'db_9', name: 'PUMP-01 Submersible & Booster', category: 'water_pump', value: 5.5, unit: 'kW', quantity: 1, demandFactor: 0.85, phaseSlot: '3-Phase', voltageV: 400, pf: 0.85, manualBreakerA: null, manualCableMm2: null, notes: '3-Phase Pump' },
  { id: 'db_10', name: 'LIFT-01 Passenger Elevator Feeder', category: 'elevator', value: 11, unit: 'kW', quantity: 1, demandFactor: 0.8, phaseSlot: '3-Phase', voltageV: 400, pf: 0.85, manualBreakerA: null, manualCableMm2: null, notes: 'VVVF Lift Feeder' },
];
