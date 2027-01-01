import { STANDARD_BREAKER_RATINGS, STANDARD_PFI_KVAR } from '../data/bnbcData';
import { PhaseType } from '../types/electrical';
import {
  SQRT3,
  buildCapacitorSteps,
  nextStandardRating,
  round2,
  round3,
} from './calculations';

// ============================================================================
// PFI / APFC ENGINEERING AUDIT ENGINE (Full-Precision, IEC 60831-1 / IEC 61921)
// ============================================================================

export type PfiVerificationStatus =
  | 'PASS'
  | 'WARNING'
  | 'DATA REQUIRED'
  | 'REQUIRES ENGINEER VERIFICATION';

export type DetunedReactorPct = 0 | 5.67 | 7 | 14;
export type CtLocationType = 'main_incoming_upstream' | 'load_only_downstream';
export type ApfcOperatingMode = 'utility' | 'generator';
export type BankSelectionMode = 'auto' | 'standard' | 'custom';

export interface PfiAuditInput {
  isDemoData: boolean;
  projectName: string;

  // Core Electrical Load & Supply
  loadKW: number;
  existingPF: number;
  targetPF: number;
  phase: PhaseType;
  voltageV: number;
  frequencyHz: number;

  // Bank & Step Configuration (Sections 2 & 3)
  bankMode: BankSelectionMode;
  manualBankKVAR: number | null;
  customStepsKVAR: number[] | null;

  // Dynamic Step Switching & Overcompensation Simulation (Section 3)
  simulationLoadPct: number; // 10..100% of loadKW
  manualStepOverrides: Record<number, boolean> | null; // optional manual ON/OFF test
  minSwitchingDelaySec: number; // e.g. 30 s
  dischargeTimeSec: number; // e.g. 60 s (IEC 60831-1 <= 50V in 60s)
  switchingHysteresisPct: number; // e.g. 15%
  leadingPfProtectionEnabled: boolean;
  overcompensationTripEnabled: boolean;

  // Capacitor & Detuned Reactor (Section 4)
  capacitorVoltageRatingV: number; // User-editable (440 / 480 / 525 V) — NOT blindly derived from supply V
  detunedReactorPct: DetunedReactorPct;
  siteThdVoltagePct: number | null; // null = harmonic study not yet performed
  siteThdCurrentPct: number | null;
  datasheetVerified: boolean;

  // Protection & Thermal Environment (Section 5)
  faultLevelKA: number | null; // null = DATA REQUIRED for MCCB breaking capacity Icu/Ics
  ambientTempC: number;
  panelVentilation: 'forced_fan' | 'natural';

  // APFC Relay & CT Configuration (Section 6)
  ctRatioPrimaryOverride: number | null; // null = auto recommended CT primary
  ctLocation: CtLocationType;
  ctPolarityConfirmed: boolean;
  relayStages: 6 | 8 | 12 | 14;
  switchingSensitivityCK: number | null; // null = auto C/k
  operatingMode: ApfcOperatingMode;
}

export const DEFAULT_PFI_AUDIT_INPUT: PfiAuditInput = {
  isDemoData: true,
  projectName: 'Commercial Building APFC Panel (Demo)',

  loadKW: 150,
  existingPF: 0.78,
  targetPF: 0.98,
  phase: '3-phase',
  voltageV: 400,
  frequencyHz: 50,

  bankMode: 'auto',
  manualBankKVAR: null,
  customStepsKVAR: null,

  simulationLoadPct: 100,
  manualStepOverrides: null,
  minSwitchingDelaySec: 30,
  dischargeTimeSec: 60,
  switchingHysteresisPct: 15,
  leadingPfProtectionEnabled: true,
  overcompensationTripEnabled: true,

  capacitorVoltageRatingV: 480,
  detunedReactorPct: 7,
  siteThdVoltagePct: null,
  siteThdCurrentPct: null,
  datasheetVerified: false,

  faultLevelKA: null,
  ambientTempC: 40,
  panelVentilation: 'forced_fan',

  ctRatioPrimaryOverride: null,
  ctLocation: 'main_incoming_upstream',
  ctPolarityConfirmed: false,
  relayStages: 6,
  switchingSensitivityCK: null,
  operatingMode: 'utility',
};

const STANDARD_CT_PRIMARIES = [
  50, 75, 100, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200, 1600, 2000, 2500, 3000, 4000,
];
const STANDARD_FUSE_RATINGS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250];
const STANDARD_CAP_CONTACTOR_KVAR = [5, 10, 12.5, 15, 20, 25, 30, 40, 50, 60, 75, 100];

export interface CapacitorStepItem {
  stepNumber: number;
  ratedKVAR: number;
  effectiveKVAR: number;
  ratedCurrentA: number;
  isOn: boolean;
  switchReason: string;
  preliminaryContactorSpec: string;
  preliminaryBranchProtectionSpec: string;
}

export interface LowLoadScenarioRow {
  loadPercent: number;
  activeLoadKW: number;
  reactiveDemandKVAR: number;
  requiredCompensationKVAR: number;
  switchedOnKVAR: number;
  activeStepsCount: number;
  resultingPF: number;
  pfNature: 'Lagging' | 'Unity' | 'Leading';
  overcompensated: boolean;
  status: PfiVerificationStatus;
  note: string;
}

export interface ProtectionCheckItem {
  component: string;
  calculatedBasis: string;
  preliminaryRecommendation: string;
  verificationCategory: 'Preliminary Suggestion' | 'Requires Site / Datasheet Verification';
  status: PfiVerificationStatus;
  engineeringNote: string;
}

export interface PfiAuditReport {
  input: PfiAuditInput;
  generatedAtIso: string;
  isValid: boolean;
  validationErrors: string[];
  warnings: string[];
  missingDataList: string[];

  // Section 1: Core Full-Precision Calculations (rounded ONLY for display)
  core: {
    loadKW: number;
    existingPF: number;
    targetPF: number;
    voltageV: number;
    phase: PhaseType;
    phi1Deg: number;
    phi2Deg: number;
    tanPhi1: number;
    tanPhi2: number;
    qBeforeKVAR: number;
    qAfterKVAR: number;
    requiredKVAR: number;
    sBeforeKVA: number;
    sAfterKVA: number;
    kvaSaved: number;
    currentBeforeA: number;
    currentAfterA: number;
    currentReductionA: number;
    currentReductionPct: number; // Always positive e.g. 20.41
    currentReductionDisplay: string; // "20.41% Reduction" — never negative!
  };

  // Section 2 & 3: Standard Bank & Intelligent Step Configuration
  bank: {
    autoStandardBankKVAR: number;
    selectedBankKVAR: number;
    bankModeLabel: string;
    totalBankCurrentA: number;
    stepsKVAR: number[];
    stepsSumKVAR: number;
    stepsSumMatchesBank: boolean;
    stepsLabel: string;
    smallestStepKVAR: number;
    stepItems: CapacitorStepItem[];
    switchingControl: {
      simulationLoadPct: number;
      simulatedLoadKW: number;
      simulatedReactiveBeforeKVAR: number;
      simulatedRequiredKVAR: number;
      switchedOnKVAR: number;
      switchedOnStepsCount: number;
      resultingReactiveKVAR: number;
      resultingPF: number;
      pfNature: 'Lagging' | 'Unity' | 'Leading';
      isOvercompensated: boolean;
      isLeadingPF: boolean;
      minSwitchingDelaySec: number;
      dischargeTimeSec: number;
      switchingHysteresisPct: number;
      leadingPfProtectionEnabled: boolean;
      overcompensationTripEnabled: boolean;
      controlNote: string;
    };
    lowLoadCheck: LowLoadScenarioRow[];
    status: PfiVerificationStatus;
  };

  // Section 4: Capacitor & Detuned Reactor Compatibility
  capacitorReactor: {
    capacitorVoltageRatingV: number;
    supplyVoltageV: number;
    detunedReactorPct: DetunedReactorPct;
    tuningFrequencyHz: number | null;
    harmonicBlockedLabel: string;
    operatingVoltageAcrossCapV: number;
    effectiveBankOutputAtSupplyKVAR: number;
    voltageCompatibilityOk: boolean;
    voltageCompatibilityNote: string;
    siteThdVoltagePct: number | null;
    siteThdCurrentPct: number | null;
    harmonicStudyWarning: string;
    datasheetVerificationNote: string;
    status: PfiVerificationStatus;
  };

  // Section 5: Electrical Protection & Safety Checks
  protection: {
    mainMccbAmps: number;
    mainMccbSpec: string;
    faultLevelKA: number | null;
    items: ProtectionCheckItem[];
    status: PfiVerificationStatus;
  };

  // Section 6: APFC Relay & CT Configuration
  relayCt: {
    recommendedCtPrimaryA: number;
    selectedCtPrimaryA: number;
    ctRatioLabel: string;
    ctAccuracyAndBurden: string;
    ctLocation: CtLocationType;
    ctLocationLabel: string;
    ctLocationOk: boolean;
    ctPolarityConfirmed: boolean;
    ctPlacementExplanation: string;
    relayStages: number;
    requiredStages: number;
    relayStagesAdequate: boolean;
    targetPfSetting: number;
    calculatedCKSensitivity: number;
    activeCKSensitivity: number;
    operatingMode: ApfcOperatingMode;
    operatingModeNote: string;
    status: PfiVerificationStatus;
  };

  // Section 8: Overall Honest Verification Status
  verificationStatus: PfiVerificationStatus;
  verificationReason: string;

  // Formula & Export Strings
  formulaUsed: string;
  formulaSteps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

/**
 * Generates standard capacitor steps that ALWAYS sum exactly to bankKvar.
 */
export function buildExactCapacitorSteps(bankKvar: number): number[] {
  if (!Number.isFinite(bankKvar) || bankKvar <= 0) return [];
  const exactRounded = round2(bankKvar);
  const built = buildCapacitorSteps(exactRounded);
  const sum = round2(built.reduce((acc, s) => acc + s, 0));
  if (Math.abs(sum - exactRounded) <= 0.01) {
    return built;
  }
  // Fallback exact decomposition for arbitrary custom bank sizes (e.g. 85 or 112.5 kVAr)
  const units = [50, 25, 15, 10, 5, 2.5, 1];
  const steps: number[] = [];
  let rem = exactRounded;
  for (const u of units) {
    while (rem >= u - 0.001) {
      steps.push(u);
      rem = round2(rem - u);
    }
  }
  if (rem >= 0.05) {
    steps.push(round2(rem));
  }
  return steps.sort((a, b) => a - b);
}

/**
 * Finds the best subset of capacitor steps to switch ON for a given reactive demand
 * without exceeding the leading-PF protection boundary when enabled.
 */
function selectStepsForLoad(params: {
  stepsKVAR: number[];
  reactiveDemandKVAR: number;
  requiredCompensationKVAR: number;
  preventLeadingPF: boolean;
  hysteresisPct: number;
  manualOverrides?: Record<number, boolean> | null;
}): { onFlags: boolean[]; switchedKVAR: number } {
  const { stepsKVAR, reactiveDemandKVAR, requiredCompensationKVAR, preventLeadingPF, hysteresisPct, manualOverrides } = params;

  if (stepsKVAR.length === 0) {
    return { onFlags: [], switchedKVAR: 0 };
  }

  // If user manually toggled steps to test overcompensation / switching behavior
  if (manualOverrides) {
    const onFlags = stepsKVAR.map((_, idx) => Boolean(manualOverrides[idx]));
    const switchedKVAR = round2(
      stepsKVAR.reduce((sum, s, i) => (onFlags[i] ? sum + s : sum), 0)
    );
    return { onFlags, switchedKVAR };
  }

  // Automatic relay switching:
  // If required compensation is below hysteresis threshold of smallest step, keep all OFF
  const smallest = Math.min(...stepsKVAR);
  const minTrigger = smallest * (0.5 + hysteresisPct / 200);
  if (requiredCompensationKVAR < minTrigger) {
    return { onFlags: stepsKVAR.map(() => false), switchedKVAR: 0 };
  }

  // Sort indices descending by kVAr to greedily approximate requiredCompensationKVAR
  // while respecting leading-PF limit (never exceed reactiveDemandKVAR if protection is active)
  const maxAllowed = preventLeadingPF
    ? Math.max(0, reactiveDemandKVAR - 0.001)
    : requiredCompensationKVAR + smallest * 0.5;

  // For up to 14 steps, search exact optimal subset to match requiredCompensationKVAR cleanly
  // without causing leading PF when preventLeadingPF is true.
  const n = stepsKVAR.length;
  if (n <= 14) {
    let bestMask = 0;
    let bestScore = Number.POSITIVE_INFINITY;
    let bestSum = 0;
    const totalMasks = 1 << n;
    for (let mask = 0; mask < totalMasks; mask++) {
      let sum = 0;
      for (let i = 0; i < n; i++) {
        if ((mask & (1 << i)) !== 0) sum += stepsKVAR[i];
      }
      if (preventLeadingPF && sum > maxAllowed) continue;
      // Prefer getting close to requiredCompensationKVAR without overshooting heavily
      const diff = Math.abs(sum - requiredCompensationKVAR);
      const overshootPenalty = sum > requiredCompensationKVAR ? (sum - requiredCompensationKVAR) * 0.35 : 0;
      const score = diff + overshootPenalty;
      if (score < bestScore - 1e-6) {
        bestScore = score;
        bestMask = mask;
        bestSum = sum;
      }
    }
    const onFlags = stepsKVAR.map((_, i) => (bestMask & (1 << i)) !== 0);
    return { onFlags, switchedKVAR: round2(bestSum) };
  }

  // Greedy fallback for >14 steps
  const indexed = stepsKVAR.map((val, idx) => ({ val, idx })).sort((a, b) => b.val - a.val);
  const onFlags = stepsKVAR.map(() => false);
  let sum = 0;
  for (const item of indexed) {
    if (sum + item.val <= requiredCompensationKVAR + smallest * 0.35 && sum + item.val <= maxAllowed) {
      onFlags[item.idx] = true;
      sum += item.val;
    }
  }
  return { onFlags, switchedKVAR: round2(sum) };
}

export function calculatePfiAudit(input: PfiAuditInput): PfiAuditReport {
  const validationErrors: string[] = [];
  const warnings: string[] = [];
  const missingDataList: string[] = [];

  if (!Number.isFinite(input.loadKW) || input.loadKW <= 0) {
    validationErrors.push('Active Load (kW) must be greater than 0.');
  }
  if (!Number.isFinite(input.existingPF) || input.existingPF < 0.2 || input.existingPF >= 1) {
    validationErrors.push('Existing Power Factor (PF1) must be between 0.20 and 0.99.');
  }
  if (!Number.isFinite(input.targetPF) || input.targetPF <= input.existingPF || input.targetPF > 1) {
    validationErrors.push('Target Power Factor (PF2) must be greater than Existing PF1 and ≤ 1.00.');
  }
  if (!Number.isFinite(input.voltageV) || input.voltageV <= 0) {
    validationErrors.push('Supply Voltage (V) must be a positive number.');
  }
  if (!Number.isFinite(input.capacitorVoltageRatingV) || input.capacitorVoltageRatingV <= 0) {
    validationErrors.push('Capacitor Rated Voltage (V) must be a positive number.');
  }

  const safeLoadKW = Number.isFinite(input.loadKW) && input.loadKW > 0 ? input.loadKW : 150;
  const safePF1 =
    Number.isFinite(input.existingPF) && input.existingPF >= 0.2 && input.existingPF < 1
      ? input.existingPF
      : 0.78;
  const safePF2 =
    Number.isFinite(input.targetPF) && input.targetPF > safePF1 && input.targetPF <= 1
      ? input.targetPF
      : Math.min(0.99, Math.max(0.98, round2(safePF1 + 0.05)));
  const safeV = Number.isFinite(input.voltageV) && input.voltageV > 0 ? input.voltageV : 400;
  const safeFreq = Number.isFinite(input.frequencyHz) && input.frequencyHz > 0 ? input.frequencyHz : 50;
  const phaseMult = input.phase === '3-phase' ? SQRT3 : 1;

  // ==========================================================================
  // 1. FULL-PRECISION CORE CALCULATION ENGINE (Round ONLY for display!)
  // ==========================================================================
  const phi1 = Math.acos(safePF1);
  const phi2 = Math.acos(safePF2);
  const rawTanPhi1 = Math.tan(phi1);
  const rawTanPhi2 = Math.tan(phi2);

  const rawQBefore = safeLoadKW * rawTanPhi1;
  const rawQAfter = safeLoadKW * rawTanPhi2;
  const rawRequiredKVAR = Math.max(0, safeLoadKW * (rawTanPhi1 - rawTanPhi2));

  const rawSBefore = safeLoadKW / safePF1;
  const rawSAfter = safeLoadKW / safePF2;
  const rawKvaSaved = rawSBefore - rawSAfter;

  const rawIBefore = (rawSBefore * 1000) / (phaseMult * safeV);
  const rawIAfter = (rawSAfter * 1000) / (phaseMult * safeV);
  const rawIReduction = rawIBefore - rawIAfter;
  const rawCurrentReductionPct =
    rawIBefore > 0 ? ((rawIBefore - rawIAfter) / rawIBefore) * 100 : 0;

  const requiredKVAR = round2(rawRequiredKVAR);
  const currentReductionPct = round2(Math.max(0, rawCurrentReductionPct));

  if (input.phase === '1-phase' && safeLoadKW > 20) {
    warnings.push(
      `High single-phase load (${safeLoadKW} kW at ${safeV} V): Single-phase PFI above 20 kW is unusual; confirm whether supply should be 3-phase 400V/415V.`
    );
  }

  // ==========================================================================
  // 2. AUTOMATIC STANDARD CAPACITOR BANK SELECTION & CUSTOM BANK SUPPORT
  // ==========================================================================
  const autoStandardBankKVAR =
    rawRequiredKVAR > 0 ? nextStandardRating(rawRequiredKVAR, STANDARD_PFI_KVAR) : 0;

  let selectedBankKVAR = autoStandardBankKVAR;
  let bankModeLabel = 'Automatic Standard Rating';

  if (input.bankMode === 'standard' && input.manualBankKVAR && input.manualBankKVAR > 0) {
    selectedBankKVAR = input.manualBankKVAR;
    bankModeLabel = 'Manual Standard Bank';
  } else if (input.bankMode === 'custom' && input.manualBankKVAR && input.manualBankKVAR > 0) {
    selectedBankKVAR = round2(input.manualBankKVAR);
    bankModeLabel = 'Custom Capacitor Bank';
  }

  if (selectedBankKVAR < rawRequiredKVAR - 0.01) {
    warnings.push(
      `Selected bank (${selectedBankKVAR} kVAr) is smaller than required compensation (${requiredKVAR} kVAr) — target PF ${safePF2} will not be reached at full load.`
    );
  }

  // ==========================================================================
  // 4. CAPACITOR & DETUNED REACTOR COMPATIBILITY (Computed before steps for effective output)
  // ==========================================================================
  const pDetune = input.detunedReactorPct / 100;
  const tuningFrequencyHz =
    pDetune > 0 ? round2(safeFreq / Math.sqrt(pDetune)) : null;

  const harmonicBlockedLabel =
    input.detunedReactorPct === 14
      ? 'Blocks 3rd harmonic (150 Hz) & above — tuned at ~134 Hz'
      : input.detunedReactorPct === 7
      ? 'Blocks 5th harmonic (250 Hz) & above — tuned at ~189 Hz'
      : input.detunedReactorPct === 5.67
      ? 'Blocks 5th harmonic (250 Hz) — tuned at ~210 Hz (confirm 3rd harmonic absent)'
      : 'Non-Detuned (0% reactor) — ONLY suitable for linear loads with confirmed THD-V < 3%';

  // Fundamental voltage across capacitor terminals with series reactor: V_c = V_sys / (1 - p)
  const rawOperatingCapV = pDetune > 0 ? safeV / (1 - pDetune) : safeV;
  const operatingVoltageAcrossCapV = round2(rawOperatingCapV);
  const safeCapRatedV =
    Number.isFinite(input.capacitorVoltageRatingV) && input.capacitorVoltageRatingV > 0
      ? input.capacitorVoltageRatingV
      : 480;

  // Effective reactive output at system voltage with reactor & capacitor voltage rating:
  // Q_eff = Q_nameplate * (V_sys / V_cap_rated)^2 / (1 - p)
  const voltageRatioSq = Math.pow(safeV / safeCapRatedV, 2);
  const effectiveOutputFactor = pDetune > 0 ? voltageRatioSq / (1 - pDetune) : voltageRatioSq;
  const effectiveBankOutputAtSupplyKVAR = round2(selectedBankKVAR * effectiveOutputFactor);

  // Recommend at least ~1.05x operating voltage margin for continuous operation (IEC 60831-1 allows 1.10 Un for 8h/24h)
  const minContinuousCapV = round2(rawOperatingCapV * 1.02);
  const voltageCompatibilityOk = safeCapRatedV >= minContinuousCapV;

  let voltageCompatibilityNote = '';
  if (!voltageCompatibilityOk) {
    voltageCompatibilityNote = `INCOMPATIBLE: Operating voltage across capacitor with ${input.detunedReactorPct}% reactor is ${operatingVoltageAcrossCapV} V, which exceeds or leaves no margin below selected ${safeCapRatedV} V capacitor rating. Select ≥ ${safeV >= 415 || input.detunedReactorPct === 14 ? 525 : 480} V rated capacitors and verify datasheet.`;
    warnings.push(voltageCompatibilityNote);
  } else {
    voltageCompatibilityNote = `Operating voltage across capacitor is ${operatingVoltageAcrossCapV} V (within ${safeCapRatedV} V rated capacitor voltage). Note: Effective reactive output at ${safeV} V is ${effectiveBankOutputAtSupplyKVAR} kVAr for ${selectedBankKVAR} kVAr nameplate @ ${safeCapRatedV} V — verify manufacturer rated output at ${safeV} V.`;
  }

  let harmonicStudyWarning = '';
  if (input.siteThdVoltagePct === null) {
    harmonicStudyWarning =
      'Harmonic Study Pending: Site THD-V / THD-I spectrum has not been entered. Measure site harmonics (IEEE 519) before finalizing reactor detuning % (7% vs 14%) and capacitor voltage rating.';
    missingDataList.push('Site harmonic distortion measurement (THD-V% & THD-I% per IEEE 519)');
  } else if (input.siteThdVoltagePct > 3 && input.detunedReactorPct === 0) {
    harmonicStudyWarning = `CRITICAL HARMONIC WARNING: Site THD-V = ${input.siteThdVoltagePct}% with 0% non-detuned capacitors risks parallel resonance and capacitor failure. Install 7% or 14% detuned reactors.`;
    warnings.push(harmonicStudyWarning);
  } else if (input.siteThdVoltagePct > 5 && input.detunedReactorPct === 5.67) {
    harmonicStudyWarning = `WARNING: Site THD-V = ${input.siteThdVoltagePct}% is elevated; 5.67% reactor may still pass significant 3rd/5th harmonic current. Verify 7% or 14% detuning via harmonic study.`;
    warnings.push(harmonicStudyWarning);
  } else {
    harmonicStudyWarning = `Entered Site THD-V = ${input.siteThdVoltagePct}%${input.siteThdCurrentPct !== null ? `, THD-I = ${input.siteThdCurrentPct}%` : ''}. Confirm harmonic order spectrum (3rd/5th/7th) and reactor linearity against manufacturer datasheet.`;
  }

  if (!input.datasheetVerified) {
    missingDataList.push('Manufacturer capacitor & detuned reactor datasheet compatibility sign-off');
  }

  const capReactorStatus: PfiVerificationStatus =
    !voltageCompatibilityOk || (input.siteThdVoltagePct !== null && input.siteThdVoltagePct > 3 && input.detunedReactorPct === 0)
      ? 'WARNING'
      : input.siteThdVoltagePct === null
      ? 'DATA REQUIRED'
      : input.datasheetVerified
      ? 'PASS'
      : 'REQUIRES ENGINEER VERIFICATION';

  // ==========================================================================
  // 3. INTELLIGENT APFC STEP SELECTION & LOW-LOAD OVERCOMPENSATION PROTECTION
  // ==========================================================================
  const defaultSteps = buildExactCapacitorSteps(selectedBankKVAR);
  const stepsKVAR =
    input.customStepsKVAR && input.customStepsKVAR.length > 0
      ? input.customStepsKVAR.filter((s) => Number.isFinite(s) && s > 0)
      : defaultSteps;

  const stepsSumKVAR = round2(stepsKVAR.reduce((acc, v) => acc + v, 0));
  const stepsSumMatchesBank = Math.abs(stepsSumKVAR - selectedBankKVAR) <= 0.01;
  if (!stepsSumMatchesBank) {
    warnings.push(
      `Custom capacitor steps sum (${stepsSumKVAR} kVAr) does NOT equal selected bank capacity (${selectedBankKVAR} kVAr). Adjust steps so they match exactly.`
    );
  }

  const smallestStepKVAR = stepsKVAR.length > 0 ? Math.min(...stepsKVAR) : 0;
  const stepsLabel =
    stepsKVAR.length > 0 ? `${stepsKVAR.join(' + ')} kVAr` : 'No Bank Required';

  // Simulation at selected load % (default 100%, user can test low load e.g. 15–30%)
  const simPct = Math.min(100, Math.max(5, Number.isFinite(input.simulationLoadPct) ? input.simulationLoadPct : 100));
  const simLoadKW = safeLoadKW * (simPct / 100);
  const simQBefore = simLoadKW * rawTanPhi1;
  // In Generator Mode, cap effective target PF at 0.95 lagging to protect alternator AVR stability
  const effectiveTargetPF =
    input.operatingMode === 'generator' ? Math.min(safePF2, 0.95) : safePF2;
  const effectiveTanTarget = Math.tan(Math.acos(effectiveTargetPF));
  const simQTarget = simLoadKW * effectiveTanTarget;
  const simRequiredKVAR = Math.max(0, simQBefore - simQTarget);

  const switched = selectStepsForLoad({
    stepsKVAR,
    reactiveDemandKVAR: simQBefore,
    requiredCompensationKVAR: simRequiredKVAR,
    preventLeadingPF: input.leadingPfProtectionEnabled,
    hysteresisPct: input.switchingHysteresisPct,
    manualOverrides: input.manualStepOverrides,
  });

  const simResultingQ = simQBefore - switched.switchedKVAR;
  const simResultingS = Math.hypot(simLoadKW, simResultingQ);
  const simResultingPF = simResultingS > 0 ? round3(simLoadKW / simResultingS) : 1;
  const simPfNature: 'Lagging' | 'Unity' | 'Leading' =
    simResultingQ < -0.05 ? 'Leading' : Math.abs(simResultingQ) <= 0.05 ? 'Unity' : 'Lagging';
  const simIsLeading = simPfNature === 'Leading';
  const simIsOvercompensated = simIsLeading || switched.switchedKVAR > simQBefore + 0.05;

  if (simIsLeading) {
    warnings.push(
      `OVERCOMPENSATION / LEADING PF DETECTED at ${simPct}% load: Switched ${switched.switchedKVAR} kVAr exceeds load reactive demand (${round2(simQBefore)} kVAr), resulting in ${simResultingPF} LEADING PF. Enable Leading PF Protection or reduce active steps.`
    );
  }

  const totalBankCurrentA = round2((selectedBankKVAR * 1000) / (phaseMult * safeV));

  const stepItems: CapacitorStepItem[] = stepsKVAR.map((stepKvar, idx) => {
    const stepCurrentA = round2((stepKvar * 1000) / (phaseMult * safeV));
    const stepContactorKvar = nextStandardRating(stepKvar, STANDARD_CAP_CONTACTOR_KVAR);
    const stepFuseA = nextStandardRating(stepCurrentA * 1.5, STANDARD_FUSE_RATINGS);
    const isOn = switched.onFlags[idx] ?? false;

    let switchReason = 'Standby (OFF) — not required at current load';
    if (input.manualStepOverrides) {
      switchReason = isOn ? 'Manual Override ON' : 'Manual Override OFF';
    } else if (isOn) {
      switchReason = `Auto ON — compensates ${round2(simRequiredKVAR)} kVAr demand at ${simPct}% load`;
    } else if (input.leadingPfProtectionEnabled && switched.switchedKVAR + stepKvar > simQBefore) {
      switchReason = 'Held OFF — Leading PF / Overcompensation Protection';
    }

    return {
      stepNumber: idx + 1,
      ratedKVAR: stepKvar,
      effectiveKVAR: round2(stepKvar * effectiveOutputFactor),
      ratedCurrentA: stepCurrentA,
      isOn,
      switchReason,
      preliminaryContactorSpec: `${stepContactorKvar} kVAr AC-6b Capacitor Duty Contactor (Prelim.)`,
      preliminaryBranchProtectionSpec: `${stepFuseA} A gG HRC Fuse / MCCB (1.5× I_step, Prelim.)`,
    };
  });

  // Built-in Low-Load Automatic Switching Check across 100%, 50%, 25%, 10% load
  const lowLoadCheck: LowLoadScenarioRow[] = [100, 50, 25, 10].map((pct) => {
    const p = safeLoadKW * (pct / 100);
    const qDem = p * rawTanPhi1;
    const qReq = Math.max(0, p * (rawTanPhi1 - effectiveTanTarget));
    const sw = selectStepsForLoad({
      stepsKVAR,
      reactiveDemandKVAR: qDem,
      requiredCompensationKVAR: qReq,
      preventLeadingPF: input.leadingPfProtectionEnabled,
      hysteresisPct: input.switchingHysteresisPct,
      manualOverrides: null,
    });
    const qNet = qDem - sw.switchedKVAR;
    const sNet = Math.hypot(p, qNet);
    const pfNet = sNet > 0 ? round3(p / sNet) : 1;
    const nature: 'Lagging' | 'Unity' | 'Leading' =
      qNet < -0.05 ? 'Leading' : Math.abs(qNet) <= 0.05 ? 'Unity' : 'Lagging';
    const over = nature === 'Leading';
    const activeStepsCount = sw.onFlags.filter(Boolean).length;

    let note = 'Balanced lagging compensation';
    let status: PfiVerificationStatus = 'PASS';
    if (over) {
      note = 'Overcompensated (Leading PF) — reduce smallest step size or enable Leading PF block';
      status = 'WARNING';
    } else if (activeStepsCount === 0 && qReq > 0 && smallestStepKVAR > qDem) {
      note = `All steps safely held OFF (smallest step ${smallestStepKVAR} kVAr > Q_load ${round2(qDem)} kVAr — prevents leading PF)`;
      status = 'PASS';
    } else if (pfNet < 0.95 && pct >= 25) {
      note = `Step resolution leaves PF = ${pfNet} lag (< 0.95) — consider smaller base step`;
      status = 'WARNING';
    }

    return {
      loadPercent: pct,
      activeLoadKW: round2(p),
      reactiveDemandKVAR: round2(qDem),
      requiredCompensationKVAR: round2(qReq),
      switchedOnKVAR: sw.switchedKVAR,
      activeStepsCount,
      resultingPF: pfNet,
      pfNature: nature,
      overcompensated: over,
      status,
      note,
    };
  });

  const bankStatus: PfiVerificationStatus =
    !stepsSumMatchesBank || simIsLeading || selectedBankKVAR < rawRequiredKVAR - 0.01
      ? 'WARNING'
      : input.datasheetVerified
      ? 'PASS'
      : 'REQUIRES ENGINEER VERIFICATION';

  // ==========================================================================
  // 5. ELECTRICAL PROTECTION & SAFETY CHECKS (Preliminary vs Final Verified)
  // ==========================================================================
  // IEC 60831-1 / IEC 61921: Capacitor feeder continuous overload factor >= 1.35x to 1.50x In
  const rawMainMccbMinA = totalBankCurrentA * 1.43;
  const mainMccbAmps =
    rawMainMccbMinA > 0 ? nextStandardRating(rawMainMccbMinA, STANDARD_BREAKER_RATINGS) : 16;
  const mainMccbPoles = input.phase === '3-phase' ? '3-Pole / 4-Pole' : '2-Pole';
  const mainMccbSpec = `${mainMccbAmps} A ${mainMccbPoles} MCCB (${input.faultLevelKA ? `Icu ≥ ${input.faultLevelKA} kA` : 'Icu/Ics DATA REQUIRED'})`;

  if (input.faultLevelKA === null || input.faultLevelKA <= 0) {
    missingDataList.push('Prospective short-circuit fault level (kA) at APFC busbar for MCCB Icu/Ics verification');
  }

  const maxStepKvar = stepsKVAR.length > 0 ? Math.max(...stepsKVAR) : 0;
  const maxStepCurrentA = round2((maxStepKvar * 1000) / (phaseMult * safeV));
  const maxStepContactor = nextStandardRating(maxStepKvar, STANDARD_CAP_CONTACTOR_KVAR);
  const maxStepFuseA = nextStandardRating(maxStepCurrentA * 1.5, STANDARD_FUSE_RATINGS);

  const protectionItems: ProtectionCheckItem[] = [
    {
      component: 'APFC Main Incoming MCCB',
      calculatedBasis: `I_bank = ${totalBankCurrentA} A × 1.43 (IEC 60831 harmonic/overvoltage factor) = ${round2(rawMainMccbMinA)} A`,
      preliminaryRecommendation: mainMccbSpec,
      verificationCategory: 'Preliminary Suggestion',
      status: input.faultLevelKA ? (input.datasheetVerified ? 'PASS' : 'REQUIRES ENGINEER VERIFICATION') : 'DATA REQUIRED',
      engineeringNote: 'Verify breaking capacity (Icu/Ics) against panel short-circuit study and thermal-magnetic pickup against capacitor inrush.',
    },
    {
      component: 'Capacitor Branch Fuse / MCCB (Per Step)',
      calculatedBasis: `Largest step ${maxStepKvar} kVAr = ${maxStepCurrentA} A × 1.50 = ${round2(maxStepCurrentA * 1.5)} A`,
      preliminaryRecommendation: `Individual gG HRC Fuse / MCCB per step (up to ${maxStepFuseA} A for ${maxStepKvar} kVAr step)`,
      verificationCategory: 'Preliminary Suggestion',
      status: input.datasheetVerified ? 'PASS' : 'REQUIRES ENGINEER VERIFICATION',
      engineeringNote: 'Each step MUST have dedicated short-circuit & overload branch protection matched to capacitor datasheet.',
    },
    {
      component: 'Capacitor Duty Contactor (AC-6b)',
      calculatedBasis: `Max step = ${maxStepKvar} kVAr (${maxStepCurrentA} A) with high switching inrush`,
      preliminaryRecommendation: `AC-6b Capacitor Duty Contactors with pre-insertion damping resistors (up to ${maxStepContactor} kVAr)`,
      verificationCategory: 'Preliminary Suggestion',
      status: input.datasheetVerified ? 'PASS' : 'REQUIRES ENGINEER VERIFICATION',
      engineeringNote: 'Do NOT use standard AC-3 motor contactors without manufacturer capacitor switching derating.',
    },
    {
      component: 'Discharge Resistors',
      calculatedBasis: `Configured discharge time = ${input.dischargeTimeSec} s (IEC 60831-1 limit: ≤ 50 V in 60 s)`,
      preliminaryRecommendation: `Built-in discharge resistors sized to discharge residual voltage ≤ 50 V within ${Math.min(60, input.dischargeTimeSec)} s`,
      verificationCategory: 'Requires Site / Datasheet Verification',
      status: input.dischargeTimeSec <= 60 ? 'REQUIRES ENGINEER VERIFICATION' : 'WARNING',
      engineeringNote: 'Never re-energize a capacitor step before complete discharge; verify APFC relay discharge lock-out timer.',
    },
    {
      component: 'Detuned Reactor Thermal Protection',
      calculatedBasis:
        input.detunedReactorPct > 0
          ? `${input.detunedReactorPct}% iron-core detuned reactor (${tuningFrequencyHz} Hz)`
          : 'Non-detuned bank (0% reactor)',
      preliminaryRecommendation:
        input.detunedReactorPct > 0
          ? 'Embedded thermal NC micro-switch (120–140°C) wired to trip step contactor / APFC alarm'
          : 'Not applicable (0% reactor) — verify harmonics are absent',
      verificationCategory: 'Requires Site / Datasheet Verification',
      status: input.detunedReactorPct > 0 ? 'REQUIRES ENGINEER VERIFICATION' : 'WARNING',
      engineeringNote: 'Reactor overheating is the primary indicator of unexpected site harmonic overload.',
    },
    {
      component: 'Overvoltage & Overcurrent Protection',
      calculatedBasis: `Supply ${safeV} V · Operating Cap V = ${operatingVoltageAcrossCapV} V vs Rated ${safeCapRatedV} V`,
      preliminaryRecommendation: 'APFC Relay Overvoltage trip (> 1.10 Un) + Overcurrent / THD-V alarm (> 1.30 In continuous IEC 60831-1 limit)',
      verificationCategory: 'Requires Site / Datasheet Verification',
      status: voltageCompatibilityOk ? 'REQUIRES ENGINEER VERIFICATION' : 'WARNING',
      engineeringNote: 'Program relay alarm & automatic step shed on overvoltage or high THD-V.',
    },
    {
      component: 'Capacitor Can & Panel Temperature Protection',
      calculatedBasis: `Ambient ${input.ambientTempC}°C · Cooling: ${input.panelVentilation === 'forced_fan' ? 'Thermostat Forced Fan' : 'Natural Ventilation'}`,
      preliminaryRecommendation: 'Panel thermostat + forced exhaust fan (start at 35°C, alarm/shed at 50°C; IEC 60831 Class D max 55°C)',
      verificationCategory: 'Requires Site / Datasheet Verification',
      status: input.ambientTempC > 45 || input.panelVentilation === 'natural' ? 'WARNING' : 'REQUIRES ENGINEER VERIFICATION',
      engineeringNote: 'High ambient temperatures inside Bangladesh electrical rooms drastically shorten capacitor film life without forced ventilation.',
    },
  ];

  if (input.ambientTempC > 45) {
    warnings.push(
      `High panel ambient temperature (${input.ambientTempC}°C): Capacitors must be derated and equipped with thermostat-controlled forced exhaust ventilation.`
    );
  }
  if (input.dischargeTimeSec > 60) {
    warnings.push(
      `Configured discharge time (${input.dischargeTimeSec} s) exceeds IEC 60831-1 standard 60 s limit for residual voltage ≤ 50 V.`
    );
  }

  const protectionStatus: PfiVerificationStatus = protectionItems.some((p) => p.status === 'WARNING')
    ? 'WARNING'
    : protectionItems.some((p) => p.status === 'DATA REQUIRED')
    ? 'DATA REQUIRED'
    : input.datasheetVerified
    ? 'PASS'
    : 'REQUIRES ENGINEER VERIFICATION';

  // ==========================================================================
  // 6. APFC RELAY & CT CONFIGURATION
  // ==========================================================================
  const recommendedCtPrimaryA = nextStandardRating(rawIBefore * 1.25, STANDARD_CT_PRIMARIES);
  const selectedCtPrimaryA =
    input.ctRatioPrimaryOverride && input.ctRatioPrimaryOverride > 0
      ? input.ctRatioPrimaryOverride
      : recommendedCtPrimaryA;
  const ctRatioLabel = `${selectedCtPrimaryA} / 5 A`;
  const ctLocationOk = input.ctLocation === 'main_incoming_upstream';

  if (!ctLocationOk) {
    warnings.push(
      'WRONG CT LOCATION: Placing the APFC CT on the load-only branch (downstream of APFC tap-off) prevents the relay from measuring capacitor current, causing hunting or overcompensation. Install CT upstream on the main incoming feeder.'
    );
  }
  if (!input.ctPolarityConfirmed) {
    missingDataList.push('Site verification of CT polarity (P1→Source, P2→Load, S1/S2 matched to APFC relay k/l)');
  }

  const requiredStages = stepsKVAR.length;
  const relayStagesAdequate = input.relayStages >= requiredStages;
  if (!relayStagesAdequate) {
    warnings.push(
      `Selected ${input.relayStages}-stage APFC relay has fewer outputs than the ${requiredStages} capacitor steps. Upgrade to a ${requiredStages <= 8 ? 8 : requiredStages <= 12 ? 12 : 14}-stage relay.`
    );
  }

  // Standard C/k sensitivity = I_smallest_step / CT_ratio (where CT_ratio = Primary / 5)
  const ctTurnsRatio = selectedCtPrimaryA / 5;
  const smallestStepCurrentA = (smallestStepKVAR * 1000) / (phaseMult * safeV);
  const calculatedCKSensitivity =
    ctTurnsRatio > 0 ? round3(smallestStepCurrentA / ctTurnsRatio) : 0.1;
  const activeCKSensitivity =
    input.switchingSensitivityCK && input.switchingSensitivityCK > 0
      ? input.switchingSensitivityCK
      : calculatedCKSensitivity;

  const ctPlacementExplanation =
    'CT MUST be installed upstream on the main incoming feeder (measuring Total Load + APFC Bank current) on the reference phase (typically L1/R) with correct polarity (P1 facing source/transformer, P2 facing load, S1→k, S2→l) and phase-to-phase voltage sensing on the other two phases (L2–L3) per relay manual. Incorrect CT location or reversed polarity causes wrong PF readings, relay hunting, or leading PF.';

  const operatingModeNote =
    input.operatingMode === 'generator'
      ? `GENERATOR MODE ACTIVE: Target PF is capped at ${effectiveTargetPF} lagging (or APFC steps locked out via ATS auxiliary contact) because leading power factor trips diesel generator AVR excitation and causes voltage instability.`
      : `UTILITY MODE (${safePF2} target): Automatic switching active across ${requiredStages} steps with ${input.minSwitchingDelaySec} s delay, ${input.dischargeTimeSec} s discharge lock-out, and leading PF protection ${input.leadingPfProtectionEnabled ? 'ENABLED' : 'DISABLED'}.`;

  const relayCtStatus: PfiVerificationStatus =
    !ctLocationOk || !relayStagesAdequate
      ? 'WARNING'
      : !input.ctPolarityConfirmed
      ? 'REQUIRES ENGINEER VERIFICATION'
      : 'PASS';

  // ==========================================================================
  // 8. OVERALL HONEST VERIFICATION STATUS (Never fake green PASS!)
  // ==========================================================================
  let verificationStatus: PfiVerificationStatus = 'REQUIRES ENGINEER VERIFICATION';
  let verificationReason =
    'Calculations verified, but equipment ratings remain preliminary until manufacturer datasheets, harmonic study, fault level, and site CT polarity are confirmed.';

  if (validationErrors.length > 0 || warnings.length > 0) {
    verificationStatus = 'WARNING';
    verificationReason = warnings[0] ?? validationErrors[0];
  } else if (missingDataList.length > 0) {
    verificationStatus =
      input.siteThdVoltagePct === null || input.faultLevelKA === null
        ? 'DATA REQUIRED'
        : 'REQUIRES ENGINEER VERIFICATION';
    verificationReason = `Pending site/engineering confirmation: ${missingDataList.slice(0, 2).join('; ')}.`;
  } else if (
    input.datasheetVerified &&
    input.ctPolarityConfirmed &&
    ctLocationOk &&
    relayStagesAdequate &&
    voltageCompatibilityOk &&
    !input.isDemoData
  ) {
    verificationStatus = 'PASS';
    verificationReason =
      'All electrical calculations, harmonic/fault parameters, datasheet checks, and CT polarity confirmations are complete.';
  } else if (input.isDemoData) {
    verificationStatus = 'REQUIRES ENGINEER VERIFICATION';
    verificationReason =
      'Demo dataset verified mathematically. Replace with site load, harmonic study, fault kA, and manufacturer datasheets before procurement.';
  }

  const formulaUsed =
    'Qc = P × [tan(cos⁻¹ PF₁) − tan(cos⁻¹ PF₂)]  |  S = P / PF  |  I = (kVA × 1000) / (√3 × V)';

  const formulaSteps = [
    `1. Existing PF₁ = ${safePF1} → φ₁ = ${round2((phi1 * 180) / Math.PI)}° → tan(φ₁) = ${round3(rawTanPhi1)} | Q_before = ${safeLoadKW} × ${round3(rawTanPhi1)} = ${round2(rawQBefore)} kVAr`,
    `2. Target PF₂ = ${safePF2} → φ₂ = ${round2((phi2 * 180) / Math.PI)}° → tan(φ₂) = ${round3(rawTanPhi2)} | Q_after = ${safeLoadKW} × ${round3(rawTanPhi2)} = ${round2(rawQAfter)} kVAr`,
    `3. Required Compensation Qc = ${safeLoadKW} × (${round3(rawTanPhi1)} − ${round3(rawTanPhi2)}) = ${requiredKVAR} kVAr (computed at full precision)`,
    `4. Apparent Power: S_before = ${safeLoadKW} / ${safePF1} = ${round2(rawSBefore)} kVA → S_after = ${safeLoadKW} / ${safePF2} = ${round2(rawSAfter)} kVA (kVA Saved = ${round2(rawKvaSaved)} kVA)`,
    `5. Line Current (${safeV} V, ${input.phase}): I_before = ${round2(rawIBefore)} A → I_after = ${round2(rawIAfter)} A (${currentReductionPct}% Reduction, −${round2(rawIReduction)} A)`,
    `6. Selected APFC Bank = ${selectedBankKVAR} kVAr (${stepsLabel}) · Capacitor Rated ${safeCapRatedV} V · ${input.detunedReactorPct}% Detuned Reactor (${tuningFrequencyHz ? `${tuningFrequencyHz} Hz` : 'None'})`,
    `7. Preliminary Protection & Relay: Main MCCB ${mainMccbAmps} A · CT ${ctRatioLabel} (Upstream) · ${input.relayStages}-Stage Relay (C/k = ${activeCKSensitivity})`,
  ];

  const recommendationEn = `Proposed ${selectedBankKVAR} kVAr automatic APFC bank (${stepsLabel}) improves PF from ${safePF1} to ${safePF2}, saving ${round2(rawKvaSaved)} kVA and achieving ${currentReductionPct}% line current reduction (${round2(rawIBefore)} A → ${round2(rawIAfter)} A). Final capacitor voltage (${safeCapRatedV} V), ${input.detunedReactorPct}% reactor pairing, MCCB breaking capacity, and CT polarity must be confirmed via manufacturer datasheets and site harmonic measurement.`;

  const recommendationBn = `${selectedBankKVAR} kVAr অটোমেটিক PFI/APFC প্যানেল (${stepsLabel}) ব্যবহার করলে পাওয়ার ফ্যাক্টর ${safePF1} থেকে ${safePF2}-এ উন্নীত হবে, ${round2(rawKvaSaved)} kVA সাশ্রয় হবে এবং কারেন্ট ${currentReductionPct}% কমবে (${round2(rawIBefore)} A → ${round2(rawIAfter)} A)। চূড়ান্ত ডিজাইনের আগে হারমোনিক স্টাডি, ডেটাশিট এবং CT পোলারিটি যাচাই করুন।`;

  return {
    input,
    generatedAtIso: new Date().toISOString(),
    isValid: validationErrors.length === 0,
    validationErrors,
    warnings,
    missingDataList,
    core: {
      loadKW: safeLoadKW,
      existingPF: safePF1,
      targetPF: safePF2,
      voltageV: safeV,
      phase: input.phase,
      phi1Deg: round2((phi1 * 180) / Math.PI),
      phi2Deg: round2((phi2 * 180) / Math.PI),
      tanPhi1: round3(rawTanPhi1),
      tanPhi2: round3(rawTanPhi2),
      qBeforeKVAR: round2(rawQBefore),
      qAfterKVAR: round2(rawQAfter),
      requiredKVAR,
      sBeforeKVA: round2(rawSBefore),
      sAfterKVA: round2(rawSAfter),
      kvaSaved: round2(rawKvaSaved),
      currentBeforeA: round2(rawIBefore),
      currentAfterA: round2(rawIAfter),
      currentReductionA: round2(rawIReduction),
      currentReductionPct,
      currentReductionDisplay: `${currentReductionPct}% Reduction`,
    },
    bank: {
      autoStandardBankKVAR,
      selectedBankKVAR,
      bankModeLabel,
      totalBankCurrentA,
      stepsKVAR,
      stepsSumKVAR,
      stepsSumMatchesBank,
      stepsLabel,
      smallestStepKVAR,
      stepItems,
      switchingControl: {
        simulationLoadPct: simPct,
        simulatedLoadKW: round2(simLoadKW),
        simulatedReactiveBeforeKVAR: round2(simQBefore),
        simulatedRequiredKVAR: round2(simRequiredKVAR),
        switchedOnKVAR: switched.switchedKVAR,
        switchedOnStepsCount: switched.onFlags.filter(Boolean).length,
        resultingReactiveKVAR: round2(simResultingQ),
        resultingPF: simResultingPF,
        pfNature: simPfNature,
        isOvercompensated: simIsOvercompensated,
        isLeadingPF: simIsLeading,
        minSwitchingDelaySec: input.minSwitchingDelaySec,
        dischargeTimeSec: input.dischargeTimeSec,
        switchingHysteresisPct: input.switchingHysteresisPct,
        leadingPfProtectionEnabled: input.leadingPfProtectionEnabled,
        overcompensationTripEnabled: input.overcompensationTripEnabled,
        controlNote: simIsLeading
          ? `WARNING: ${switched.switchedKVAR} kVAr ON at ${simPct}% load causes Leading PF (${simResultingPF}). Automatic leading-PF protection should block excess steps.`
          : `At ${simPct}% load (${round2(simLoadKW)} kW), APFC switches ${switched.onFlags.filter(Boolean).length}/${stepsKVAR.length} step(s) ON (${switched.switchedKVAR} kVAr) → Achieved PF = ${simResultingPF} (${simPfNature}). Steps are NOT continuously ON.`,
      },
      lowLoadCheck,
      status: bankStatus,
    },
    capacitorReactor: {
      capacitorVoltageRatingV: safeCapRatedV,
      supplyVoltageV: safeV,
      detunedReactorPct: input.detunedReactorPct,
      tuningFrequencyHz,
      harmonicBlockedLabel,
      operatingVoltageAcrossCapV,
      effectiveBankOutputAtSupplyKVAR,
      voltageCompatibilityOk,
      voltageCompatibilityNote,
      siteThdVoltagePct: input.siteThdVoltagePct,
      siteThdCurrentPct: input.siteThdCurrentPct,
      harmonicStudyWarning,
      datasheetVerificationNote: input.datasheetVerified
        ? 'Manufacturer capacitor & reactor datasheet compatibility marked verified.'
        : 'Preliminary selection only — verify capacitor voltage rating, effective kVAr at supply voltage, and reactor linearity from manufacturer datasheet (EPCOS / Schneider / ABB / Ducati).',
      status: capReactorStatus,
    },
    protection: {
      mainMccbAmps,
      mainMccbSpec,
      faultLevelKA: input.faultLevelKA,
      items: protectionItems,
      status: protectionStatus,
    },
    relayCt: {
      recommendedCtPrimaryA,
      selectedCtPrimaryA,
      ctRatioLabel,
      ctAccuracyAndBurden: 'Class 0.5 / 1.0, 5–10 VA (dedicated APFC sensing core)',
      ctLocation: input.ctLocation,
      ctLocationLabel:
        input.ctLocation === 'main_incoming_upstream'
          ? 'Main Incoming Feeder (Upstream of Load + APFC)'
          : 'Load Branch Only (INCORRECT — Downstream of APFC)',
      ctLocationOk,
      ctPolarityConfirmed: input.ctPolarityConfirmed,
      ctPlacementExplanation,
      relayStages: input.relayStages,
      requiredStages,
      relayStagesAdequate,
      targetPfSetting: effectiveTargetPF,
      calculatedCKSensitivity,
      activeCKSensitivity,
      operatingMode: input.operatingMode,
      operatingModeNote,
      status: relayCtStatus,
    },
    verificationStatus,
    verificationReason,
    formulaUsed,
    formulaSteps,
    recommendationEn,
    recommendationBn,
  };
}
