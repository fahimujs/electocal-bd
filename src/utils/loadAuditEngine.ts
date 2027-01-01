import {
  BNBC_CABLE_TABLE,
  BNBC_CATEGORY_FACTORS,
  STANDARD_BREAKER_RATINGS,
  STANDARD_GENERATOR_KVA,
} from '../data/bnbcData';
import {
  AppliancePhase,
  BuildingType,
  CableAuditInputs,
  CableSpec,
  CategoryBreakdownRow,
  CategoryFactorConfig,
  ConductorType,
  FloorEntry,
  InsulationType,
  LoadCalculationResult,
  LoadCategory,
  PhaseType,
  RoomEntry,
  RoomLoadItem,
  StandardBasis,
} from '../types/electrical';
import { nextStandardRating, round2, round3, SQRT3 } from './calculations';

// ============================================================
// CONSTANTS & REFERENCE TABLES (Clearly Distinguished Sources)
// ============================================================

export const INSTALLATION_METHOD_FACTORS: Record<
  Exclude<CableAuditInputs['installationMethod'], ''>,
  { label: string; factor: number; ref: string }
> = {
  conduit_enclosed: {
    label: 'Enclosed in Conduit / Trunking (Method B1/B2)',
    factor: 0.88,
    ref: 'IEC 60364-5-52 Method B',
  },
  clipped_direct: {
    label: 'Clipped Direct to Surface / Wall (Method C)',
    factor: 1.0,
    ref: 'IEC 60364-5-52 Method C (Base)',
  },
  cable_tray: {
    label: 'Perforated Cable Tray in Free Air (Method E/F)',
    factor: 1.0,
    ref: 'IEC 60364-5-52 Method E/F (Capped ≤ 1.0 for safe derating)',
  },
  underground_duct: {
    label: 'Underground Duct / Buried (Method D)',
    factor: 0.82,
    ref: 'IEC 60364-5-52 Method D',
  },
};

export const XLPE_VS_PVC_AMPACITY_MULTIPLIER: Record<InsulationType, number> = {
  PVC: 1.0,
  XLPE: 1.18, // 90°C XLPE vs 70°C PVC base table (verify BRB/BBS/Paradise datasheet)
};

// IEC 60364-5-54 k-factors for protective conductors (conservative incorporated/bunched cable values)
export const IEC_60364_5_54_K_FACTORS: Record<
  ConductorType,
  Record<InsulationType, { k: number; desc: string }>
> = {
  Cu: {
    PVC: { k: 115, desc: 'Copper, PVC 70°C→160°C (IEC 60364-5-54 Table 54.3)' },
    XLPE: { k: 143, desc: 'Copper, XLPE 90°C→250°C (IEC 60364-5-54 Table 54.3)' },
  },
  Al: {
    PVC: { k: 76, desc: 'Aluminium, PVC 70°C→160°C (IEC 60364-5-54 Table 54.3)' },
    XLPE: { k: 94, desc: 'Aluminium, XLPE 90°C→250°C (IEC 60364-5-54 Table 54.3)' },
  },
};

export const DEFAULT_CATEGORY_METADATA: Record<
  string,
  { standardBasis: StandardBasis; clauseRef: string }
> = {
  Lighting: {
    standardBasis: 'Engineering-Practice',
    clauseRef: 'Editable default (Verify occupancy DF from BNBC 2020 Part 8 Ch. 1)',
  },
  Fans: {
    standardBasis: 'Engineering-Practice',
    clauseRef: 'Editable default (Verify occupancy DF from BNBC 2020 Part 8 Ch. 1)',
  },
  Sockets: {
    standardBasis: 'Engineering-Practice',
    clauseRef: 'Editable default (Verify socket diversity from BNBC 2020 Part 8 Ch. 1)',
  },
  HVAC: {
    standardBasis: 'Engineering-Practice',
    clauseRef: 'Editable default (Verify HVAC simultaneity per project load profile)',
  },
  'Kitchen / Heating': {
    standardBasis: 'Engineering-Practice',
    clauseRef: 'Editable default (Resistive heating PF 1.0; verify project DF)',
  },
  Appliances: {
    standardBasis: 'Engineering-Practice',
    clauseRef: 'Editable default (Verify residential/commercial appliance diversity)',
  },
  'Motor / Pump': {
    standardBasis: 'Engineering-Practice',
    clauseRef: 'Editable default (Staggered pump duty; verify duty/standby config)',
  },
  Lift: {
    standardBasis: 'BNBC-Reference',
    clauseRef: 'BNBC 2020 Part 8 Ch. 1 — Dedicated feeder from main board',
  },
  'Emergency / Fire': {
    standardBasis: 'BNBC-Reference',
    clauseRef: 'BNBC 2020 Part 8 Ch. 1 — Life-safety loads 100% (DF = 1.00, no reduction)',
  },
};

export function formatBdCableCode(sizeMm2: number): string {
  if (sizeMm2 <= 10) return `${sizeMm2} re/rm`;
  if (sizeMm2 <= 50) return `${sizeMm2} rm`;
  return `${sizeMm2} rm/sm`;
}

export function getTempDeratingFactor(ambientTempC: number, insulation: InsulationType): number {
  // Interpolated from IEC 60364-5-52 Table B.52.14 (Ref 30°C)
  const pvcPoints = [
    { t: 25, f: 1.03 },
    { t: 30, f: 1.0 },
    { t: 35, f: 0.94 },
    { t: 40, f: 0.87 },
    { t: 45, f: 0.79 },
    { t: 50, f: 0.71 },
    { t: 55, f: 0.61 },
  ];
  const xlpePoints = [
    { t: 25, f: 1.04 },
    { t: 30, f: 1.0 },
    { t: 35, f: 0.96 },
    { t: 40, f: 0.91 },
    { t: 45, f: 0.87 },
    { t: 50, f: 0.82 },
    { t: 55, f: 0.76 },
  ];
  const pts = insulation === 'XLPE' ? xlpePoints : pvcPoints;
  if (ambientTempC <= 30) return 1.0;
  if (ambientTempC >= pts[pts.length - 1].t) return pts[pts.length - 1].f;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (ambientTempC >= a.t && ambientTempC <= b.t) {
      const ratio = (ambientTempC - a.t) / (b.t - a.t);
      return Math.min(1.0, round3(a.f + ratio * (b.f - a.f)));
    }
  }
  return 1.0;
}

export function getGroupingDeratingFactor(circuits: number): number {
  const n = Math.max(1, Math.round(circuits));
  const table: Record<number, number> = {
    1: 1.0,
    2: 0.8,
    3: 0.7,
    4: 0.65,
    5: 0.6,
    6: 0.57,
    7: 0.54,
    8: 0.52,
    9: 0.5,
  };
  if (n <= 9) return table[n];
  return 0.45;
}

export function selectStandardBreakingCapacityKA(faultCurrentKA: number, breakerType: 'MCB' | 'MCCB' | 'ACB'): {
  icuKA: number;
  icsKA: number;
} {
  const mcbSteps = [6, 10, 15, 25];
  const mccbSteps = [16, 25, 36, 50, 70, 100];
  const acbSteps = [50, 65, 85, 100];
  const list = breakerType === 'MCB' ? mcbSteps : breakerType === 'MCCB' ? mccbSteps : acbSteps;
  const icuKA = nextStandardRating(faultCurrentKA, list);
  const icsRatio = breakerType === 'ACB' ? 1.0 : breakerType === 'MCCB' ? 0.75 : 0.75;
  const icsKA = round2(icuKA * icsRatio);
  return { icuKA, icsKA };
}

export function getBreakerFrameAmps(ratingAmps: number, breakerType: 'MCB' | 'MCCB' | 'ACB'): number {
  if (breakerType === 'MCB') return ratingAmps <= 63 ? 63 : 125;
  if (breakerType === 'MCCB') {
    const frames = [100, 125, 160, 250, 400, 630, 800];
    return nextStandardRating(ratingAmps, frames);
  }
  const acbFrames = [800, 1000, 1250, 1600, 2000, 2500, 3200, 4000];
  return nextStandardRating(ratingAmps, acbFrames);
}

// ============================================================
// AUDIT TYPES
// ============================================================

export interface FloorSummaryRow {
  floorName: string;
  roomCount: number;
  itemCount: number;
  connectedW: number;
  connectedKW: number;
  demandKW: number;
  demandKVAR: number;
  demandKVA: number;
}

export interface RoomDetailSummaryRow {
  id: string;
  floor: string;
  name: string;
  defaultPhase?: 'R' | 'Y' | 'B';
  itemCount: number;
  connectedW: number;
  connectedKW: number;
  demandKW: number;
  demandKVAR: number;
  demandKVA: number;
  vectorPF: number;
}

export interface PhaseLoadMetrics {
  phase: 'R' | 'Y' | 'B';
  voltageV: number;
  connectedKW: number;
  demandKW: number;
  demandKVAR: number;
  demandKVA: number;
  vectorPF: number;
  demandCurrentA: number;
  designCurrentA: number;
  assignedItemsCount: number;
  assignedLabels: string[];
}

export interface RedistributionMove {
  roomId: string;
  roomName: string;
  floor: string;
  fromPhase: 'R' | 'Y' | 'B';
  toPhase: 'R' | 'Y' | 'B';
  demandKW: number;
  reason: string;
}

export interface PhaseBalanceAudit {
  R: PhaseLoadMetrics;
  Y: PhaseLoadMetrics;
  B: PhaseLoadMetrics;
  averageDemandCurrentA: number;
  averageDesignCurrentA: number;
  maxDeviationPercent: number;
  status: 'BALANCED' | 'MODERATE' | 'IMBALANCED';
  hasThreePhaseSharedLoads: boolean;
  threePhaseSharedKW: number;
  redistributionPlan: {
    moves: RedistributionMove[];
    projectedCurrentsA: { R: number; Y: number; B: number };
    projectedImbalancePercent: number;
    note: string;
  };
}

export interface EccAuditResult {
  status: 'VERIFIED' | 'DATA REQUIRED' | 'FAIL';
  phaseSizeMm2: number;
  phaseMaterial: ConductorType;
  eccMaterial: ConductorType;
  insulation: InsulationType;
  kFactor: number;
  kFactorNote: string;
  table54_2RawMm2: number;
  table54_2SizeMm2: number;
  adiabaticRawMm2: number | null;
  adiabaticSizeMm2: number | null;
  selectedEccSizeMm2: number;
  selectedEccSpec: string;
  governingBasis: string;
  warnings: string[];
}

export interface BreakerCableAuditResult {
  status: 'PASS' | 'FAIL' | 'PRELIMINARY' | 'DATA REQUIRED' | 'ENGINEERING REVIEW REQUIRED';
  missingParameters: string[];
  recommendedPhase: PhaseType;
  maxDemandCurrentA: number;
  finalDesignCurrentA: number;
  // Breaker
  breakerType: 'MCB' | 'MCCB' | 'ACB';
  breakerRatingInA: number;
  breakerFrameA: number;
  breakerTripSettingIrA: string;
  breakerPoles: string;
  breakerIcuKA: number | null;
  breakerIcsKA: number | null;
  breakerSpec: string;
  thermalMarginPercent: number;
  breaker63AWarning: string | null;
  // Cable
  conductorMaterial: ConductorType;
  insulationType: InsulationType;
  lengthMeters: number | null;
  installationMethodLabel: string;
  ambientTempC: number | null;
  groupingCircuits: number | null;
  ktFactor: number;
  kgFactor: number;
  kiFactor: number;
  totalDeratingFactor: number;
  cableSizeMm2: number;
  parallelRuns: number;
  cableBaseAmpacityA: number;
  cableDeratedIzA: number;
  coordinationPass: boolean; // IB <= In <= Iz
  coordinationSummary: string;
  voltageDropV: number | null;
  voltageDropPercent: number | null;
  voltageDropPass: boolean | null;
  cableSpec: string;
  // ECC
  eccAudit: EccAuditResult;
  warnings: string[];
}

export interface GeneratorPreviewSummary {
  essentialRunningKW: number;
  essentialRunningKVA: number;
  largestMotorOrLiftKW: number;
  preliminaryGensetKVA: number;
  formula: string;
  note: string;
}

export interface DbBranchCircuitRow {
  circuitCode: string;
  circuitType: 'Light / Fan' | 'Socket' | 'AC / HVAC' | 'Fridge / Kitchen' | 'Dedicated / Motor';
  description: string;
  connectedW: number;
  pf: number;
  voltageV: number;
  loadCurrentIbA: number;
  mcbRatingA: number;
  mcbSpec: string;
  cableSizeMm2: number;
  cableSpec: string;
  rccbLabel: string;
  formula: string;
}

export interface FlatDbSchedule {
  roomId: string;
  flatName: string;
  floorName: string;
  assignedPhase: 'R' | 'Y' | 'B';
  connectedKW: number;
  demandKW: number;
  demandKVA: number;
  designCurrentA: number;
  incomerMcbA: number;
  incomerSpec: string;
  rccbSpec: string;
  branchCircuits: DbBranchCircuitRow[];
  spareWays: number;
  totalWays: number;
  feederCableMm2: number;
  feederCableSpec: string;
  feederLengthM: number;
  feederVdV: number;
  feederVdPercent: number;
  feederVdPass: boolean;
  incomerFormula: string;
  feederVdFormula: string;
}

export interface FloorDbSchedule {
  floorName: string;
  flatCount: number;
  connectedKW: number;
  demandKW: number;
  demandKVA: number;
  phase: PhaseType;
  designCurrentA: number;
  incomerRatingA: number;
  incomerSpec: string;
  feederCableMm2: number;
  feederCableSpec: string;
  feederLengthM: number;
  feederVdV: number;
  feederVdPercent: number;
  feederVdPass: boolean;
  formula: string;
}

export interface BuildingDbSchedule {
  flatDbs: FlatDbSchedule[];
  floorDbs: FloorDbSchedule[];
  mainBoard: {
    phase: PhaseType;
    designCurrentA: number;
    mainBreakerA: number;
    mainBreakerSpec: string;
    mainFeederCableMm2: number;
    mainFeederCableSpec: string;
    feederLengthM: number;
    feederVdV: number;
    feederVdPercent: number;
    feederVdPass: boolean;
    formula: string;
  };
  practiceNote: string;
}

export interface EngineeringWarning {
  severity: 'critical' | 'warning' | 'info';
  code: string;
  title: string;
  message: string;
}

export interface LoadAuditResult {
  // Backward-compatible base result (used by SubstationPage 1-click import & storage)
  baseResult: LoadCalculationResult;
  // Overall status
  verificationStatus:
    | 'VERIFIED ENGINEERING SELECTION'
    | 'PRELIMINARY DESIGN'
    | 'DATA REQUIRED'
    | 'ENGINEERING REVIEW REQUIRED';
  // Audited core quantities (unrounded accuracy preserved before display rounding)
  totalConnectedW: number;
  totalConnectedKW: number;
  maxDemandKW: number;
  maxDemandKVAR: number;
  maxDemandKVA: number;
  effectiveDF: number;
  overallVectorPF: number;
  arithmeticAvgPF: number; // purely for audit comparison
  safetyFactor: number;
  finalDesignKW: number;
  finalDesignKVAR: number;
  finalDesignKVA: number;
  singlePhaseV: number;
  threePhaseV: number;
  mdCurrent1PhaseA: number;
  mdCurrent3PhaseA: number;
  designCurrent1PhaseA: number;
  designCurrent3PhaseA: number;
  // Detailed breakdowns
  floorBreakdown: FloorSummaryRow[];
  roomBreakdown: RoomDetailSummaryRow[];
  categoryBreakdown: CategoryBreakdownRow[];
  phaseBalanceAudit: PhaseBalanceAudit;
  breakerCableAudit: BreakerCableAuditResult;
  dbSchedule?: BuildingDbSchedule;
  generatorPreview: GeneratorPreviewSummary;
  warnings: EngineeringWarning[];
  formulaLines: string[];
  auditSteps: string[];
}

// ============================================================
// IEC 60364-5-54 ECC / PE SIZING ENGINE
// ============================================================

export function computeIec60364Ecc(params: {
  phaseSizeMm2: number;
  phaseMaterial: ConductorType;
  eccMaterial: ConductorType;
  insulation: InsulationType;
  faultCurrentKA: number | null;
  disconnectionTimeSec: number | null;
  methodPreference?: 'governing' | 'table_54_2' | 'adiabatic';
}): EccAuditResult {
  const stdSizes = BNBC_CABLE_TABLE.map((c) => c.sizeMm2);
  const kPhase = IEC_60364_5_54_K_FACTORS[params.phaseMaterial][params.insulation].k;
  const kEccEntry = IEC_60364_5_54_K_FACTORS[params.eccMaterial][params.insulation];
  const kEcc = kEccEntry.k;

  // Method A: IEC 60364-5-54 Table 54.2 Prescriptive Rule
  let tableSameMaterial = params.phaseSizeMm2;
  if (params.phaseSizeMm2 <= 16) {
    tableSameMaterial = params.phaseSizeMm2;
  } else if (params.phaseSizeMm2 <= 35) {
    tableSameMaterial = 16;
  } else {
    tableSameMaterial = params.phaseSizeMm2 / 2;
  }

  const materialRatio = params.phaseMaterial === params.eccMaterial ? 1 : kPhase / kEcc;
  const table54_2RawMm2 = round2(tableSameMaterial * materialRatio);
  const table54_2SizeMm2 = nextStandardRating(Math.max(1.5, table54_2RawMm2), stdSizes);

  // Method B: Adiabatic Equation S_PE >= (I_f * sqrt(t)) / k
  const hasFaultData =
    params.faultCurrentKA !== null &&
    params.faultCurrentKA > 0 &&
    params.disconnectionTimeSec !== null &&
    params.disconnectionTimeSec > 0;

  let adiabaticRawMm2: number | null = null;
  let adiabaticSizeMm2: number | null = null;

  if (hasFaultData) {
    const faultAmps = (params.faultCurrentKA as number) * 1000;
    const tSec = params.disconnectionTimeSec as number;
    adiabaticRawMm2 = round2((faultAmps * Math.sqrt(tSec)) / kEcc);
    adiabaticSizeMm2 = nextStandardRating(Math.max(1.5, adiabaticRawMm2), stdSizes);
  }

  const warnings: string[] = [];
  if (params.phaseSizeMm2 === 16 && params.phaseMaterial === 'Cu' && params.eccMaterial === 'Cu') {
    warnings.push(
      'IEC 60364-5-54 Table 54.2 check: For a 16 mm² Cu phase conductor, prescriptive Table 54.2 requires 16 mm² Cu ECC (NOT 10 mm²), unless a smaller size is explicitly verified by adiabatic calculation using confirmed fault current Ik and disconnection time t.'
    );
  }

  let selectedEccSizeMm2 = table54_2SizeMm2;
  let governingBasis = '';
  let status: EccAuditResult['status'] = 'VERIFIED';

  if (!hasFaultData) {
    status = 'DATA REQUIRED';
    selectedEccSizeMm2 = table54_2SizeMm2;
    governingBasis = `Table 54.2 prescriptive fallback (${table54_2SizeMm2} mm²) — Adiabatic check DATA REQUIRED (enter Fault Current Ik & Disconnection Time t).`;
    warnings.push(
      'Fault current (Ik) and disconnection time (t) are missing. Adiabatic ECC thermal withstand (S ≥ Ik·√t / k) cannot be verified.'
    );
  } else {
    const pref = params.methodPreference ?? 'governing';
    if (pref === 'adiabatic' && adiabaticSizeMm2 !== null) {
      selectedEccSizeMm2 = adiabaticSizeMm2;
      governingBasis = `IEC 60364-5-54 Clause 543.1.2 Adiabatic (${adiabaticRawMm2} mm² → ${adiabaticSizeMm2} mm² ${params.eccMaterial}, k=${kEcc}).`;
    } else if (pref === 'table_54_2') {
      selectedEccSizeMm2 = table54_2SizeMm2;
      governingBasis = `IEC 60364-5-54 Table 54.2 (${table54_2SizeMm2} mm² ${params.eccMaterial}).`;
      if (adiabaticSizeMm2 !== null && adiabaticSizeMm2 > table54_2SizeMm2) {
        status = 'FAIL';
        warnings.push(
          `Table 54.2 size (${table54_2SizeMm2} mm²) is smaller than Adiabatic requirement (${adiabaticSizeMm2} mm² for Ik=${params.faultCurrentKA} kA, t=${params.disconnectionTimeSec} s). Upsize ECC to ${adiabaticSizeMm2} mm².`
        );
      }
    } else {
      // Governing safe maximum of Table 54.2 and Adiabatic
      const adSize = adiabaticSizeMm2 ?? 0;
      if (adSize > table54_2SizeMm2) {
        selectedEccSizeMm2 = adSize;
        governingBasis = `Governing: Adiabatic Formula (${adiabaticRawMm2} mm² → ${adSize} mm² > Table 54.2 ${table54_2SizeMm2} mm²).`;
      } else {
        selectedEccSizeMm2 = table54_2SizeMm2;
        governingBasis = `Governing: IEC 60364-5-54 Table 54.2 (${table54_2SizeMm2} mm² ≥ Adiabatic ${adiabaticRawMm2} mm²).`;
      }
    }
  }

  return {
    status,
    phaseSizeMm2: params.phaseSizeMm2,
    phaseMaterial: params.phaseMaterial,
    eccMaterial: params.eccMaterial,
    insulation: params.insulation,
    kFactor: kEcc,
    kFactorNote: kEccEntry.desc,
    table54_2RawMm2,
    table54_2SizeMm2,
    adiabaticRawMm2,
    adiabaticSizeMm2,
    selectedEccSizeMm2,
    selectedEccSpec: `${formatBdCableCode(selectedEccSizeMm2)} ${params.eccMaterial} ${params.insulation} ECC (${selectedEccSizeMm2} sq.mm)`,
    governingBasis,
    warnings,
  };
}

// ============================================================
// MAIN AUDITED LOAD CALCULATION ENGINE
// ============================================================

export interface AuditedLoadParams {
  projectName: string;
  buildingType: BuildingType;
  mode: 'detailed' | 'area_density';
  floors?: FloorEntry[];
  rooms: RoomEntry[];
  dfMode: 'category' | 'manual';
  categoryDFs: Record<string, number>;
  customCategories?: CategoryFactorConfig[];
  manualDemandFactor: number;
  manualPowerFactor: number;
  safetyFactor: number;
  singlePhaseV?: number;
  threePhaseV?: number;
  cableAuditInputs?: CableAuditInputs;
  areaEstimate?: {
    areaSqM: number;
    loadDensityWPerSqM: number;
    demandFactor: number;
    powerFactor: number;
  };
}

export function getEffectiveConnectedWatts(item: RoomLoadItem): number {
  const ratedW = Math.max(0, item.watts) * Math.max(0, item.qty);
  if (
    item.efficiencyPercent !== undefined &&
    item.efficiencyPercent > 0 &&
    item.efficiencyPercent < 100
  ) {
    return ratedW / (item.efficiencyPercent / 100);
  }
  return ratedW;
}

function getDefaultDFMap(customCategories: CategoryFactorConfig[] = []): Record<string, number> {
  const map: Record<string, number> = {};
  for (const cfg of BNBC_CATEGORY_FACTORS) {
    map[cfg.category] = cfg.defaultDF;
  }
  for (const cfg of customCategories) {
    map[cfg.category] = cfg.defaultDF;
  }
  return map;
}

function getCategoryBasis(
  cat: string,
  customCategories: CategoryFactorConfig[]
): { standardBasis: StandardBasis; clauseRef: string } {
  const custom = customCategories.find((c) => c.category === cat);
  if (custom) {
    return {
      standardBasis: custom.standardBasis ?? 'User-Defined',
      clauseRef: custom.clauseRef ?? 'User-defined custom category assumption',
    };
  }
  return (
    DEFAULT_CATEGORY_METADATA[cat] ?? {
      standardBasis: 'User-Defined',
      clauseRef: 'User-defined category assumption',
    }
  );
}

export function calculateAuditedLoad(params: AuditedLoadParams): LoadAuditResult {
  const v1 = params.singlePhaseV && params.singlePhaseV > 0 ? params.singlePhaseV : 230;
  const v3 = params.threePhaseV && params.threePhaseV > 0 ? params.threePhaseV : 400;
  const sf = Math.max(1.0, params.safetyFactor || 1.25);
  const customCats = params.customCategories ?? [];
  const defaultDFs = getDefaultDFMap(customCats);
  const warnings: EngineeringWarning[] = [];

  if (params.mode === 'area_density' && params.areaEstimate) {
    return buildAreaDensityAudit(params, v1, v3, sf);
  }

  const getCategoryDF = (cat: LoadCategory): number => {
    if (params.dfMode === 'manual') {
      return Math.min(1, Math.max(0.05, params.manualDemandFactor || 0.75));
    }
    const raw = params.categoryDFs[cat] ?? defaultDFs[cat] ?? 0.75;
    return Math.min(1, Math.max(0.05, raw));
  };

  // Accumulators (unrounded for intermediate precision)
  const catAcc = new Map<
    string,
    { connectedW: number; demandW: number; demandKVAR: number; dfUsed: number }
  >();
  const floorAcc = new Map<
    string,
    {
      roomCount: number;
      itemCount: number;
      connectedW: number;
      demandW: number;
      demandKVAR: number;
    }
  >();

  // Phase accumulators: exact independent vector P & Q per phase
  const phaseAcc: Record<
    'R' | 'Y' | 'B',
    {
      connectedKW: number;
      demandKW: number;
      demandKVAR: number;
      itemCount: number;
      labels: string[];
    }
  > = {
    R: { connectedKW: 0, demandKW: 0, demandKVAR: 0, itemCount: 0, labels: [] },
    Y: { connectedKW: 0, demandKW: 0, demandKVAR: 0, itemCount: 0, labels: [] },
    B: { connectedKW: 0, demandKW: 0, demandKVAR: 0, itemCount: 0, labels: [] },
  };

  let totalConnectedWExact = 0;
  let totalDemandWExact = 0;
  let totalDemandKVARExact = 0;
  let pfSimpleSum = 0;
  let pfSimpleCount = 0;
  let threePhaseSharedKW = 0;
  let autoAssignedUnphasedCount = 0;

  const phaseCycle: ('R' | 'Y' | 'B')[] = ['R', 'Y', 'B'];

  // Track room-level single-phase assignable loads for redistribution suggestions
  interface RoomPhaseBucket {
    roomId: string;
    roomName: string;
    floor: string;
    assignedPhase: 'R' | 'Y' | 'B';
    demandKW: number;
    demandKVAR: number;
    canMoveWholeRoom: boolean;
  }
  const roomPhaseBuckets: RoomPhaseBucket[] = [];

  const roomBreakdown: RoomDetailSummaryRow[] = params.rooms.map((room, rIdx) => {
    const fallbackRoomPhase: 'R' | 'Y' | 'B' = room.defaultPhase ?? phaseCycle[rIdx % 3];
    let rConnectedW = 0;
    let rDemandW = 0;
    let rDemandKVAR = 0;
    let rItemCount = 0;
    let rSinglePhaseDemandKW = 0;
    let rSinglePhaseDemandKVAR = 0;
    const singlePhasesSeen = new Set<'R' | 'Y' | 'B'>();

    for (const item of room.items) {
      const qty = Math.max(0, item.qty);
      if (qty <= 0 || item.watts <= 0) continue;

      const connW = getEffectiveConnectedWatts(item);
      const cat = item.category || 'Appliances';
      const itemDF =
        item.dfOverride !== undefined && item.dfOverride !== null && item.dfOverride > 0
          ? Math.min(1, Math.max(0.05, item.dfOverride))
          : getCategoryDF(cat);

      // Always preserve each appliance's actual power factor for true vector P/Q/S calculation
      const itemPF = Math.min(1, Math.max(0.1, item.pf || 0.85));

      const demandW = connW * itemDF;
      const demandKW = demandW / 1000;
      const demandKVAR = demandKW * Math.tan(Math.acos(itemPF));

      rConnectedW += connW;
      rDemandW += demandW;
      rDemandKVAR += demandKVAR;
      rItemCount += qty;

      totalConnectedWExact += connW;
      totalDemandWExact += demandW;
      totalDemandKVARExact += demandKVAR;
      pfSimpleSum += itemPF;
      pfSimpleCount += 1;

      const cRow = catAcc.get(cat) ?? {
        connectedW: 0,
        demandW: 0,
        demandKVAR: 0,
        dfUsed: getCategoryDF(cat),
      };
      cRow.connectedW += connW;
      cRow.demandW += demandW;
      cRow.demandKVAR += demandKVAR;
      catAcc.set(cat, cRow);

      // Phase Assignment (Respect explicit user assignment; 3-Phase splits 1/3 equally)
      const isInherent3Phase =
        item.phase === '3-Phase' ||
        (!item.phase && (cat === 'Lift' || (cat === 'Emergency / Fire' && item.watts >= 3000)));

      if (isInherent3Phase) {
        threePhaseSharedKW += demandKW;
        for (const ph of phaseCycle) {
          phaseAcc[ph].connectedKW += connW / 3000;
          phaseAcc[ph].demandKW += demandKW / 3;
          phaseAcc[ph].demandKVAR += demandKVAR / 3;
          phaseAcc[ph].itemCount += 1;
          phaseAcc[ph].labels.push(`${room.name}: ${item.name} (1/3 of 3Φ)`);
        }
      } else {
        let ph: 'R' | 'Y' | 'B' = fallbackRoomPhase;
        if (item.phase === 'R' || item.phase === 'Y' || item.phase === 'B') {
          ph = item.phase;
        } else if (!room.defaultPhase) {
          autoAssignedUnphasedCount += 1;
        }
        phaseAcc[ph].connectedKW += connW / 1000;
        phaseAcc[ph].demandKW += demandKW;
        phaseAcc[ph].demandKVAR += demandKVAR;
        phaseAcc[ph].itemCount += 1;
        phaseAcc[ph].labels.push(`${room.name}: ${item.name} (${round2(demandKW)} kW)`);

        rSinglePhaseDemandKW += demandKW;
        rSinglePhaseDemandKVAR += demandKVAR;
        singlePhasesSeen.add(ph);
      }
    }

    if (rSinglePhaseDemandKW > 0) {
      const primaryPhase =
        singlePhasesSeen.size === 1
          ? Array.from(singlePhasesSeen)[0]
          : fallbackRoomPhase;
      roomPhaseBuckets.push({
        roomId: room.id,
        roomName: room.name,
        floor: room.floor || 'Unassigned Floor',
        assignedPhase: primaryPhase,
        demandKW: rSinglePhaseDemandKW,
        demandKVAR: rSinglePhaseDemandKVAR,
        canMoveWholeRoom: singlePhasesSeen.size <= 1,
      });
    }

    const floorKey = room.floor?.trim() || 'Unassigned Floor';
    const fRow = floorAcc.get(floorKey) ?? {
      roomCount: 0,
      itemCount: 0,
      connectedW: 0,
      demandW: 0,
      demandKVAR: 0,
    };
    fRow.roomCount += 1;
    fRow.itemCount += rItemCount;
    fRow.connectedW += rConnectedW;
    fRow.demandW += rDemandW;
    fRow.demandKVAR += rDemandKVAR;
    floorAcc.set(floorKey, fRow);

    const rDemandKW = rDemandW / 1000;
    const rDemandKVA = Math.sqrt(rDemandKW * rDemandKW + rDemandKVAR * rDemandKVAR);
    const rPF = rDemandKVA > 0 ? round3(rDemandKW / rDemandKVA) : 0.85;

    return {
      id: room.id,
      floor: floorKey,
      name: room.name,
      defaultPhase: room.defaultPhase,
      itemCount: rItemCount,
      connectedW: round2(rConnectedW),
      connectedKW: round3(rConnectedW / 1000),
      demandKW: round3(rDemandKW),
      demandKVAR: round3(rDemandKVAR),
      demandKVA: round3(rDemandKVA),
      vectorPF: rPF,
    };
  });

  // Ensure even empty floors in params.floors appear in floorBreakdown if requested
  if (params.floors) {
    for (const fl of params.floors) {
      if (!floorAcc.has(fl.name)) {
        floorAcc.set(fl.name, {
          roomCount: 0,
          itemCount: 0,
          connectedW: 0,
          demandW: 0,
          demandKVAR: 0,
        });
      }
    }
  }

  const floorBreakdown: FloorSummaryRow[] = Array.from(floorAcc.entries()).map(
    ([floorName, data]) => {
      const dKW = data.demandW / 1000;
      const dKVA = Math.sqrt(dKW * dKW + data.demandKVAR * data.demandKVAR);
      return {
        floorName,
        roomCount: data.roomCount,
        itemCount: data.itemCount,
        connectedW: round2(data.connectedW),
        connectedKW: round3(data.connectedW / 1000),
        demandKW: round3(dKW),
        demandKVAR: round3(data.demandKVAR),
        demandKVA: round3(dKVA),
      };
    }
  );

  const categoryBreakdown: CategoryBreakdownRow[] = Array.from(catAcc.entries()).map(
    ([category, data]) => {
      const demandKW = data.demandW / 1000;
      const kva = Math.sqrt(demandKW * demandKW + data.demandKVAR * data.demandKVAR);
      const effPF = kva > 0 ? round3(demandKW / kva) : 0.85;
      const basis = getCategoryBasis(category, customCats);
      const effectiveCatDF = data.connectedW > 0 ? round3(data.demandW / data.connectedW) : data.dfUsed;
      return {
        category,
        connectedW: round2(data.connectedW),
        demandFactor: effectiveCatDF,
        demandW: round2(data.demandW),
        demandKW: round3(demandKW),
        demandKVAR: round3(data.demandKVAR),
        effectivePF: effPF,
        standardBasis: basis.standardBasis,
        clauseRef: basis.clauseRef,
      };
    }
  );

  // Audited Core Totals (exact unrounded math → rounded display values)
  const totalConnectedW = round2(totalConnectedWExact);
  const totalConnectedKW = round3(totalConnectedWExact / 1000);
  const maxDemandKWExact = totalDemandWExact / 1000;
  const maxDemandKW = round3(maxDemandKWExact);
  const maxDemandKVAR = round3(totalDemandKVARExact);

  const maxDemandKVAExact = Math.sqrt(
    maxDemandKWExact * maxDemandKWExact + totalDemandKVARExact * totalDemandKVARExact
  );
  const maxDemandKVA = round3(maxDemandKVAExact);

  const overallVectorPFExact = maxDemandKVAExact > 0 ? maxDemandKWExact / maxDemandKVAExact : 0.85;
  const overallVectorPF = round3(overallVectorPFExact);
  const arithmeticAvgPF = pfSimpleCount > 0 ? round3(pfSimpleSum / pfSimpleCount) : overallVectorPF;
  const effectiveDF = totalConnectedWExact > 0 ? round3(totalDemandWExact / totalConnectedWExact) : 1.0;

  // Apply Safety Factor ONLY AFTER Maximum Demand (No double application!)
  const finalDesignKWExact = maxDemandKWExact * sf;
  const finalDesignKVARExact = totalDemandKVARExact * sf;
  const finalDesignKVAExact = maxDemandKVAExact * sf;

  const finalDesignKW = round3(finalDesignKWExact);
  const finalDesignKVAR = round3(finalDesignKVARExact);
  const finalDesignKVA = round3(finalDesignKVAExact);

  // Currents (MD and Final Design)
  const mdCurrent1PhaseA = round2((maxDemandKVAExact * 1000) / v1);
  const mdCurrent3PhaseA = round2((maxDemandKVAExact * 1000) / (SQRT3 * v3));
  const designCurrent1PhaseA = round2((finalDesignKVAExact * 1000) / v1);
  const designCurrent3PhaseA = round2((finalDesignKVAExact * 1000) / (SQRT3 * v3));

  // Phase-Wise Independent Vector Calculation (Section 5)
  const vPhaseLN = round2(v3 / SQRT3); // ~230.94V for 400V 3-phase system
  const buildPhaseMetrics = (ph: 'R' | 'Y' | 'B'): PhaseLoadMetrics => {
    const p = phaseAcc[ph];
    const dKVA = Math.sqrt(p.demandKW * p.demandKW + p.demandKVAR * p.demandKVAR);
    const vPF = dKVA > 0 ? round3(p.demandKW / dKVA) : 1.0;
    const dCurrent = dKVA > 0 ? round2((dKVA * 1000) / vPhaseLN) : 0;
    const desCurrent = dKVA > 0 ? round2((dKVA * sf * 1000) / vPhaseLN) : 0;
    return {
      phase: ph,
      voltageV: vPhaseLN,
      connectedKW: round3(p.connectedKW),
      demandKW: round3(p.demandKW),
      demandKVAR: round3(p.demandKVAR),
      demandKVA: round3(dKVA),
      vectorPF: vPF,
      demandCurrentA: dCurrent,
      designCurrentA: desCurrent,
      assignedItemsCount: p.itemCount,
      assignedLabels: p.labels,
    };
  };

  const rMetrics = buildPhaseMetrics('R');
  const yMetrics = buildPhaseMetrics('Y');
  const bMetrics = buildPhaseMetrics('B');

  const avgDemandCurrentA = round2(
    (rMetrics.demandCurrentA + yMetrics.demandCurrentA + bMetrics.demandCurrentA) / 3
  );
  const avgDesignCurrentA = round2(
    (rMetrics.designCurrentA + yMetrics.designCurrentA + bMetrics.designCurrentA) / 3
  );
  const maxCurrDev =
    avgDemandCurrentA > 0
      ? Math.max(
          Math.abs(rMetrics.demandCurrentA - avgDemandCurrentA),
          Math.abs(yMetrics.demandCurrentA - avgDemandCurrentA),
          Math.abs(bMetrics.demandCurrentA - avgDemandCurrentA)
        )
      : 0;
  const maxDeviationPercent =
    avgDemandCurrentA > 0 ? round2((maxCurrDev / avgDemandCurrentA) * 100) : 0;

  const phaseStatus: PhaseBalanceAudit['status'] =
    maxDeviationPercent <= 10
      ? 'BALANCED'
      : maxDeviationPercent <= 20
      ? 'MODERATE'
      : 'IMBALANCED';

  // Non-destructive Redistribution Suggestion (user must click Apply)
  const redistributionPlan = computeRedistributionSuggestion({
    buckets: roomPhaseBuckets,
    threePhaseSharedKW,
    threePhaseSharedKVAR:
      (phaseAcc.R.demandKVAR + phaseAcc.Y.demandKVAR + phaseAcc.B.demandKVAR) -
      roomPhaseBuckets.reduce((s, b) => s + b.demandKVAR, 0),
    vPhaseLN,
    currentImbalancePercent: maxDeviationPercent,
  });

  const phaseBalanceAudit: PhaseBalanceAudit = {
    R: rMetrics,
    Y: yMetrics,
    B: bMetrics,
    averageDemandCurrentA: avgDemandCurrentA,
    averageDesignCurrentA: avgDesignCurrentA,
    maxDeviationPercent,
    status: phaseStatus,
    hasThreePhaseSharedLoads: threePhaseSharedKW > 0,
    threePhaseSharedKW: round3(threePhaseSharedKW),
    redistributionPlan,
  };

  // Warnings for Phase Balance & PF
  if (autoAssignedUnphasedCount > 0) {
    warnings.push({
      severity: 'info',
      code: 'PHASE_DEFAULTED',
      title: 'Default Phase Grouping Used',
      message: `${autoAssignedUnphasedCount} single-phase appliance(s) had no explicit R/Y/B assignment and were grouped by their room's default phase. Assign explicit R/Y/B phases per room or appliance for final DB schedule.`,
    });
  }
  if (maxDeviationPercent > 15) {
    warnings.push({
      severity: 'warning',
      code: 'PHASE_IMBALANCE',
      title: `Phase Current Imbalance (${maxDeviationPercent}%)`,
      message: `R=${rMetrics.demandCurrentA}A, Y=${yMetrics.demandCurrentA}A, B=${bMetrics.demandCurrentA}A (Imbalance ${maxDeviationPercent}% > 15% limit). Review the Recommended Load Redistribution plan in Phase Balancing.`,
    });
  }
  if (overallVectorPF < 0.9) {
    warnings.push({
      severity: 'info',
      code: 'PF_PFI_NOTE',
      title: `Overall Vector PF is ${overallVectorPF} (< 0.95)`,
      message: `Vector PF = ${overallVectorPF} (vs naive arithmetic average ${arithmeticAvgPF}). Consider a PFI capacitor bank to maintain PF ≥ 0.95 (target 0.98) and avoid DESCO/DPDC low-PF surcharge.`,
    });
  }
  if (params.categoryDFs['Emergency / Fire'] !== undefined && params.categoryDFs['Emergency / Fire'] < 1.0) {
    warnings.push({
      severity: 'critical',
      code: 'FIRE_DF_REDUCED',
      title: 'Emergency / Fire Demand Factor Below 1.00',
      message: `Emergency / Fire DF is set to ${params.categoryDFs['Emergency / Fire']}. Life-safety & fire-fighting loads must normally use DF = 1.00 (no demand reduction).`,
    });
  }

  // Main Breaker, Cable & ECC Audit (Sections 6 & 7)
  const breakerCableAudit = runBreakerCableEccAudit({
    maxDemandKW,
    maxDemandCurrent1PhaseA: mdCurrent1PhaseA,
    maxDemandCurrent3PhaseA: mdCurrent3PhaseA,
    designCurrent1PhaseA,
    designCurrent3PhaseA,
    overallVectorPF,
    singlePhaseV: v1,
    threePhaseV: v3,
    cableAuditInputs: params.cableAuditInputs,
  });

  for (const w of breakerCableAudit.warnings) {
    warnings.push({
      severity: w.startsWith('CRITICAL') || w.includes('63A') || w.includes('FAIL') ? 'critical' : 'warning',
      code: 'BREAKER_CABLE_AUDIT',
      title: 'Breaker / Cable / ECC Audit',
      message: w,
    });
  }

  // Preliminary Generator Requirement Preview
  const generatorPreview = buildGeneratorPreview(params.rooms, categoryBreakdown);

  // Per-Flat / Floor / Main Building DB & CB Schedule
  const dbSchedule = buildBuildingDbSchedule({
    rooms: params.rooms,
    roomBreakdown,
    floorBreakdown,
    breakerCableAudit,
    safetyFactor: sf,
    singlePhaseV: v1,
    threePhaseV: v3,
    overallVectorPF,
  });

  // Overall Verification Status
  let verificationStatus: LoadAuditResult['verificationStatus'] = 'VERIFIED ENGINEERING SELECTION';
  if (breakerCableAudit.status === 'DATA REQUIRED') {
    verificationStatus = 'DATA REQUIRED';
  } else if (
    breakerCableAudit.status === 'FAIL' ||
    breakerCableAudit.status === 'ENGINEERING REVIEW REQUIRED' ||
    breakerCableAudit.eccAudit.status === 'FAIL'
  ) {
    verificationStatus = 'ENGINEERING REVIEW REQUIRED';
  } else if (breakerCableAudit.status === 'PRELIMINARY') {
    verificationStatus = 'PRELIMINARY DESIGN';
  }

  const formulaLines = [
    'CL = Σ(P_rated × Qty)   [or P_rated × Qty / η if shaft efficiency entered]',
    'MD_kW = Σ(CL_cat × DF_cat)   |   Q_kVAr = Σ(MD_i × tan(cos⁻¹ PF_i))',
    'MD_kVA = √(MD_kW² + Q_kVAr²)   |   Vector PF = MD_kW / MD_kVA',
    'Design_kW = MD_kW × SF   |   Design_kVA = MD_kVA × SF   (SF applied ONLY after MD)',
    'I_3Φ = (Design_kVA × 1000) / (√3 × V_L)   |   I_1Φ = (Design_kVA × 1000) / V_1Φ',
    'Coordination: I_B ≤ I_n ≤ I_z   |   IEC 60364-5-54 ECC: S_PE ≥ (I_k × √t) / k & Table 54.2',
  ];

  const auditSteps = [
    `1. Total Connected Load = ${totalConnectedW.toLocaleString()} W = ${totalConnectedKW} kW across ${floorBreakdown.length} floor(s) and ${roomBreakdown.length} room(s).`,
    `2. Demand Factor applied (${params.dfMode === 'category' ? 'Category-Wise' : `Manual Single DF = ${params.manualDemandFactor}`}) → Maximum Demand = ${maxDemandKW} kW (Effective DF = ${effectiveDF}).`,
    `3. Vector Reactive Power Q = ${maxDemandKVAR} kVAr → Apparent Power = √(${maxDemandKW}² + ${maxDemandKVAR}²) = ${maxDemandKVA} kVA → Overall Vector PF = ${overallVectorPF}.`,
    `4. Maximum Demand Current: 3Φ (${v3}V) = ${mdCurrent3PhaseA} A | 1Φ (${v1}V) = ${mdCurrent1PhaseA} A.`,
    `5. Apply Safety Factor (×${sf}) ONLY after Maximum Demand → Final Design Load = ${finalDesignKW} kW / ${finalDesignKVA} kVA (Design Current: 3Φ = ${designCurrent3PhaseA} A, 1Φ = ${designCurrent1PhaseA} A).`,
    `6. Phase Currents (Independent Phase Vector PF @ ${vPhaseLN}V L-N): R = ${rMetrics.demandCurrentA} A (PF ${rMetrics.vectorPF}), Y = ${yMetrics.demandCurrentA} A (PF ${yMetrics.vectorPF}), B = ${bMetrics.demandCurrentA} A (PF ${bMetrics.vectorPF}) → Imbalance = ${maxDeviationPercent}%.`,
    `7. Main Breaker & Cable Coordination [${breakerCableAudit.status}]: ${breakerCableAudit.breakerSpec} | Cable: ${breakerCableAudit.cableSpec} | ECC: ${breakerCableAudit.eccAudit.selectedEccSpec}.`,
  ];

  // Construct backward-compatible LoadCalculationResult for SubstationPage / storage
  const baseResult: LoadCalculationResult = {
    projectName: params.projectName,
    buildingType: params.buildingType,
    mode: 'detailed',
    dfMode: params.dfMode,
    roomTotals: roomBreakdown.map((r) => ({
      id: r.id,
      floor: r.floor,
      name: r.name,
      watts: r.connectedW,
      kw: r.connectedKW,
      itemCount: r.itemCount,
    })),
    categoryBreakdown,
    totalConnectedW,
    totalConnectedKW,
    overallDemandFactor: effectiveDF,
    overallPowerFactor: overallVectorPF,
    totalDemandKVAR: maxDemandKVAR,
    maxDemandKW,
    maxDemandKVA,
    safetyFactor: sf,
    designLoadKW: finalDesignKW,
    designLoadKVA: finalDesignKVA,
    current1Phase: designCurrent1PhaseA,
    current3Phase: designCurrent3PhaseA,
    maxDemandCurrent1Phase: mdCurrent1PhaseA,
    maxDemandCurrent3Phase: mdCurrent3PhaseA,
    phaseBalance: {
      R: { rooms: rMetrics.assignedLabels, watts: round2(rMetrics.connectedKW * 1000), amps: rMetrics.demandCurrentA },
      Y: { rooms: yMetrics.assignedLabels, watts: round2(yMetrics.connectedKW * 1000), amps: yMetrics.demandCurrentA },
      B: { rooms: bMetrics.assignedLabels, watts: round2(bMetrics.connectedKW * 1000), amps: bMetrics.demandCurrentA },
      imbalancePercent: maxDeviationPercent,
    },
    recommendedPhase: breakerCableAudit.recommendedPhase,
    mainCableSizeMm2: breakerCableAudit.cableSizeMm2,
    mainCableSpec: breakerCableAudit.cableSpec,
    eccSizeMm2: breakerCableAudit.eccAudit.selectedEccSizeMm2,
    mainMccbAmps: breakerCableAudit.breakerRatingInA,
    mainMccbSpec: breakerCableAudit.breakerSpec,
    formulaUsed: formulaLines.join('\n'),
    steps: auditSteps,
    recommendationEn:
      breakerCableAudit.status === 'DATA REQUIRED'
        ? `Maximum Demand is ${maxDemandKW} kW (${maxDemandKVA} kVA, Vector PF ${overallVectorPF}) and Final Design Load (×${sf}) is ${finalDesignKW} kW (${finalDesignKVA} kVA, ${designCurrent3PhaseA} A @ ${v3}V 3Φ). Complete missing cable/fault parameters (${breakerCableAudit.missingParameters.join(', ')}) to finalize cable & ECC engineering selection.`
        : `Maximum Demand is ${maxDemandKW} kW (${maxDemandKVA} kVA) and Final Design Load (×${sf}) is ${finalDesignKW} kW (${finalDesignKVA} kVA). Recommended protection: ${breakerCableAudit.breakerSpec} with ${breakerCableAudit.cableSpec} and ${breakerCableAudit.eccAudit.selectedEccSpec}. Verify final cable ratings from manufacturer datasheet (BRB/BBS/Paradise).`,
    recommendationBn:
      breakerCableAudit.status === 'DATA REQUIRED'
        ? `ম্যাক্সিমাম ডিমান্ড ${maxDemandKW} kW (${maxDemandKVA} kVA, ভেক্টর PF ${overallVectorPF}) এবং ফাইনাল ডিজাইন লোড ${finalDesignKW} kW (${finalDesignKVA} kVA)। চূড়ান্ত ক্যাবল ও ECC নির্বাচনের জন্য অনুপস্থিত তথ্য (${breakerCableAudit.missingParameters.join(', ')}) পূরণ করুন।`
        : `ম্যাক্সিমাম ডিমান্ড ${maxDemandKW} kW এবং ফাইনাল ডিজাইন লোড ${finalDesignKW} kW (${finalDesignKVA} kVA)। প্রস্তাবিত সুরক্ষা: ${breakerCableAudit.breakerSpec}, ক্যাবল: ${breakerCableAudit.cableSpec} এবং ECC: ${breakerCableAudit.eccAudit.selectedEccSpec}।`,
  };

  return {
    baseResult,
    verificationStatus,
    totalConnectedW,
    totalConnectedKW,
    maxDemandKW,
    maxDemandKVAR,
    maxDemandKVA,
    effectiveDF,
    overallVectorPF,
    arithmeticAvgPF,
    safetyFactor: sf,
    finalDesignKW,
    finalDesignKVAR,
    finalDesignKVA,
    singlePhaseV: v1,
    threePhaseV: v3,
    mdCurrent1PhaseA,
    mdCurrent3PhaseA,
    designCurrent1PhaseA,
    designCurrent3PhaseA,
    floorBreakdown,
    roomBreakdown,
    categoryBreakdown,
    phaseBalanceAudit,
    breakerCableAudit,
    dbSchedule,
    generatorPreview,
    warnings,
    formulaLines,
    auditSteps,
  };
}

// ============================================================
// BREAKER, CABLE & ECC COORDINATION AUDIT (Sections 6 & 7)
// ============================================================

function runBreakerCableEccAudit(params: {
  maxDemandKW: number;
  maxDemandCurrent1PhaseA: number;
  maxDemandCurrent3PhaseA: number;
  designCurrent1PhaseA: number;
  designCurrent3PhaseA: number;
  overallVectorPF: number;
  singlePhaseV: number;
  threePhaseV: number;
  cableAuditInputs?: CableAuditInputs;
}): BreakerCableAuditResult {
  const recommendedPhase: PhaseType = params.maxDemandKW > 7.5 ? '3-phase' : '1-phase';
  const maxDemandCurrentA =
    recommendedPhase === '3-phase' ? params.maxDemandCurrent3PhaseA : params.maxDemandCurrent1PhaseA;
  const finalDesignCurrentA =
    recommendedPhase === '3-phase' ? params.designCurrent3PhaseA : params.designCurrent1PhaseA;
  const supplyV = recommendedPhase === '3-phase' ? params.threePhaseV : params.singlePhaseV;

  const inp = params.cableAuditInputs;
  const missingParameters: string[] = [];

  if (!inp || inp.lengthMeters === null || inp.lengthMeters <= 0) {
    missingParameters.push('Cable Length (m)');
  }
  if (!inp || !inp.installationMethod) {
    missingParameters.push('Installation Method');
  }
  if (!inp || inp.ambientTempC === null || inp.ambientTempC <= 0) {
    missingParameters.push('Ambient Temperature (°C)');
  }
  if (!inp || inp.groupingCircuits === null || inp.groupingCircuits <= 0) {
    missingParameters.push('Grouping / No. of Circuits');
  }
  if (!inp || !inp.conductorMaterial) {
    missingParameters.push('Conductor Material (Cu/Al)');
  }
  if (!inp || !inp.insulationType) {
    missingParameters.push('Insulation Type (PVC/XLPE)');
  }
  if (!inp || inp.faultCurrentKA === null || inp.faultCurrentKA <= 0) {
    missingParameters.push('Prospective Fault Current Ik (kA)');
  }
  if (!inp || inp.disconnectionTimeSec === null || inp.disconnectionTimeSec <= 0) {
    missingParameters.push('Disconnection Time t (s)');
  }

  const conductor: ConductorType = (inp?.conductorMaterial || 'Cu') as ConductorType;
  const insulation: InsulationType = (inp?.insulationType || 'XLPE') as InsulationType;
  const eccMaterial: ConductorType = inp?.eccMaterial || conductor;
  const ambientTemp = inp?.ambientTempC ?? 35;
  const grouping = inp?.groupingCircuits ?? 1;
  const installKey = inp?.installationMethod || 'conduit_enclosed';
  const installInfo = INSTALLATION_METHOD_FACTORS[installKey];

  const warnings: string[] = [];

  // Breaker Engineering Selection (NOT blindly next standard size above IB!)
  // Check raw next standard rating first to audit the 63A MCB edge case
  const rawNextRating = nextStandardRating(finalDesignCurrentA, STANDARD_BREAKER_RATINGS);
  const rawThermalUtilPct = rawNextRating > 0 ? round2((finalDesignCurrentA / rawNextRating) * 100) : 0;

  let breakerRatingInA = rawNextRating;
  let breaker63AWarning: string | null = null;

  // Audit check: if IB is > 95% of an MCB rating (e.g., 62.33A on a 63A MCB = 98.9%!), upsize for thermal reliability
  if (rawNextRating <= 63 && rawThermalUtilPct > 95) {
    const idx = STANDARD_BREAKER_RATINGS.indexOf(rawNextRating);
    const upgradedRating =
      idx >= 0 && idx + 1 < STANDARD_BREAKER_RATINGS.length
        ? STANDARD_BREAKER_RATINGS[idx + 1]
        : 80;
    breaker63AWarning = `AUDIT WARNING (63A MCB Edge Case): Final Design Current ${finalDesignCurrentA} A is ${rawThermalUtilPct}% of a ${rawNextRating}A MCB (only ${round2(rawNextRating - finalDesignCurrentA)} A margin). Continuous operation near 100% in Bangladesh 35–40°C ambient causes thermal nuisance tripping and zero breaker headroom. Upgraded recommendation: ${upgradedRating}A / 100AF MCCB with adjustable thermal trip Ir.`;
    warnings.push(breaker63AWarning);
    breakerRatingInA = upgradedRating;
  }

  // For main building incomer > 63A (or commercial/apartment feeders ≥ 63A), select MCCB or ACB
  const faultKA = inp?.faultCurrentKA ?? null;
  let breakerType: 'MCB' | 'MCCB' | 'ACB' =
    breakerRatingInA <= 63 ? 'MCB' : breakerRatingInA <= 800 ? 'MCCB' : 'ACB';
  if (faultKA !== null && faultKA > 10 && breakerType === 'MCB') {
    breakerType = 'MCCB';
    warnings.push(
      `Prospective fault current (${faultKA} kA) exceeds typical 10 kA MCB limit — upgraded main device to MCCB.`
    );
  }

  const breakerFrameA = getBreakerFrameAmps(breakerRatingInA, breakerType);
  const poleLabel = recommendedPhase === '3-phase' ? '4-Pole / TPN' : '2-Pole (DP)';
  const breakerTripSettingIrA =
    breakerType === 'MCB'
      ? `Fixed ${breakerRatingInA} A`
      : `Adjustable 0.8–1.0×In (Set Ir ≈ ${Math.ceil(Math.max(finalDesignCurrentA, breakerRatingInA * 0.8))} A)`;

  const breakingCap =
    faultKA !== null && faultKA > 0
      ? selectStandardBreakingCapacityKA(faultKA, breakerType)
      : null;

  const breakerSpec =
    breakerType === 'MCB'
      ? `${breakerRatingInA}A ${poleLabel} MCB (Type C${breakingCap ? `, Icu ${breakingCap.icuKA}kA` : ''})`
      : `${breakerRatingInA}A / ${breakerFrameA}AF ${poleLabel} ${breakerType}${breakingCap ? ` (Icu ${breakingCap.icuKA}kA / Ics ${breakingCap.icsKA}kA)` : ''}`;

  const thermalMarginPercent =
    breakerRatingInA > 0 ? round2(((breakerRatingInA - finalDesignCurrentA) / breakerRatingInA) * 100) : 0;

  // Derating Factors
  const ktFactor = getTempDeratingFactor(ambientTemp, insulation);
  const kgFactor = getGroupingDeratingFactor(grouping);
  const kiFactor = installInfo.factor;
  const totalDeratingFactor = round3(ktFactor * kgFactor * kiFactor);
  const insMult = XLPE_VS_PVC_AMPACITY_MULTIPLIER[insulation];

  // Cable selection enforcing IB <= In <= Iz AFTER all derating factors
  const effectiveRequiredBaseA = breakerRatingInA / Math.max(totalDeratingFactor * insMult, 0.1);
  let chosenSpec: CableSpec = BNBC_CABLE_TABLE[BNBC_CABLE_TABLE.length - 1];
  let parallelRuns = 1;
  let foundSingle = false;

  for (const row of BNBC_CABLE_TABLE) {
    const baseCap = conductor === 'Cu' ? row.cuAmpacity : row.alAmpacity;
    if (baseCap >= effectiveRequiredBaseA) {
      chosenSpec = row;
      foundSingle = true;
      break;
    }
  }
  if (!foundSingle) {
    const maxCap = conductor === 'Cu' ? chosenSpec.cuAmpacity : chosenSpec.alAmpacity;
    parallelRuns = Math.ceil(effectiveRequiredBaseA / maxCap);
  }

  // Voltage Drop Check (only finalized when length is provided)
  const sinPhi = Math.sqrt(Math.max(0, 1 - params.overallVectorPF * params.overallVectorPF));
  const vFactor = recommendedPhase === '3-phase' ? SQRT3 : 2;
  let voltageDropV: number | null = null;
  let voltageDropPercent: number | null = null;
  let voltageDropPass: boolean | null = null;

  const calcDrop = (spec: CableSpec, runs: number, lenM: number) => {
    const r = conductor === 'Cu' ? spec.cuResistanceOhmPerKm : spec.alResistanceOhmPerKm;
    const x = spec.reactanceOhmPerKm;
    const dv =
      (vFactor * (finalDesignCurrentA / runs) * lenM * (r * params.overallVectorPF + x * sinPhi)) /
      1000;
    const pct = (dv / supplyV) * 100;
    return { dv: round2(dv), pct: round2(pct) };
  };

  if (inp && inp.lengthMeters !== null && inp.lengthMeters > 0) {
    let drop = calcDrop(chosenSpec, parallelRuns, inp.lengthMeters);
    // Upsize for voltage drop if > 5% (single run)
    if (drop.pct > 5.0 && parallelRuns === 1) {
      const startIdx = BNBC_CABLE_TABLE.findIndex((c) => c.sizeMm2 === chosenSpec.sizeMm2);
      for (let i = startIdx + 1; i < BNBC_CABLE_TABLE.length; i++) {
        const cand = BNBC_CABLE_TABLE[i];
        const candDrop = calcDrop(cand, 1, inp.lengthMeters);
        chosenSpec = cand;
        drop = candDrop;
        if (candDrop.pct <= 5.0) break;
      }
    }
    voltageDropV = drop.dv;
    voltageDropPercent = drop.pct;
    voltageDropPass = drop.pct <= 5.0;
    if (!voltageDropPass) {
      warnings.push(
        `FAIL: Main feeder voltage drop is ${drop.pct}% (> 5.0% limit) over ${inp.lengthMeters} m. Use parallel runs or reduce feeder length.`
      );
    } else if (drop.pct > 3.0) {
      warnings.push(
        `Main feeder voltage drop is ${drop.pct}% (within 5% total limit, but leaves < ${(5 - drop.pct).toFixed(2)}% budget for sub-main + final circuits).`
      );
    }
  }

  const cableBaseAmpacityA = round2(
    (conductor === 'Cu' ? chosenSpec.cuAmpacity : chosenSpec.alAmpacity) * insMult
  );
  const cableDeratedIzA = round2(cableBaseAmpacityA * parallelRuns * totalDeratingFactor);

  // IEC 60364-4-43 Coordination Check: IB <= In <= Iz
  const coordinationPass =
    finalDesignCurrentA <= breakerRatingInA && breakerRatingInA <= cableDeratedIzA;
  const coordinationSummary = `IB (${finalDesignCurrentA}A) ≤ In (${breakerRatingInA}A) ≤ Iz (${cableDeratedIzA}A) → ${
    coordinationPass ? 'PASS' : 'FAIL'
  }`;
  if (!coordinationPass) {
    warnings.push(`CRITICAL: Cable-Breaker coordination failed: ${coordinationSummary}`);
  }

  // ECC / PE Audit per IEC 60364-5-54
  const eccAudit = computeIec60364Ecc({
    phaseSizeMm2: chosenSpec.sizeMm2,
    phaseMaterial: conductor,
    eccMaterial,
    insulation,
    faultCurrentKA: inp?.faultCurrentKA ?? null,
    disconnectionTimeSec: inp?.disconnectionTimeSec ?? null,
    methodPreference: inp?.eccMethodPreference ?? 'governing',
  });
  warnings.push(...eccAudit.warnings);

  const corePrefix = recommendedPhase === '3-phase' ? '4×' : '2×';
  const cableSpecBase =
    parallelRuns > 1
      ? `${parallelRuns} × (${corePrefix}${formatBdCableCode(chosenSpec.sizeMm2)}) ${conductor} ${insulation} (${chosenSpec.sizeMm2} sq.mm)`
      : `${corePrefix}${formatBdCableCode(chosenSpec.sizeMm2)} ${conductor} ${insulation} (${chosenSpec.sizeMm2} sq.mm)`;

  const cableSpec =
    missingParameters.length > 0
      ? `DATA REQUIRED (Prelim Ref: ${cableSpecBase})`
      : cableSpecBase;

  let status: BreakerCableAuditResult['status'] = 'PASS';
  if (missingParameters.length > 0) {
    status = 'DATA REQUIRED';
    warnings.unshift(
      `DATA REQUIRED: Cannot finalize cable/breaker/ECC engineering selection without: ${missingParameters.join(', ')}.`
    );
  } else if (!coordinationPass || voltageDropPass === false || eccAudit.status === 'FAIL') {
    status = 'FAIL';
  } else if (breaker63AWarning) {
    status = 'ENGINEERING REVIEW REQUIRED';
  }

  return {
    status,
    missingParameters,
    recommendedPhase,
    maxDemandCurrentA,
    finalDesignCurrentA,
    breakerType,
    breakerRatingInA,
    breakerFrameA,
    breakerTripSettingIrA,
    breakerPoles: poleLabel,
    breakerIcuKA: breakingCap?.icuKA ?? null,
    breakerIcsKA: breakingCap?.icsKA ?? null,
    breakerSpec:
      missingParameters.length > 0
        ? `${breakerSpec} [Prelim — Verify Ik]`
        : breakerSpec,
    thermalMarginPercent,
    breaker63AWarning,
    conductorMaterial: conductor,
    insulationType: insulation,
    lengthMeters: inp?.lengthMeters ?? null,
    installationMethodLabel: inp?.installationMethod ? installInfo.label : 'DATA REQUIRED',
    ambientTempC: inp?.ambientTempC ?? null,
    groupingCircuits: inp?.groupingCircuits ?? null,
    ktFactor,
    kgFactor,
    kiFactor,
    totalDeratingFactor,
    cableSizeMm2: chosenSpec.sizeMm2,
    parallelRuns,
    cableBaseAmpacityA,
    cableDeratedIzA,
    coordinationPass,
    coordinationSummary,
    voltageDropV,
    voltageDropPercent,
    voltageDropPass,
    cableSpec,
    eccAudit,
    warnings,
  };
}

// ============================================================
// NON-DESTRUCTIVE PHASE REDISTRIBUTION PLANNER (Section 5)
// ============================================================

function computeRedistributionSuggestion(params: {
  buckets: {
    roomId: string;
    roomName: string;
    floor: string;
    assignedPhase: 'R' | 'Y' | 'B';
    demandKW: number;
    demandKVAR: number;
    canMoveWholeRoom: boolean;
  }[];
  threePhaseSharedKW: number;
  threePhaseSharedKVAR: number;
  vPhaseLN: number;
  currentImbalancePercent: number;
}): PhaseBalanceAudit['redistributionPlan'] {
  const { buckets, threePhaseSharedKW, threePhaseSharedKVAR, vPhaseLN, currentImbalancePercent } =
    params;

  if (buckets.length <= 1 || currentImbalancePercent <= 8) {
    const baseP = threePhaseSharedKW / 3;
    const baseQ = threePhaseSharedKVAR / 3;
    const totals: Record<'R' | 'Y' | 'B', { p: number; q: number }> = {
      R: { p: baseP, q: baseQ },
      Y: { p: baseP, q: baseQ },
      B: { p: baseP, q: baseQ },
    };
    for (const b of buckets) {
      totals[b.assignedPhase].p += b.demandKW;
      totals[b.assignedPhase].q += b.demandKVAR;
    }
    const cur = (ph: 'R' | 'Y' | 'B') =>
      round2((Math.sqrt(totals[ph].p ** 2 + totals[ph].q ** 2) * 1000) / vPhaseLN);
    return {
      moves: [],
      projectedCurrentsA: { R: cur('R'), Y: cur('Y'), B: cur('B') },
      projectedImbalancePercent: currentImbalancePercent,
      note:
        currentImbalancePercent <= 8
          ? 'Phase loading is already well balanced (≤ 8% deviation). No redistribution needed.'
          : 'Add or split single-phase rooms/circuits to allow R-Y-B load balancing.',
    };
  }

  // Greedy LPT simulation to find an improved assignment without modifying user data
  const sorted = [...buckets].sort((a, b) => b.demandKW - a.demandKW);
  const sim: { key: 'R' | 'Y' | 'B'; p: number; q: number }[] = [
    { key: 'R', p: threePhaseSharedKW / 3, q: threePhaseSharedKVAR / 3 },
    { key: 'Y', p: threePhaseSharedKW / 3, q: threePhaseSharedKVAR / 3 },
    { key: 'B', p: threePhaseSharedKW / 3, q: threePhaseSharedKVAR / 3 },
  ];

  const moves: RedistributionMove[] = [];
  for (const room of sorted) {
    sim.sort((a, b) => Math.hypot(a.p, a.q) - Math.hypot(b.p, b.q));
    const target = sim[0];
    target.p += room.demandKW;
    target.q += room.demandKVAR;
    if (target.key !== room.assignedPhase) {
      moves.push({
        roomId: room.roomId,
        roomName: room.roomName,
        floor: room.floor,
        fromPhase: room.assignedPhase,
        toPhase: target.key,
        demandKW: round3(room.demandKW),
        reason: `Shift ${round2(room.demandKW)} kW from Phase ${room.assignedPhase} to lighter Phase ${target.key}`,
      });
    }
  }

  const getSimI = (k: 'R' | 'Y' | 'B') => {
    const entry = sim.find((s) => s.key === k)!;
    return round2((Math.hypot(entry.p, entry.q) * 1000) / vPhaseLN);
  };
  const projR = getSimI('R');
  const projY = getSimI('Y');
  const projB = getSimI('B');
  const avg = (projR + projY + projB) / 3;
  const maxD = avg > 0 ? Math.max(Math.abs(projR - avg), Math.abs(projY - avg), Math.abs(projB - avg)) : 0;
  const projectedImbalancePercent = avg > 0 ? round2((maxD / avg) * 100) : 0;

  if (projectedImbalancePercent >= currentImbalancePercent) {
    return {
      moves: [],
      projectedCurrentsA: { R: projR, Y: projY, B: projB },
      projectedImbalancePercent: currentImbalancePercent,
      note: 'Current phase assignment is near-optimal for these room block sizes. To balance further, split heavy ACs/geysers across individual R/Y/B circuits.',
    };
  }

  return {
    moves,
    projectedCurrentsA: { R: projR, Y: projY, B: projB },
    projectedImbalancePercent,
    note: `Applying ${moves.length} suggested room phase reassignment(s) reduces phase current imbalance from ${currentImbalancePercent}% down to ${projectedImbalancePercent}%. Click "Apply Recommended Balance" to accept.`,
  };
}

// ============================================================
// PRELIMINARY GENERATOR REQUIREMENT PREVIEW
// ============================================================

function buildGeneratorPreview(
  rooms: RoomEntry[],
  categoryBreakdown: CategoryBreakdownRow[]
): GeneratorPreviewSummary {
  // Essential categories typically on standby DG in Bangladesh buildings:
  // Emergency/Fire (100%), Lift (100% of 1 lift / demand), Motor/Pump, plus 50% of Lighting & Fans
  let essentialKW = 0;
  let essentialKVAR = 0;
  let largestMotorKW = 0;

  for (const row of categoryBreakdown) {
    let weight = 0;
    if (row.category === 'Emergency / Fire' || row.category === 'Lift' || row.category === 'Motor / Pump') {
      weight = 1.0;
    } else if (row.category === 'Lighting' || row.category === 'Fans') {
      weight = 0.5;
    } else if (row.category === 'Sockets' || row.category === 'Appliances') {
      weight = 0.25;
    }
    essentialKW += row.demandKW * weight;
    essentialKVAR += row.demandKVAR * weight;
  }

  for (const r of rooms) {
    for (const item of r.items) {
      if (item.category === 'Lift' || item.category === 'Motor / Pump' || item.category === 'Emergency / Fire') {
        const kw = getEffectiveConnectedWatts(item) / 1000 / Math.max(1, item.qty);
        if (kw > largestMotorKW) largestMotorKW = kw;
      }
    }
  }

  const essentialRunningKW = round3(essentialKW);
  const essentialRunningKVA = round3(Math.hypot(essentialKW, essentialKVAR));
  // Preliminary standby DG check (continuous <= 80% @ 0.8 PF + starting step margin)
  // Scale dynamically to actual essential load (no fixed 15 kVA floor for small buildings)
  const reqByRunning = essentialRunningKW > 0 ? essentialRunningKW / (0.8 * 0.8) : 0;
  const reqByStarting =
    essentialRunningKW > 0 || largestMotorKW > 0
      ? (essentialRunningKW + largestMotorKW * 1.5) / 0.8
      : 0;
  const requiredKva = round2(Math.max(reqByRunning, reqByStarting));
  const previewSizes = [5, 7.5, ...STANDARD_GENERATOR_KVA];
  const preliminaryGensetKVA =
    requiredKva > 0 ? nextStandardRating(requiredKva, previewSizes) : 0;

  const formula =
    requiredKva > 0
      ? `Req kVA = max(P_ess / (0.8 × 0.8), (P_ess + 1.5 × P_motor) / 0.8) = max(${essentialRunningKW} / 0.64, (${essentialRunningKW} + 1.5 × ${round3(largestMotorKW)}) / 0.8) = ${requiredKva} kVA → Standard ${preliminaryGensetKVA} kVA`
      : 'No essential load detected — add lighting, pump, or lift loads to estimate standby generator.';

  return {
    essentialRunningKW,
    essentialRunningKVA,
    largestMotorOrLiftKW: round3(largestMotorKW),
    preliminaryGensetKVA,
    formula,
    note: 'Typical practice — verify from BNBC 2020 / official source: Essential-load estimate uses 100% Fire/Lift/Pump + 50% Lighting/Fans + 25% Sockets/Appliances, scaled dynamically to your essential load. Open the Generator Sizing Calculator for motor-starting dip analysis.',
  };
}

// ============================================================
// BUILDING DB / CB SCHEDULE GENERATOR (Per-Flat, Floor & Main DB)
// ============================================================

function selectBranchCableMm2(mcbA: number, circuitType: DbBranchCircuitRow['circuitType']): number {
  if (circuitType === 'Light / Fan' && mcbA <= 10) return 1.5;
  if (mcbA <= 20) return 2.5;
  if (mcbA <= 32) return 4.0;
  if (mcbA <= 40) return 6.0;
  if (mcbA <= 63) return 10.0;
  return 16.0;
}

function selectFeederCableAndVd(params: {
  designCurrentA: number;
  breakerRatingA: number;
  phase: PhaseType;
  voltageV: number;
  pf: number;
  lengthM: number;
  vdLimitPct: number;
}): {
  cableMm2: number;
  cableSpec: string;
  vdV: number;
  vdPct: number;
  vdPass: boolean;
  vdFormula: string;
} {
  const { designCurrentA, breakerRatingA, phase, voltageV, pf, lengthM, vdLimitPct } = params;
  const sinPhi = Math.sqrt(Math.max(0, 1 - pf * pf));
  const factor = phase === '3-phase' ? SQRT3 : 2;
  // Conservative 0.85 derating factor (typical 35°C ambient + conduit in Bangladesh)
  const derating = 0.85;
  let chosen = BNBC_CABLE_TABLE[BNBC_CABLE_TABLE.length - 1];
  for (const row of BNBC_CABLE_TABLE) {
    if (row.sizeMm2 < 2.5) continue;
    const iz = row.cuAmpacity * derating;
    const dv = (factor * designCurrentA * lengthM * (row.cuResistanceOhmPerKm * pf + row.reactanceOhmPerKm * sinPhi)) / 1000;
    const pct = (dv / voltageV) * 100;
    if (iz >= breakerRatingA && pct <= vdLimitPct) {
      chosen = row;
      break;
    }
    if (iz >= breakerRatingA) {
      chosen = row;
    }
  }
  const vdV = round2(
    (factor * designCurrentA * lengthM * (chosen.cuResistanceOhmPerKm * pf + chosen.reactanceOhmPerKm * sinPhi)) /
      1000
  );
  const vdPct = round2((vdV / voltageV) * 100);
  const cores = phase === '3-phase' ? '4C' : '2C';
  const cableSpec = `${cores} × ${chosen.sizeMm2} mm² Cu PVC/XLPE`;
  const vdFormula = `ΔV = (${phase === '3-phase' ? '√3' : '2'} × ${designCurrentA} A × ${lengthM} m × (${chosen.cuResistanceOhmPerKm} × ${pf} + ${chosen.reactanceOhmPerKm} × ${round3(sinPhi)})) / 1000 = ${vdV} V (${vdPct}% ≤ ${vdLimitPct}% → ${vdPct <= vdLimitPct ? 'PASS' : 'FAIL'})`;
  return {
    cableMm2: chosen.sizeMm2,
    cableSpec,
    vdV,
    vdPct,
    vdPass: vdPct <= vdLimitPct,
    vdFormula,
  };
}

function buildBuildingDbSchedule(params: {
  rooms: RoomEntry[];
  roomBreakdown: RoomDetailSummaryRow[];
  floorBreakdown: FloorSummaryRow[];
  breakerCableAudit: BreakerCableAuditResult;
  safetyFactor: number;
  singlePhaseV: number;
  threePhaseV: number;
  overallVectorPF: number;
}): BuildingDbSchedule {
  const {
    rooms,
    roomBreakdown,
    floorBreakdown,
    breakerCableAudit,
    safetyFactor,
    singlePhaseV,
    threePhaseV,
    overallVectorPF,
  } = params;

  const branchMcbSteps = [6, 10, 16, 20, 25, 32, 40, 50, 63];
  const incomerSteps = [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 400, 630];
  const rccbSteps = [25, 40, 63, 80, 100];
  const phaseCycle: ('R' | 'Y' | 'B')[] = ['R', 'Y', 'B'];

  const flatDbs: FlatDbSchedule[] = rooms.map((room, rIdx) => {
    const rb = roomBreakdown.find((r) => r.id === room.id);
    const assignedPhase: 'R' | 'Y' | 'B' = room.defaultPhase ?? phaseCycle[rIdx % 3];

    // Group items into standard residential/commercial DB branch circuits
    const lightFanItems: RoomLoadItem[] = [];
    const socketItems: RoomLoadItem[] = [];
    const acItems: RoomLoadItem[] = [];
    const fridgeKitchenItems: RoomLoadItem[] = [];
    const dedicatedItems: RoomLoadItem[] = [];

    for (const it of room.items) {
      if (it.qty <= 0 || it.watts <= 0) continue;
      const nm = it.name.toLowerCase();
      if (it.category === 'Lighting' || it.category === 'Fans') {
        lightFanItems.push(it);
      } else if (it.category === 'HVAC' || nm.includes('ac') || nm.includes('air cond')) {
        acItems.push(it);
      } else if (it.category === 'Sockets') {
        socketItems.push(it);
      } else if (
        it.category === 'Kitchen / Heating' ||
        nm.includes('fridge') ||
        nm.includes('refrigerator') ||
        it.category === 'Appliances'
      ) {
        fridgeKitchenItems.push(it);
      } else {
        dedicatedItems.push(it);
      }
    }

    const branchCircuits: DbBranchCircuitRow[] = [];
    let cktIdx = 1;

    const pushGroupedBranch = (
      circuitType: DbBranchCircuitRow['circuitType'],
      items: RoomLoadItem[],
      defaultDesc: string
    ) => {
      if (items.length === 0) return;
      let totalW = 0;
      let totalQ = 0;
      for (const it of items) {
        const w = getEffectiveConnectedWatts(it);
        const pf = Math.min(1, Math.max(0.1, it.pf || 0.85));
        totalW += w;
        totalQ += w * Math.tan(Math.acos(pf));
      }
      const totalVA = Math.hypot(totalW, totalQ);
      const effPf = totalVA > 0 ? round3(totalW / totalVA) : 0.85;
      const ibA = round2(totalVA / singlePhaseV);
      // Branch MCB >= Ib (for AC / continuous loads >= 1.25*Ib check if needed; 7.67A * 1.25 = 9.59A -> 10A)
      const minIn = circuitType === 'AC / HVAC' ? ibA * 1.15 : ibA;
      const mcbA = nextStandardRating(Math.max(6, minIn), branchMcbSteps);
      const cableMm2 = selectBranchCableMm2(mcbA, circuitType);
      const names = items.map((i) => `${i.qty}× ${i.name}`).join(', ');
      branchCircuits.push({
        circuitCode: `C${cktIdx++}`,
        circuitType,
        description: names || defaultDesc,
        connectedW: round2(totalW),
        pf: effPf,
        voltageV: singlePhaseV,
        loadCurrentIbA: ibA,
        mcbRatingA: mcbA,
        mcbSpec: `${mcbA}A 1P Type ${circuitType === 'Light / Fan' ? 'B/C' : 'C'} MCB`,
        cableSizeMm2: cableMm2,
        cableSpec: `2×${cableMm2} mm² Cu + ${cableMm2} mm² ECC`,
        rccbLabel: '30mA Type A RCCB',
        formula: `Ib = ${round2(totalW)} W / (${singlePhaseV} V × ${effPf}) = ${ibA} A → ${mcbA}A MCB, ${cableMm2} mm² Cu`,
      });
    };

    pushGroupedBranch('Light / Fan', lightFanItems, 'Lighting & Ceiling Fans');
    pushGroupedBranch('Socket', socketItems, 'General Power Sockets');

    // Dedicated radial branch per AC unit (or grouped by AC item)
    for (const ac of acItems) {
      const unitW = getEffectiveConnectedWatts({ ...ac, qty: 1 });
      const pf = Math.min(1, Math.max(0.1, ac.pf || 0.85));
      const ibA = round2(unitW / (singlePhaseV * pf));
      const mcbA = nextStandardRating(Math.max(6, ibA), branchMcbSteps);
      const cableMm2 = selectBranchCableMm2(mcbA, 'AC / HVAC');
      for (let u = 0; u < ac.qty; u++) {
        branchCircuits.push({
          circuitCode: `C${cktIdx++}`,
          circuitType: 'AC / HVAC',
          description: ac.qty > 1 ? `${ac.name} (#${u + 1})` : ac.name,
          connectedW: round2(unitW),
          pf,
          voltageV: singlePhaseV,
          loadCurrentIbA: ibA,
          mcbRatingA: mcbA,
          mcbSpec: `${mcbA}A 1P/2P Type C MCB`,
          cableSizeMm2: cableMm2,
          cableSpec: `2×${cableMm2} mm² Cu + ${cableMm2} mm² ECC`,
          rccbLabel: '30mA Type A/F RCCB',
          formula: `Ib = ${round2(unitW)} W / (${singlePhaseV} V × ${pf}) = ${ibA} A → ${mcbA}A MCB, ${cableMm2} mm² Cu`,
        });
      }
    }

    pushGroupedBranch('Fridge / Kitchen', fridgeKitchenItems, 'Fridge & Kitchen Appliances');
    pushGroupedBranch('Dedicated / Motor', dedicatedItems, 'Motor / Pump / Dedicated');

    const spareWays = Math.max(1, Math.ceil(branchCircuits.length / 5));
    const totalWays = branchCircuits.length + spareWays;

    const demandKVA = rb?.demandKVA ?? 0;
    const demandKW = rb?.demandKW ?? 0;
    const connectedKW = rb?.connectedKW ?? 0;
    const flatDesignCurrentA = round2((demandKVA * safetyFactor * 1000) / singlePhaseV);
    const incomerMcbA = nextStandardRating(Math.max(16, flatDesignCurrentA), incomerSteps);
    const rccbRatingA = nextStandardRating(Math.max(25, incomerMcbA), rccbSteps);

    // Typical flat sub-main run length = 15 m (labeled Typical practice)
    const flatFeederLengthM = 15;
    const flatFeeder = selectFeederCableAndVd({
      designCurrentA: flatDesignCurrentA,
      breakerRatingA: incomerMcbA,
      phase: '1-phase',
      voltageV: singlePhaseV,
      pf: rb?.vectorPF ?? overallVectorPF,
      lengthM: flatFeederLengthM,
      vdLimitPct: 2.5,
    });

    return {
      roomId: room.id,
      flatName: room.name,
      floorName: room.floor || 'Unassigned Floor',
      assignedPhase,
      connectedKW,
      demandKW,
      demandKVA,
      designCurrentA: flatDesignCurrentA,
      incomerMcbA,
      incomerSpec: `${incomerMcbA}A 2P (DP) ${incomerMcbA <= 63 ? 'MCB' : 'MCCB'}`,
      rccbSpec: `${rccbRatingA}A 2P 30mA Type A RCCB`,
      branchCircuits,
      spareWays,
      totalWays,
      feederCableMm2: flatFeeder.cableMm2,
      feederCableSpec: flatFeeder.cableSpec,
      feederLengthM: flatFeederLengthM,
      feederVdV: flatFeeder.vdV,
      feederVdPercent: flatFeeder.vdPct,
      feederVdPass: flatFeeder.vdPass,
      incomerFormula: `I_flat = (${demandKVA} kVA × ${safetyFactor} × 1000) / ${singlePhaseV} V = ${flatDesignCurrentA} A → ${incomerMcbA}A 2P Incomer`,
      feederVdFormula: flatFeeder.vdFormula,
    };
  });

  // Floor DB Schedules
  const floorDbs: FloorDbSchedule[] = floorBreakdown.map((fl) => {
    const flPhase: PhaseType = fl.demandKW > 7.5 || fl.roomCount > 1 ? '3-phase' : '1-phase';
    const flV = flPhase === '3-phase' ? threePhaseV : singlePhaseV;
    const flDesignI =
      flPhase === '3-phase'
        ? round2((fl.demandKVA * safetyFactor * 1000) / (SQRT3 * flV))
        : round2((fl.demandKVA * safetyFactor * 1000) / flV);
    const flIncomerA = nextStandardRating(Math.max(16, flDesignI), incomerSteps);
    const flDevice = flIncomerA <= 63 ? 'MCB' : 'MCCB';
    const flPoles = flPhase === '3-phase' ? '4P/TPN' : '2P';
    const floorFeederLengthM = 15;
    const flFeeder = selectFeederCableAndVd({
      designCurrentA: flDesignI,
      breakerRatingA: flIncomerA,
      phase: flPhase,
      voltageV: flV,
      pf: fl.demandKVA > 0 ? round3(fl.demandKW / fl.demandKVA) : overallVectorPF,
      lengthM: floorFeederLengthM,
      vdLimitPct: 2.5,
    });
    return {
      floorName: fl.floorName,
      flatCount: fl.roomCount,
      connectedKW: fl.connectedKW,
      demandKW: fl.demandKW,
      demandKVA: fl.demandKVA,
      phase: flPhase,
      designCurrentA: flDesignI,
      incomerRatingA: flIncomerA,
      incomerSpec: `${flIncomerA}A ${flPoles} ${flDevice}`,
      feederCableMm2: flFeeder.cableMm2,
      feederCableSpec: flFeeder.cableSpec,
      feederLengthM: floorFeederLengthM,
      feederVdV: flFeeder.vdV,
      feederVdPercent: flFeeder.vdPct,
      feederVdPass: flFeeder.vdPass,
      formula:
        flPhase === '3-phase'
          ? `I_floor = (${fl.demandKVA} × ${safetyFactor} × 1000) / (√3 × ${flV}) = ${flDesignI} A → ${flIncomerA}A ${flPoles} ${flDevice}; ${flFeeder.vdFormula}`
          : `I_floor = (${fl.demandKVA} × ${safetyFactor} × 1000) / ${flV} = ${flDesignI} A → ${flIncomerA}A ${flPoles} ${flDevice}; ${flFeeder.vdFormula}`,
    };
  });

  // Main Building DB (uses audited main breaker rating — e.g. 40A for 6-flat golden)
  const mainFeederLengthM = breakerCableAudit.lengthMeters && breakerCableAudit.lengthMeters > 0
    ? breakerCableAudit.lengthMeters
    : 20;
  const mainV = breakerCableAudit.recommendedPhase === '3-phase' ? threePhaseV : singlePhaseV;
  const mainFeeder = selectFeederCableAndVd({
    designCurrentA: breakerCableAudit.finalDesignCurrentA,
    breakerRatingA: breakerCableAudit.breakerRatingInA,
    phase: breakerCableAudit.recommendedPhase,
    voltageV: mainV,
    pf: overallVectorPF,
    lengthM: mainFeederLengthM,
    vdLimitPct: 2.5,
  });

  return {
    flatDbs,
    floorDbs,
    mainBoard: {
      phase: breakerCableAudit.recommendedPhase,
      designCurrentA: breakerCableAudit.finalDesignCurrentA,
      mainBreakerA: breakerCableAudit.breakerRatingInA,
      mainBreakerSpec: breakerCableAudit.breakerSpec,
      mainFeederCableMm2: mainFeeder.cableMm2,
      mainFeederCableSpec: mainFeeder.cableSpec,
      feederLengthM: mainFeederLengthM,
      feederVdV: mainFeeder.vdV,
      feederVdPercent: mainFeeder.vdPct,
      feederVdPass: mainFeeder.vdPass,
      formula: `I_main = ${breakerCableAudit.finalDesignCurrentA} A → ${breakerCableAudit.breakerRatingInA}A Main ${breakerCableAudit.breakerType}; ${mainFeeder.vdFormula}`,
    },
    practiceNote:
      'Typical practice — verify from BNBC 2020 Part 8 Ch. 1 / official source: Branch circuits use 1.5 mm² Cu (Light/Fan ≤ 10A) and 2.5 mm² Cu (Socket/AC/Fridge ≤ 20A) with 30mA Type A RCCB, 1 spare way per 5 circuits, and assumed 15 m flat/floor riser runs (20 m main feeder if length not entered).',
  };
}

// ============================================================
// AREA × LOAD DENSITY MODE AUDIT WRAPPER
// ============================================================

function buildAreaDensityAudit(
  params: AuditedLoadParams,
  v1: number,
  v3: number,
  sf: number
): LoadAuditResult {
  const est = params.areaEstimate!;
  const totalConnectedWExact = est.areaSqM * est.loadDensityWPerSqM;
  const totalConnectedW = round2(totalConnectedWExact);
  const totalConnectedKW = round3(totalConnectedWExact / 1000);
  const maxDemandKWExact = (totalConnectedWExact / 1000) * est.demandFactor;
  const maxDemandKW = round3(maxDemandKWExact);
  const pf = Math.min(1, Math.max(0.1, est.powerFactor));
  const maxDemandKVARExact = maxDemandKWExact * Math.tan(Math.acos(pf));
  const maxDemandKVAR = round3(maxDemandKVARExact);
  const maxDemandKVAExact = Math.hypot(maxDemandKWExact, maxDemandKVARExact);
  const maxDemandKVA = round3(maxDemandKVAExact);

  const finalDesignKW = round3(maxDemandKWExact * sf);
  const finalDesignKVAR = round3(maxDemandKVARExact * sf);
  const finalDesignKVA = round3(maxDemandKVAExact * sf);

  const mdCurrent1PhaseA = round2((maxDemandKVAExact * 1000) / v1);
  const mdCurrent3PhaseA = round2((maxDemandKVAExact * 1000) / (SQRT3 * v3));
  const designCurrent1PhaseA = round2((finalDesignKVA * 1000) / v1);
  const designCurrent3PhaseA = round2((finalDesignKVA * 1000) / (SQRT3 * v3));

  const vPhaseLN = round2(v3 / SQRT3);
  const thirdKW = round3(maxDemandKW / 3);
  const thirdKVAR = round3(maxDemandKVAR / 3);
  const thirdKVA = round3(maxDemandKVA / 3);
  const thirdI = round2((thirdKVA * 1000) / vPhaseLN);
  const thirdDesignI = round2((thirdKVA * sf * 1000) / vPhaseLN);

  const mkPhase = (ph: 'R' | 'Y' | 'B'): PhaseLoadMetrics => ({
    phase: ph,
    voltageV: vPhaseLN,
    connectedKW: round3(totalConnectedKW / 3),
    demandKW: thirdKW,
    demandKVAR: thirdKVAR,
    demandKVA: thirdKVA,
    vectorPF: pf,
    demandCurrentA: thirdI,
    designCurrentA: thirdDesignI,
    assignedItemsCount: 1,
    assignedLabels: ['1/3 Preliminary Balanced Area Zone'],
  });

  const breakerCableAudit = runBreakerCableEccAudit({
    maxDemandKW,
    maxDemandCurrent1PhaseA: mdCurrent1PhaseA,
    maxDemandCurrent3PhaseA: mdCurrent3PhaseA,
    designCurrent1PhaseA,
    designCurrent3PhaseA,
    overallVectorPF: pf,
    singlePhaseV: v1,
    threePhaseV: v3,
    cableAuditInputs: params.cableAuditInputs,
  });

  const formulaLines = [
    'CL = Floor Area (m²) × Load Density (W/m²)',
    'MD_kW = CL × DF   |   MD_kVA = MD_kW / PF',
    'Final Design Load = MD × Safety Factor (SF)',
  ];
  const auditSteps = [
    `1. Preliminary Area Load (${est.areaSqM} m² × ${est.loadDensityWPerSqM} W/m²) = ${totalConnectedKW} kW (Verify occupancy density from original BNBC 2020 Table 8.1.17).`,
    `2. Demand Factor (${est.demandFactor}) → Maximum Demand = ${maxDemandKW} kW (${maxDemandKVA} kVA @ PF ${pf}).`,
    `3. Safety Factor (×${sf}) → Final Design Load = ${finalDesignKW} kW (${finalDesignKVA} kVA, 3Φ = ${designCurrent3PhaseA} A).`,
  ];

  const baseResult: LoadCalculationResult = {
    projectName: params.projectName,
    buildingType: params.buildingType,
    mode: 'area_density',
    dfMode: 'manual',
    roomTotals: [
      {
        id: 'area_total',
        floor: 'All Floors',
        name: `${params.buildingType} Area Estimate (${est.areaSqM} m² @ ${est.loadDensityWPerSqM} W/m²)`,
        watts: totalConnectedW,
        kw: totalConnectedKW,
        itemCount: 1,
      },
    ],
    categoryBreakdown: [],
    totalConnectedW,
    totalConnectedKW,
    overallDemandFactor: est.demandFactor,
    overallPowerFactor: pf,
    totalDemandKVAR: maxDemandKVAR,
    maxDemandKW,
    maxDemandKVA,
    safetyFactor: sf,
    designLoadKW: finalDesignKW,
    designLoadKVA: finalDesignKVA,
    current1Phase: designCurrent1PhaseA,
    current3Phase: designCurrent3PhaseA,
    maxDemandCurrent1Phase: mdCurrent1PhaseA,
    maxDemandCurrent3Phase: mdCurrent3PhaseA,
    phaseBalance: {
      R: { rooms: ['1/3 Area Zone'], watts: round2(totalConnectedW / 3), amps: thirdI },
      Y: { rooms: ['1/3 Area Zone'], watts: round2(totalConnectedW / 3), amps: thirdI },
      B: { rooms: ['1/3 Area Zone'], watts: round2(totalConnectedW / 3), amps: thirdI },
      imbalancePercent: 0,
    },
    recommendedPhase: breakerCableAudit.recommendedPhase,
    mainCableSizeMm2: breakerCableAudit.cableSizeMm2,
    mainCableSpec: breakerCableAudit.cableSpec,
    eccSizeMm2: breakerCableAudit.eccAudit.selectedEccSizeMm2,
    mainMccbAmps: breakerCableAudit.breakerRatingInA,
    mainMccbSpec: breakerCableAudit.breakerSpec,
    formulaUsed: formulaLines.join('\n'),
    steps: auditSteps,
    recommendationEn: `Preliminary area-based estimate gives ${maxDemandKW} kW MD and ${finalDesignKW} kW (${finalDesignKVA} kVA) Final Design Load. Verify exact occupancy load density from original BNBC 2020 Table 8.1.17 and replace with a detailed room-wise schedule for final design.`,
    recommendationBn: `এরিয়া × লোড ডেনসিটি অনুযায়ী প্রাথমিক ম্যাক্সিমাম ডিমান্ড ${maxDemandKW} kW এবং ফাইনাল ডিজাইন লোড ${finalDesignKW} kW (${finalDesignKVA} kVA)। মূল BNBC ২০২০ টেবিল ৮.১.১৭ থেকে লোড ডেনসিটি যাচাই করুন।`,
  };

  return {
    baseResult,
    verificationStatus:
      breakerCableAudit.status === 'DATA REQUIRED' ? 'DATA REQUIRED' : 'PRELIMINARY DESIGN',
    totalConnectedW,
    totalConnectedKW,
    maxDemandKW,
    maxDemandKVAR,
    maxDemandKVA,
    effectiveDF: est.demandFactor,
    overallVectorPF: pf,
    arithmeticAvgPF: pf,
    safetyFactor: sf,
    finalDesignKW,
    finalDesignKVAR,
    finalDesignKVA,
    singlePhaseV: v1,
    threePhaseV: v3,
    mdCurrent1PhaseA,
    mdCurrent3PhaseA,
    designCurrent1PhaseA,
    designCurrent3PhaseA,
    floorBreakdown: [
      {
        floorName: 'All Floors (Area Estimate)',
        roomCount: 1,
        itemCount: 1,
        connectedW: totalConnectedW,
        connectedKW: totalConnectedKW,
        demandKW: maxDemandKW,
        demandKVAR: maxDemandKVAR,
        demandKVA: maxDemandKVA,
      },
    ],
    roomBreakdown: [
      {
        id: 'area_total',
        floor: 'All Floors',
        name: `${params.buildingType} (${est.areaSqM} m² @ ${est.loadDensityWPerSqM} W/m²)`,
        itemCount: 1,
        connectedW: totalConnectedW,
        connectedKW: totalConnectedKW,
        demandKW: maxDemandKW,
        demandKVAR: maxDemandKVAR,
        demandKVA: maxDemandKVA,
        vectorPF: pf,
      },
    ],
    categoryBreakdown: [],
    phaseBalanceAudit: {
      R: mkPhase('R'),
      Y: mkPhase('Y'),
      B: mkPhase('B'),
      averageDemandCurrentA: thirdI,
      averageDesignCurrentA: thirdDesignI,
      maxDeviationPercent: 0,
      status: 'BALANCED',
      hasThreePhaseSharedLoads: false,
      threePhaseSharedKW: 0,
      redistributionPlan: {
        moves: [],
        projectedCurrentsA: { R: thirdI, Y: thirdI, B: thirdI },
        projectedImbalancePercent: 0,
        note: 'Area estimate assumes balanced 3-phase distribution. Switch to Detailed Room-Wise Schedule for R-Y-B circuit balancing.',
      },
    },
    breakerCableAudit,
    generatorPreview: (() => {
      const essKw = round3(maxDemandKW * 0.5);
      const reqKva = essKw > 0 ? round2(essKw / 0.64) : 0;
      const stdKva = reqKva > 0 ? nextStandardRating(reqKva, [5, 7.5, ...STANDARD_GENERATOR_KVA]) : 0;
      return {
        essentialRunningKW: essKw,
        essentialRunningKVA: round3(maxDemandKVA * 0.5),
        largestMotorOrLiftKW: 0,
        preliminaryGensetKVA: stdKva,
        formula: `Req kVA = ${essKw} kW / (0.8 × 0.8) = ${reqKva} kVA → Standard ${stdKva} kVA`,
        note: 'Typical practice — verify from BNBC 2020 / official source: Assumes ~50% essential load for preliminary area estimate, scaled dynamically. Use Detailed Mode or Generator Sizing page for motor starting analysis.',
      };
    })(),
    warnings: [
      {
        severity: 'info',
        code: 'AREA_PRELIMINARY',
        title: 'Preliminary Area Estimate Only',
        message: 'Area × Load Density is an early feasibility estimate. Always verify occupancy density from original BNBC 2020 Table 8.1.17.',
      },
      ...breakerCableAudit.warnings.map((w) => ({
        severity: 'warning' as const,
        code: 'CABLE_AUDIT',
        title: 'Cable / Breaker Audit',
        message: w,
      })),
    ],
    formulaLines,
    auditSteps,
  };
}
