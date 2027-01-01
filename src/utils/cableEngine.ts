import { ConductorType, PhaseType } from '../types/electrical';
import { CableCircuitPurpose, SQRT3, nextStandardRating, round2, round3 } from './calculations';

export type CableInsulationType = 'XLPE' | 'PVC';
export type CableTypeMode = 'single_core' | 'multi_core';
export type CableConstructionCode = 'auto' | 're' | 'rm';
export type CableInstallMethodCode =
  | 'tray_perforated'
  | 'clipped_direct'
  | 'conduit_wall'
  | 'buried_ground';
export type CableDutyType = 'non_continuous' | 'continuous' | 'motor';
export type CableVerificationStatus = 'PASS' | 'PRELIMINARY' | 'DATA REQUIRED' | 'FAIL';

export interface CableTableEntry {
  sizeMm2: number;
  // Base ampacity at Reference Temp (30°C air, Method E/F perforated tray, 3 loaded conductors)
  // Verify exact values from BRB / BBS / Paradise datasheets & IEC 60364-5-52
  cuPvcA: number;
  cuXlpeA: number;
  alPvcA: number;
  alXlpeA: number;
  // IEC 60228 max DC resistance at 20°C (Ohm/km)
  cuR20OhmPerKm: number;
  alR20OhmPerKm: number;
  // Typical AC reactance at 50Hz (Ohm/km)
  reactanceOhmPerKm: number;
}

// IEC 60228 / IEC 60364-5-52 Reference Cable Table (1.5 mm² to 300 mm²)
export const IEC_CABLE_REFERENCE_TABLE: CableTableEntry[] = [
  { sizeMm2: 1.5, cuPvcA: 18, cuXlpeA: 23, alPvcA: 14, alXlpeA: 18, cuR20OhmPerKm: 12.1, alR20OhmPerKm: 19.5, reactanceOhmPerKm: 0.115 },
  { sizeMm2: 2.5, cuPvcA: 25, cuXlpeA: 31, alPvcA: 19, alXlpeA: 24, cuR20OhmPerKm: 7.41, alR20OhmPerKm: 12.1, reactanceOhmPerKm: 0.105 },
  { sizeMm2: 4, cuPvcA: 34, cuXlpeA: 42, alPvcA: 26, alXlpeA: 33, cuR20OhmPerKm: 4.61, alR20OhmPerKm: 7.41, reactanceOhmPerKm: 0.100 },
  { sizeMm2: 6, cuPvcA: 43, cuXlpeA: 54, alPvcA: 33, alXlpeA: 42, cuR20OhmPerKm: 3.08, alR20OhmPerKm: 4.95, reactanceOhmPerKm: 0.095 },
  { sizeMm2: 10, cuPvcA: 60, cuXlpeA: 75, alPvcA: 46, alXlpeA: 58, cuR20OhmPerKm: 1.83, alR20OhmPerKm: 3.08, reactanceOhmPerKm: 0.090 },
  { sizeMm2: 16, cuPvcA: 80, cuXlpeA: 100, alPvcA: 62, alXlpeA: 77, cuR20OhmPerKm: 1.15, alR20OhmPerKm: 1.91, reactanceOhmPerKm: 0.086 },
  { sizeMm2: 25, cuPvcA: 106, cuXlpeA: 132, alPvcA: 82, alXlpeA: 102, cuR20OhmPerKm: 0.727, alR20OhmPerKm: 1.20, reactanceOhmPerKm: 0.082 },
  { sizeMm2: 35, cuPvcA: 131, cuXlpeA: 163, alPvcA: 101, alXlpeA: 126, cuR20OhmPerKm: 0.524, alR20OhmPerKm: 0.868, reactanceOhmPerKm: 0.080 },
  { sizeMm2: 50, cuPvcA: 159, cuXlpeA: 198, alPvcA: 123, alXlpeA: 153, cuR20OhmPerKm: 0.387, alR20OhmPerKm: 0.641, reactanceOhmPerKm: 0.078 },
  { sizeMm2: 70, cuPvcA: 202, cuXlpeA: 252, alPvcA: 156, alXlpeA: 195, cuR20OhmPerKm: 0.268, alR20OhmPerKm: 0.443, reactanceOhmPerKm: 0.076 },
  { sizeMm2: 95, cuPvcA: 244, cuXlpeA: 305, alPvcA: 189, alXlpeA: 236, cuR20OhmPerKm: 0.193, alR20OhmPerKm: 0.320, reactanceOhmPerKm: 0.075 },
  { sizeMm2: 120, cuPvcA: 282, cuXlpeA: 353, alPvcA: 218, alXlpeA: 274, cuR20OhmPerKm: 0.153, alR20OhmPerKm: 0.253, reactanceOhmPerKm: 0.074 },
  { sizeMm2: 150, cuPvcA: 324, cuXlpeA: 406, alPvcA: 251, alXlpeA: 315, cuR20OhmPerKm: 0.124, alR20OhmPerKm: 0.206, reactanceOhmPerKm: 0.073 },
  { sizeMm2: 185, cuPvcA: 371, cuXlpeA: 465, alPvcA: 287, alXlpeA: 360, cuR20OhmPerKm: 0.0991, alR20OhmPerKm: 0.164, reactanceOhmPerKm: 0.072 },
  { sizeMm2: 240, cuPvcA: 436, cuXlpeA: 547, alPvcA: 338, alXlpeA: 424, cuR20OhmPerKm: 0.0754, alR20OhmPerKm: 0.125, reactanceOhmPerKm: 0.071 },
  { sizeMm2: 300, cuPvcA: 499, cuXlpeA: 626, alPvcA: 387, alXlpeA: 486, cuR20OhmPerKm: 0.0601, alR20OhmPerKm: 0.100, reactanceOhmPerKm: 0.070 },
];

export const STANDARD_CABLE_SIZES_MM2 = IEC_CABLE_REFERENCE_TABLE.map((c) => c.sizeMm2);

export function getBdStrandingTag(
  sizeMm2: number,
  construction: CableConstructionCode = 'auto'
): 're' | 'rm' {
  if (construction === 're') {
    return sizeMm2 <= 10 ? 're' : 'rm';
  }
  if (construction === 'rm') {
    return 'rm';
  }
  // Bangladesh market default: 1.5 & 2.5 sq.mm are commonly solid 're' (also available in 'rm'); >= 4 sq.mm are stranded 'rm'
  return sizeMm2 <= 2.5 ? 're' : 'rm';
}

export function formatCableSizeBd(
  sizeMm2: number,
  construction: CableConstructionCode = 'auto'
): string {
  const tag = getBdStrandingTag(sizeMm2, construction);
  return `${sizeMm2} ${tag} (${sizeMm2} mm²)`;
}

export type CableCheckMode = 'auto' | 'manual_check';
export type VoltageDropTempBasis = 'cold_20c' | 'operating_hot';

export interface CableDesignInput {
  checkMode?: CableCheckMode;
  manualCheckSizeMm2?: number;
  vdTempBasis?: VoltageDropTempBasis;
  inputMode: 'W' | 'kW' | 'A';
  loadValue: number;
  phase: PhaseType;
  voltageV: number; // 230 (1Φ), 400 (3Φ), 415 (3Φ), or custom
  pf: number;
  oneWayLengthM: number;
  conductor: ConductorType;
  insulation: CableInsulationType;
  cableType: CableTypeMode;
  construction: CableConstructionCode;
  installMethod: CableInstallMethodCode;
  ambientTempC: number;
  groupingFactor: number;
  parallelRuns: number; // 0 = auto-select practical runs
  maxVDropPercent: number;
  dutyType: CableDutyType;
  circuitPurpose: CableCircuitPurpose;
  // Protection & Short-Circuit inputs (null = optional; uses IEC 60364-5-54 Table 54.2 for ECC)
  prospectiveFaultKA: number | null;
  earthFaultKA: number | null;
  disconnectionTimeS: number; // e.g. 0.4s final circuit, 0.2s MCCB/ACB, or 1.0s
  eccMaterial: ConductorType;
  eccMechanicallyProtected: boolean;
  siteDataConfirmed: boolean; // True only when site fault level & datasheet have been confirmed by engineer
}

export const DEFAULT_CABLE_INPUT: CableDesignInput = {
  checkMode: 'auto',
  manualCheckSizeMm2: 2.5,
  vdTempBasis: 'operating_hot',
  inputMode: 'kW',
  loadValue: 200,
  phase: '3-phase',
  voltageV: 400,
  pf: 0.85,
  oneWayLengthM: 30,
  conductor: 'Cu',
  insulation: 'XLPE',
  cableType: 'single_core',
  construction: 'auto',
  installMethod: 'tray_perforated',
  ambientTempC: 35,
  groupingFactor: 1.0,
  parallelRuns: 0,
  maxVDropPercent: 5.0,
  dutyType: 'continuous',
  circuitPurpose: 'general',
  prospectiveFaultKA: null,
  earthFaultKA: null,
  disconnectionTimeS: 0.4,
  eccMaterial: 'Cu',
  eccMechanicallyProtected: true,
  siteDataConfirmed: false,
};

export interface CableAuditReport {
  input: CableDesignInput;
  verificationStatus: CableVerificationStatus;
  statusReasons: string[];
  warnings: string[];

  // 1. Load & Phase
  phaseSystemLabel: string;
  loadPowerKW: number;
  loadCurrentA: number; // I_B
  singlePhaseOverloadWarning: string | null;

  // 2. Breaker Selection (IB <= In <= Iz)
  breaker: {
    deviceFamily: 'MCB' | 'MCCB' | 'ACB';
    poles: '2-Pole (DP)' | '1-Pole / 2-Pole' | '3-Pole (TP)' | '4-Pole (TPN)';
    frameRatingA: number;
    tripSettingIrA: number; // In / Ir
    tripMultiplierNote: string;
    breakingCapacityIcuKA: number;
    breakingCapacityIcsKA: number;
    overloadCoordinationPass: boolean; // IB <= Ir <= Iz
    shortCircuitBreakingPass: boolean | null; // null if fault kA not provided
    selectionReason: string;
  };

  // 3 & 4. Cable Ampacity & Parallel Runs
  cable: {
    sizeMm2PerRun: number;
    sizeDisplayPerRun: string; // e.g. "185 rm (185 mm²)"
    strandingTag: 're' | 'rm';
    parallelRuns: number;
    currentPerRunA: number;
    breakerSharePerRunA: number;
    totalConductorAreaMm2: number;
    maxConductorTempC: number;
    baseAmpacityPerRunA: number;
    tempDeratingKt: number;
    installDeratingKinst: number;
    cableTypeDeratingKtype: number;
    groupingDeratingKg: number;
    parallelGroupingFactorKp: number;
    totalDeratingFactor: number;
    deratedAmpacityPerRunA: number;
    totalDeratedAmpacityA: number; // Iz
    ampacityPass: boolean; // Iz >= Ir >= IB
    minRuleApplied: string | null;
    upsizedForVDrop: boolean;
    upsizedForShortCircuit: boolean;
    cableArrangementSummary: string;
    parallelChecklist: string[];
  };

  // 5. ECC / PE Earth Conductor (IEC 60364-5-54)
  ecc: {
    material: ConductorType;
    kFactor: number;
    table54_2SizePerRunMm2: number;
    adiabaticMinTotalAreaMm2: number | null; // null if fault data missing
    selectedSizePerRunMm2: number;
    selectedSizePerRunDisplay: string;
    eccRuns: number;
    totalEccAreaMm2: number;
    totalArrangementDisplay: string;
    adiabaticVerified: boolean | null; // null if earth-fault current missing
    sizingMethodNote: string;
  };

  // 6. Voltage Drop
  voltageDrop: {
    oneWayLengthM: number;
    totalCircuitLengthM: number;
    tempBasis: VoltageDropTempBasis;
    tempBasisLabel: string;
    conductorOperatingTempC: number;
    r20OhmPerKm: number;
    rOperatingOhmPerKm: number;
    xOhmPerKm: number;
    dropV: number;
    dropPercent: number;
    limitPercent: number;
    pass: boolean;
  };

  // 7. Short-Circuit Thermal & Protection
  shortCircuit: {
    prospectiveFaultKA: number | null;
    earthFaultKA: number | null;
    disconnectionTimeS: number;
    cableKFactor: number;
    minPhaseAreaScMm2: number | null;
    installedPhaseAreaMm2: number;
    maxCableFaultWithstandKA: number;
    cableScPass: boolean | null;
    breakerScPass: boolean | null;
    coordinationNote: string;
  };

  // 8. Substituted formulas for hand verification
  checkMode: CableCheckMode;
  checkedSizeMm2: number | null;
  formulas: {
    loadCurrent: string;
    derating: string;
    coordination: string;
    voltageDrop: string;
    ecc: string;
    shortCircuit: string;
  };

  // Summary strings for ResultCard & history
  recommendationEn: string;
  recommendationBn: string;
}

function getInstallMethodFactor(method: CableInstallMethodCode): { factor: number; label: string; refTempC: number } {
  switch (method) {
    case 'tray_perforated':
      return { factor: 1.0, label: 'Perforated Cable Tray / Free Air (Method E/F)', refTempC: 30 };
    case 'clipped_direct':
      return { factor: 0.94, label: 'Clipped Direct to Surface (Method C)', refTempC: 30 };
    case 'conduit_wall':
      return { factor: 0.78, label: 'Enclosed Conduit / Trunking (Method B)', refTempC: 30 };
    case 'buried_ground':
      return { factor: 0.88, label: 'Direct Buried / Trench Duct (Method D)', refTempC: 20 };
  }
}

function getParallelGroupingFactor(runs: number, installMethod: CableInstallMethodCode): number {
  if (runs <= 1) return 1.0;
  // Spaced trefoil on perforated tray has milder mutual heating than touching conduit/trench
  if (installMethod === 'tray_perforated') {
    const map: Record<number, number> = { 2: 0.88, 3: 0.82, 4: 0.78, 5: 0.75, 6: 0.72, 7: 0.70, 8: 0.68 };
    return map[runs] ?? 0.65;
  }
  const map: Record<number, number> = { 2: 0.80, 3: 0.70, 4: 0.65, 5: 0.60, 6: 0.57, 7: 0.54, 8: 0.52 };
  return map[runs] ?? 0.50;
}

function getCableKFactor(material: ConductorType, insulation: CableInsulationType): number {
  // IEC 60364-4-43 / IEC 60364-5-54 k-values (phase conductor thermal withstand)
  if (material === 'Cu') return insulation === 'XLPE' ? 143 : 115;
  return insulation === 'XLPE' ? 94 : 76;
}

function getEccKFactor(material: ConductorType, insulation: CableInsulationType): number {
  // IEC 60364-5-54 Table A54.2/A54.3 for protective conductor incorporated/grouped with cable
  if (material === 'Cu') return insulation === 'XLPE' ? 143 : 115;
  return insulation === 'XLPE' ? 94 : 76;
}

function getBaseAmpacity(entry: CableTableEntry, conductor: ConductorType, insulation: CableInsulationType): number {
  if (conductor === 'Cu') {
    return insulation === 'XLPE' ? entry.cuXlpeA : entry.cuPvcA;
  }
  return insulation === 'XLPE' ? entry.alXlpeA : entry.alPvcA;
}

function selectBreakerForLoad(params: {
  loadCurrentA: number;
  phase: PhaseType;
  dutyType: CableDutyType;
  prospectiveFaultKA: number | null;
}) {
  const { loadCurrentA, phase, dutyType, prospectiveFaultKA } = params;

  // IB <= In <= Iz: Do NOT apply a blind fixed 1.25x multiplier!
  // Determine minimum trip current Ir based on load duty:
  // - non_continuous: Ir >= 1.00 * IB (IEC 60364-4-43 minimum)
  // - continuous: Ir >= 1.05 * IB (small thermal nuisance-trip headroom, configurable — NOT blind 1.25x!)
  // - motor: Ir >= 1.25 * IB (starting / locked-rotor thermal headroom)
  const dutyHeadroom =
    dutyType === 'motor' ? 1.25 : dutyType === 'continuous' ? 1.05 : 1.0;
  const minTripRequiredA = round2(loadCurrentA * dutyHeadroom);

  const mcbRatings = [6, 10, 16, 20, 25, 32, 40, 50, 63];
  const mccbFrames = [100, 160, 250, 400, 630, 800];
  const acbFrames = [800, 1000, 1250, 1600, 2000, 2500, 3200, 4000];

  let deviceFamily: 'MCB' | 'MCCB' | 'ACB';
  let frameRatingA: number;
  let tripSettingIrA: number;
  let tripMultiplierNote: string;
  let breakingCapacityIcuKA: number;
  let breakingCapacityIcsKA: number;

  if (minTripRequiredA <= 63) {
    deviceFamily = 'MCB';
    frameRatingA = nextStandardRating(minTripRequiredA, mcbRatings);
    tripSettingIrA = frameRatingA;
    tripMultiplierNote = `Fixed thermal-magnetic trip (In = ${frameRatingA} A, IEC 60898)`;
    breakingCapacityIcuKA = 10;
    breakingCapacityIcsKA = 7.5;
  } else if (minTripRequiredA <= 760) {
    deviceFamily = 'MCCB';
    frameRatingA = nextStandardRating(minTripRequiredA, mccbFrames);
    // Adjustable trip Ir in 0.05× steps (0.4× to 1.0× Frame) so Ir sits cleanly >= minTripRequiredA
    const stepRatio = Math.min(
      1.0,
      Math.max(0.4, Math.ceil((minTripRequiredA / frameRatingA) * 20) / 20)
    );
    tripSettingIrA = round2(frameRatingA * stepRatio);
    tripMultiplierNote = `Adjustable thermal/electronic trip Ir = ${round2(stepRatio)} × ${frameRatingA} A = ${tripSettingIrA} A`;
    breakingCapacityIcuKA = frameRatingA <= 250 ? 36 : 50;
    breakingCapacityIcsKA = breakingCapacityIcuKA; // 100% Icu
  } else {
    deviceFamily = 'ACB';
    frameRatingA = nextStandardRating(minTripRequiredA, acbFrames);
    const stepRatio = Math.min(
      1.0,
      Math.max(0.4, Math.ceil((minTripRequiredA / frameRatingA) * 20) / 20)
    );
    tripSettingIrA = round2(frameRatingA * stepRatio);
    tripMultiplierNote = `Electronic LSIG trip Ir = ${round2(stepRatio)} × ${frameRatingA} A = ${tripSettingIrA} A`;
    breakingCapacityIcuKA = frameRatingA <= 1600 ? 50 : 65;
    breakingCapacityIcsKA = breakingCapacityIcuKA;
  }

  // If user gave a higher prospective fault level, step up standard breaking capacity if available
  if (prospectiveFaultKA !== null && prospectiveFaultKA > breakingCapacityIcuKA) {
    if (deviceFamily === 'MCB' && prospectiveFaultKA <= 15) {
      breakingCapacityIcuKA = 15;
      breakingCapacityIcsKA = 10;
    } else if (deviceFamily === 'MCCB' && prospectiveFaultKA <= 65) {
      breakingCapacityIcuKA = 65;
      breakingCapacityIcsKA = 65;
    } else if (deviceFamily === 'ACB' && prospectiveFaultKA <= 85) {
      breakingCapacityIcuKA = 85;
      breakingCapacityIcsKA = 85;
    }
  }

  const poles: '2-Pole (DP)' | '1-Pole / 2-Pole' | '3-Pole (TP)' | '4-Pole (TPN)' =
    phase === '1-phase'
      ? frameRatingA <= 32
        ? '1-Pole / 2-Pole'
        : '2-Pole (DP)'
      : dutyType === 'motor'
      ? '3-Pole (TP)'
      : '4-Pole (TPN)';

  const selectionReason = `Selected ${frameRatingA} A Frame ${deviceFamily} with Trip Setting Ir = ${tripSettingIrA} A to satisfy IB (${loadCurrentA} A) ≤ In/Ir (${tripSettingIrA} A) ≤ Iz without arbitrary fixed 1.25× oversizing (${dutyType} duty margin = ${dutyHeadroom}×).`;

  return {
    deviceFamily,
    poles,
    frameRatingA,
    tripSettingIrA,
    tripMultiplierNote,
    breakingCapacityIcuKA,
    breakingCapacityIcsKA,
    selectionReason,
  };
}

export function designCable(rawInput: CableDesignInput): CableAuditReport {
  const input: CableDesignInput = { ...rawInput };
  const warnings: string[] = [];
  const statusReasons: string[] = [];

  // ============================================================
  // 1. SINGLE-PHASE vs THREE-PHASE CURRENT (NEVER auto-change phase!)
  // ============================================================
  const phaseMult = input.phase === '3-phase' ? SQRT3 : 1;
  let loadCurrentA = input.loadValue;
  let loadPowerKW = 0;

  if (input.inputMode === 'W') {
    loadPowerKW = round3(input.loadValue / 1000);
    loadCurrentA = input.loadValue / (phaseMult * input.voltageV * input.pf);
  } else if (input.inputMode === 'kW') {
    loadPowerKW = round3(input.loadValue);
    loadCurrentA = (input.loadValue * 1000) / (phaseMult * input.voltageV * input.pf);
  } else {
    loadCurrentA = input.loadValue;
    loadPowerKW = round3((phaseMult * input.voltageV * input.loadValue * input.pf) / 1000);
  }
  loadCurrentA = round2(loadCurrentA);

  const phaseSystemLabel =
    input.phase === '1-phase'
      ? `Single-Phase ${input.voltageV} V (2-Wire)`
      : `Three-Phase ${input.voltageV} V (${input.voltageV === 415 ? '415 V Secondary' : input.voltageV === 400 ? '400 V Nominal' : 'Custom 3Φ'})`;

  let singlePhaseOverloadWarning: string | null = null;
  if (input.phase === '1-phase' && (loadPowerKW > 10 || loadCurrentA > 63)) {
    const severe = loadPowerKW > 25 || loadCurrentA > 100;
    singlePhaseOverloadWarning = severe
      ? `CRITICAL SINGLE-PHASE LOAD WARNING: ${loadPowerKW} kW (${loadCurrentA} A) on ${input.voltageV} V single-phase is impractical and exceeds normal Bangladesh utility single-phase limits (typically ≤ 7.5–10 kW). It causes severe phase unbalance, excessive parallel conductors, and non-standard switchgear. Your 1-Phase selection has been preserved — strongly recommend switching to 3-Phase 400 V / 415 V.`
      : `HIGH SINGLE-PHASE LOAD WARNING: ${loadPowerKW} kW (${loadCurrentA} A) at ${input.voltageV} V single-phase exceeds typical 63 A domestic single-phase service limits. Verify utility sanction or consider 3-Phase 400 V supply.`;
    warnings.push(singlePhaseOverloadWarning);
  }

  // ============================================================
  // 2. BREAKER SELECTION (IB <= In <= Iz)
  // ============================================================
  const breakerSel = selectBreakerForLoad({
    loadCurrentA,
    phase: input.phase,
    dutyType: input.dutyType,
    prospectiveFaultKA: input.prospectiveFaultKA,
  });

  // ============================================================
  // 3, 4 & 6. CABLE AMPACITY, PARALLEL RUNS, VOLTAGE DROP & SC
  // ============================================================
  const checkMode: CableCheckMode = input.checkMode ?? 'auto';
  const vdTempBasis: VoltageDropTempBasis = input.vdTempBasis ?? 'operating_hot';
  const maxConductorTempC = input.insulation === 'XLPE' ? 90 : 70;
  const installInfo = getInstallMethodFactor(input.installMethod);
  // IEC 60364-5-52 temperature correction factor — never inflate above 1.0 when ambient >= refTempC
  const tempNumerator = Math.max(5, maxConductorTempC - input.ambientTempC);
  const tempDenominator = maxConductorTempC - installInfo.refTempC;
  const rawKt = Math.sqrt(tempNumerator / tempDenominator);
  const tempDeratingKt = round3(input.ambientTempC >= installInfo.refTempC ? Math.min(1.0, rawKt) : rawKt);
  const installDeratingKinst = Math.min(1.0, installInfo.factor);
  const cableTypeDeratingKtype = input.cableType === 'single_core' ? 1.0 : 0.93;
  // IMPORTANT: Never multiply by >1.0 (removed broken 1.1x single-phase boost that caused Iz > It!)
  const groupingDeratingKg = Math.min(1.0, Math.max(0.35, input.groupingFactor));

  const cableKFactor = getCableKFactor(input.conductor, input.insulation);
  const minPhaseAreaScMm2 =
    input.prospectiveFaultKA !== null && input.prospectiveFaultKA > 0 && input.disconnectionTimeS > 0
      ? round2(((input.prospectiveFaultKA * 1000) * Math.sqrt(input.disconnectionTimeS)) / cableKFactor)
      : null;

  // Minimum branch circuit size rules (only when a specific purpose is chosen in auto mode)
  let minRuleSizeMm2 = 1.5;
  let minRuleNote: string | null = null;
  if (checkMode === 'auto') {
    if (input.circuitPurpose === 'socket_13a') {
      minRuleSizeMm2 = 2.5;
      minRuleNote = '13A general socket minimum 2.5 mm² Cu (Typical practice — verify from BNBC 2020 / official source)';
    } else if (input.circuitPurpose === 'socket_15a') {
      if (input.oneWayLengthM > 30) {
        minRuleSizeMm2 = 6;
        minRuleNote = '15A/20A socket circuit > 30 m minimum 6 mm² Cu (Typical practice — verify from BNBC 2020 / official source)';
      } else {
        minRuleSizeMm2 = 4;
        minRuleNote = '15A/20A socket circuit minimum 4 mm² Cu (Typical practice — verify from BNBC 2020 / official source)';
      }
    }
  }

  const alpha20 = input.conductor === 'Cu' ? 0.00393 : 0.00403;
  const sinPhi = Math.sqrt(Math.max(0, 1 - input.pf * input.pf));
  const vDropFactor = input.phase === '3-phase' ? SQRT3 : 2;
  const totalCircuitLengthM =
    input.phase === '1-phase' ? round2(input.oneWayLengthM * 2) : round2(input.oneWayLengthM * SQRT3);

  const vdEffectiveTempC = vdTempBasis === 'cold_20c' ? 20 : maxConductorTempC;
  const vdTempBasisLabel =
    vdTempBasis === 'cold_20c'
      ? `Cold 20°C nominal resistivity (ρ = ${input.conductor === 'Cu' ? '0.0175' : '0.0282'} Ω·mm²/m)`
      : `Operating Hot ${maxConductorTempC}°C (${input.insulation} max conductor temp, IEC 60228 R₂₀ corrected)`;

  const evaluateCandidate = (entry: CableTableEntry, runs: number) => {
    const parallelGroupingFactorKp = Math.min(1.0, getParallelGroupingFactor(runs, input.installMethod));
    const totalDeratingFactor = round3(
      tempDeratingKt *
        installDeratingKinst *
        cableTypeDeratingKtype *
        groupingDeratingKg *
        parallelGroupingFactorKp
    );
    const baseAmpacityPerRunA = getBaseAmpacity(entry, input.conductor, input.insulation);
    const deratedAmpacityPerRunA = round2(baseAmpacityPerRunA * totalDeratingFactor);
    const totalDeratedAmpacityA = round2(deratedAmpacityPerRunA * runs);

    const r20 =
      vdTempBasis === 'cold_20c'
        ? round3(((input.conductor === 'Cu' ? 0.0175 : 0.0282) / entry.sizeMm2) * 1000)
        : input.conductor === 'Cu'
        ? entry.cuR20OhmPerKm
        : entry.alR20OhmPerKm;
    const rOperating =
      vdTempBasis === 'cold_20c'
        ? r20
        : round3(r20 * (1 + alpha20 * (maxConductorTempC - 20)));
    const x = entry.reactanceOhmPerKm;

    const currentPerRunA = round2(loadCurrentA / runs);
    const dropV = round2(
      (vDropFactor * currentPerRunA * input.oneWayLengthM * (rOperating * input.pf + x * sinPhi)) / 1000
    );
    const dropPercent = round2((dropV / input.voltageV) * 100);
    const totalAreaMm2 = entry.sizeMm2 * runs;
    const ampacityPass = totalDeratedAmpacityA >= breakerSel.tripSettingIrA && breakerSel.tripSettingIrA >= loadCurrentA;
    const vDropPass = dropPercent <= input.maxVDropPercent;
    const scPass = minPhaseAreaScMm2 === null ? true : totalAreaMm2 >= minPhaseAreaScMm2;

    return {
      entry,
      runs,
      parallelGroupingFactorKp,
      totalDeratingFactor,
      baseAmpacityPerRunA,
      deratedAmpacityPerRunA,
      totalDeratedAmpacityA,
      r20,
      rOperating,
      x,
      currentPerRunA,
      dropV,
      dropPercent,
      totalAreaMm2,
      ampacityPass,
      vDropPass,
      scPass,
    };
  };

  let chosen = evaluateCandidate(IEC_CABLE_REFERENCE_TABLE[IEC_CABLE_REFERENCE_TABLE.length - 1], Math.max(1, input.parallelRuns || 1));
  let upsizedForVDrop = false;
  let upsizedForShortCircuit = false;
  let minRuleApplied: string | null = null;
  let checkedSizeMm2: number | null = null;

  if (checkMode === 'manual_check') {
    const targetSize = input.manualCheckSizeMm2 ?? 2.5;
    const matchedEntry =
      IEC_CABLE_REFERENCE_TABLE.find((c) => c.sizeMm2 === targetSize) ??
      IEC_CABLE_REFERENCE_TABLE.reduce((prev, curr) =>
        Math.abs(curr.sizeMm2 - targetSize) < Math.abs(prev.sizeMm2 - targetSize) ? curr : prev
      );
    const runs = Math.max(1, input.parallelRuns || 1);
    chosen = evaluateCandidate(matchedEntry, runs);
    checkedSizeMm2 = matchedEntry.sizeMm2;
  } else if (input.parallelRuns > 0) {
    // User explicitly fixed the number of parallel runs — test EVERY standard size in order (never skip 4 mm²!)
    const runs = input.parallelRuns;
    let firstAmpacityMatch: ReturnType<typeof evaluateCandidate> | null = null;
    let bestFullMatch: ReturnType<typeof evaluateCandidate> | null = null;

    for (const entry of IEC_CABLE_REFERENCE_TABLE) {
      if (runs === 1 && entry.sizeMm2 < minRuleSizeMm2) continue;
      const cand = evaluateCandidate(entry, runs);
      if (cand.ampacityPass && !firstAmpacityMatch) {
        firstAmpacityMatch = cand;
      }
      if (cand.ampacityPass && cand.vDropPass && cand.scPass) {
        bestFullMatch = cand;
        break;
      }
    }

    chosen = bestFullMatch ?? evaluateCandidate(IEC_CABLE_REFERENCE_TABLE[IEC_CABLE_REFERENCE_TABLE.length - 1], runs);
    if (firstAmpacityMatch && chosen.entry.sizeMm2 > firstAmpacityMatch.entry.sizeMm2) {
      if (!firstAmpacityMatch.vDropPass) upsizedForVDrop = true;
      if (!firstAmpacityMatch.scPass) upsizedForShortCircuit = true;
    }
  } else {
    // Auto-select practical parallel runs (1..8) — tries EVERY standard size in strict ascending order (1.5, 2.5, 4, 6, 10...)
    let firstAmpacityMatch: ReturnType<typeof evaluateCandidate> | null = null;
    let foundFull = false;

    for (let runs = 1; runs <= 8 && !foundFull; runs++) {
      for (const entry of IEC_CABLE_REFERENCE_TABLE) {
        if (runs === 1 && entry.sizeMm2 < minRuleSizeMm2) continue;
        if (runs > 1 && entry.sizeMm2 < 70) continue;
        const cand = evaluateCandidate(entry, runs);
        if (cand.ampacityPass && !firstAmpacityMatch) {
          firstAmpacityMatch = cand;
        }
        if (cand.ampacityPass && cand.vDropPass && cand.scPass) {
          chosen = cand;
          foundFull = true;
          break;
        }
      }
    }

    if (!foundFull) {
      chosen = evaluateCandidate(IEC_CABLE_REFERENCE_TABLE[IEC_CABLE_REFERENCE_TABLE.length - 1], 8);
    } else if (firstAmpacityMatch) {
      if (
        chosen.runs > firstAmpacityMatch.runs ||
        chosen.entry.sizeMm2 > firstAmpacityMatch.entry.sizeMm2
      ) {
        if (!firstAmpacityMatch.vDropPass) upsizedForVDrop = true;
        if (!firstAmpacityMatch.scPass) upsizedForShortCircuit = true;
      }
    }
  }

  if (minRuleNote && chosen.runs === 1 && chosen.entry.sizeMm2 === minRuleSizeMm2) {
    minRuleApplied = minRuleNote;
  }

  // ============================================================
  // 5. ECC / PE EARTH CONDUCTOR (IEC 60364-5-54 Table 54.2 + Optional Adiabatic)
  // ============================================================
  const eccKFactor = getEccKFactor(input.eccMaterial, input.insulation);
  const phaseKForRatio = getCableKFactor(input.conductor, input.insulation);
  const materialRatio = phaseKForRatio / eccKFactor;

  // IEC 60364-5-54 Table 54.2: S <= 16 -> S; 16 < S <= 35 -> 16; S > 35 -> S/2
  const rawTable54PerRun =
    chosen.entry.sizeMm2 <= 16
      ? chosen.entry.sizeMm2 * materialRatio
      : chosen.entry.sizeMm2 <= 35
      ? 16 * materialRatio
      : (chosen.entry.sizeMm2 / 2) * materialRatio;
  const table54_2SizePerRunMm2 = nextStandardRating(
    Math.max(1.5, rawTable54PerRun),
    STANDARD_CABLE_SIZES_MM2
  );

  // Adiabatic calculation S = I_f * sqrt(t) / k ONLY when user provides fault current
  const effectiveEarthFaultKA =
    input.earthFaultKA !== null && input.earthFaultKA > 0
      ? input.earthFaultKA
      : input.prospectiveFaultKA !== null && input.prospectiveFaultKA > 0
      ? input.prospectiveFaultKA
      : null;

  const adiabaticMinTotalAreaMm2 =
    effectiveEarthFaultKA !== null && input.disconnectionTimeS > 0
      ? round2(((effectiveEarthFaultKA * 1000) * Math.sqrt(input.disconnectionTimeS)) / eccKFactor)
      : null;

  const eccRuns = chosen.runs;
  let selectedEccPerRunMm2: number;
  let sizingMethodNote: string;
  let eccFormulaStr: string;

  if (adiabaticMinTotalAreaMm2 !== null && effectiveEarthFaultKA !== null) {
    const perRunAdiabaticReq = Math.max(
      1.5,
      adiabaticMinTotalAreaMm2 / eccRuns
    );
    selectedEccPerRunMm2 = nextStandardRating(perRunAdiabaticReq, STANDARD_CABLE_SIZES_MM2);
    eccFormulaStr = `Adiabatic (IEC 60364-5-54): S_PE = (I_f × √t) / k = (${effectiveEarthFaultKA * 1000} A × √${input.disconnectionTimeS} s) / ${eccKFactor} = ${adiabaticMinTotalAreaMm2} mm² total (${round2(adiabaticMinTotalAreaMm2 / eccRuns)} mm²/run) → Selected ${selectedEccPerRunMm2} mm²/run`;
    sizingMethodNote = `Sized by IEC 60364-5-54 adiabatic equation using fault current I_f = ${effectiveEarthFaultKA} kA, disconnection time t = ${input.disconnectionTimeS} s, k = ${eccKFactor} → ${adiabaticMinTotalAreaMm2} mm² total (${round2(adiabaticMinTotalAreaMm2 / eccRuns)} mm²/run across ${eccRuns} run${eccRuns > 1 ? 's' : ''}). IEC Table 54.2 reference = ${formatCableSizeBd(table54_2SizePerRunMm2, input.construction)}/run.`;
  } else {
    selectedEccPerRunMm2 = table54_2SizePerRunMm2;
    const ruleLabel =
      chosen.entry.sizeMm2 <= 16
        ? `S ≤ 16 mm² → ECC = S = ${chosen.entry.sizeMm2} mm²`
        : chosen.entry.sizeMm2 <= 35
        ? `16 < S ≤ 35 mm² → ECC = 16 mm²`
        : `S > 35 mm² → ECC = S/2 = ${chosen.entry.sizeMm2 / 2} mm²`;
    eccFormulaStr = `IEC 60364-5-54 Table 54.2 (${ruleLabel}${materialRatio !== 1 ? ` × k_ph/k_pe (${round2(materialRatio)})` : ''}) → ${table54_2SizePerRunMm2} mm²/run (Fault current not entered; enter I_f & t for adiabatic check)`;
    sizingMethodNote = `Sized by IEC 60364-5-54 Table 54.2 (${ruleLabel}) → ${formatCableSizeBd(table54_2SizePerRunMm2, input.construction)}/run. Enter earth-fault current (kA) and disconnection time (s) to run adiabatic verification S = I√t/k.`;
  }

  const totalEccAreaMm2 = round2(selectedEccPerRunMm2 * eccRuns);
  const adiabaticVerified =
    adiabaticMinTotalAreaMm2 === null ? null : totalEccAreaMm2 >= adiabaticMinTotalAreaMm2;

  const selectedEccPerRunDisplay = formatCableSizeBd(selectedEccPerRunMm2, input.construction);
  const totalEccArrangementDisplay =
    eccRuns > 1
      ? `${eccRuns} × ${selectedEccPerRunDisplay} ${input.eccMaterial} PE (Total ${totalEccAreaMm2} mm²)`
      : `1 × ${selectedEccPerRunDisplay} ${input.eccMaterial} PE`;

  // ============================================================
  // 7. SHORT-CIRCUIT & PROTECTION VERIFICATION
  // ============================================================
  const maxCableFaultWithstandKA = round2(
    (cableKFactor * chosen.totalAreaMm2) / (Math.sqrt(Math.max(0.01, input.disconnectionTimeS)) * 1000)
  );
  const cableScPass =
    minPhaseAreaScMm2 === null ? null : chosen.totalAreaMm2 >= minPhaseAreaScMm2;
  const breakerScPass =
    input.prospectiveFaultKA === null || input.prospectiveFaultKA <= 0
      ? null
      : breakerSel.breakingCapacityIcuKA >= input.prospectiveFaultKA;

  const overloadCoordinationPass =
    loadCurrentA <= breakerSel.tripSettingIrA &&
    breakerSel.tripSettingIrA <= chosen.totalDeratedAmpacityA;

  // Warnings & Final Verification Status (NEVER fake PASS!)
  if (!overloadCoordinationPass) {
    warnings.push(
      `Overload coordination FAIL: IB (${loadCurrentA} A) ≤ In/Ir (${breakerSel.tripSettingIrA} A) ≤ Iz (${chosen.totalDeratedAmpacityA} A) is violated. Increase cable size or parallel runs.`
    );
  }
  if (!chosen.vDropPass) {
    warnings.push(
      `Voltage Drop FAIL: ${chosen.dropPercent}% (${chosen.dropV} V) exceeds configured limit ${input.maxVDropPercent}%. Increase cable size, add parallel runs, or shorten route.`
    );
  }
  if (cableScPass === false) {
    warnings.push(
      `Cable Short-Circuit Thermal Withstand FAIL: Installed phase area (${chosen.totalAreaMm2} mm²) < required adiabatic area (${minPhaseAreaScMm2} mm²) for ${input.prospectiveFaultKA} kA, ${input.disconnectionTimeS}s.`
    );
  }
  if (breakerScPass === false) {
    warnings.push(
      `Breaker Breaking Capacity FAIL: Selected Icu (${breakerSel.breakingCapacityIcuKA} kA) < prospective fault current (${input.prospectiveFaultKA} kA).`
    );
  }
  if (adiabaticVerified === false) {
    warnings.push(
      `ECC Adiabatic Withstand FAIL: Total PE area (${totalEccAreaMm2} mm²) < adiabatic requirement (${adiabaticMinTotalAreaMm2} mm²).`
    );
  }

  let verificationStatus: CableVerificationStatus;
  const hasAnyFail =
    !overloadCoordinationPass ||
    !chosen.vDropPass ||
    cableScPass === false ||
    breakerScPass === false ||
    adiabaticVerified === false;

  const missingRequiredData =
    input.prospectiveFaultKA === null ||
    input.prospectiveFaultKA <= 0 ||
    effectiveEarthFaultKA === null ||
    input.disconnectionTimeS <= 0;

  if (hasAnyFail) {
    verificationStatus = 'FAIL';
    statusReasons.push('One or more electrical safety checks (IB ≤ In ≤ Iz, Voltage Drop, or Short-Circuit Withstand) failed.');
  } else if (missingRequiredData) {
    verificationStatus = 'DATA REQUIRED';
    statusReasons.push('Prospective 3-phase/earth fault current (kA) or disconnection time (s) is missing — short-circuit & ECC adiabatic checks cannot be marked PASS.');
  } else if (singlePhaseOverloadWarning || !input.siteDataConfirmed) {
    verificationStatus = 'PRELIMINARY';
    if (singlePhaseOverloadWarning) {
      statusReasons.push('Single-phase load exceeds practical utility limits; review supply phase system before final approval.');
    }
    if (!input.siteDataConfirmed) {
      statusReasons.push('Site fault level and manufacturer cable datasheet (BRB/BBS/Paradise) confirmation box is unchecked.');
    }
  } else {
    verificationStatus = 'PASS';
    statusReasons.push('All checks passed: IB ≤ In/Ir ≤ Iz, Voltage Drop within limit, Breaker Icu ≥ Ik, Cable & ECC adiabatic thermal withstand verified.');
  }

  const sizeDisplayPerRun = formatCableSizeBd(chosen.entry.sizeMm2, input.construction);
  const coreText =
    input.cableType === 'single_core'
      ? input.phase === '3-phase'
        ? '1-Core (3P+N)'
        : '1-Core (P+N)'
      : input.phase === '3-phase'
      ? '3.5/4-Core'
      : '2-Core';

  const cableArrangementSummary = `${chosen.runs} run${chosen.runs > 1 ? 's' : ''}/phase × ${sizeDisplayPerRun} ${input.conductor} ${input.insulation} (${coreText}) + ${totalEccArrangementDisplay}`;

  const parallelChecklist =
    chosen.runs > 1
      ? [
          `Equal Cable Lengths: All ${chosen.runs} parallel runs must be cut to identical route lengths (±1–2%) to prevent unequal current sharing.`,
          `Identical Conductors: Every run must use identical ${input.conductor} ${input.insulation}, ${sizeDisplayPerRun} cross-section and construction.`,
          `Balanced Installation: Lay all ${chosen.runs} runs in symmetrical trefoil or transposed flat spacing under identical thermal/grouping conditions (k_p = ${chosen.parallelGroupingFactorKp}).`,
          `Proper Termination: Terminate all parallel lugs symmetrically onto a common busbar/breaker terminal with no intermediate taps.`,
        ]
      : [
          'Single-run circuit: Parallel current-sharing rules do not apply. Verify lug torque, bending radius, and gland earthing at terminations.',
        ];

  const coordinationNote =
    input.disconnectionTimeS <= 0.4
      ? `Disconnection time t = ${input.disconnectionTimeS} s meets IEC 60364-4-41 fast-clearing requirement (≤ 0.4 s for 230/400V final circuits). Confirm breaker trip curve and earth-fault loop impedance (Zs) on site.`
      : `Disconnection time t = ${input.disconnectionTimeS} s (distribution circuit ≤ 5 s limit; exceeds 0.4 s final-circuit limit). Verify breaker short-time / earth-fault trip coordination curve.`;

  const recommendationEn =
    verificationStatus === 'PASS'
      ? `Verified Preliminary Design (${verificationStatus}): Install ${cableArrangementSummary}, protected by ${breakerSel.frameRatingA} A Frame ${breakerSel.poles} ${breakerSel.deviceFamily} (Trip Ir = ${breakerSel.tripSettingIrA} A, Icu = ${breakerSel.breakingCapacityIcuKA} kA). Total derated ampacity ${chosen.totalDeratedAmpacityA} A satisfies IB (${loadCurrentA} A) ≤ Ir (${breakerSel.tripSettingIrA} A) ≤ Iz (${chosen.totalDeratedAmpacityA} A). Confirm final values with BRB / BBS / Paradise datasheet and licensed engineer.`
      : `Status: ${verificationStatus}. ${statusReasons.join(' ')} Proposed arrangement: ${cableArrangementSummary} with ${breakerSel.frameRatingA} A Frame ${breakerSel.deviceFamily} (Ir = ${breakerSel.tripSettingIrA} A).`;

  const recommendationBn =
    verificationStatus === 'PASS'
      ? `যাচাইকৃত ডিজাইন: ${chosen.runs} রান × ${sizeDisplayPerRun} ${input.conductor} ${input.insulation} ক্যাবল এবং ${totalEccArrangementDisplay} ব্যবহার করুন। ব্রেকার: ${breakerSel.frameRatingA}A ফ্রেম ${breakerSel.deviceFamily} (ট্রিপ সেটিং Ir = ${breakerSel.tripSettingIrA}A)। চূড়ান্ত কাজে BRB / BBS / Paradise ক্যাবলের ডেটাশিট যাচাই করুন।`
      : `স্ট্যাটাস: ${verificationStatus}। ${singlePhaseOverloadWarning ? 'সিঙ্গেল ফেজে এত বড় লোড ব্যবহারযোগ্য নয় — ৩-ফেজ ৪০০V/৪১৫V বিবেচনা করুন।' : 'সঠিক ফল্ট কারেন্ট, ভোল্টেজ ড্রপ ও ক্যাবলের ডেটাশিট যাচাই করে ডিজাইন চূড়ান্ত করুন।'}`;

  const formulas = {
    loadCurrent:
      input.inputMode === 'A'
        ? `I_B = ${loadCurrentA} A (entered directly) → P = ${input.phase === '3-phase' ? '√3 × ' : ''}${input.voltageV} × ${loadCurrentA} × ${input.pf} / 1000 = ${loadPowerKW} kW`
        : `I_B = ${round2(loadPowerKW * 1000)} / (${input.phase === '3-phase' ? '√3 × ' : ''}${input.voltageV} × ${input.pf}) = ${loadCurrentA} A`,
    derating: `I_z = I_t × K_t × K_inst × K_type × K_g × K_p × runs = ${chosen.baseAmpacityPerRunA} × ${tempDeratingKt} × ${installDeratingKinst} × ${cableTypeDeratingKtype} × ${groupingDeratingKg} × ${chosen.parallelGroupingFactorKp}${chosen.runs > 1 ? ` × ${chosen.runs}` : ''} = ${chosen.totalDeratedAmpacityA} A (Product = ${chosen.totalDeratingFactor})`,
    coordination: `I_B (${loadCurrentA} A) ≤ I_n/I_r (${breakerSel.tripSettingIrA} A) ≤ I_z (${chosen.totalDeratedAmpacityA} A) → ${overloadCoordinationPass ? 'PASS' : 'FAIL'}`,
    voltageDrop: `ΔV = ${input.phase === '3-phase' ? '√3' : '2'} × ${chosen.currentPerRunA} × ${input.oneWayLengthM} × (${chosen.rOperating}×${input.pf} + ${chosen.x}×${round3(sinPhi)}) / 1000 = ${chosen.dropV} V (${chosen.dropPercent}% vs ≤${input.maxVDropPercent}% → ${chosen.vDropPass ? 'PASS' : 'FAIL'}) [${vdTempBasisLabel}]`,
    ecc: eccFormulaStr,
    shortCircuit:
      minPhaseAreaScMm2 !== null && input.prospectiveFaultKA !== null
        ? `S_min = (I_k × √t) / k = (${input.prospectiveFaultKA * 1000} × √${input.disconnectionTimeS}) / ${cableKFactor} = ${minPhaseAreaScMm2} mm² vs Installed ${chosen.totalAreaMm2} mm² → ${cableScPass ? 'PASS' : 'FAIL'}`
        : `Optional: enter fault current I_k (kA) and t (s) to verify adiabatic S_min = I_k√t / ${cableKFactor}`,
  };

  return {
    input,
    verificationStatus,
    statusReasons,
    warnings,
    phaseSystemLabel,
    loadPowerKW,
    loadCurrentA,
    singlePhaseOverloadWarning,
    breaker: {
      ...breakerSel,
      overloadCoordinationPass,
      shortCircuitBreakingPass: breakerScPass,
    },
    cable: {
      sizeMm2PerRun: chosen.entry.sizeMm2,
      sizeDisplayPerRun,
      strandingTag: getBdStrandingTag(chosen.entry.sizeMm2, input.construction),
      parallelRuns: chosen.runs,
      currentPerRunA: chosen.currentPerRunA,
      breakerSharePerRunA: round2(breakerSel.tripSettingIrA / chosen.runs),
      totalConductorAreaMm2: chosen.totalAreaMm2,
      maxConductorTempC,
      baseAmpacityPerRunA: chosen.baseAmpacityPerRunA,
      tempDeratingKt,
      installDeratingKinst,
      cableTypeDeratingKtype,
      groupingDeratingKg,
      parallelGroupingFactorKp: chosen.parallelGroupingFactorKp,
      totalDeratingFactor: chosen.totalDeratingFactor,
      deratedAmpacityPerRunA: chosen.deratedAmpacityPerRunA,
      totalDeratedAmpacityA: chosen.totalDeratedAmpacityA,
      ampacityPass: chosen.ampacityPass,
      minRuleApplied,
      upsizedForVDrop,
      upsizedForShortCircuit,
      cableArrangementSummary,
      parallelChecklist,
    },
    ecc: {
      material: input.eccMaterial,
      kFactor: eccKFactor,
      table54_2SizePerRunMm2,
      adiabaticMinTotalAreaMm2,
      selectedSizePerRunMm2: selectedEccPerRunMm2,
      selectedSizePerRunDisplay: selectedEccPerRunDisplay,
      eccRuns,
      totalEccAreaMm2,
      totalArrangementDisplay: totalEccArrangementDisplay,
      adiabaticVerified,
      sizingMethodNote,
    },
    voltageDrop: {
      oneWayLengthM: input.oneWayLengthM,
      totalCircuitLengthM,
      tempBasis: vdTempBasis,
      tempBasisLabel: vdTempBasisLabel,
      conductorOperatingTempC: vdEffectiveTempC,
      r20OhmPerKm: chosen.r20,
      rOperatingOhmPerKm: chosen.rOperating,
      xOhmPerKm: chosen.x,
      dropV: chosen.dropV,
      dropPercent: chosen.dropPercent,
      limitPercent: input.maxVDropPercent,
      pass: chosen.vDropPass,
    },
    shortCircuit: {
      prospectiveFaultKA: input.prospectiveFaultKA,
      earthFaultKA: effectiveEarthFaultKA,
      disconnectionTimeS: input.disconnectionTimeS,
      cableKFactor,
      minPhaseAreaScMm2,
      installedPhaseAreaMm2: chosen.totalAreaMm2,
      maxCableFaultWithstandKA,
      cableScPass,
      breakerScPass,
      coordinationNote,
    },
    checkMode,
    checkedSizeMm2,
    formulas,
    recommendationEn,
    recommendationBn,
  };
}
