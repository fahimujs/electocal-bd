import {
  STANDARD_GENERATOR_KVA,
  STANDARD_PFI_KVAR,
  STANDARD_TRANSFORMER_KVA,
} from '../data/bnbcData';
import { BuildingType, ConductorType } from '../types/electrical';
import {
  SQRT3,
  buildCapacitorSteps,
  nextStandardRating,
  round2,
  round3,
} from './calculations';

// ============================================================================
// STANDARD CLASSIFICATIONS & HONEST ENGINEERING STATUSES (Sections 2 & 13)
// ============================================================================
export type RequirementClassification =
  | 'Mandatory Standard Requirement'
  | 'Engineering Assumption'
  | 'Preliminary Recommendation'
  | 'Requires Site / Manufacturer Verification';

export type EngineeringStatus =
  | 'PASS'
  | 'WARNING'
  | 'DATA REQUIRED'
  | 'FAIL'
  | 'REQUIRES ENGINEER VERIFICATION';

export type BangladeshUtility = 'DESCO' | 'DPDC' | 'NESCO' | 'BREB' | 'WZPDCL' | 'BPDB';
export type RmuWays = 2 | 3 | 4;
export type RmuTransformerFeederType = 'VCB' | 'LBS_FUSE';
export type BusbarArrangement = 'vertical_edgewise' | 'horizontal_flat';
export type BusbarVentilation = 'naturally_ventilated' | 'sealed_ip54';
export type CableInsulation = 'XLPE' | 'PVC';
export type CableCoreType = 'single_core' | 'multi_core';
export type CableInstallMethod = 'tray_air' | 'trefoil_trench' | 'conduit_duct';
export type GenRatingMode = 'standby' | 'prime';
export type GenMotorStarter = 'dol' | 'star_delta' | 'soft_starter' | 'vfd';
export type ProjectDesignMargin = 1.0 | 1.2 | 1.25 | 1.3;

export interface EquipmentManufacturerMeta {
  transformerMakeModel: string;
  htSwitchgearMakeModel: string;
  ltAcbMakeModel: string;
  cableMakeModel: string;
  generatorMakeModel: string;
  apfcMakeModel: string;
}

export interface SubstationDesignInput {
  // 0. Project Metadata & Demo Flag (Section 14)
  isDemoData: boolean;
  projectName: string;
  buildingType: BuildingType;
  revisionNumber: string;
  preparedBy: string;

  // 1. Load & Demand (Section 1)
  connectedLoadKW: number;
  demandFactor: number;
  maxDemandKW: number;
  initialPF: number;
  targetPF: number;

  // Unified Voltage & Supply (Strictly consistent — never mix 400V and 415V)
  htVoltageKV: number;
  ltVoltageV: 415 | 400;
  frequencyHz: number;
  utilityName: BangladeshUtility;

  // 2. Transformer Sizing & Parameters
  transformerLoadingLimitPct: number; // e.g., 80% (configurable — never falsely called mandatory BNBC)
  transformerPfBasis?: 'before_pfi' | 'after_pfi'; // Explicitly disclosed PF basis for kVA sizing (default: before_pfi)
  projectDesignMargin: ProjectDesignMargin; // Optional 1.00 / 1.20 / 1.25 / 1.30 shown SEPARATELY from 80% loading
  manualTransformerKVA: number | null; // null = auto select standard rating
  loadingCriterionSource: string;
  transformerImpedancePct: number; // %Z (assumed until test sheet verified)
  transformerCooling: 'ONAN' | 'AN (Dry-Type)';
  vectorGroup: 'Dyn11' | 'Dyn5' | 'Yyn0';

  // 3 & 4. HT Switchgear, RMU & Metering
  htVcbBreakingKA: number; // e.g. 25 kA proposed
  rmuWays: RmuWays;
  rmuTransformerFeederType: RmuTransformerFeederType;

  // 5. LT Main ACB & Selectivity
  acbBreakingKA: number; // 0 = auto propose (50/65 kA)
  acbManualTripIrA: number | null; // null = coordinated auto Ir
  largestDownstreamMccbA: number; // for selectivity ratio verification

  // 6. Short-Circuit Study (IEC 60909)
  upstreamFaultMVA: number; // 0 = missing / DATA REQUIRED
  faultDataConfirmed: boolean; // true only when official utility fault letter is entered
  motorContributionTotalKW: number; // total running motor load contributing to LV fault
  faultClearingTimeS: number; // e.g., 1.0 s for busbar/cable/earth thermal check

  // 7. APFC / PFI Capacitor Bank
  apfcDetunedPct: 0 | 7 | 14;
  siteThdVoltagePct: number | null; // null = harmonic study not yet performed

  // 8. Busbar (Copper & Aluminium)
  busbarMaterial: ConductorType;
  busbarAmbientC: number;
  busbarTempRiseC: number;
  busbarArrangement: BusbarArrangement;
  busbarVentilation: BusbarVentilation;
  busbarSpacingMm: number;

  // 9. Diesel Generator (Prime & Standby strictly separated!)
  genRatingMode: GenRatingMode; // primary intended operation
  genStandbyKVA: number;
  genPrimeKVA: number;
  genPF: number;
  genEssentialLoadKW: number;
  genLargestMotorKW: number;
  genMotorStarter: GenMotorStarter;
  genDeratingPct: number;
  genXdDoublePrime: number; // subtransient reactance pu (default 0.15)
  genFirstStepLoadPct: number; // % of essential load picked up in step 1

  // 10. LT Main Feeder Cable
  cableMaterial: ConductorType;
  cableInsulation: CableInsulation;
  cableCore: CableCoreType;
  cableLengthM: number; // one-way length in meters
  cableInstallMethod: CableInstallMethod;
  cableAmbientC: number;
  cableGroupingFactor: number;
  cableOtherFactor: number;
  cableParallelRuns: number; // 0 = auto
  cableHarmonicNeutralPct: 100 | 130; // 100% standard or 130% high 3rd harmonic non-linear load

  // 11. Earthing & Grounding
  earthTargetOhm: number;
  soilResistivityOhmM: number;
  earthRodLengthM: number;
  earthRodDiameterMm: number;
  earthRodSpacingM: number;
  earthRodCountOverride: number; // 0 = auto estimate
  earthGridAreaSqM: number;
  earthMeasuredOhm: number | null; // null = not yet measured with earth tester

  // 14. Equipment Manufacturer & Model Schedule
  manufacturers: EquipmentManufacturerMeta;
}

export const DEFAULT_SUBSTATION_INPUT: SubstationDesignInput = {
  isDemoData: true,
  projectName: 'Mirpur 10-Story Commercial Complex Substation (DEMO)',
  buildingType: 'Commercial',
  revisionNumber: 'Rev 0 (Preliminary)',
  preparedBy: 'Student / Design Engineer',

  connectedLoadKW: 425,
  demandFactor: 0.8,
  maxDemandKW: 340,
  initialPF: 0.85,
  targetPF: 0.98,

  htVoltageKV: 11,
  ltVoltageV: 415,
  frequencyHz: 50,
  utilityName: 'DESCO',

  transformerLoadingLimitPct: 80,
  projectDesignMargin: 1.0,
  manualTransformerKVA: null,
  loadingCriterionSource:
    'Configurable Project / Utility Design Guideline (NOT automatically a mandatory BNBC 2020 clause)',
  transformerImpedancePct: 6,
  transformerCooling: 'ONAN',
  vectorGroup: 'Dyn11',

  htVcbBreakingKA: 25,
  rmuWays: 3,
  rmuTransformerFeederType: 'VCB',

  acbBreakingKA: 50,
  acbManualTripIrA: null,
  largestDownstreamMccbA: 250,

  upstreamFaultMVA: 250,
  faultDataConfirmed: false,
  motorContributionTotalKW: 45,
  faultClearingTimeS: 1.0,

  apfcDetunedPct: 7,
  siteThdVoltagePct: null,

  busbarMaterial: 'Cu',
  busbarAmbientC: 40,
  busbarTempRiseC: 45,
  busbarArrangement: 'vertical_edgewise',
  busbarVentilation: 'naturally_ventilated',
  busbarSpacingMm: 10,

  genRatingMode: 'standby',
  genStandbyKVA: 0,
  genPrimeKVA: 0,
  genPF: 0.8,
  genEssentialLoadKW: 0,
  genLargestMotorKW: 22,
  genMotorStarter: 'star_delta',
  genDeratingPct: 5,
  genXdDoublePrime: 0.15,
  genFirstStepLoadPct: 55,

  cableMaterial: 'Cu',
  cableInsulation: 'XLPE',
  cableCore: 'single_core',
  cableLengthM: 15,
  cableInstallMethod: 'tray_air',
  cableAmbientC: 40,
  cableGroupingFactor: 0.85,
  cableOtherFactor: 1.0,
  cableParallelRuns: 0,
  cableHarmonicNeutralPct: 100,

  earthTargetOhm: 1.0,
  soilResistivityOhmM: 35,
  earthRodLengthM: 3.0,
  earthRodDiameterMm: 16,
  earthRodSpacingM: 6.0,
  earthRodCountOverride: 0,
  earthGridAreaSqM: 48,
  earthMeasuredOhm: null,

  manufacturers: {
    transformerMakeModel: 'To be confirmed (e.g. Energypac / ABB / Siemens)',
    htSwitchgearMakeModel: 'To be confirmed (e.g. Schneider SM6 / ABB SafeRing)',
    ltAcbMakeModel: 'To be confirmed (e.g. Schneider Masterpact / ABB Emax 2)',
    cableMakeModel: 'To be confirmed (e.g. BRB / BBS / Paradise XLPE)',
    generatorMakeModel: 'To be confirmed (e.g. Perkins / Cummins / Caterpillar)',
    apfcMakeModel: 'To be confirmed (e.g. EPCOS / Schneider VarPlus + 7% Reactor)',
  },
};

// ============================================================================
// IEC 60364-5-52 REFERENCE CABLE AMPACITY TABLE (Perforated Tray, 30°C Air)
// Clearly cited reference table — verify final design against BRB/BBS/Paradise datasheet
// ============================================================================
export interface SubstationCableRow {
  sizeMm2: number;
  cuXlpe1CoreTrayA: number;
  cuPvc1CoreTrayA: number;
  alXlpe1CoreTrayA: number;
  alPvc1CoreTrayA: number;
  cuResistanceOhmPerKm: number; // at 20°C (for SC) / scaled for VD
  alResistanceOhmPerKm: number;
  reactanceOhmPerKm: number;
}

export const IEC_60364_SUBSTATION_CABLE_TABLE: SubstationCableRow[] = [
  { sizeMm2: 35, cuXlpe1CoreTrayA: 169, cuPvc1CoreTrayA: 137, alXlpe1CoreTrayA: 131, alPvc1CoreTrayA: 107, cuResistanceOhmPerKm: 0.524, alResistanceOhmPerKm: 0.868, reactanceOhmPerKm: 0.080 },
  { sizeMm2: 50, cuXlpe1CoreTrayA: 207, cuPvc1CoreTrayA: 167, alXlpe1CoreTrayA: 160, alPvc1CoreTrayA: 130, cuResistanceOhmPerKm: 0.387, alResistanceOhmPerKm: 0.641, reactanceOhmPerKm: 0.078 },
  { sizeMm2: 70, cuXlpe1CoreTrayA: 268, cuPvc1CoreTrayA: 216, alXlpe1CoreTrayA: 208, alPvc1CoreTrayA: 168, cuResistanceOhmPerKm: 0.268, alResistanceOhmPerKm: 0.443, reactanceOhmPerKm: 0.076 },
  { sizeMm2: 95, cuXlpe1CoreTrayA: 328, cuPvc1CoreTrayA: 264, alXlpe1CoreTrayA: 255, alPvc1CoreTrayA: 205, cuResistanceOhmPerKm: 0.193, alResistanceOhmPerKm: 0.320, reactanceOhmPerKm: 0.075 },
  { sizeMm2: 120, cuXlpe1CoreTrayA: 383, cuPvc1CoreTrayA: 308, alXlpe1CoreTrayA: 298, alPvc1CoreTrayA: 239, cuResistanceOhmPerKm: 0.153, alResistanceOhmPerKm: 0.253, reactanceOhmPerKm: 0.074 },
  { sizeMm2: 150, cuXlpe1CoreTrayA: 444, cuPvc1CoreTrayA: 356, alXlpe1CoreTrayA: 345, alPvc1CoreTrayA: 277, cuResistanceOhmPerKm: 0.124, alResistanceOhmPerKm: 0.206, reactanceOhmPerKm: 0.073 },
  { sizeMm2: 185, cuXlpe1CoreTrayA: 510, cuPvc1CoreTrayA: 409, alXlpe1CoreTrayA: 396, alPvc1CoreTrayA: 318, cuResistanceOhmPerKm: 0.0991, alResistanceOhmPerKm: 0.164, reactanceOhmPerKm: 0.072 },
  { sizeMm2: 240, cuXlpe1CoreTrayA: 607, cuPvc1CoreTrayA: 485, alXlpe1CoreTrayA: 472, alPvc1CoreTrayA: 377, cuResistanceOhmPerKm: 0.0754, alResistanceOhmPerKm: 0.125, reactanceOhmPerKm: 0.071 },
  { sizeMm2: 300, cuXlpe1CoreTrayA: 703, cuPvc1CoreTrayA: 561, alXlpe1CoreTrayA: 547, alPvc1CoreTrayA: 437, cuResistanceOhmPerKm: 0.0601, alResistanceOhmPerKm: 0.100, reactanceOhmPerKm: 0.070 },
  { sizeMm2: 400, cuXlpe1CoreTrayA: 823, cuPvc1CoreTrayA: 656, alXlpe1CoreTrayA: 641, alPvc1CoreTrayA: 511, cuResistanceOhmPerKm: 0.0470, alResistanceOhmPerKm: 0.0778, reactanceOhmPerKm: 0.069 },
];

const STANDARD_ECC_SIZES = [16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300, 400];

// Standard DIN 43671 single-bar base AC 50Hz ampacity (35°C ambient, 30K rise -> 65°C, painted vertical)
interface StandardBarOption {
  widthMm: number;
  thicknessMm: number;
  barsPerPhase: number;
  cuSingleBaseA: number;
  alSingleBaseA: number;
}

const STANDARD_BUSBAR_OPTIONS: StandardBarOption[] = [
  { widthMm: 30, thicknessMm: 10, barsPerPhase: 1, cuSingleBaseA: 679, alSingleBaseA: 526 },
  { widthMm: 40, thicknessMm: 10, barsPerPhase: 1, cuSingleBaseA: 865, alSingleBaseA: 670 },
  { widthMm: 50, thicknessMm: 10, barsPerPhase: 1, cuSingleBaseA: 1050, alSingleBaseA: 817 },
  { widthMm: 60, thicknessMm: 10, barsPerPhase: 1, cuSingleBaseA: 1230, alSingleBaseA: 960 },
  { widthMm: 50, thicknessMm: 10, barsPerPhase: 2, cuSingleBaseA: 1050, alSingleBaseA: 817 },
  { widthMm: 80, thicknessMm: 10, barsPerPhase: 2, cuSingleBaseA: 1590, alSingleBaseA: 1240 },
  { widthMm: 100, thicknessMm: 10, barsPerPhase: 2, cuSingleBaseA: 1940, alSingleBaseA: 1520 },
  { widthMm: 100, thicknessMm: 10, barsPerPhase: 3, cuSingleBaseA: 1940, alSingleBaseA: 1520 },
  { widthMm: 100, thicknessMm: 10, barsPerPhase: 4, cuSingleBaseA: 1940, alSingleBaseA: 1520 },
];

// ============================================================================
// REPORT TYPES
// ============================================================================
export interface EquipmentAuditItem {
  equipment: string;
  calculatedValue: string;
  selectedRating: string;
  selectionReason: string;
  classification: RequirementClassification;
  status: EngineeringStatus;
  additionalDataRequired: string;
}

export interface CalculationBlock {
  id: string;
  title: string;
  formula: string;
  inputValues: string;
  steps: string[];
  finalResult: string;
  unit: string;
  selectedStandardRating: string;
  classification: RequirementClassification;
  status: EngineeringStatus;
  engineeringNotes: string;
}

export interface BusbarAuditSpec {
  material: ConductorType;
  configuration: string;
  barsPerPhase: number;
  widthMm: number;
  thicknessMm: number;
  areaPerPhaseMm2: number;
  baseSingleBarAmpacityA: number;
  parallelFactor: number;
  tempFactor: number;
  orientationFactor: number;
  ventilationFactor: number;
  verifiedContinuousAmpacityA: number;
  ambientC: number;
  tempRiseC: number;
  maxOperatingTempC: number;
  spacingMm: number;
  arrangementLabel: string;
  ventilationLabel: string;
  minThermalScAreaMm2: number;
  thermalScPass: boolean;
  ampacityPass: boolean;
  electrodynamicForceNPerM: number;
  neutralBusbarSpec: string;
  earthBusbarSpec: string;
  selectionReason: string;
  classification: RequirementClassification;
  status: EngineeringStatus;
}

export interface SubstationValidationIssue {
  severity: 'error' | 'warning' | 'missing';
  field: string;
  message: string;
}

export interface SectionSummaryHeader {
  id: string;
  num: string;
  title: string;
  mainResult: string;
  importantRating: string;
  status: EngineeringStatus;
  classification: RequirementClassification;
  oneLineReason: string;
}

export interface SubstationDesignReport {
  input: SubstationDesignInput;
  generatedAtIso: string;
  overallStatus: EngineeringStatus;
  overallStatusReason: string;
  validationIssues: SubstationValidationIssue[];
  missingDataList: string[];
  warnings: string[];

  // 0. 50 kW Utility LT vs HT Substation Threshold (Bangladesh DISCO practice)
  substationRequired: boolean;
  ltSupplyNotice: string | null;
  utilityApprovalChecklist: {
    item: string;
    details: string;
    status: string;
  }[];

  // 1. Transformer & Load Calculation
  transformer: {
    connectedLoadKW: number;
    demandFactor: number;
    maxDemandKW: number;
    pfBasis: 'before_pfi' | 'after_pfi';
    pfUsedForSizing: number;
    apparentPowerBeforePfiKVA: number;
    apparentPowerAfterPfiKVA: number;
    pfBasisDisclosure: string;
    substitutedKvaFormula: string;
    apparentPowerKVA: number;
    loadingLimitPct: number;
    requiredAtLoadingLimitKVA: number;
    projectDesignMargin: ProjectDesignMargin;
    requiredWithProjectMarginKVA: number;
    marginComparison: { margin: number; requiredKVA: number }[];
    governingRequiredKVA: number;
    selectedKVA: number;
    isManualSelection: boolean;
    actualLoadingPct: number;
    spareCapacityKVA: number;
    spareCapacityKW: number;
    spareCapacityPct: number;
    futureExpansionBeforeLimitPct: number;
    loadingCriterionSource: string;
    primaryVoltageKV: number;
    secondaryVoltageV: 415 | 400;
    phase: '3-Phase';
    frequencyHz: number;
    vectorGroup: string;
    cooling: string;
    impedancePct: number;
    htFullLoadCurrentA: number;
    htActualLoadCurrentA: number;
    ltFullLoadCurrentA: number;
    ltActualLoadCurrentA: number;
    inrushCurrentHtRangeA: string;
    classification: RequirementClassification;
    status: EngineeringStatus;
    oneLineReason: string;
  };

  // 3. HT Switchgear & Protection
  htSystem: {
    htFaultCurrentKA: number | null;
    vcbBreakingPass: boolean | null;
    items: EquipmentAuditItem[];
    classification: RequirementClassification;
    status: EngineeringStatus;
    oneLineReason: string;
  };

  // 4. RMU & HT Metering
  rmu: {
    ratedVoltageKV: number;
    ratedCurrentA: number;
    ways: RmuWays;
    ringLbsCount: number;
    transformerFeederCount: number;
    incomingFeederConfig: string;
    transformerFeederConfig: string;
    ringMainConfig: string;
    vcbBreakingCapacityKA: string;
    lbsBreakingNote: string;
    shortTimeWithstand: string;
    utilityDataRequired: string;
    classification: RequirementClassification;
    status: EngineeringStatus;
    oneLineReason: string;
  };

  metering: {
    htCtRatio: string;
    htCtAccuracyAndBurden: string;
    htPtRatio: string;
    htPtAccuracyAndBurden: string;
    ltCtRatio: string;
    ltCtAccuracyAndBurden: string;
    meterType: string;
    meterAccuracyClass: string;
    meteringConnection: string;
    ratioDistinctionNote: string;
    classification: RequirementClassification;
    status: EngineeringStatus;
  };

  // 5. LT Main ACB & Protection
  acb: {
    ltFullLoadCurrentA: number;
    ltActualLoadCurrentA: number;
    frameRatingA: number;
    ratedOperationalCurrentA: number;
    longTimeSettingIrA: number;
    longTimeMultiplierOfFrame: number;
    isManualTripIr: boolean;
    shortTimeSettingRange: string;
    instantaneousSettingNote: string;
    earthFaultSettingRange: string;
    icuAndIcsKA: string;
    breakingCapacityKA: number;
    breakingCapacityPass: boolean;
    poles: '4-Pole (TPN)';
    mountingType: 'Draw-out (Withdrawable) Type';
    exceedsCableCapacity: boolean;
    exceedsBusbarCapacity: boolean;
    downstreamMccbA: number;
    selectivityRatio: number;
    selectivityPass: boolean;
    suitabilityAudit: string;
    coordinationNote: string;
    classification: RequirementClassification;
    status: EngineeringStatus;
    oneLineReason: string;
  };

  // 6. IEC 60909 Short-Circuit Study
  shortCircuit: {
    methodBasis: string;
    ltVoltageV: 415 | 400;
    cMaxFactor: number;
    kTFactor: number;
    transformerImpedancePct: number;
    upstreamFaultMVA: number;
    faultDataConfirmed: boolean;
    zSourceOhm: number;
    zTransformerOhm: number;
    zCableOhm: number;
    motorContributionKA: number;
    terminalIscWithoutMotorKA: number;
    terminalIscKA: number; // Consistent IEC 60909 I''k3 at transformer LT terminals
    panelEndIscKA: number; // Consistent IEC 60909 I''k3 at LT main panel
    rxRatioTerminal: number;
    kappaTerminal: number;
    peakFaultTerminalKA: number;
    rxRatioPanel: number;
    kappaPanel: number;
    peakFaultPanelKA: number;
    thermalWithstandTimeS: number;
    governingLtIscKA: number;
    simpleTransformerIscKA: number;
    simpleTransformerIscFormula: string;
    iecVsSimpleDifferenceNote: string;
    htProspectiveIscKA: number | null;
    assumptions: string[];
    missingData: string[];
    equipmentChecks: {
      equipment: string;
      faultDuty: string;
      proposedRating: string;
      status: EngineeringStatus;
      note: string;
    }[];
    classification: RequirementClassification;
    status: EngineeringStatus;
    oneLineReason: string;
  };

  // 7. APFC / PFI Capacitor Bank
  apfc: {
    activePowerKW: number;
    initialPF: number;
    targetPF: number;
    tanPhi1: number;
    tanPhi2: number;
    requiredKVAR: number;
    selectedBankKVAR: number;
    capacitorCurrentA: number;
    stepCount: number;
    individualStepsKVAR: number[];
    stepsDisplay: string;
    capacitorVoltageRatingV: number;
    minRequiredCapVoltageV: number;
    detunedPct: 0 | 7 | 14;
    detunedReactorSpec: string;
    harmonicAnalysisNote: string;
    kvaBefore: number;
    kvaAfter: number;
    ltCurrentBeforeA: number;
    ltCurrentAfterA: number;
    currentReductionA: number;
    currentReductionPct: number;
    classification: RequirementClassification;
    status: EngineeringStatus;
    oneLineReason: string;
  };

  // 8. Copper & Aluminium Busbar
  busbar: {
    selected: BusbarAuditSpec;
    copperAudit: BusbarAuditSpec;
    aluminiumAudit: BusbarAuditSpec;
    oneLineReason: string;
  };

  // 9. Diesel Generator Sizing (Prime vs Standby Strictly Separated!)
  generator: {
    notConfigured: boolean;
    autoSizedFromEssentialLoad: boolean;
    intendedMode: GenRatingMode;
    standbyKVA: number;
    primeKVA: number;
    genPF: number;
    deratingPct: number;
    essentialLoadKW: number;
    generatorVoltageV: 415 | 400;

    // Standby Metrics
    standbyRatedKW: number;
    standbyDeratedKW: number;
    standbyLoadingNameplatePct: number;
    standbyLoadingDeratedPct: number;
    standbyCurrentA: number;

    // Prime Metrics
    primeRatedKW: number;
    primeDeratedKW: number;
    primeLoadingNameplatePct: number;
    primeLoadingDeratedPct: number;
    primeCurrentA: number;

    // Motor Starting & Load Step
    largestMotorKW: number;
    motorStarterLabel: string;
    motorStartingCurrentA: number;
    motorStartingKVA: number;
    xdDoublePrime: number;
    estimatedVDropOnPrimePct: number;
    estimatedVDropOnStandbyPct: number;
    firstStepLoadKW: number;
    firstStepPctOfPrime: number;
    firstStepAcceptable: boolean;

    // Suitability Verdicts
    suitableForContinuousPrime: boolean;
    suitableForEmergencyStandby: boolean;
    generatorAcbSpec: string;
    atsRatingSpec: string;
    decrementCurveNote: string;
    suitabilitySummary: string;
    classification: RequirementClassification;
    status: EngineeringStatus;
    oneLineReason: string;
  };

  // 10. LT Main Feeder Cable
  cable: {
    referenceTableSource: string;
    material: ConductorType;
    insulation: CableInsulation;
    coreType: CableCoreType;
    installMethodLabel: string;
    lengthM: number;
    ambientC: number;
    tempDerating: number;
    installDerating: number;
    groupingDerating: number;
    otherDerating: number;
    totalDerating: number;
    sizeMm2PerRun: number;
    parallelRuns: number;
    perRunBaseAmpacityA: number;
    totalDeratedAmpacityA: number; // Exact: base * kt * ki * kg * ko * runs
    formulaConsistencyVerified: boolean;
    designCurrentA: number; // ACB Ir (or >= Tx FLC)
    ibCurrentA: number; // Actual operating load current
    ampacityPass: boolean; // Ib <= In(Ir) <= Iz
    voltageDropAtActualV: number;
    voltageDropAtActualPct: number;
    voltageDropAtFlcV: number;
    voltageDropAtFlcPct: number;
    voltageDropPass: boolean;
    kFactorCable: number;
    minScAreaMm2: number;
    totalPhaseAreaMm2: number;
    shortCircuitWithstandPass: boolean;
    harmonicNeutralPct: 100 | 130;
    neutralConductorSpec: string;
    eccTable54_2Mm2: number;
    eccAdiabaticMm2: number;
    eccSelectedMm2: number;
    earthConductorSpec: string;
    parallelComplianceChecklist: string[];
    cableDesignation: string;
    classification: RequirementClassification;
    status: EngineeringStatus;
    oneLineReason: string;
    verificationNote: string;
  };

  // 11. Earthing & Grounding
  earthing: {
    targetOhm: number;
    targetClassification: string;
    soilResistivityOhmM: number;
    rodLengthM: number;
    rodDiameterMm: number;
    rodSpacingM: number;
    gridAreaSqM: number;
    singleRodResistanceOhm: number;
    rodCount: number;
    mutualCouplingFactor: number;
    estimatedRodsOnlyOhm: number;
    estimatedGridPlusRodsOhm: number;
    measuredResistanceOhm: number | null;
    earthConductorMinAreaMm2: number;
    recommendedGridConductor: string;
    subsystems: {
      subsystem: string;
      specification: string;
      classification: RequirementClassification;
      status: EngineeringStatus;
    }[];
    stepAndTouchNote: string;
    pitGuaranteeDisclaimer: string;
    classification: RequirementClassification;
    status: EngineeringStatus;
    oneLineReason: string;
  };

  // 2. BNBC 2020 & IEC Standards Matrix
  standardsMatrix: {
    utilityName: BangladeshUtility;
    items: {
      topic: string;
      standardRef: string;
      classification: RequirementClassification;
      status: EngineeringStatus;
      details: string;
    }[];
  };

  // Structured Calculation Blocks & Section Headers
  sectionHeaders: SectionSummaryHeader[];
  calculationBlocks: CalculationBlock[];
  summaryFormula: string;
  summarySteps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================
function getCableBaseAmpacity(
  row: SubstationCableRow,
  material: ConductorType,
  insulation: CableInsulation
): number {
  if (material === 'Cu') {
    return insulation === 'XLPE' ? row.cuXlpe1CoreTrayA : row.cuPvc1CoreTrayA;
  }
  return insulation === 'XLPE' ? row.alXlpe1CoreTrayA : row.alPvc1CoreTrayA;
}

function getCableTempDerating(ambientC: number, insulation: CableInsulation): number {
  // IEC 60364-5-52 Table B.52.14 (30°C reference ambient in air; XLPE 90°C, PVC 70°C)
  // Derating factor is capped at 1.00 so cable ampacity never artificially increases above base It.
  const maxC = insulation === 'XLPE' ? 90 : 70;
  const numerator = Math.max(5, maxC - ambientC);
  const factor = Math.sqrt(numerator / (maxC - 30));
  return round3(Math.min(1.0, Math.max(0.45, factor)));
}

function getCableInstallDerating(method: CableInstallMethod, core: CableCoreType): number {
  // Reference base = 1-Core on perforated tray (Method F = 1.00)
  const coreAdj = core === 'single_core' ? 1.0 : 0.92;
  const methodAdj =
    method === 'tray_air' ? 1.0 : method === 'trefoil_trench' ? 0.88 : 0.78;
  return round3(coreAdj * methodAdj);
}

function computeTable54_2Ecc(phaseAreaMm2: number): number {
  if (phaseAreaMm2 <= 16) return phaseAreaMm2;
  if (phaseAreaMm2 <= 35) return 16;
  return phaseAreaMm2 / 2;
}

function getTransformerXrRatio(kva: number): number {
  if (kva <= 315) return 4.5;
  if (kva <= 630) return 6.5;
  if (kva <= 1250) return 8.0;
  return 10.0;
}

function auditBusbarSet(params: {
  material: ConductorType;
  targetCurrentA: number;
  acbTripIrA: number;
  ambientC: number;
  tempRiseC: number;
  arrangement: BusbarArrangement;
  ventilation: BusbarVentilation;
  spacingMm: number;
  iscKA: number;
  peakFaultKA: number;
  faultTimeS: number;
  preferredExisting?: { widthMm: number; thicknessMm: number; barsPerPhase: number };
}): BusbarAuditSpec {
  const maxOperatingTempC = params.ambientC + params.tempRiseC;
  // DIN 43671 temperature correction relative to 30K rise base (65°C at 35°C ambient)
  const tempFactor = round3(Math.sqrt(Math.max(10, params.tempRiseC) / 30));
  const orientationFactor = params.arrangement === 'vertical_edgewise' ? 0.92 : 0.78;
  const ventilationFactor = params.ventilation === 'naturally_ventilated' ? 0.90 : 0.78;

  const getParallelFactor = (bars: number, spacingMm: number, thicknessMm: number): number => {
    const spacingPenalty = spacingMm < thicknessMm ? 0.90 : 1.0;
    if (bars === 1) return 1.0;
    if (bars === 2) return round3(1.72 * spacingPenalty);
    if (bars === 3) return round3(2.25 * spacingPenalty);
    return round3(2.65 * spacingPenalty);
  };

  // Adiabatic SC thermal withstand: A_min = (I_sc * sqrt(t)) / K (Cu ~143, Al ~94)
  const kThermal = params.material === 'Cu' ? 143 : 94;
  const minThermalScAreaMm2 = round2(
    ((params.iscKA * 1000) * Math.sqrt(Math.max(0.05, params.faultTimeS))) / kThermal
  );

  const evalOption = (opt: StandardBarOption) => {
    const base = params.material === 'Cu' ? opt.cuSingleBaseA : opt.alSingleBaseA;
    const pFactor = getParallelFactor(opt.barsPerPhase, params.spacingMm, opt.thicknessMm);
    const continuousA = round2(
      base * pFactor * tempFactor * orientationFactor * ventilationFactor
    );
    const areaMm2 = opt.barsPerPhase * opt.widthMm * opt.thicknessMm;
    return { opt, base, pFactor, continuousA, areaMm2 };
  };

  let chosen = evalOption(STANDARD_BUSBAR_OPTIONS[STANDARD_BUSBAR_OPTIONS.length - 1]);
  let found = false;

  if (params.preferredExisting) {
    const pref = STANDARD_BUSBAR_OPTIONS.find(
      (o) =>
        o.widthMm === params.preferredExisting!.widthMm &&
        o.thicknessMm === params.preferredExisting!.thicknessMm &&
        o.barsPerPhase === params.preferredExisting!.barsPerPhase
    );
    if (pref) {
      const ev = evalOption(pref);
      if (ev.continuousA >= params.targetCurrentA && ev.areaMm2 >= minThermalScAreaMm2) {
        chosen = ev;
        found = true;
      }
    }
  }

  if (!found) {
    for (const opt of STANDARD_BUSBAR_OPTIONS) {
      const ev = evalOption(opt);
      if (ev.continuousA >= params.targetCurrentA && ev.areaMm2 >= minThermalScAreaMm2) {
        chosen = ev;
        found = true;
        break;
      }
    }
  }

  // Electrodynamic peak force using consistent IEC 60909 peak fault i_p (150 mm phase center spacing)
  const phaseCenterSpacingM = 0.15;
  const electrodynamicForceNPerM = round2(
    (0.2 * params.peakFaultKA * params.peakFaultKA) / phaseCenterSpacingM
  );

  const ampacityPass = chosen.continuousA >= params.acbTripIrA;
  const thermalScPass = chosen.areaMm2 >= minThermalScAreaMm2;

  const neutralSpec = `${chosen.opt.barsPerPhase} × (${chosen.opt.widthMm}×${chosen.opt.thicknessMm} mm) = ${chosen.areaMm2} mm² ${params.material} (100% phase neutral for commercial harmonic/unbalanced loads)`;
  const earthBarMinMm2 = Math.max(
    round2(chosen.areaMm2 * 0.5),
    Math.ceil(minThermalScAreaMm2 / 50) * 50
  );
  const earthBusbarSpec =
    params.material === 'Cu'
      ? `1 × (50×6 mm) = 300 mm² Cu minimum (verify ≥ ${Math.max(150, Math.min(earthBarMinMm2, 600))} mm² for earth-fault duty)`
      : `1 × (50×10 mm) = 500 mm² Al (or dedicated 50×6 mm = 300 mm² Cu PE busbar)`;

  const arrangementLabel =
    params.arrangement === 'vertical_edgewise'
      ? 'Vertical Edgewise (Better convection)'
      : 'Horizontal Flat (Derated convection)';
  const ventilationLabel =
    params.ventilation === 'naturally_ventilated'
      ? 'Naturally Ventilated Enclosure (IP42)'
      : 'Sealed / Restricted Enclosure (IP54 — higher derating)';

  const status: EngineeringStatus =
    !ampacityPass || !thermalScPass
      ? 'FAIL'
      : chosen.continuousA < params.targetCurrentA
      ? 'WARNING'
      : 'REQUIRES ENGINEER VERIFICATION';

  return {
    material: params.material,
    configuration: `${chosen.opt.barsPerPhase} × (${chosen.opt.widthMm} × ${chosen.opt.thicknessMm} mm) ${params.material === 'Cu' ? 'Electrolytic Copper' : 'EC Grade Aluminium'} / phase`,
    barsPerPhase: chosen.opt.barsPerPhase,
    widthMm: chosen.opt.widthMm,
    thicknessMm: chosen.opt.thicknessMm,
    areaPerPhaseMm2: chosen.areaMm2,
    baseSingleBarAmpacityA: chosen.base,
    parallelFactor: chosen.pFactor,
    tempFactor,
    orientationFactor,
    ventilationFactor,
    verifiedContinuousAmpacityA: chosen.continuousA,
    ambientC: params.ambientC,
    tempRiseC: params.tempRiseC,
    maxOperatingTempC,
    spacingMm: params.spacingMm,
    arrangementLabel,
    ventilationLabel,
    minThermalScAreaMm2,
    thermalScPass,
    ampacityPass,
    electrodynamicForceNPerM,
    neutralBusbarSpec: neutralSpec,
    earthBusbarSpec,
    selectionReason: `Derated continuous capacity (${chosen.continuousA} A = ${chosen.base} × ${chosen.pFactor} × ${tempFactor} × ${orientationFactor} × ${ventilationFactor}) is evaluated separately from cross-sectional area (${chosen.areaMm2} mm²). Cross-sectional area alone NEVER proves busbar current rating — IEC 61439-1 temperature-rise type test is required.`,
    classification: 'Requires Site / Manufacturer Verification',
    status,
  };
}

// ============================================================================
// MAIN UNIFIED SUBSTATION ENGINEERING CALCULATION ENGINE
// ============================================================================
export function designSubstation(rawInput: SubstationDesignInput): SubstationDesignReport {
  const input: SubstationDesignInput = {
    ...DEFAULT_SUBSTATION_INPUT,
    ...rawInput,
    manufacturers: {
      ...DEFAULT_SUBSTATION_INPUT.manufacturers,
      ...(rawInput.manufacturers ?? {}),
    },
  };

  const validationIssues: SubstationValidationIssue[] = [];
  const missingDataList: string[] = [];
  const warnings: string[] = [];

  // Input validation & division-by-zero guards (Section 12)
  const safeMaxDemandKW = Number.isFinite(input.maxDemandKW) && input.maxDemandKW > 0 ? input.maxDemandKW : 0;
  if (safeMaxDemandKW <= 0) {
    validationIssues.push({
      severity: 'error',
      field: 'maxDemandKW',
      message: 'Maximum Demand Load (kW) must be greater than 0.',
    });
    missingDataList.push('Valid Maximum Demand Load (kW)');
  }

  let safeInitialPF = input.initialPF;
  if (!Number.isFinite(safeInitialPF) || safeInitialPF <= 0.1 || safeInitialPF > 1.0) {
    validationIssues.push({
      severity: 'error',
      field: 'initialPF',
      message: 'Initial Power Factor (PF₁) must be between 0.10 and 1.00 (clamped to 0.85 for protection).',
    });
    safeInitialPF = 0.85;
  }

  let safeTargetPF = input.targetPF;
  if (!Number.isFinite(safeTargetPF) || safeTargetPF < safeInitialPF || safeTargetPF > 1.0) {
    validationIssues.push({
      severity: 'warning',
      field: 'targetPF',
      message: 'Target PF (PF₂) must be ≥ Initial PF and ≤ 1.00.',
    });
    safeTargetPF = Math.min(1.0, Math.max(safeInitialPF, 0.98));
  }

  const safeHtKV = Number.isFinite(input.htVoltageKV) && input.htVoltageKV > 0 ? input.htVoltageKV : 11;
  if (input.htVoltageKV <= 0) {
    validationIssues.push({
      severity: 'error',
      field: 'htVoltageKV',
      message: 'HT Voltage (kV) must be > 0.',
    });
  }
  const vHT = safeHtKV * 1000;
  const vLT: 415 | 400 = input.ltVoltageV === 400 ? 400 : 415; // STRICTLY UNIFIED!

  const safeLoadingLimitPct =
    Number.isFinite(input.transformerLoadingLimitPct) &&
    input.transformerLoadingLimitPct >= 50 &&
    input.transformerLoadingLimitPct <= 100
      ? input.transformerLoadingLimitPct
      : 80;

  const safeImpedancePct =
    Number.isFinite(input.transformerImpedancePct) &&
    input.transformerImpedancePct >= 1.5 &&
    input.transformerImpedancePct <= 15
      ? input.transformerImpedancePct
      : 6;
  if (input.transformerImpedancePct < 1.5 || input.transformerImpedancePct > 15) {
    warnings.push('Transformer impedance (%Z) was outside 1.5%–15%; defaulted to 6% assumed.');
  }

  const safeFaultTimeS =
    Number.isFinite(input.faultClearingTimeS) && input.faultClearingTimeS >= 0.05
      ? input.faultClearingTimeS
      : 1.0;

  const safeCableLengthM =
    Number.isFinite(input.cableLengthM) && input.cableLengthM > 0 ? input.cableLengthM : 0;
  const cableLengthMissing = safeCableLengthM <= 0;
  if (cableLengthMissing) {
    missingDataList.push('LT Main Feeder Cable one-way route length (m)');
    validationIssues.push({
      severity: 'missing',
      field: 'cableLengthM',
      message: 'LT cable route length is missing — voltage drop & panel-end fault require actual length.',
    });
  }

  const upstreamFaultMissing = !Number.isFinite(input.upstreamFaultMVA) || input.upstreamFaultMVA <= 0;
  if (upstreamFaultMissing) {
    missingDataList.push(`${input.utilityName} 11 kV upstream prospective fault level (MVA / kA)`);
    validationIssues.push({
      severity: 'missing',
      field: 'upstreamFaultMVA',
      message: 'Upstream utility fault level (MVA) is missing — IEC 60909 fault protection cannot be verified.',
    });
  } else if (!input.faultDataConfirmed) {
    missingDataList.push(`Written ${input.utilityName} confirmation of 11 kV fault level (${input.upstreamFaultMVA} MVA currently assumed)`);
  }

  if (input.siteThdVoltagePct === null) {
    missingDataList.push('Site harmonic distortion (THD-V / THD-I) spectrum before finalizing APFC reactor detuning %');
  }
  if (input.earthMeasuredOhm === null) {
    missingDataList.push('On-site soil resistivity (Wenner 4-point) & post-installation earth tester measurement (Ω)');
  }
  if (input.isDemoData) {
    warnings.push(
      'DEMO DATA ACTIVE: Current inputs (e.g., 340 kW, 500 kVA, 15 m cable, 35 Ω·m soil) are temporary demo values — replace with your actual project parameters before final design.'
    );
  }

  // ==========================================================================
  // 0. 50 kW SUBSTATION THRESHOLD & UTILITY APPROVAL CHECKLIST
  // ==========================================================================
  const substationRequired = safeMaxDemandKW > 50;
  const ltSupplyNotice = !substationRequired && safeMaxDemandKW > 0
    ? `LT supply — substation normally not required (MD = ${safeMaxDemandKW} kW ≤ 50 kW). Confirm sanctioned load and LT 3-phase service connection rules with DESCO / DPDC / BPDB / BREB / NESCO / WZPDCL (Typical practice — verify from BNBC 2020 / official utility circular).`
    : null;

  const utilityApprovalChecklist = substationRequired
    ? [
        {
          item: 'HT Metering & TOD Meter',
          details: `11 kV 3-element TOD bi-directional metering (Class 0.5S/0.2S) approved & sealed by ${input.utilityName}.`,
          status: 'Required',
        },
        {
          item: 'HT Switchgear (VCB / RMU / LBS)',
          details: `12 kV ${input.htVcbBreakingKA} kA VCB or ${input.rmuWays}-Way RMU (LBS on ring feeders only, VCB on transformer tee-off).`,
          status: 'Required',
        },
        {
          item: 'HT & LT CT / PT Selection',
          details: `Separate HT CT/PT (11 kV/110 V) for billing & protection and LT CT (${vLT} V) for check metering & APFC.`,
          status: 'Required',
        },
        {
          item: 'Protection Relay Coordination (50/51 & 50N/51N)',
          details: `Numeric O/C + E/F relay graded with transformer inrush, LT ACB, and upstream ${input.utilityName} feeder.`,
          status: 'Required',
        },
        {
          item: 'Dedicated Substation Earthing System',
          details: `Separate neutral, body, panel, generator, and LA earth pits interconnected per IEEE 80 / utility rule; site earth-tester certificate required.`,
          status: 'Required',
        },
        {
          item: 'Substation Room Clearance & Ventilation',
          details: `Clear working passage around HT/LT panels & transformer, ventilation louvers/exhaust, cable trench & locked access (verify exact BNBC 2020 Part 8 Ch. 1 / ${input.utilityName} clause).`,
          status: 'Required',
        },
        {
          item: 'Fire Safety & Oil Containment',
          details: `Oil soak pit / baffle wall (for ONAN oil-type) or fire-rated enclosure (for dry-type), CO₂/DCP extinguishers, sand buckets, rubber mats & danger boards.`,
          status: 'Required',
        },
      ]
    : [];

  // ==========================================================================
  // 1. TRANSFORMER SIZING & UNIFIED HT/LT CURRENTS
  // ==========================================================================
  const pfBasis: 'before_pfi' | 'after_pfi' =
    input.transformerPfBasis === 'after_pfi' ? 'after_pfi' : 'before_pfi';
  const pfUsedForSizing = pfBasis === 'after_pfi' ? safeTargetPF : safeInitialPF;
  const apparentPowerBeforePfiKVA =
    safeMaxDemandKW > 0 ? round2(safeMaxDemandKW / safeInitialPF) : 0;
  const apparentPowerAfterPfiKVA =
    safeMaxDemandKW > 0 ? round2(safeMaxDemandKW / safeTargetPF) : 0;
  const apparentPowerKVA =
    pfBasis === 'after_pfi' ? apparentPowerAfterPfiKVA : apparentPowerBeforePfiKVA;

  const pfBasisDisclosure =
    pfBasis === 'before_pfi'
      ? `Transformer kVA is sized using PF BEFORE PFI (PF₁ = ${safeInitialPF} → ${apparentPowerBeforePfiKVA} kVA) so the transformer remains safe if the APFC capacitor bank is offline. Post-PFI apparent demand (PF₂ = ${safeTargetPF}) is ${apparentPowerAfterPfiKVA} kVA.`
      : `Transformer kVA is sized using PF AFTER PFI (PF₂ = ${safeTargetPF} → ${apparentPowerAfterPfiKVA} kVA). Note: if APFC fails/trips, pre-PFI demand at PF₁ = ${safeInitialPF} rises to ${apparentPowerBeforePfiKVA} kVA.`;

  const loadingFraction = safeLoadingLimitPct / 100;
  const requiredAtLoadingLimitKVA = round2(apparentPowerKVA / loadingFraction);
  const requiredWithProjectMarginKVA = round2(apparentPowerKVA * input.projectDesignMargin);

  const marginComparison = [1.2, 1.25, 1.3].map((m) => ({
    margin: m,
    requiredKVA: round2(apparentPowerKVA * m),
  }));

  const governingRequiredKVA = Math.max(requiredAtLoadingLimitKVA, requiredWithProjectMarginKVA);
  const autoSelectedKVA =
    governingRequiredKVA > 0
      ? nextStandardRating(governingRequiredKVA, STANDARD_TRANSFORMER_KVA)
      : STANDARD_TRANSFORMER_KVA[0];
  const isManualTx =
    input.manualTransformerKVA !== null &&
    Number.isFinite(input.manualTransformerKVA) &&
    input.manualTransformerKVA > 0;
  const selectedKVA = isManualTx ? input.manualTransformerKVA! : autoSelectedKVA;

  const substitutedKvaFormula = `S_MD = P_MD / PF_${pfBasis === 'before_pfi' ? '1' : '2'} = ${safeMaxDemandKW} / ${pfUsedForSizing} = ${apparentPowerKVA} kVA → Required @ ${safeLoadingLimitPct}% = ${apparentPowerKVA} / ${loadingFraction} = ${requiredAtLoadingLimitKVA} kVA → Selected = ${selectedKVA} kVA`;

  const actualLoadingPct = selectedKVA > 0 ? round2((apparentPowerKVA / selectedKVA) * 100) : 0;
  const spareCapacityKVA = round2(Math.max(0, selectedKVA - apparentPowerKVA));
  const spareCapacityKW = round2(spareCapacityKVA * pfUsedForSizing);
  const spareCapacityPct = round2(Math.max(0, 100 - actualLoadingPct));
  const allowableAtLimitKVA = selectedKVA * loadingFraction;
  const futureExpansionBeforeLimitPct =
    apparentPowerKVA > 0
      ? round2(((allowableAtLimitKVA - apparentPowerKVA) / apparentPowerKVA) * 100)
      : 0;

  const htFullLoadCurrentA = round2((selectedKVA * 1000) / (SQRT3 * vHT));
  const htActualLoadCurrentA = round2((apparentPowerKVA * 1000) / (SQRT3 * vHT));
  const ltFullLoadCurrentA = round2((selectedKVA * 1000) / (SQRT3 * vLT));
  const ltActualLoadCurrentA = round2((apparentPowerKVA * 1000) / (SQRT3 * vLT));
  const inrushCurrentHtRangeA = `${round2(htFullLoadCurrentA * 8)}–${round2(htFullLoadCurrentA * 12)} A (8–12× HT FLC)`;

  let txStatus: EngineeringStatus = 'REQUIRES ENGINEER VERIFICATION';
  let txReason = `Selected ${selectedKVA} kVA (${actualLoadingPct}% loaded, ${spareCapacityKVA} kVA spare) — verify manufacturer %Z and utility approval.`;
  if (safeMaxDemandKW <= 0) {
    txStatus = 'DATA REQUIRED';
    txReason = 'Enter Maximum Demand Load (kW) to size the transformer.';
  } else if (actualLoadingPct > 100) {
    txStatus = 'FAIL';
    txReason = `Overloaded at ${actualLoadingPct}% (> 100% nameplate)! Increase transformer rating or split into parallel units.`;
    warnings.push(`Transformer overloaded at ${actualLoadingPct}% of ${selectedKVA} kVA nameplate.`);
  } else if (actualLoadingPct > safeLoadingLimitPct) {
    txStatus = 'WARNING';
    txReason = `Actual loading (${actualLoadingPct}%) exceeds configured ${safeLoadingLimitPct}% continuous limit.`;
    warnings.push(
      `Transformer loading (${actualLoadingPct}%) exceeds configured ${safeLoadingLimitPct}% limit.`
    );
  }

  // ==========================================================================
  // 6A. IEC 60909 SHORT-CIRCUIT IMPEDANCE MODEL (Terminal Fault First)
  // ==========================================================================
  const cMaxLV = 1.05; // IEC 60909-0 Table 1 (LV 400V/415V, +6% tolerance)
  const cMaxHV = 1.10; // IEC 60909-0 Table 1 (MV > 1kV)

  const zBaseTxOhm = (vLT * vLT) / (selectedKVA * 1000);
  const zTxRawOhm = (safeImpedancePct / 100) * zBaseTxOhm;
  const txXrRatio = getTransformerXrRatio(selectedKVA);
  const rTxRawOhm = zTxRawOhm / Math.sqrt(1 + txXrRatio * txXrRatio);
  const xTxRawOhm = rTxRawOhm * txXrRatio;
  const xTxPerUnit = xTxRawOhm / zBaseTxOhm;
  // IEC 60909-0 Clause 3.3.3 impedance correction factor K_T
  const kTFactor = round3(Math.min(1.0, (0.95 * cMaxLV) / (1 + 0.6 * xTxPerUnit)));
  const rTxOhm = rTxRawOhm * kTFactor;
  const xTxOhm = xTxRawOhm * kTFactor;
  const zTxOhm = Math.sqrt(rTxOhm * rTxOhm + xTxOhm * xTxOhm);

  // Upstream 11 kV utility source impedance referred to LV side
  const zSrcOhm =
    !upstreamFaultMissing ? (cMaxHV * vLT * vLT) / (input.upstreamFaultMVA * 1_000_000) : 0;
  const rSrcOhm = zSrcOhm * 0.1;
  const xSrcOhm = zSrcOhm * 0.995;

  const rTotalTerm = rSrcOhm + rTxOhm;
  const xTotalTerm = xSrcOhm + xTxOhm;
  const zTotalTerm = Math.sqrt(rTotalTerm * rTotalTerm + xTotalTerm * xTotalTerm);

  const terminalIscWithoutMotorKA =
    zTotalTerm > 0 ? round2((cMaxLV * vLT) / (SQRT3 * zTotalTerm * 1000)) : 0;

  // Motor fault contribution per IEC 60909-0 Clause 3.8 (included if > 1% of terminal fault)
  const safeMotorKW = Math.max(0, Number.isFinite(input.motorContributionTotalKW) ? input.motorContributionTotalKW : 0);
  const motorFlcTotalA =
    safeMotorKW > 0 ? (safeMotorKW * 1000) / (SQRT3 * vLT * 0.85 * 0.90) : 0;
  const rawMotorContribKA = (5.0 * motorFlcTotalA) / 1000;
  const motorContributionKA =
    rawMotorContribKA > 0.01 * terminalIscWithoutMotorKA ? round2(rawMotorContribKA) : 0;

  const terminalIscKA = round2(terminalIscWithoutMotorKA + motorContributionKA);
  const rxRatioTerminal = xTotalTerm > 0 ? round3(rTotalTerm / xTotalTerm) : 0.15;
  // IEC 60909-0 Eq. 55: kappa = 1.02 + 0.98 * exp(-3 * R/X)
  const kappaTerminal = round3(1.02 + 0.98 * Math.exp(-3 * rxRatioTerminal));
  const peakFaultTerminalKA = round2(kappaTerminal * Math.SQRT2 * terminalIscKA);

  // Simple textbook infinite-bus transformer fault formula (for hand verification):
  // I_sc(simple) = LT FLA / (%Z / 100)
  const simpleTransformerIscKA = round2(ltFullLoadCurrentA / (safeImpedancePct / 100) / 1000);
  const simpleTransformerIscFormula = `I_sc(simple) = LT FLA / (%Z / 100) = ${ltFullLoadCurrentA} / (${safeImpedancePct} / 100) = ${round2(
    ltFullLoadCurrentA / (safeImpedancePct / 100)
  )} A = ${simpleTransformerIscKA} kA`;
  const iecVsSimpleDifferenceNote = `IEC 60909 terminal I''k3 (${terminalIscKA} kA) differs from simple infinite-bus I_sc (${simpleTransformerIscKA} kA) because IEC 60909 applies voltage factor c_max = ${cMaxLV}, transformer impedance correction K_T = ${kTFactor}, upstream utility source impedance Z_Q = ${round3(
    zSrcOhm
  )} Ω (${upstreamFaultMissing ? 'stiff source' : `${input.upstreamFaultMVA} MVA`}), and running motor fault contribution I''kM = ${motorContributionKA} kA (from ${safeMotorKW} kW motors).`;

  // Governing symmetrical fault current used consistently everywhere (thermal withstand, ACB, busbar, cable, earth)
  const governingLtIscKA = terminalIscKA;
  const htProspectiveIscKA = !upstreamFaultMissing
    ? round2(input.upstreamFaultMVA / (SQRT3 * safeHtKV))
    : null;

  // ==========================================================================
  // 5A. LT MAIN ACB FRAME & INITIAL TRIP SELECTION (Coordinated after Cable & Busbar)
  // ==========================================================================
  const acbFrames = [400, 630, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000];
  const frameRatingA = nextStandardRating(Math.max(100, ltFullLoadCurrentA * 1.15), acbFrames);
  const acbBreakingKA =
    input.acbBreakingKA > 0 ? input.acbBreakingKA : selectedKVA <= 630 ? 50 : 65;

  // Coordinate Ir based on transformer FLC (NOT blindly 0.7 × Frame without checking actual load & FLC!)
  const minRequiredIrA = Math.max(ltActualLoadCurrentA * 1.05, ltFullLoadCurrentA);
  const stepIrA = Math.ceil(minRequiredIrA / 10) * 10;
  const autoCoordinatedIrA = Math.min(frameRatingA, Math.max(Math.round(frameRatingA * 0.4), stepIrA));
  const isManualTripIr =
    input.acbManualTripIrA !== null &&
    Number.isFinite(input.acbManualTripIrA) &&
    input.acbManualTripIrA > 0;
  const longTimeSettingIrA = round2(
    isManualTripIr ? input.acbManualTripIrA! : autoCoordinatedIrA
  );
  const longTimeMultiplierOfFrame = round3(longTimeSettingIrA / frameRatingA);

  // ==========================================================================
  // 10. LT MAIN FEEDER CABLE SIZING (IEC 60364-5-52 + Exact Mathematical Iz)
  // ==========================================================================
  const tempDerating = getCableTempDerating(input.cableAmbientC, input.cableInsulation);
  const installDerating = getCableInstallDerating(input.cableInstallMethod, input.cableCore);
  const groupingDerating = round3(
    Math.min(1.0, Math.max(0.35, Number.isFinite(input.cableGroupingFactor) ? input.cableGroupingFactor : 0.85))
  );
  const otherDerating = round3(
    Math.min(1.0, Math.max(0.5, Number.isFinite(input.cableOtherFactor) ? input.cableOtherFactor : 1.0))
  );
  const totalDerating = round3(tempDerating * installDerating * groupingDerating * otherDerating);

  const cableDesignCurrentA = Math.max(longTimeSettingIrA, ltFullLoadCurrentA);

  const kFactorCable =
    input.cableMaterial === 'Cu'
      ? input.cableInsulation === 'XLPE'
        ? 143
        : 115
      : input.cableInsulation === 'XLPE'
      ? 94
      : 76;
  const minScAreaMm2 = round2(
    ((governingLtIscKA * 1000) * Math.sqrt(safeFaultTimeS)) / kFactorCable
  );

  let chosenCableRow: SubstationCableRow =
    IEC_60364_SUBSTATION_CABLE_TABLE[IEC_60364_SUBSTATION_CABLE_TABLE.length - 1];
  let chosenRuns = 1;
  let chosenPerRunBaseA = getCableBaseAmpacity(
    chosenCableRow,
    input.cableMaterial,
    input.cableInsulation
  );
  let chosenTotalDeratedA = round2(
    chosenPerRunBaseA * tempDerating * installDerating * groupingDerating * otherDerating * chosenRuns
  );

  if (input.cableParallelRuns > 0) {
    chosenRuns = Math.min(8, Math.max(1, Math.round(input.cableParallelRuns)));
    for (const row of IEC_60364_SUBSTATION_CABLE_TABLE) {
      const baseA = getCableBaseAmpacity(row, input.cableMaterial, input.cableInsulation);
      const izExact =
        baseA * tempDerating * installDerating * groupingDerating * otherDerating * chosenRuns;
      const totalArea = row.sizeMm2 * chosenRuns;
      chosenCableRow = row;
      chosenPerRunBaseA = baseA;
      chosenTotalDeratedA = round2(izExact);
      if (izExact >= cableDesignCurrentA && totalArea >= minScAreaMm2) {
        break;
      }
    }
  } else {
    let foundCable = false;
    for (let runs = 1; runs <= 6 && !foundCable; runs++) {
      for (const row of IEC_60364_SUBSTATION_CABLE_TABLE) {
        if (runs > 1 && row.sizeMm2 < 120) continue;
        if (runs === 1 && row.sizeMm2 > 300) continue; // prefer practical parallel runs over single 400mm²
        const baseA = getCableBaseAmpacity(row, input.cableMaterial, input.cableInsulation);
        const izExact =
          baseA * tempDerating * installDerating * groupingDerating * otherDerating * runs;
        const totalArea = row.sizeMm2 * runs;
        if (izExact >= cableDesignCurrentA && totalArea >= minScAreaMm2) {
          chosenCableRow = row;
          chosenRuns = runs;
          chosenPerRunBaseA = baseA;
          chosenTotalDeratedA = round2(izExact);
          foundCable = true;
          break;
        }
      }
    }
  }

  // Verify mathematical consistency of displayed formula
  const recomputedIzCheck = round2(
    chosenPerRunBaseA * tempDerating * installDerating * groupingDerating * otherDerating * chosenRuns
  );
  const formulaConsistencyVerified = Math.abs(chosenTotalDeratedA - recomputedIzCheck) < 0.05;

  const ampacityPass =
    ltActualLoadCurrentA <= longTimeSettingIrA &&
    longTimeSettingIrA <= chosenTotalDeratedA &&
    chosenTotalDeratedA >= cableDesignCurrentA;

  // Impedance at 20°C for max fault current (IEC 60909) and operating temp (~1.2× R20 for 70-90°C) for voltage drop
  const r20OhmPerKm =
    input.cableMaterial === 'Cu'
      ? chosenCableRow.cuResistanceOhmPerKm
      : chosenCableRow.alResistanceOhmPerKm;
  const rOperMultiplier = input.cableInsulation === 'XLPE' ? 1.24 : 1.18;
  const rOperOhmPerKm = r20OhmPerKm * rOperMultiplier;
  const xCableOhmPerKm = chosenCableRow.reactanceOhmPerKm;

  const effectiveLengthKm = safeCableLengthM / 1000;
  const rCable20Parallel = (r20OhmPerKm * effectiveLengthKm) / chosenRuns;
  const rCableOperParallel = (rOperOhmPerKm * effectiveLengthKm) / chosenRuns;
  const xCableParallel = (xCableOhmPerKm * effectiveLengthKm) / chosenRuns;

  const sinPhiInit = Math.sqrt(Math.max(0, 1 - safeInitialPF * safeInitialPF));
  const voltageDropAtFlcV = round2(
    SQRT3 * ltFullLoadCurrentA * (rCableOperParallel * safeInitialPF + xCableParallel * sinPhiInit)
  );
  const voltageDropAtFlcPct = round2((voltageDropAtFlcV / vLT) * 100);
  const voltageDropAtActualV = round2(
    SQRT3 * ltActualLoadCurrentA * (rCableOperParallel * safeInitialPF + xCableParallel * sinPhiInit)
  );
  const voltageDropAtActualPct = round2((voltageDropAtActualV / vLT) * 100);
  const voltageDropPass = !cableLengthMissing && voltageDropAtFlcPct <= 2.5;

  // Complete Panel-End IEC 60909 Short-Circuit using actual LT cable impedance at 20°C
  const rTotalPanel = rTotalTerm + rCable20Parallel;
  const xTotalPanel = xTotalTerm + xCableParallel;
  const zTotalPanel = Math.sqrt(rTotalPanel * rTotalPanel + xTotalPanel * xTotalPanel);
  const panelIscWithoutMotorKA =
    zTotalPanel > 0 ? round2((cMaxLV * vLT) / (SQRT3 * zTotalPanel * 1000)) : 0;
  const panelEndIscKA = round2(panelIscWithoutMotorKA + motorContributionKA);
  const rxRatioPanel = xTotalPanel > 0 ? round3(rTotalPanel / xTotalPanel) : rxRatioTerminal;
  const kappaPanel = round3(1.02 + 0.98 * Math.exp(-3 * rxRatioPanel));
  const peakFaultPanelKA = round2(kappaPanel * Math.SQRT2 * panelEndIscKA);

  const totalPhaseAreaMm2 = chosenCableRow.sizeMm2 * chosenRuns;
  const shortCircuitWithstandPass = totalPhaseAreaMm2 >= minScAreaMm2;

  // Separate ECC/PE per IEC 60364-5-54 (Table 54.2 vs Adiabatic)
  const eccTable54_2Raw = computeTable54_2Ecc(totalPhaseAreaMm2);
  const eccTable54_2Mm2 = nextStandardRating(eccTable54_2Raw, STANDARD_ECC_SIZES);
  const eccAdiabaticRaw = ((governingLtIscKA * 1000) * Math.sqrt(safeFaultTimeS)) / 143; // Cu PE
  const eccAdiabaticMm2 = nextStandardRating(eccAdiabaticRaw, STANDARD_ECC_SIZES);
  const eccSelectedMm2 = Math.max(eccTable54_2Mm2, eccAdiabaticMm2);

  const coreLabel = input.cableCore === 'single_core' ? '1-Core' : 'Multi-Core (3.5/4C)';
  const installMethodLabel =
    input.cableInstallMethod === 'tray_air'
      ? 'Perforated Cable Tray / Free Air (Method F)'
      : input.cableInstallMethod === 'trefoil_trench'
      ? 'Trefoil Formation in Trench (Method D)'
      : 'Enclosed Conduit / Duct (Method B2)';

  const neutralRuns = input.cableHarmonicNeutralPct === 130 ? chosenRuns + 1 : chosenRuns;
  const neutralConductorSpec =
    input.cableHarmonicNeutralPct === 130
      ? `${neutralRuns} × ${chosenCableRow.sizeMm2} sq.mm ${input.cableMaterial} ${input.cableInsulation} (Oversized ≥130% neutral for heavy 3rd-harmonic non-linear loads)`
      : `${chosenRuns} × ${chosenCableRow.sizeMm2} sq.mm ${input.cableMaterial} ${input.cableInsulation} (100% phase neutral — increase to ≥130% if 3rd-harmonic current > 33%)`;

  const earthConductorSpec = `${eccSelectedMm2} sq.mm Cu ECC (or 2 × ${nextStandardRating(eccSelectedMm2 / 2, STANDARD_ECC_SIZES)} sq.mm Cu) — IEC 60364-5-54 Governing [Table 54.2: ${eccTable54_2Mm2} mm² vs Adiabatic: ${eccAdiabaticMm2} mm²]`;
  const cableDesignation = `${chosenRuns} × [3 × ${chosenCableRow.sizeMm2} sq.mm (${coreLabel}) ${input.cableMaterial} ${input.cableInsulation}]`;

  let cableStatus: EngineeringStatus = 'REQUIRES ENGINEER VERIFICATION';
  let cableReason = `Iz = ${chosenTotalDeratedA} A ≥ Ir (${longTimeSettingIrA} A), ΔV = ${voltageDropAtFlcPct}% — verify manufacturer datasheet.`;
  if (cableLengthMissing) {
    cableStatus = 'DATA REQUIRED';
    cableReason = 'Enter one-way LT cable route length (m) to verify voltage drop and panel-end fault.';
  } else if (!ampacityPass) {
    cableStatus = 'FAIL';
    cableReason = `FAIL: Derated cable capacity Iz (${chosenTotalDeratedA} A) is LESS than ACB trip setting Ir (${longTimeSettingIrA} A)! Increase parallel runs or cable size.`;
    warnings.push(cableReason);
  } else if (!shortCircuitWithstandPass) {
    cableStatus = 'FAIL';
    cableReason = `FAIL: Total phase area (${totalPhaseAreaMm2} mm²) is below adiabatic SC thermal minimum (${minScAreaMm2} mm²).`;
    warnings.push(cableReason);
  } else if (!voltageDropPass) {
    cableStatus = 'FAIL';
    cableReason = `FAIL: Voltage drop at FLC (${voltageDropAtFlcPct}%) exceeds 2.5% sub-main target over ${safeCableLengthM} m.`;
    warnings.push(cableReason);
  }

  // ==========================================================================
  // 8. COPPER & ALUMINIUM BUSBAR AUDIT (Uses Consistent IEC 60909 i_p!)
  // ==========================================================================
  const preferredCu =
    frameRatingA === 1000 ? { widthMm: 50, thicknessMm: 10, barsPerPhase: 2 } : undefined;
  const preferredAl =
    frameRatingA === 1000 ? { widthMm: 80, thicknessMm: 10, barsPerPhase: 2 } : undefined;

  const copperAudit = auditBusbarSet({
    material: 'Cu',
    targetCurrentA: frameRatingA,
    acbTripIrA: longTimeSettingIrA,
    ambientC: input.busbarAmbientC,
    tempRiseC: input.busbarTempRiseC,
    arrangement: input.busbarArrangement,
    ventilation: input.busbarVentilation,
    spacingMm: input.busbarSpacingMm,
    iscKA: governingLtIscKA,
    peakFaultKA: peakFaultTerminalKA,
    faultTimeS: safeFaultTimeS,
    preferredExisting: preferredCu,
  });

  const aluminiumAudit = auditBusbarSet({
    material: 'Al',
    targetCurrentA: frameRatingA,
    acbTripIrA: longTimeSettingIrA,
    ambientC: input.busbarAmbientC,
    tempRiseC: input.busbarTempRiseC,
    arrangement: input.busbarArrangement,
    ventilation: input.busbarVentilation,
    spacingMm: input.busbarSpacingMm,
    iscKA: governingLtIscKA,
    peakFaultKA: peakFaultTerminalKA,
    faultTimeS: safeFaultTimeS,
    preferredExisting: preferredAl,
  });

  const selectedBusbar = input.busbarMaterial === 'Cu' ? copperAudit : aluminiumAudit;

  // ==========================================================================
  // 5B. COMPLETE LT MAIN ACB COORDINATION & WARNINGS (Checks Cable + Busbar + Selectivity!)
  // ==========================================================================
  const exceedsCableCapacity = longTimeSettingIrA > chosenTotalDeratedA;
  const exceedsBusbarCapacity =
    longTimeSettingIrA > selectedBusbar.verifiedContinuousAmpacityA ||
    frameRatingA > selectedBusbar.verifiedContinuousAmpacityA;
  const breakingCapacityPass = acbBreakingKA >= governingLtIscKA;
  const downstreamMccbA = Math.max(16, input.largestDownstreamMccbA || 250);
  const selectivityRatio = round2(longTimeSettingIrA / downstreamMccbA);
  const selectivityPass = selectivityRatio >= 1.6;

  if (exceedsCableCapacity) {
    warnings.push(
      `ACB trip setting Ir (${longTimeSettingIrA} A) exceeds LT cable derated capacity Iz (${chosenTotalDeratedA} A) — violates Ib ≤ In ≤ Iz!`
    );
  }
  if (exceedsBusbarCapacity) {
    warnings.push(
      `ACB rating (${frameRatingA}A frame / Ir ${longTimeSettingIrA}A) exceeds selected ${selectedBusbar.material} busbar derated continuous capacity (${selectedBusbar.verifiedContinuousAmpacityA} A)!`
    );
  }
  if (!selectivityPass) {
    warnings.push(
      `LT ACB Ir (${longTimeSettingIrA} A) to largest downstream MCCB (${downstreamMccbA} A) ratio is ${selectivityRatio}:1 (< 1.6:1) — verify time/energy selectivity study.`
    );
  }

  let acbStatus: EngineeringStatus = 'REQUIRES ENGINEER VERIFICATION';
  let acbReason = `${frameRatingA}A Frame / Ir ${longTimeSettingIrA}A (Icu ${acbBreakingKA}kA vs ${governingLtIscKA}kA I''k3) — verify selectivity & coordination study.`;
  if (!breakingCapacityPass || exceedsCableCapacity || longTimeSettingIrA > selectedBusbar.verifiedContinuousAmpacityA) {
    acbStatus = 'FAIL';
    acbReason = !breakingCapacityPass
      ? `FAIL: ACB breaking capacity (${acbBreakingKA} kA) < IEC 60909 prospective fault (${governingLtIscKA} kA)!`
      : exceedsCableCapacity
      ? `FAIL: ACB trip Ir (${longTimeSettingIrA} A) exceeds LT cable derated ampacity (${chosenTotalDeratedA} A)!`
      : `FAIL: ACB trip Ir (${longTimeSettingIrA} A) exceeds busbar ampacity (${selectedBusbar.verifiedContinuousAmpacityA} A)!`;
  } else if (exceedsBusbarCapacity || !selectivityPass) {
    acbStatus = 'WARNING';
    acbReason = !selectivityPass
      ? `Selectivity ratio (${selectivityRatio}:1) with ${downstreamMccbA}A downstream MCCB is tight — require time-graded Isd study.`
      : `ACB frame (${frameRatingA} A) exceeds busbar continuous rating (${selectedBusbar.verifiedContinuousAmpacityA} A) — verify enclosure derating.`;
  } else if (upstreamFaultMissing) {
    acbStatus = 'DATA REQUIRED';
    acbReason = 'Upstream 11 kV utility fault level required to finalize IEC 60909 ACB breaking check.';
  }

  // ==========================================================================
  // 3 & 4. HT SWITCHGEAR, PROTECTION, RMU & METERING
  // ==========================================================================
  const htCtStandards = [20, 30, 40, 50, 60, 75, 100, 150, 200, 300];
  const htCtPrimary = nextStandardRating(Math.max(10, htFullLoadCurrentA * 1.4), htCtStandards);
  const ltCtStandards = [200, 300, 400, 500, 600, 800, 1000, 1200, 1600, 2000, 2500, 3000, 4000];
  const ltCtPrimary = nextStandardRating(Math.max(100, ltFullLoadCurrentA * 1.15), ltCtStandards);

  const vcbBreakingPass =
    htProspectiveIscKA !== null ? input.htVcbBreakingKA >= htProspectiveIscKA : null;

  const vcbItemStatus: EngineeringStatus =
    htProspectiveIscKA === null
      ? 'DATA REQUIRED'
      : vcbBreakingPass === false
      ? 'FAIL'
      : input.faultDataConfirmed
      ? 'PASS'
      : 'REQUIRES ENGINEER VERIFICATION';

  const htSystemItems: EquipmentAuditItem[] = [
    {
      equipment: 'HT Vacuum Circuit Breaker (VCB)',
      calculatedValue: `HT FLC = ${htFullLoadCurrentA} A (Actual = ${htActualLoadCurrentA} A) · HT Fault = ${htProspectiveIscKA !== null ? `${htProspectiveIscKA} kA` : 'DATA REQUIRED'}`,
      selectedRating: `12 kV class, 630 A frame, ${input.htVcbBreakingKA} kA 3-Pole VCB`,
      selectionReason: `12 kV insulation class (75 kVp BIL) matches ${safeHtKV} kV nominal; 630 A is standard minimum metal-clad VCB frame. Fault breaking duty must be ≥ confirmed ${input.utilityName} 11 kV fault current.`,
      classification: 'Preliminary Recommendation',
      status: vcbItemStatus,
      additionalDataRequired: `${input.utilityName} written 11 kV 3-phase & single-line-to-ground fault level (kA / MVA) and upstream feeder relay curve.`,
    },
    {
      equipment: 'HT Current Transformer (CT)',
      calculatedValue: `HT FLC = ${htFullLoadCurrentA} A (1.4× headroom = ${round2(htFullLoadCurrentA * 1.4)} A)`,
      selectedRating: `${htCtPrimary}/5 A Dual-Core Cast-Resin CT (Core 1 Metering: Class 0.5S/0.2S, 10–15 VA; Core 2 Protection: 5P10/5P20, 15 VA)`,
      selectionReason: `${htCtPrimary}/5 A places normal load (${htActualLoadCurrentA}–${htFullLoadCurrentA} A) in the linear metering zone while protection core avoids saturation under fault.`,
      classification: 'Preliminary Recommendation',
      status: 'REQUIRES ENGINEER VERIFICATION',
      additionalDataRequired: `Verify relay + lead wire burden (VA), knee-point voltage, ALF, and ${input.utilityName} CT approval.`,
    },
    {
      equipment: 'HT Potential Transformer (PT)',
      calculatedValue: `Phase-to-Earth = ${round2(safeHtKV / SQRT3)} kV`,
      selectedRating: `${safeHtKV} kV/√3 to 110 V/√3, 50 VA, Class 0.5 (Metering) / 3P (Protection), 3-Phase Cast-Resin PT`,
      selectionReason: `Standard Bangladesh ${safeHtKV} kV substation PT ratio for TOD billing metering and voltage/directional protection.`,
      classification: 'Preliminary Recommendation',
      status: 'REQUIRES ENGINEER VERIFICATION',
      additionalDataRequired: `Confirm ${input.utilityName} required accuracy class (0.2 vs 0.5), burden VA, and ferroresonance damping.`,
    },
    {
      equipment: 'HT Lightning Arrester (LA)',
      calculatedValue: `Um = 12 kV (Nominal ${safeHtKV} kV)`,
      selectedRating: `12 kV system ZnO Gapless Surge Arrester (Ur 9–10.5 kV, MCOV ≥ 7.6 kV, 10 kA nominal discharge) + Dedicated LA Earth Pit`,
      selectionReason: `Limits incoming lightning/switching overvoltages below transformer 75 kVp BIL; requires short low-inductance down-conductor to dedicated LA pit.`,
      classification: 'Requires Site / Manufacturer Verification',
      status: 'REQUIRES ENGINEER VERIFICATION',
      additionalDataRequired: `11 kV system neutral earthing factor (effectively vs non-effectively earthed) and temporary overvoltage (TOV) duration.`,
    },
    {
      equipment: 'HT Protection Relay (50/51 & 50N/51N)',
      calculatedValue: `Tx HT FLC = ${htFullLoadCurrentA} A · Magnetizing Inrush ≈ ${inrushCurrentHtRangeA}`,
      selectedRating: `Numeric IDMT O/C + E/F Relay (50/51, 50N/51N) — Final Settings Require Coordination Study`,
      selectionReason: `Instantaneous (50) and IDMT (51) curves must ride through transformer magnetizing inrush (8–12× FLC for ~0.1s) while clearing below IEC 60076-5 thermal damage curve and grading with LT ACB & upstream ${input.utilityName} feeder.`,
      classification: 'Requires Site / Manufacturer Verification',
      status: 'REQUIRES ENGINEER VERIFICATION',
      additionalDataRequired: `Formal Protection Coordination Study, transformer inrush/damage curves, and ${input.utilityName} upstream relay settings.`,
    },
    {
      equipment: 'HT Fuse / Drop-Out (DO) Fuse (Where Applicable)',
      calculatedValue: `Tx HT FLC = ${htFullLoadCurrentA} A · Inrush ≈ ${inrushCurrentHtRangeA}`,
      selectedRating:
        selectedKVA <= 315 || input.rmuTransformerFeederType === 'LBS_FUSE'
          ? `HRC Current-Limiting / DO Fuse (Applicable for LBS-Fused or Pole-Mounted tap — DO NOT select solely from FLC!)`
          : `Not Primary Protection (${selectedKVA} kVA indoor substation uses VCB + Relay; DO fuse only if utility overhead tap requires it)`,
      selectionReason: `Fuse rating MUST be verified against magnetizing inrush (0.1s pre-arcing), fuse time-current melting/clearing curves, downstream LT ACB takeover point, and ${input.utilityName} rules — never pick solely from FLC.`,
      classification: 'Requires Site / Manufacturer Verification',
      status: 'REQUIRES ENGINEER VERIFICATION',
      additionalDataRequired: `Fuse manufacturer time-current curves (e.g., IEC 60282-1) and ${input.utilityName} tapping specification.`,
    },
  ];

  const htOverallStatus: EngineeringStatus =
    vcbBreakingPass === false
      ? 'FAIL'
      : upstreamFaultMissing
      ? 'DATA REQUIRED'
      : 'REQUIRES ENGINEER VERIFICATION';

  const htOneLineReason =
    vcbBreakingPass === false
      ? `FAIL: Proposed ${input.htVcbBreakingKA} kA HT VCB is below ${htProspectiveIscKA} kA prospective 11 kV fault!`
      : upstreamFaultMissing
      ? `11 kV utility fault level missing — enter ${input.utilityName} fault MVA to verify HT VCB breaking duty.`
      : `12 kV 630 A VCB (${input.htVcbBreakingKA} kA) + ${htCtPrimary}/5 A Dual-Core CT — confirm ${input.utilityName} fault level & relay coordination.`;

  const ringLbsCount = input.rmuWays === 2 ? 1 : 2;
  const transformerFeederCount = input.rmuWays - ringLbsCount;
  const rmuStatus: EngineeringStatus =
    input.rmuTransformerFeederType === 'LBS_FUSE' && selectedKVA >= 500
      ? 'WARNING'
      : upstreamFaultMissing
      ? 'DATA REQUIRED'
      : 'REQUIRES ENGINEER VERIFICATION';

  const rmuConfig = {
    ratedVoltageKV: 12,
    ratedCurrentA: 630,
    ways: input.rmuWays,
    ringLbsCount,
    transformerFeederCount,
    incomingFeederConfig: `${ringLbsCount} × 630 A, 12 kV Load-Break Switch (LBS) + Earth Switch (Normal load switching ONLY — NO short-circuit fault breaking!)`,
    transformerFeederConfig:
      input.rmuTransformerFeederType === 'VCB'
        ? `${transformerFeederCount} × 630 A, 12 kV Vacuum Circuit Breaker (VCB) Tee-off with CT & Numeric 50/51/50N/51N Relay`
        : `${transformerFeederCount} × 200 A, 12 kV Switch-Fuse (LBS + Current-Limiting HRC Fuse) Tee-off (WARNING for ≥ 500 kVA — VCB strongly preferred)`,
    ringMainConfig:
      input.rmuWays === 2
        ? '2-Way Radial (1 Ring LBS + 1 Transformer Feeder)'
        : input.rmuWays === 3
        ? '3-Way Standard Ring Main (2 Ring LBS In/Out + 1 Transformer Feeder)'
        : '4-Way Ring Main (2 Ring LBS In/Out + 2 Transformer / Outgoing Feeders)',
    vcbBreakingCapacityKA:
      input.rmuTransformerFeederType === 'VCB'
        ? `${input.htVcbBreakingKA} kA RMS symmetrical (Applies STRICTLY to VCB feeder — NOT to LBS!)`
        : 'N/A for LBS (Short-circuit interruption relies exclusively on HRC fuse-links, never LBS contacts)',
    lbsBreakingNote:
      'CRITICAL ENGINEERING RULE: A Load-Break Switch (LBS) interrupts load current (630 A) only — NEVER assign VCB short-circuit breaking capacity (20/25 kA) to an LBS.',
    shortTimeWithstand: `${input.htVcbBreakingKA >= 25 ? '25' : '20'} kA for 1s or 3s (Icw) — verify against ${input.utilityName} fault level & clearing time`,
    utilityDataRequired: `${input.utilityName} 11 kV ring fault level (kA/MVA), SF6 vs solid-insulated approval, cable termination kit type, and SCADA/motorization spec.`,
    classification: 'Preliminary Recommendation' as RequirementClassification,
    status: rmuStatus,
    oneLineReason:
      input.rmuTransformerFeederType === 'LBS_FUSE' && selectedKVA >= 500
        ? `WARNING: Switch-Fuse tee-off selected for ${selectedKVA} kVA — VCB + numeric relay is recommended for ≥ 500 kVA.`
        : `${input.rmuWays}-Way 12 kV RMU (${ringLbsCount} LBS Ring + ${transformerFeederCount} ${input.rmuTransformerFeederType} Tee) · HT CT ${htCtPrimary}/5 A (distinct from LT CT ${ltCtPrimary}/5 A).`,
  };

  const metering = {
    htCtRatio: `${htCtPrimary}/5 A (calculated from ${htFullLoadCurrentA} A HT FLC at ${safeHtKV} kV)`,
    htCtAccuracyAndBurden: 'Class 0.5S / 0.2S (Billing), 10–15 VA (verify meter + cable loop VA)',
    htPtRatio: `${safeHtKV} kV/√3 to 110 V/√3 (3-Phase)`,
    htPtAccuracyAndBurden: 'Class 0.5 (or 0.2 per utility), 30–50 VA',
    ltCtRatio: `${ltCtPrimary}/5 A (independently calculated from ${ltFullLoadCurrentA} A LT FLC at ${vLT} V)`,
    ltCtAccuracyAndBurden: 'Class 0.5 / 1.0 (LT Check Metering & APFC), 10–15 VA',
    meterType: '3-Phase 4-Wire Programmable TOD Bi-Directional Static Energy Meter (kWh, kVArh, kVA MD, PF)',
    meterAccuracyClass: 'HT Billing: Class 0.5S/0.2S (IEC 62053-22) · LT Check: Class 0.5/1.0',
    meteringConnection: 'HT: 3-Element (3 CT + 3 PT) or Utility-approved 2-Element · LT: 3-Element Direct Voltage',
    ratioDistinctionNote: `HT Metering CT (${htCtPrimary}/5 A) and LT Metering CT (${ltCtPrimary}/5 A) are calculated independently from ${safeHtKV} kV and ${vLT} V currents.`,
    classification: 'Preliminary Recommendation' as RequirementClassification,
    status: 'REQUIRES ENGINEER VERIFICATION' as EngineeringStatus,
  };

  // ==========================================================================
  // 7. APFC / PFI CAPACITOR BANK (Section 7)
  // ==========================================================================
  const phi1 = Math.acos(safeInitialPF);
  const phi2 = Math.acos(safeTargetPF);
  const tanPhi1 = round3(Math.tan(phi1));
  const tanPhi2 = round3(Math.tan(phi2));
  const requiredKVAR = round2(Math.max(0, safeMaxDemandKW * (Math.tan(phi1) - Math.tan(phi2))));
  const selectedBankKVAR = requiredKVAR > 0 ? nextStandardRating(requiredKVAR, STANDARD_PFI_KVAR) : 0;
  const individualStepsKVAR = selectedBankKVAR > 0 ? buildCapacitorSteps(selectedBankKVAR) : [];
  const capacitorCurrentA =
    selectedBankKVAR > 0 ? round2((selectedBankKVAR * 1000) / (SQRT3 * vLT)) : 0;

  const pDetune = input.apfcDetunedPct / 100;
  const minRequiredCapVoltageV = round2(vLT / (1 - pDetune));
  const capacitorVoltageRatingV =
    minRequiredCapVoltageV <= 440 ? 440 : minRequiredCapVoltageV <= 480 ? 480 : 525;

  const detunedReactorSpec =
    input.apfcDetunedPct === 7
      ? `7% Detuned Iron-Core Reactors (Tuning ~189 Hz @ 50 Hz) paired with ${capacitorVoltageRatingV} V capacitors — verify exact manufacturer pairing & site THD.`
      : input.apfcDetunedPct === 14
      ? `14% Detuned Reactors (Tuning ~134 Hz @ 50 Hz) paired with ${capacitorVoltageRatingV} V capacitors — for high 3rd-harmonic installations.`
      : `0% Non-Detuned (WARNING: Risk of harmonic resonance in commercial buildings with VFDs, UPS, lifts, or LED drivers).`;

  const kvaBefore = apparentPowerKVA;
  const kvaAfter = safeMaxDemandKW > 0 ? round2(safeMaxDemandKW / safeTargetPF) : 0;
  const ltCurrentBeforeA = round2((kvaBefore * 1000) / (SQRT3 * vLT));
  const ltCurrentAfterA = round2((kvaAfter * 1000) / (SQRT3 * vLT));
  const currentReductionA = round2(Math.max(0, ltCurrentBeforeA - ltCurrentAfterA));
  const currentReductionPct =
    ltCurrentBeforeA > 0 ? round2((currentReductionA / ltCurrentBeforeA) * 100) : 0;

  let apfcStatus: EngineeringStatus = 'REQUIRES ENGINEER VERIFICATION';
  let apfcReason = `${selectedBankKVAR} kVAr (${requiredKVAR} kVAr req, ${capacitorCurrentA} A) with ${input.apfcDetunedPct}% detuning — harmonic study required before finalizing reactor %.`;
  if (input.apfcDetunedPct === 0) {
    apfcStatus = 'WARNING';
    apfcReason = `Non-detuned (0%) bank selected — high risk of harmonic amplification if VFDs/UPS/LEDs exist.`;
  } else if (input.siteThdVoltagePct !== null && input.siteThdVoltagePct > 5 && input.apfcDetunedPct < 14) {
    apfcStatus = 'WARNING';
    apfcReason = `Measured THD-V (${input.siteThdVoltagePct}%) > 5% IEEE 519 limit — verify 7% vs 14% detuning or active harmonic filter.`;
  }

  // ==========================================================================
  // 9. STANDBY / PRIME DIESEL GENERATOR SIZING — DYNAMIC & NEVER STUCK AT 500kVA
  // ==========================================================================
  const safeGenPF =
    Number.isFinite(input.genPF) && input.genPF >= 0.5 && input.genPF <= 1.0 ? input.genPF : 0.8;
  const safeDeratingPct =
    Number.isFinite(input.genDeratingPct) && input.genDeratingPct >= 0 && input.genDeratingPct <= 40
      ? input.genDeratingPct
      : 5;
  const derateFactor = 1 - safeDeratingPct / 100;
  const safeEssKW = Math.max(0, Number.isFinite(input.genEssentialLoadKW) ? input.genEssentialLoadKW : 0);

  const manualGenEntered = input.genStandbyKVA > 0 || input.genPrimeKVA > 0;
  const genNotConfigured = !manualGenEntered && safeEssKW <= 0;
  const autoSizedFromEssentialLoad = !manualGenEntered && safeEssKW > 0;

  let effectiveStandbyKVA = input.genStandbyKVA;
  let effectivePrimeKVA = input.genPrimeKVA;

  if (autoSizedFromEssentialLoad) {
    // Auto-size standby & prime from essential load kW (85% standby / 80% prime target, ISO 8528 ~1.1× ratio)
    const reqPrimeKVA = safeEssKW / Math.max(0.1, safeGenPF * derateFactor * 0.8);
    const reqStandbyKVA = safeEssKW / Math.max(0.1, safeGenPF * derateFactor * 0.9);
    effectivePrimeKVA = nextStandardRating(Math.max(10, reqPrimeKVA), STANDARD_GENERATOR_KVA);
    effectiveStandbyKVA = nextStandardRating(
      Math.max(effectivePrimeKVA, reqStandbyKVA * 1.1),
      STANDARD_GENERATOR_KVA
    );
  } else if (manualGenEntered) {
    if (effectiveStandbyKVA > 0 && effectivePrimeKVA <= 0) {
      effectivePrimeKVA = round2(effectiveStandbyKVA * 0.9);
    } else if (effectivePrimeKVA > 0 && effectiveStandbyKVA <= 0) {
      effectiveStandbyKVA = round2(effectivePrimeKVA * 1.1);
    }
  }

  // Standby Rating (Emergency Standby Power - ESP)
  const standbyRatedKW = round2(effectiveStandbyKVA * safeGenPF);
  const standbyDeratedKW = round2(standbyRatedKW * derateFactor);
  const standbyLoadingNameplatePct =
    standbyRatedKW > 0 ? round2((safeEssKW / standbyRatedKW) * 100) : 0;
  const standbyLoadingDeratedPct =
    standbyDeratedKW > 0 ? round2((safeEssKW / standbyDeratedKW) * 100) : 0;
  const standbyCurrentA = round2((effectiveStandbyKVA * 1000) / (SQRT3 * vLT));

  // Prime Rating (Prime Running Power - PRP) — ALWAYS calculated & shown separately!
  const primeRatedKW = round2(effectivePrimeKVA * safeGenPF);
  const primeDeratedKW = round2(primeRatedKW * derateFactor);
  const primeLoadingNameplatePct =
    primeRatedKW > 0 ? round2((safeEssKW / primeRatedKW) * 100) : 0;
  const primeLoadingDeratedPct =
    primeDeratedKW > 0 ? round2((safeEssKW / primeDeratedKW) * 100) : 0;
  const primeCurrentA = round2((effectivePrimeKVA * 1000) / (SQRT3 * vLT));

  // Motor Starting, Transient Voltage Dip & First Step Load Pickup
  const starterMap: Record<GenMotorStarter, { mult: number; label: string }> = {
    dol: { mult: 6.0, label: 'DOL Starter (6.0× FLC)' },
    star_delta: { mult: 2.5, label: 'Star-Delta (2.5× FLC)' },
    soft_starter: { mult: 3.0, label: 'Soft Starter (3.0× FLC)' },
    vfd: { mult: 1.5, label: 'VFD Drive (1.5× FLC)' },
  };
  const starterInfo = starterMap[input.genMotorStarter] ?? starterMap.star_delta;
  const safeLargestMotorKW = Math.max(0, input.genLargestMotorKW || 0);
  const motorFlcA =
    safeLargestMotorKW > 0 ? (safeLargestMotorKW * 1000) / (SQRT3 * vLT * 0.85 * 0.90) : 0;
  const motorStartingCurrentA = round2(motorFlcA * starterInfo.mult);
  const motorStartingKVA = round2((SQRT3 * vLT * motorStartingCurrentA) / 1000);
  const xdDoublePrime =
    Number.isFinite(input.genXdDoublePrime) && input.genXdDoublePrime > 0.05
      ? input.genXdDoublePrime
      : 0.15;

  const estimatedVDropOnPrimePct =
    effectivePrimeKVA > 0
      ? round2(((motorStartingKVA * xdDoublePrime) / (effectivePrimeKVA + motorStartingKVA * xdDoublePrime)) * 100)
      : 0;
  const estimatedVDropOnStandbyPct =
    effectiveStandbyKVA > 0
      ? round2(((motorStartingKVA * xdDoublePrime) / (effectiveStandbyKVA + motorStartingKVA * xdDoublePrime)) * 100)
      : 0;

  const firstStepPct = Math.min(100, Math.max(10, input.genFirstStepLoadPct || 55));
  const firstStepLoadKW = round2((safeEssKW * firstStepPct) / 100);
  const firstStepPctOfPrime =
    primeDeratedKW > 0 ? round2((firstStepLoadKW / primeDeratedKW) * 100) : 0;
  const firstStepAcceptable = firstStepPctOfPrime <= 65; // ISO 8528 G2/G3 typical single-step limit

  // Suitability Verdicts (Never assume suitable just because kVA >= kW!)
  const suitableForContinuousPrime =
    primeDeratedKW > 0 &&
    primeLoadingDeratedPct <= 80 &&
    estimatedVDropOnPrimePct <= 15 &&
    firstStepAcceptable;
  const suitableForEmergencyStandby =
    standbyDeratedKW > 0 &&
    standbyLoadingDeratedPct <= 100 &&
    estimatedVDropOnStandbyPct <= 20;

  const governingGenCurrentA = Math.max(standbyCurrentA, primeCurrentA);
  const genAcbFrame = nextStandardRating(Math.max(100, governingGenCurrentA * 1.15), acbFrames);
  const genAcbIr = round2(Math.min(genAcbFrame, Math.ceil(governingGenCurrentA / 10) * 10));
  const atsRatingA = nextStandardRating(
    Math.max(ltFullLoadCurrentA, governingGenCurrentA) * 1.15,
    [100, 125, 160, 200, 250, 400, 630, 800, 1000, 1250, 1600, 2000, 2500, 3200]
  );

  let genStatus: EngineeringStatus = 'REQUIRES ENGINEER VERIFICATION';
  let genSuitabilitySummary = '';
  let genOneLineReason = '';

  if (genNotConfigured) {
    genStatus = 'DATA REQUIRED';
    genSuitabilitySummary =
      'Generator essential load not entered — enter Essential Load (kW) in the "APFC, Busbar & Gen" tab to auto-size the generator, or enter Standby/Prime kVA ratings manually.';
    genOneLineReason = 'Essential load not entered — enter essential load kW to size generator.';
  } else if (!suitableForEmergencyStandby || (input.genRatingMode === 'prime' && primeLoadingDeratedPct > 100)) {
    genStatus = 'FAIL';
    genSuitabilitySummary = `UNSUITABLE: Essential load (${safeEssKW} kW) exceeds derated ${input.genRatingMode === 'prime' ? `Prime (${primeDeratedKW} kW)` : `Standby (${standbyDeratedKW} kW)`} capacity or motor-start dip (${estimatedVDropOnStandbyPct}%) exceeds 20%. Upsize generator or shed non-essential loads.`;
    genOneLineReason = `FAIL: ${safeEssKW} kW load exceeds derated capacity (Prime ${primeLoadingDeratedPct}% / Standby ${standbyLoadingDeratedPct}%).`;
    warnings.push(genSuitabilitySummary);
  } else if (!suitableForContinuousPrime) {
    genStatus = 'WARNING';
    genSuitabilitySummary = `EMERGENCY STANDBY ONLY (NOT SUITABLE FOR CONTINUOUS PRIME): On Prime rating (${effectivePrimeKVA} kVA = ${primeRatedKW} kW, ${primeDeratedKW} kW derated after ${safeDeratingPct}%), ${safeEssKW} kW is ${primeLoadingDeratedPct}% loaded (>80% continuous guideline). On Emergency Standby (${effectiveStandbyKVA} kVA = ${standbyRatedKW} kW, ${standbyDeratedKW} kW derated), loading is ${standbyLoadingDeratedPct}%. Upsize to ≥ ${nextStandardRating(safeEssKW / (safeGenPF * derateFactor * 0.8), STANDARD_GENERATOR_KVA)} kVA Prime for continuous prime operation or shed non-essential HVAC on backup.`;
    genOneLineReason = `Prime ${primeLoadingDeratedPct}% (${primeDeratedKW} kW derated — unsuitable for continuous Prime) · Standby ${standbyLoadingDeratedPct}% (${standbyDeratedKW} kW derated).`;
    warnings.push(
      `Generator Prime loading is ${primeLoadingDeratedPct}% (${safeEssKW} kW / ${primeDeratedKW} kW derated) — suitable for Emergency Standby (${standbyLoadingDeratedPct}%) ONLY, NOT continuous Prime!`
    );
  } else {
    genStatus = 'REQUIRES ENGINEER VERIFICATION';
    genSuitabilitySummary = `${autoSizedFromEssentialLoad ? 'Auto-sized from essential load: ' : ''}Suitable for BOTH Continuous Prime (${effectivePrimeKVA} kVA, ${primeLoadingDeratedPct}% of ${primeDeratedKW} kW derated) and Emergency Standby (${effectiveStandbyKVA} kVA, ${standbyLoadingDeratedPct}% of ${standbyDeratedKW} kW derated), with ${estimatedVDropOnPrimePct}% motor-start dip. Verify manufacturer generator decrement curve and alternator thermal withstand.`;
    genOneLineReason = `${autoSizedFromEssentialLoad ? 'Auto-sized · ' : ''}Standby ${effectiveStandbyKVA} kVA (${standbyLoadingDeratedPct}%) · Prime ${effectivePrimeKVA} kVA (${primeLoadingDeratedPct}%) · Dip ${estimatedVDropOnPrimePct}%.`;
  }

  // ==========================================================================
  // 11. EARTHING & GROUNDING (Mutual Resistance + Sverak Grid — Never Naive R1/n!)
  // ==========================================================================
  const safeRho = Math.max(1, Number.isFinite(input.soilResistivityOhmM) ? input.soilResistivityOhmM : 35);
  const safeRodL = Math.max(1.2, Number.isFinite(input.earthRodLengthM) ? input.earthRodLengthM : 3.0);
  const safeRodD = Math.max(10, Number.isFinite(input.earthRodDiameterMm) ? input.earthRodDiameterMm : 16);
  const safeSpacingM = Math.max(1.5, Number.isFinite(input.earthRodSpacingM) ? input.earthRodSpacingM : safeRodL * 2);
  const safeGridArea = Math.max(4, Number.isFinite(input.earthGridAreaSqM) ? input.earthGridAreaSqM : 48);
  const dMeters = safeRodD / 1000;

  // Dwight single vertical rod formula
  const lnTerm = Math.max(1.5, Math.log((4 * safeRodL) / dMeters) - 1);
  const singleRodResistanceOhm = round2((safeRho / (2 * Math.PI * safeRodL)) * lnTerm);

  // Spacing-dependent mutual resistance factor for n parallel rods (Tagg / IEEE 80 interference curve)
  const computeMutualFactor = (n: number, L: number, s: number): number => {
    if (n <= 1) return 1.0;
    // Interference sum λ(n) grows monotonically with n as rods interact in finite area
    const lambdaN = 1.0 + 1.45 * Math.log(n);
    const ratio = L / Math.max(0.5, s);
    return round3(1 + (ratio / lnTerm) * lambdaN * 2.0);
  };

  // Sverak buried grid + rods combined estimate (depth h = 0.6 m)
  const computeGridPlusRodsOhm = (n: number): { mutualF: number; rodsOnly: number; gridPlusRods: number } => {
    const mutualF = computeMutualFactor(n, safeRodL, safeSpacingM);
    const rodsOnly = round2((singleRodResistanceOhm / n) * mutualF);
    const h = 0.6;
    const gridPerimeterAndMeshM = 4 * Math.sqrt(safeGridArea) + 2 * Math.sqrt(safeGridArea);
    const totalBuriedLengthM = gridPerimeterAndMeshM + n * safeRodL;
    const sqrt20A = Math.sqrt(20 * safeGridArea);
    const sverakR =
      safeRho * (1 / totalBuriedLengthM + (1 / sqrt20A) * (1 + 1 / (1 + h * (20 / sqrt20A))));
    return { mutualF, rodsOnly, gridPlusRods: round2(sverakR) };
  };

  let rodCount = input.earthRodCountOverride > 0 ? Math.min(40, Math.round(input.earthRodCountOverride)) : 2;
  let earthEval = computeGridPlusRodsOhm(rodCount);

  if (input.earthRodCountOverride <= 0) {
    // Estimate rods needed for rods+grid to approach target, capped at 16 (warn if deeper bores/larger grid needed)
    while (earthEval.gridPlusRods > input.earthTargetOhm && rodCount < 16) {
      rodCount += 1;
      earthEval = computeGridPlusRodsOhm(rodCount);
    }
  }

  const earthConductorMinAreaMm2 = round2(
    ((governingLtIscKA * 1000) * Math.sqrt(safeFaultTimeS)) / 143
  );
  const gridStripMm2 = Math.max(120, Math.ceil(earthConductorMinAreaMm2 / 25) * 25);

  let earthingStatus: EngineeringStatus = 'REQUIRES ENGINEER VERIFICATION';
  let earthingReason = `Est. Grid+Rods ≈ ${earthEval.gridPlusRods} Ω (Rods-only with mutual coupling: ${earthEval.rodsOnly} Ω) — MUST be verified on-site with an earth tester.`;
  if (input.earthMeasuredOhm !== null && input.earthMeasuredOhm > 0) {
    if (input.earthMeasuredOhm <= input.earthTargetOhm) {
      earthingStatus = 'PASS';
      earthingReason = `Site-measured earth resistance (${input.earthMeasuredOhm} Ω) meets ≤ ${input.earthTargetOhm} Ω target.`;
    } else {
      earthingStatus = 'FAIL';
      earthingReason = `FAIL: Site-measured resistance (${input.earthMeasuredOhm} Ω) exceeds target ≤ ${input.earthTargetOhm} Ω — add deep-driven rods, soil enhancement, or larger grid.`;
      warnings.push(earthingReason);
    }
  } else if (earthEval.gridPlusRods > input.earthTargetOhm) {
    earthingStatus = 'WARNING';
    earthingReason = `Even with ${rodCount} rods + ${safeGridArea} m² mesh, estimated R (${earthEval.gridPlusRods} Ω) > ${input.earthTargetOhm} Ω target — enlarge grid area, use deeper rods, or soil conditioning.`;
    warnings.push(earthingReason);
  }

  const earthingSubsystems: SubstationDesignReport['earthing']['subsystems'] = [
    {
      subsystem: '1. Transformer Neutral Earthing',
      specification: `2 dedicated neutral earth pits bonded via test links to LV star neutral bushing; verify combined R ≤ ${input.earthTargetOhm} Ω by earth tester.`,
      classification: 'Mandatory Standard Requirement',
      status: earthingStatus,
    },
    {
      subsystem: '2. Transformer Tank & Body Earthing',
      specification: `2 distinct mechanically protected Cu strips (≥ ${gridStripMm2} mm²) from transformer tank body to main substation earth grid.`,
      classification: 'Mandatory Standard Requirement',
      status: 'REQUIRES ENGINEER VERIFICATION',
    },
    {
      subsystem: '3. HT & LT Panel Earthing',
      specification: `Connect HT VCB/RMU and LT Main Switchboard earth bars at both ends to main earth grid; verify 11 kV & LV fault thermal duty.`,
      classification: 'Mandatory Standard Requirement',
      status: 'REQUIRES ENGINEER VERIFICATION',
    },
    {
      subsystem: '4. Standby Generator Earthing',
      specification: `Separate generator body earth (2 points) + generator neutral earth coordinated with 4-Pole ATS earthing scheme (prevent parallel neutral-earth loops).`,
      classification: 'Requires Site / Manufacturer Verification',
      status: 'REQUIRES ENGINEER VERIFICATION',
    },
    {
      subsystem: '5. Lightning Arrester (LA) Earthing',
      specification: `Dedicated low-inductance straight down-conductor to separate LA pit (bonded underground to main grid per IEEE/IEC equipotential surge rules).`,
      classification: 'Requires Site / Manufacturer Verification',
      status: 'REQUIRES ENGINEER VERIFICATION',
    },
  ];

  // ==========================================================================
  // 6B. SHORT-CIRCUIT EQUIPMENT VERIFICATION MATRIX (Strict Honest Statuses!)
  // ==========================================================================
  const scEquipmentChecks: SubstationDesignReport['shortCircuit']['equipmentChecks'] = [
    {
      equipment: 'LT Main ACB Breaking Capacity (Icu / Ics)',
      faultDuty: `Terminal I''k3 = ${terminalIscKA} kA · Panel I''k3 = ${panelEndIscKA} kA · Peak ip = ${peakFaultTerminalKA} kA`,
      proposedRating: `${acbBreakingKA} kA (Icu = Ics @ ${vLT} V)`,
      status: !breakingCapacityPass
        ? 'FAIL'
        : upstreamFaultMissing
        ? 'DATA REQUIRED'
        : input.faultDataConfirmed
        ? 'PASS'
        : 'REQUIRES ENGINEER VERIFICATION',
      note: !breakingCapacityPass
        ? 'ACB breaking capacity is LESS than IEC 60909 prospective fault!'
        : input.faultDataConfirmed
        ? 'Verified against confirmed utility fault data & IEC 60909 model.'
        : 'Cannot mark PASS until utility 11 kV fault MVA and transformer %Z test sheet are confirmed.',
    },
    {
      equipment: 'HT VCB Breaking Capacity (12 kV)',
      faultDuty:
        htProspectiveIscKA !== null
          ? `${htProspectiveIscKA} kA (from ${input.upstreamFaultMVA} MVA ${input.faultDataConfirmed ? 'confirmed' : 'assumed'})`
          : 'DATA REQUIRED (Enter 11 kV Fault MVA)',
      proposedRating: `${input.htVcbBreakingKA} kA at 12 kV`,
      status: vcbItemStatus,
      note: `Requires official ${input.utilityName} 11 kV 3-phase and earth-fault level letter.`,
    },
    {
      equipment: `LT Busbar Thermal & Electrodynamic Withstand (${selectedBusbar.material})`,
      faultDuty: `Min Area = ${selectedBusbar.minThermalScAreaMm2} mm² (${governingLtIscKA} kA, ${safeFaultTimeS}s) · Force ≈ ${selectedBusbar.electrodynamicForceNPerM} N/m`,
      proposedRating: `${selectedBusbar.areaPerPhaseMm2} mm² (${selectedBusbar.configuration})`,
      status: !selectedBusbar.thermalScPass
        ? 'FAIL'
        : upstreamFaultMissing
        ? 'DATA REQUIRED'
        : 'REQUIRES ENGINEER VERIFICATION',
      note: 'Requires IEC 61439-1 short-circuit type-test verification & insulator support spacing check.',
    },
    {
      equipment: `LT Main Cable Adiabatic Thermal Withstand (${input.cableMaterial} ${input.cableInsulation})`,
      faultDuty: `Min Area = ${minScAreaMm2} mm² (${governingLtIscKA} kA, ${safeFaultTimeS}s, K=${kFactorCable})`,
      proposedRating: `${totalPhaseAreaMm2} mm² (${chosenRuns} × ${chosenCableRow.sizeMm2} sq.mm)`,
      status: !shortCircuitWithstandPass
        ? 'FAIL'
        : upstreamFaultMissing
        ? 'DATA REQUIRED'
        : input.faultDataConfirmed
        ? 'PASS'
        : 'REQUIRES ENGINEER VERIFICATION',
      note: 'Verify actual ACB let-through energy (I²t) and cable manufacturer short-circuit rating.',
    },
    {
      equipment: '11 kV RMU Short-Time Withstand (Icw)',
      faultDuty:
        htProspectiveIscKA !== null
          ? `${htProspectiveIscKA} kA (${input.faultDataConfirmed ? 'confirmed' : 'assumed'})`
          : 'DATA REQUIRED',
      proposedRating: `${rmuConfig.shortTimeWithstand}`,
      status: upstreamFaultMissing ? 'DATA REQUIRED' : 'REQUIRES ENGINEER VERIFICATION',
      note: 'LBS has NO fault-breaking rating; verify Icw against upstream utility clearing time.',
    },
  ];

  const scStatus: EngineeringStatus = scEquipmentChecks.some((c) => c.status === 'FAIL')
    ? 'FAIL'
    : upstreamFaultMissing
    ? 'DATA REQUIRED'
    : input.faultDataConfirmed
    ? 'PASS'
    : 'REQUIRES ENGINEER VERIFICATION';

  const scOneLineReason =
    scStatus === 'FAIL'
      ? 'FAIL: One or more devices fall below calculated IEC 60909 fault duty!'
      : upstreamFaultMissing
      ? `DATA REQUIRED: Enter ${input.utilityName} 11 kV fault MVA; current ${terminalIscKA} kA is stiff-source upper bound only.`
      : input.faultDataConfirmed
      ? `IEC 60909 Terminal I''k3 = ${terminalIscKA} kA (Panel ${panelEndIscKA} kA, Peak ${peakFaultTerminalKA} kA) — equipment ratings pass.`
      : `IEC 60909 Terminal I''k3 = ${terminalIscKA} kA (Panel ${panelEndIscKA} kA, Peak ${peakFaultTerminalKA} kA) — confirm utility fault letter & Tx %Z.`;

  // ==========================================================================
  // 2. BNBC 2020 & IEC STANDARDS VERIFICATION MATRIX (Section 2)
  // ==========================================================================
  const standardsMatrix: SubstationDesignReport['standardsMatrix'] = {
    utilityName: input.utilityName,
    items: [
      {
        topic: 'HT/LT Substation Room Safety, Clearance & Fire/Oil Containment',
        standardRef: 'BNBC 2020 Part 8 Ch. 1 — Reference Verification Required for Exact Clause',
        classification: 'Mandatory Standard Requirement',
        status: 'REQUIRES ENGINEER VERIFICATION',
        details:
          'Verify exact room clearance, ventilation, oil soak pit / dry-type fire barrier, and emergency exit clauses directly from official BNBC 2020 Gazette (11 Feb 2021). Do NOT claim automatic BNBC compliance.',
      },
      {
        topic: 'Transformer Continuous Loading Limit & Optional Design Margin',
        standardRef: `${safeLoadingLimitPct}% Limit · ${input.projectDesignMargin}× Project Margin (Configurable)`,
        classification: 'Engineering Assumption',
        status: txStatus,
        details:
          '80% continuous transformer loading and optional 1.20/1.25/1.30 design margins are configurable engineering practice / utility criteria — NOT fabricated mandatory BNBC clauses.',
      },
      {
        topic: 'Short-Circuit Calculation & Switchgear Breaking Capacity',
        standardRef: 'IEC 60909-0 / IEC 62271 / IEC 60947-2',
        classification: 'Engineering Assumption',
        status: scStatus,
        details: `Uses c_max=${cMaxLV}, K_T=${kTFactor}, assumed %Z=${safeImpedancePct}%, and ${upstreamFaultMissing ? 'MISSING' : `${input.upstreamFaultMVA} MVA (${input.faultDataConfirmed ? 'confirmed' : 'unconfirmed'})`} upstream fault.`,
      },
      {
        topic: 'LT Cable Ampacity, Derating & ECC Thermal Sizing',
        standardRef: 'IEC 60364-5-52 / IEC 60364-5-54 + Manufacturer Datasheet',
        classification: 'Preliminary Recommendation',
        status: cableStatus,
        details:
          'Base ampacity uses IEC 60364-5-52 reference values; verify final R, X, bending radius, and current rating from BRB / BBS / Paradise datasheets.',
      },
      {
        topic: 'LT Switchboard Busbar Temperature Rise & Electrodynamic Force',
        standardRef: 'IEC 61439-1 / DIN 43671',
        classification: 'Requires Site / Manufacturer Verification',
        status: selectedBusbar.status,
        details:
          'Cross-sectional area alone does NOT guarantee continuous current capacity; switchgear manufacturer type-test verification is required.',
      },
      {
        topic: 'Substation Earthing, Step/Touch Voltage & Utility Sanction',
        standardRef: `IEEE Std 80 / IEC 61936 / ${input.utilityName} Guidelines — Reference Verification Required`,
        classification: 'Requires Site / Manufacturer Verification',
        status: earthingStatus,
        details:
          'Final earth resistance must be measured with a calibrated earth tester after installation; 11 kV fault letter and load sanction must be obtained from utility.',
      },
    ],
  };

  // ==========================================================================
  // OVERALL VERIFICATION STATUS (Strict Honest Rollup — Never Blind Green PASS!)
  // ==========================================================================
  const allSectionStatuses: EngineeringStatus[] = [
    txStatus,
    htOverallStatus,
    rmuStatus,
    acbStatus,
    scStatus,
    apfcStatus,
    selectedBusbar.status,
    genStatus,
    cableStatus,
    earthingStatus,
  ];

  let overallStatus: EngineeringStatus = 'REQUIRES ENGINEER VERIFICATION';
  let overallStatusReason =
    'All preliminary checks passed, but site measurements, manufacturer datasheets, and licensed engineer sign-off are required.';

  if (allSectionStatuses.includes('FAIL')) {
    overallStatus = 'FAIL';
    overallStatusReason =
      'One or more critical engineering checks FAILED (review red FAIL badges below before proceeding).';
  } else if (allSectionStatuses.includes('DATA REQUIRED') || safeMaxDemandKW <= 0) {
    overallStatus = 'DATA REQUIRED';
    overallStatusReason =
      'Essential project inputs (such as utility fault MVA, cable route length, or load) are missing.';
  } else if (allSectionStatuses.includes('WARNING') || input.isDemoData) {
    overallStatus = 'WARNING';
    overallStatusReason = input.isDemoData
      ? 'Running on DEMO DATA with active engineering warnings (e.g., Generator Prime loading at ' +
        `${primeLoadingDeratedPct}%` +
        '). Replace with project inputs and resolve warnings.'
      : 'Preliminary calculation completed with important engineering warnings — review amber WARNING sections.';
  } else if (
    input.faultDataConfirmed &&
    input.earthMeasuredOhm !== null &&
    input.earthMeasuredOhm <= input.earthTargetOhm &&
    input.siteThdVoltagePct !== null &&
    !input.isDemoData &&
    allSectionStatuses.every((s) => s === 'PASS' || s === 'REQUIRES ENGINEER VERIFICATION')
  ) {
    overallStatus = 'REQUIRES ENGINEER VERIFICATION';
    overallStatusReason =
      'All defined checks pass with entered site data; final manufacturer type-tests and licensed engineer sign-off remain required.';
  }

  // ==========================================================================
  // STRUCTURED SECTION HEADERS & DETAILED CALCULATION BLOCKS
  // ==========================================================================
  const sectionHeaders: SectionSummaryHeader[] = [
    {
      id: 'transformer',
      num: '1',
      title: 'Transformer Sizing & Unified HT/LT Currents',
      mainResult: `${selectedKVA} kVA (${actualLoadingPct}% Loaded)`,
      importantRating: `HT ${htFullLoadCurrentA} A · LT ${ltFullLoadCurrentA} A (@ ${vLT} V)`,
      status: txStatus,
      classification: 'Preliminary Recommendation',
      oneLineReason: txReason,
    },
    {
      id: 'ht_switchgear',
      num: '2',
      title: 'HT Switchgear & Protection (11 kV)',
      mainResult: `12 kV 630 A VCB (${input.htVcbBreakingKA} kA)`,
      importantRating: `HT CT ${htCtPrimary}/5 A · PT ${safeHtKV}kV/110V`,
      status: htOverallStatus,
      classification: 'Preliminary Recommendation',
      oneLineReason: htOneLineReason,
    },
    {
      id: 'rmu_metering',
      num: '3',
      title: 'RMU Configuration & Separate HT/LT Metering',
      mainResult: `${input.rmuWays}-Way RMU (${ringLbsCount} LBS + ${transformerFeederCount} ${input.rmuTransformerFeederType})`,
      importantRating: `HT CT ${htCtPrimary}/5 A · LT CT ${ltCtPrimary}/5 A`,
      status: rmuStatus,
      classification: 'Preliminary Recommendation',
      oneLineReason: rmuConfig.oneLineReason,
    },
    {
      id: 'lt_acb',
      num: '4',
      title: `LT Main ACB & Protection (${vLT} V)`,
      mainResult: `${frameRatingA} A Frame · Trip Ir = ${longTimeSettingIrA} A`,
      importantRating: `4P Draw-out · Icu = Ics = ${acbBreakingKA} kA`,
      status: acbStatus,
      classification: 'Preliminary Recommendation',
      oneLineReason: acbReason,
    },
    {
      id: 'short_circuit',
      num: '5',
      title: `IEC 60909 Short-Circuit Fault Study (${vLT} V)`,
      mainResult: `Terminal I''k3 = ${terminalIscKA} kA · Panel = ${panelEndIscKA} kA`,
      importantRating: `Peak ip = ${peakFaultTerminalKA} kA (κ = ${kappaTerminal})`,
      status: scStatus,
      classification: 'Engineering Assumption',
      oneLineReason: scOneLineReason,
    },
    {
      id: 'apfc',
      num: '6',
      title: 'APFC / PFI Capacitor Bank & Harmonics',
      mainResult: `${selectedBankKVAR} kVAr Bank (${requiredKVAR} kVAr req)`,
      importantRating: `${capacitorCurrentA} A · ${capacitorVoltageRatingV} V · ${input.apfcDetunedPct}% Detuned`,
      status: apfcStatus,
      classification: 'Preliminary Recommendation',
      oneLineReason: apfcReason,
    },
    {
      id: 'busbar',
      num: '7',
      title: 'Copper & Aluminium Main Busbar Audit',
      mainResult: `${selectedBusbar.configuration}`,
      importantRating: `Derated ${selectedBusbar.verifiedContinuousAmpacityA} A · Area ${selectedBusbar.areaPerPhaseMm2} mm²`,
      status: selectedBusbar.status,
      classification: 'Requires Site / Manufacturer Verification',
      oneLineReason: `${selectedBusbar.material} derated ampacity ${selectedBusbar.verifiedContinuousAmpacityA} A (vs ${frameRatingA} A frame, SC min ${selectedBusbar.minThermalScAreaMm2} mm²) — IEC 61439 type test required.`,
    },
    {
      id: 'generator',
      num: '8',
      title: 'Diesel Generator Sizing (Prime vs Standby)',
      mainResult: genNotConfigured
        ? 'Not Configured — Enter Essential Load (kW)'
        : `Standby ${effectiveStandbyKVA} kVA (${standbyLoadingDeratedPct}%) · Prime ${effectivePrimeKVA} kVA (${primeLoadingDeratedPct}%)`,
      importantRating: genNotConfigured
        ? 'Awaiting essential load kW or manual kVA'
        : `ATS ${atsRatingA} A · Motor Dip ${estimatedVDropOnPrimePct}%`,
      status: genStatus,
      classification: 'Preliminary Recommendation',
      oneLineReason: genOneLineReason,
    },
    {
      id: 'cable',
      num: '9',
      title: `LT Main Feeder Cable & Voltage Drop (${vLT} V)`,
      mainResult: `${chosenRuns} × ${chosenCableRow.sizeMm2} sq.mm ${input.cableMaterial} ${input.cableInsulation}`,
      importantRating: `Iz = ${chosenTotalDeratedA} A (≥ ${longTimeSettingIrA} A) · ΔV = ${voltageDropAtFlcPct}%`,
      status: cableStatus,
      classification: 'Preliminary Recommendation',
      oneLineReason: cableReason,
    },
    {
      id: 'earthing',
      num: '10',
      title: 'Substation Earthing & Grounding System',
      mainResult: `Est. ${earthEval.gridPlusRods} Ω (${rodCount} rods + ${safeGridArea} m² grid)`,
      importantRating: `Measured: ${input.earthMeasuredOhm !== null ? `${input.earthMeasuredOhm} Ω` : 'Pending Earth Tester'} · Target ≤ ${input.earthTargetOhm} Ω`,
      status: earthingStatus,
      classification: 'Requires Site / Manufacturer Verification',
      oneLineReason: earthingReason,
    },
    {
      id: 'standards',
      num: '11',
      title: 'BNBC 2020 & IEC Standards Classification Matrix',
      mainResult: `${standardsMatrix.items.length} Audited Compliance Domains`,
      importantRating: `Utility: ${input.utilityName} · ${missingDataList.length} Missing Verification Item(s)`,
      status: missingDataList.length > 0 ? 'REQUIRES ENGINEER VERIFICATION' : 'PASS',
      classification: 'Mandatory Standard Requirement',
      oneLineReason:
        'Separates mandatory standard rules, engineering assumptions, preliminary recommendations, and items needing site/manufacturer verification.',
    },
  ];

  const calculationBlocks: CalculationBlock[] = [
    {
      id: 'calc_tx',
      title: '1. Apparent Power, Transformer Sizing & Unified Currents',
      formula: 'S_MD = P_MD / PF₁  |  S_limit = S_MD / (Limit%/100)  |  I_FL = (kVA × 1000) / (√3 × V)',
      inputValues: `P_MD = ${safeMaxDemandKW} kW, PF₁ = ${safeInitialPF}, Limit = ${safeLoadingLimitPct}%, Project Margin = ${input.projectDesignMargin}×, V_HT = ${safeHtKV} kV, V_LT = ${vLT} V`,
      steps: [
        `PF Sizing Basis (${pfBasis === 'before_pfi' ? 'Before PFI' : 'After PFI'}): ${substitutedKvaFormula}`,
        `Pre-PFI Demand (PF₁=${safeInitialPF}) = ${apparentPowerBeforePfiKVA} kVA · Post-PFI Demand (PF₂=${safeTargetPF}) = ${apparentPowerAfterPfiKVA} kVA`,
        `Required Capacity @ ${safeLoadingLimitPct}% loading limit = ${apparentPowerKVA} / ${loadingFraction} = ${requiredAtLoadingLimitKVA} kVA`,
        `Optional Project Design Margins (separate from loading limit): 1.20× = ${marginComparison[0].requiredKVA} kVA · 1.25× = ${marginComparison[1].requiredKVA} kVA · 1.30× = ${marginComparison[2].requiredKVA} kVA`,
        `Selected Standard Transformer = ${selectedKVA} kVA → Actual Loading = ${actualLoadingPct}%, Spare = ${spareCapacityKVA} kVA (${spareCapacityKW} kW)`,
        `HT Currents (${safeHtKV} kV): FLC = (${selectedKVA}×1000)/(√3×${vHT}) = ${htFullLoadCurrentA} A | Actual = ${htActualLoadCurrentA} A`,
        `LT Currents (${vLT} V unified): FLC = (${selectedKVA}×1000)/(√3×${vLT}) = ${ltFullLoadCurrentA} A | Actual = ${ltActualLoadCurrentA} A`,
      ],
      finalResult: `${selectedKVA} kVA (${actualLoadingPct}% loaded)`,
      unit: 'kVA',
      selectedStandardRating: `${selectedKVA} kVA, ${safeHtKV}kV/${vLT}V, ${input.vectorGroup}, ${input.transformerCooling}, Z=${safeImpedancePct}%`,
      classification: 'Preliminary Recommendation',
      status: txStatus,
      engineeringNotes: `${pfBasisDisclosure} ${input.loadingCriterionSource}.`,
    },
    {
      id: 'calc_sc',
      title: `2. Short-Circuit Study — Simple Formula & IEC 60909 (${vLT} V)`,
      formula: "I_sc(simple) = LT FLA / (%Z/100)  |  I''k3(IEC 60909) = (c_max × V_LT) / (√3 × |Z_Q + K_T·Z_T + Z_cable|) + I''kM",
      inputValues: `LT FLA = ${ltFullLoadCurrentA} A, %Z = ${safeImpedancePct}%, c_max = ${cMaxLV}, K_T = ${kTFactor}, Upstream = ${upstreamFaultMissing ? 'DATA REQUIRED' : `${input.upstreamFaultMVA} MVA`}, Cable = ${safeCableLengthM} m, Motors = ${safeMotorKW} kW`,
      steps: [
        `Simple Infinite-Bus Transformer Fault: ${simpleTransformerIscFormula}`,
        `IEC 60909 Source Impedance referred to ${vLT}V: Z_Q = ${round3(zSrcOhm)} Ω (${upstreamFaultMissing ? 'STIFF ASSUMPTION — DATA REQUIRED' : `${input.upstreamFaultMVA} MVA`})`,
        `IEC 60909 Corrected Transformer Impedance: K_T·Z_T = ${kTFactor} × ${round3(zTxRawOhm)} = ${round3(zTxOhm)} Ω (X/R = ${txXrRatio})`,
        `IEC 60909 Terminal Fault = ${terminalIscWithoutMotorKA} kA + Motor Contribution (${motorContributionKA} kA) = ${terminalIscKA} kA`,
        `IEC 60909 Panel-End Fault (incl. ${safeCableLengthM} m LT cable Z = ${round3(Math.hypot(rCable20Parallel, xCableParallel))} Ω) = ${panelEndIscKA} kA`,
        `IEC 60909 Peak Factor κ = 1.02 + 0.98·e^(-3×${rxRatioTerminal}) = ${kappaTerminal} → Peak ip = ${peakFaultTerminalKA} kA`,
      ],
      finalResult: `Simple ${simpleTransformerIscKA} kA · IEC 60909 ${terminalIscKA} kA · Peak ${peakFaultTerminalKA} kA`,
      unit: 'kA',
      selectedStandardRating: `LT ACB ${acbBreakingKA} kA · HT VCB ${input.htVcbBreakingKA} kA`,
      classification: 'Engineering Assumption',
      status: scStatus,
      engineeringNotes: iecVsSimpleDifferenceNote,
    },
    {
      id: 'calc_gen',
      title: '3. Diesel Generator Prime vs Standby Audit',
      formula: 'P_rated = kVA × PF  |  P_derated = P_rated × (1 − Derating%)  |  Loading% = (P_ess / P_derated) × 100',
      inputValues: genNotConfigured
        ? 'Essential Load = not entered, Standby/Prime kVA = not entered'
        : `Standby = ${effectiveStandbyKVA} kVA${autoSizedFromEssentialLoad ? ' (auto)' : ''}, Prime = ${effectivePrimeKVA} kVA${autoSizedFromEssentialLoad ? ' (auto)' : ''}, PF = ${safeGenPF}, Essential = ${safeEssKW} kW, Derating = ${safeDeratingPct}%, Largest Motor = ${safeLargestMotorKW} kW (${starterInfo.label})`,
      steps: genNotConfigured
        ? [
            'Generator essential load (kW) has not been entered yet — enter essential load kW to auto-size from standard kVA ratings, or enter Standby & Prime kVA manually.',
          ]
        : [
            `STANDBY: ${effectiveStandbyKVA} × ${safeGenPF} = ${standbyRatedKW} kW → after ${safeDeratingPct}% derating = ${standbyDeratedKW} kW → Loading = ${safeEssKW}/${standbyDeratedKW} = ${standbyLoadingDeratedPct}%`,
            `PRIME: ${effectivePrimeKVA} × ${safeGenPF} = ${primeRatedKW} kW → after ${safeDeratingPct}% derating = ${primeDeratedKW} kW → Loading = ${safeEssKW}/${primeDeratedKW} = ${primeLoadingDeratedPct}%`,
            `Largest Motor Starting: I_start = ${motorStartingCurrentA} A (${motorStartingKVA} kVA) → Est. Transient Voltage Dip (Xd''=${xdDoublePrime}) = ${estimatedVDropOnPrimePct}% on Prime / ${estimatedVDropOnStandbyPct}% on Standby`,
            `Step 1 Pickup (${firstStepPct}% = ${firstStepLoadKW} kW) = ${firstStepPctOfPrime}% of derated Prime (${firstStepAcceptable ? 'Within ≤65% ISO 8528 guideline' : 'Exceeds 65% — add staged ATS load steps'})`,
            `Verdict: Continuous Prime = ${suitableForContinuousPrime ? 'SUITABLE' : 'UNSUITABLE'} | Emergency Standby = ${suitableForEmergencyStandby ? 'SUITABLE' : 'UNSUITABLE'}`,
          ],
      finalResult: genNotConfigured
        ? 'Enter Essential Load (kW)'
        : `Prime ${primeLoadingDeratedPct}% (${primeDeratedKW} kW) · Standby ${standbyLoadingDeratedPct}% (${standbyDeratedKW} kW)`,
      unit: '%',
      selectedStandardRating: genNotConfigured
        ? 'Not configured'
        : `${effectiveStandbyKVA} kVA Standby / ${effectivePrimeKVA} kVA Prime · ${atsRatingA} A ATS`,
      classification: 'Preliminary Recommendation',
      status: genStatus,
      engineeringNotes: genSuitabilitySummary,
    },
    {
      id: 'calc_cable',
      title: `4. LT Main Feeder Cable Sizing & Ib ≤ In ≤ Iz Check (${vLT} V)`,
      formula: 'I_z = I_base × k_t × k_i × k_g × k_o × N_runs  |  ΔV = √3 × I × (R_par·cosφ + X_par·sinφ)',
      inputValues: `Ir = ${longTimeSettingIrA} A, ${input.cableMaterial} ${input.cableInsulation} ${coreLabel}, L = ${safeCableLengthM} m, ${input.cableAmbientC}°C, k_g = ${groupingDerating}, k_o = ${otherDerating}`,
      steps: [
        `Base Ampacity (IEC 60364-5-52 ref, ${chosenCableRow.sizeMm2} sq.mm) = ${chosenPerRunBaseA} A/run`,
        `Exact Derated Iz = ${chosenPerRunBaseA} × ${tempDerating} (k_t) × ${installDerating} (k_i) × ${groupingDerating} (k_g) × ${otherDerating} (k_o) × ${chosenRuns} runs = ${chosenTotalDeratedA} A`,
        `Coordination Ib ≤ In ≤ Iz: ${ltActualLoadCurrentA} A ≤ ${longTimeSettingIrA} A ≤ ${chosenTotalDeratedA} A → ${ampacityPass ? 'PASS' : 'FAIL'}`,
        `Voltage Drop over ${safeCableLengthM} m: ${voltageDropAtFlcV} V (${voltageDropAtFlcPct}%) at FLC · ${voltageDropAtActualV} V (${voltageDropAtActualPct}%) at actual load`,
        `Thermal SC Min Area (${governingLtIscKA} kA, ${safeFaultTimeS}s, K=${kFactorCable}) = ${minScAreaMm2} mm² vs ${totalPhaseAreaMm2} mm² installed → ${shortCircuitWithstandPass ? 'PASS' : 'FAIL'}`,
        `ECC / PE (IEC 60364-5-54): Table 54.2 = ${eccTable54_2Mm2} mm² vs Adiabatic = ${eccAdiabaticMm2} mm² → Governing ${eccSelectedMm2} mm² Cu`,
      ],
      finalResult: `${chosenRuns} × ${chosenCableRow.sizeMm2} sq.mm (Iz = ${chosenTotalDeratedA} A, ΔV = ${voltageDropAtFlcPct}%)`,
      unit: 'sq.mm',
      selectedStandardRating: cableDesignation,
      classification: 'Preliminary Recommendation',
      status: cableStatus,
      engineeringNotes: 'Verify exact ampacity and R/X impedance from BRB / BBS / Paradise datasheet.',
    },
    {
      id: 'calc_apfc',
      title: '5. APFC / PFI Capacitor Bank & Current Reduction',
      formula: 'Q_c = P × [tan(cos⁻¹ PF₁) − tan(cos⁻¹ PF₂)]  |  I_cap = (Q_bank × 1000) / (√3 × V_LT)',
      inputValues: `P = ${safeMaxDemandKW} kW, PF₁ = ${safeInitialPF}, PF₂ = ${safeTargetPF}, V_LT = ${vLT} V, Detuning = ${input.apfcDetunedPct}%`,
      steps: [
        `tan φ₁ = ${tanPhi1}, tan φ₂ = ${tanPhi2} → Required Q_c = ${safeMaxDemandKW} × (${tanPhi1} − ${tanPhi2}) = ${requiredKVAR} kVAr`,
        `Standard Bank = ${selectedBankKVAR} kVAr (${individualStepsKVAR.join(' + ')} kVAr) · Rated Capacitor Current = ${capacitorCurrentA} A`,
        `Min Capacitor Voltage with ${input.apfcDetunedPct}% reactor = ${vLT} / (1 − ${pDetune}) = ${minRequiredCapVoltageV} V → Select ${capacitorVoltageRatingV} V`,
        `Apparent Power & Current Reduction: ${kvaBefore} → ${kvaAfter} kVA | ${ltCurrentBeforeA} A → ${ltCurrentAfterA} A (−${currentReductionA} A / −${currentReductionPct}%)`,
      ],
      finalResult: `${selectedBankKVAR} kVAr (${capacitorCurrentA} A)`,
      unit: 'kVAr',
      selectedStandardRating: `${selectedBankKVAR} kVAr, ${capacitorVoltageRatingV} V, ${input.apfcDetunedPct}% Detuned APFC`,
      classification: 'Preliminary Recommendation',
      status: apfcStatus,
      engineeringNotes: 'Detuning % cannot be guaranteed without site harmonic THD measurement and manufacturer reactor pairing verification.',
    },
    {
      id: 'calc_earth',
      title: '6. Earthing Resistance (Mutual Coupling + Sverak Grid)',
      formula: 'R₁ = (ρ/2πL)·[ln(4L/d)−1]  |  R_rods = (R₁/n)·F_mutual(n, L/s)  |  R_grid = Sverak(ρ, L_T, A, h)',
      inputValues: `ρ = ${safeRho} Ω·m, L = ${safeRodL} m, d = ${safeRodD} mm, Spacing = ${safeSpacingM} m, Rods = ${rodCount}, Grid Area = ${safeGridArea} m²`,
      steps: [
        `Single Driven Rod Resistance R₁ = ${singleRodResistanceOhm} Ω`,
        `Parallel Rods Only (${rodCount} rods, mutual interference factor F = ${earthEval.mutualF}) = ${earthEval.rodsOnly} Ω (NOT naive R₁/${rodCount})`,
        `Interconnected Buried Cu Mesh (${safeGridArea} m²) + ${rodCount} Rods (Sverak Est.) = ${earthEval.gridPlusRods} Ω`,
        `Site Earth Tester Measured Resistance = ${input.earthMeasuredOhm !== null ? `${input.earthMeasuredOhm} Ω` : 'NOT YET MEASURED (Mandatory post-installation check)'}`,
        `Minimum Thermal Earth Conductor Area (${governingLtIscKA} kA, ${safeFaultTimeS}s, K=143) = ${earthConductorMinAreaMm2} mm² Cu`,
      ],
      finalResult: `Est. ${earthEval.gridPlusRods} Ω (Verify by Earth Tester)`,
      unit: 'Ω',
      selectedStandardRating: `${rodCount} rods + ${safeGridArea} m² Cu mesh (≥ ${gridStripMm2} mm² Cu)`,
      classification: 'Requires Site / Manufacturer Verification',
      status: earthingStatus,
      engineeringNotes: 'Estimated pit count NEVER guarantees target resistance; final acceptance requires calibrated earth-tester measurement and IEEE 80 step/touch check.',
    },
  ];

  const summaryFormula = `S = P/PF  |  I = (kVA×1000)/(√3×V) [V_LT=${vLT}V]  |  IEC 60909 I''k3 = ${terminalIscKA} kA  |  Q_c = P×(tanφ₁−tanφ₂)`;
  const summarySteps = calculationBlocks.map(
    (b) => `${b.title}: ${b.finalResult} → ${b.selectedStandardRating} [${b.status}]`
  );

  const recommendationEn = `${input.isDemoData ? '[DEMO DATA] ' : ''}${selectedKVA} kVA (${safeHtKV}kV/${vLT}V, ${actualLoadingPct}% loaded), HT 12kV ${input.htVcbBreakingKA}kA VCB + ${input.rmuWays}-Way RMU, LT ${frameRatingA}A ACB (Ir=${longTimeSettingIrA}A, Icu=${acbBreakingKA}kA vs ${terminalIscKA}kA IEC 60909), ${selectedBankKVAR} kVAr APFC, Generator Standby ${standbyLoadingDeratedPct}% / Prime ${primeLoadingDeratedPct}% derated, Cable ${chosenRuns}×${chosenCableRow.sizeMm2} sq.mm (Iz=${chosenTotalDeratedA}A). Overall Status: ${overallStatus}.`;
  const recommendationBn = `সাবস্টেশন অডিট সারসংক্ষেপ: ${selectedKVA} kVA (${actualLoadingPct}% লোড), HT 12kV VCB + ${input.rmuWays}-Way RMU, LT ${frameRatingA}A ACB (Ir=${longTimeSettingIrA}A, IEC 60909 ফল্ট ${terminalIscKA} kA), ${selectedBankKVAR} kVAr APFC, জেনারেটর Standby ${standbyLoadingDeratedPct}% / Prime ${primeLoadingDeratedPct}%, ক্যাবল ${chosenRuns}×${chosenCableRow.sizeMm2} sq.mm (Iz=${chosenTotalDeratedA}A)। স্ট্যাটাস: ${overallStatus}।`;

  return {
    input,
    generatedAtIso: new Date().toISOString(),
    overallStatus,
    overallStatusReason,
    validationIssues,
    missingDataList,
    warnings,
    substationRequired,
    ltSupplyNotice,
    utilityApprovalChecklist,
    transformer: {
      connectedLoadKW: input.connectedLoadKW,
      demandFactor: input.demandFactor,
      maxDemandKW: safeMaxDemandKW,
      pfBasis,
      pfUsedForSizing,
      apparentPowerBeforePfiKVA,
      apparentPowerAfterPfiKVA,
      pfBasisDisclosure,
      substitutedKvaFormula,
      apparentPowerKVA,
      loadingLimitPct: safeLoadingLimitPct,
      requiredAtLoadingLimitKVA,
      projectDesignMargin: input.projectDesignMargin,
      requiredWithProjectMarginKVA,
      marginComparison,
      governingRequiredKVA,
      selectedKVA,
      isManualSelection: isManualTx,
      actualLoadingPct,
      spareCapacityKVA,
      spareCapacityKW,
      spareCapacityPct,
      futureExpansionBeforeLimitPct,
      loadingCriterionSource: input.loadingCriterionSource,
      primaryVoltageKV: safeHtKV,
      secondaryVoltageV: vLT,
      phase: '3-Phase',
      frequencyHz: input.frequencyHz,
      vectorGroup: input.vectorGroup,
      cooling: input.transformerCooling,
      impedancePct: safeImpedancePct,
      htFullLoadCurrentA,
      htActualLoadCurrentA,
      ltFullLoadCurrentA,
      ltActualLoadCurrentA,
      inrushCurrentHtRangeA,
      classification: 'Preliminary Recommendation',
      status: txStatus,
      oneLineReason: txReason,
    },
    htSystem: {
      htFaultCurrentKA: htProspectiveIscKA,
      vcbBreakingPass,
      items: htSystemItems,
      classification: 'Preliminary Recommendation',
      status: htOverallStatus,
      oneLineReason: htOneLineReason,
    },
    rmu: rmuConfig,
    metering,
    acb: {
      ltFullLoadCurrentA,
      ltActualLoadCurrentA,
      frameRatingA,
      ratedOperationalCurrentA: frameRatingA,
      longTimeSettingIrA,
      longTimeMultiplierOfFrame,
      isManualTripIr,
      shortTimeSettingRange: `Isd = 4–6 × Ir (${round2(longTimeSettingIrA * 4)}–${round2(longTimeSettingIrA * 6)} A), tsd = 0.1–0.3 s — finalize via selectivity study`,
      instantaneousSettingNote: `Ii = 8–12 × Ir (or OFF when time-graded Isd is active) — verify transformer damage curve & downstream MCCB coordination`,
      earthFaultSettingRange: `Ig = 0.2–0.4 × In (${round2(frameRatingA * 0.2)}–${round2(frameRatingA * 0.4)} A), tg = 0.1–0.2 s`,
      icuAndIcsKA: `${acbBreakingKA} kA (Icu = Ics = 100% Icu @ ${vLT} V)`,
      breakingCapacityKA: acbBreakingKA,
      breakingCapacityPass,
      poles: '4-Pole (TPN)',
      mountingType: 'Draw-out (Withdrawable) Type',
      exceedsCableCapacity,
      exceedsBusbarCapacity,
      downstreamMccbA,
      selectivityRatio,
      selectivityPass,
      suitabilityAudit: `Frame ${frameRatingA} A is separated from electronic Long-Time trip Ir = ${longTimeSettingIrA} A (${longTimeMultiplierOfFrame}× In). Checked against actual load (${ltActualLoadCurrentA} A), Tx FLC (${ltFullLoadCurrentA} A), cable Iz (${chosenTotalDeratedA} A), and busbar (${selectedBusbar.verifiedContinuousAmpacityA} A).`,
      coordinationNote: `Downstream selectivity ratio with ${downstreamMccbA} A largest feeder MCCB = ${selectivityRatio}:1 (${selectivityPass ? 'Adequate preliminary ratio ≥ 1.6:1' : 'Tight < 1.6:1 — require time-current coordination curve'}).`,
      classification: 'Preliminary Recommendation',
      status: acbStatus,
      oneLineReason: acbReason,
    },
    shortCircuit: {
      methodBasis: 'IEC 60909-0 (Voltage factor c_max, Transformer K_T, Source + Cable + Motor contribution)',
      ltVoltageV: vLT,
      cMaxFactor: cMaxLV,
      kTFactor,
      transformerImpedancePct: safeImpedancePct,
      upstreamFaultMVA: upstreamFaultMissing ? 0 : input.upstreamFaultMVA,
      faultDataConfirmed: input.faultDataConfirmed,
      zSourceOhm: round3(zSrcOhm),
      zTransformerOhm: round3(zTxOhm),
      zCableOhm: round3(Math.hypot(rCable20Parallel, xCableParallel)),
      motorContributionKA,
      terminalIscWithoutMotorKA,
      terminalIscKA,
      panelEndIscKA,
      rxRatioTerminal,
      kappaTerminal,
      peakFaultTerminalKA,
      rxRatioPanel,
      kappaPanel,
      peakFaultPanelKA,
      thermalWithstandTimeS: safeFaultTimeS,
      governingLtIscKA,
      simpleTransformerIscKA,
      simpleTransformerIscFormula,
      iecVsSimpleDifferenceNote,
      htProspectiveIscKA,
      assumptions: [
        `IEC 60909-0 voltage factor c_max = ${cMaxLV} (LV ${vLT} V), c_max_HV = ${cMaxHV} (MV ${safeHtKV} kV).`,
        `Transformer %Z = ${safeImpedancePct}% (X/R = ${txXrRatio} assumed), impedance correction K_T = ${kTFactor}.`,
        `LT feeder cable resistance evaluated at 20°C (${safeCableLengthM} m, ${chosenRuns} parallel runs) for maximum fault current.`,
        `Motor contribution = ${motorContributionKA} kA (based on ${safeMotorKW} kW running motor load, I_LR/I_rM = 5).`,
      ],
      missingData: [
        ...(upstreamFaultMissing
          ? [`${input.utilityName} 11 kV prospective 3-phase & 1-phase fault MVA/kA`]
          : !input.faultDataConfirmed
          ? [`Written ${input.utilityName} confirmation of assumed ${input.upstreamFaultMVA} MVA fault level`]
          : []),
        'Confirmed transformer routine test certificate (%Z & load loss R/X)',
        ...(cableLengthMissing ? ['Actual one-way LT feeder cable length (m)'] : []),
      ],
      equipmentChecks: scEquipmentChecks,
      classification: 'Engineering Assumption',
      status: scStatus,
      oneLineReason: scOneLineReason,
    },
    apfc: {
      activePowerKW: safeMaxDemandKW,
      initialPF: safeInitialPF,
      targetPF: safeTargetPF,
      tanPhi1,
      tanPhi2,
      requiredKVAR,
      selectedBankKVAR,
      capacitorCurrentA,
      stepCount: individualStepsKVAR.length,
      individualStepsKVAR,
      stepsDisplay: individualStepsKVAR.length > 0 ? `${individualStepsKVAR.join(' + ')} kVAr` : 'None Required',
      capacitorVoltageRatingV,
      minRequiredCapVoltageV,
      detunedPct: input.apfcDetunedPct,
      detunedReactorSpec,
      harmonicAnalysisNote:
        input.siteThdVoltagePct !== null
          ? `Entered site THD-V = ${input.siteThdVoltagePct}%. Confirm harmonic order spectrum (3rd/5th/7th) and manufacturer capacitor-reactor voltage compatibility (${capacitorVoltageRatingV} V) before procurement.`
          : 'Site harmonic spectrum (IEEE 519 THD-V / THD-I) has NOT been measured yet. A 7% or 14% detuning factor CANNOT be guaranteed without a harmonic study and manufacturer datasheet pairing.',
      kvaBefore,
      kvaAfter,
      ltCurrentBeforeA,
      ltCurrentAfterA,
      currentReductionA,
      currentReductionPct,
      classification: 'Preliminary Recommendation',
      status: apfcStatus,
      oneLineReason: apfcReason,
    },
    busbar: {
      selected: selectedBusbar,
      copperAudit,
      aluminiumAudit,
      oneLineReason: `${selectedBusbar.material} ${selectedBusbar.configuration} → ${selectedBusbar.verifiedContinuousAmpacityA} A derated (IEC 61439 type test required).`,
    },
    generator: {
      notConfigured: genNotConfigured,
      autoSizedFromEssentialLoad,
      intendedMode: input.genRatingMode,
      standbyKVA: effectiveStandbyKVA,
      primeKVA: effectivePrimeKVA,
      genPF: safeGenPF,
      deratingPct: safeDeratingPct,
      essentialLoadKW: safeEssKW,
      generatorVoltageV: vLT,
      standbyRatedKW,
      standbyDeratedKW,
      standbyLoadingNameplatePct,
      standbyLoadingDeratedPct,
      standbyCurrentA,
      primeRatedKW,
      primeDeratedKW,
      primeLoadingNameplatePct,
      primeLoadingDeratedPct,
      primeCurrentA,
      largestMotorKW: safeLargestMotorKW,
      motorStarterLabel: starterInfo.label,
      motorStartingCurrentA,
      motorStartingKVA,
      xdDoublePrime,
      estimatedVDropOnPrimePct,
      estimatedVDropOnStandbyPct,
      firstStepLoadKW,
      firstStepPctOfPrime,
      firstStepAcceptable,
      suitableForContinuousPrime,
      suitableForEmergencyStandby,
      generatorAcbSpec: `${genAcbFrame} A Frame, 4-Pole ACB/MCCB (Long-Time Ir = ${genAcbIr} A — verify against alternator decrement curve)`,
      atsRatingSpec: `${atsRatingA} A, 4-Pole Motorized Mechanically & Electrically Interlocked ATS (prevents back-feed into ${input.utilityName})`,
      decrementCurveNote:
        'Generator short-circuit current decays rapidly (subtransient Xd\'\' → transient Xd\' → synchronous Xd). Verify generator ACB short-time/instantaneous pickup against manufacturer alternator decrement curve and thermal damage limit.',
      suitabilitySummary: genSuitabilitySummary,
      classification: 'Preliminary Recommendation',
      status: genStatus,
      oneLineReason: genOneLineReason,
    },
    cable: {
      referenceTableSource:
        'IEC 60364-5-52 Table B.52.x Reference (Method F Perforated Tray, 30°C Air) — Verify Final Rating from Manufacturer Datasheet (BRB/BBS/Paradise)',
      material: input.cableMaterial,
      insulation: input.cableInsulation,
      coreType: input.cableCore,
      installMethodLabel,
      lengthM: safeCableLengthM,
      ambientC: input.cableAmbientC,
      tempDerating,
      installDerating,
      groupingDerating,
      otherDerating,
      totalDerating,
      sizeMm2PerRun: chosenCableRow.sizeMm2,
      parallelRuns: chosenRuns,
      perRunBaseAmpacityA: chosenPerRunBaseA,
      totalDeratedAmpacityA: chosenTotalDeratedA,
      formulaConsistencyVerified,
      designCurrentA: cableDesignCurrentA,
      ibCurrentA: ltActualLoadCurrentA,
      ampacityPass,
      voltageDropAtActualV,
      voltageDropAtActualPct,
      voltageDropAtFlcV,
      voltageDropAtFlcPct,
      voltageDropPass,
      kFactorCable,
      minScAreaMm2,
      totalPhaseAreaMm2,
      shortCircuitWithstandPass,
      harmonicNeutralPct: input.cableHarmonicNeutralPct,
      neutralConductorSpec,
      eccTable54_2Mm2,
      eccAdiabaticMm2,
      eccSelectedMm2,
      earthConductorSpec,
      parallelComplianceChecklist: [
        `All ${chosenRuns} parallel run(s) per phase MUST have identical one-way length (${safeCableLengthM} m).`,
        `Same conductor material (${input.cableMaterial}), cross-section (${chosenCableRow.sizeMm2} sq.mm), and insulation (${input.cableInsulation}).`,
        'Symmetrical trefoil/transposed routing and identical lug crimping/termination torque at both ends to prevent unequal current sharing.',
      ],
      cableDesignation,
      classification: 'Preliminary Recommendation',
      status: cableStatus,
      oneLineReason: cableReason,
      verificationNote:
        'Displayed Iz agrees mathematically with Base × k_t × k_i × k_g × k_o × Runs. Confirm exact ampacity, bending radius, and R/X from BRB/BBS/Paradise manufacturer datasheet.',
    },
    earthing: {
      targetOhm: input.earthTargetOhm,
      targetClassification: 'Configurable Project / Utility Target (NOT automatically a universal BNBC value)',
      soilResistivityOhmM: safeRho,
      rodLengthM: safeRodL,
      rodDiameterMm: safeRodD,
      rodSpacingM: safeSpacingM,
      gridAreaSqM: safeGridArea,
      singleRodResistanceOhm,
      rodCount,
      mutualCouplingFactor: earthEval.mutualF,
      estimatedRodsOnlyOhm: earthEval.rodsOnly,
      estimatedGridPlusRodsOhm: earthEval.gridPlusRods,
      measuredResistanceOhm: input.earthMeasuredOhm,
      earthConductorMinAreaMm2,
      recommendedGridConductor: `≥ ${gridStripMm2} mm² Cu strip/conductor (buried perimeter + cross mesh) — verify against confirmed 11 kV earth-fault current`,
      subsystems: earthingSubsystems,
      stepAndTouchNote:
        'IEEE Std 80 / IEC 61936 Step & Touch Voltage study is mandatory using site-measured soil resistivity (Wenner 4-point), surface crushed-rock/concrete layer resistivity, and confirmed 11 kV single-line-to-ground fault current.',
      pitGuaranteeDisclaimer:
        'IMPORTANT: Installing any estimated number of earth pits (e.g., 2, 6, or 14 pits) NEVER automatically guarantees ≤ 1.0 Ω. Mutual resistance between closely spaced electrodes and layered soil variations require post-installation verification using a calibrated earth tester.',
      classification: 'Requires Site / Manufacturer Verification',
      status: earthingStatus,
      oneLineReason: earthingReason,
    },
    standardsMatrix,
    sectionHeaders,
    calculationBlocks,
    summaryFormula,
    summarySteps,
    recommendationEn,
    recommendationBn,
  };
}
