export type PageId =
  | 'home'
  | 'calculators'
  | 'load'
  | 'basic'
  | 'cable'
  | 'breaker'
  | 'substation'
  | 'pfi'
  | 'motor'
  | 'generator'
  | 'solar'
  | 'earthing'
  | 'bill'
  | 'bill_check'
  | 'prepaid'
  | 'ips'
  | 'wiring_boq'
  | 'gen_fuel'
  | 'illumination'
  | 'reference'
  | 'projects'
  | 'automation';

export type PhaseType = '1-phase' | '3-phase';
export type ConductorType = 'Cu' | 'Al';
export type InsulationType = 'PVC' | 'XLPE';
export type AppliancePhase = 'R' | 'Y' | 'B' | '3-Phase';

export type BuildingType =
  | 'Residential'
  | 'Apartment'
  | 'Commercial'
  | 'Office'
  | 'Hospital'
  | 'Educational'
  | 'Hotel'
  | 'Mosque'
  | 'Industrial'
  | 'Market';

export type StandardLoadCategory =
  | 'Lighting'
  | 'Fans'
  | 'Sockets'
  | 'HVAC'
  | 'Kitchen / Heating'
  | 'Appliances'
  | 'Motor / Pump'
  | 'Lift'
  | 'Emergency / Fire';

// Allows built-in BNBC reference categories plus user-defined custom categories
export type LoadCategory = StandardLoadCategory | (string & {});

export type StandardBasis =
  | 'BNBC-Reference'
  | 'Engineering-Practice'
  | 'User-Defined';

export interface CategoryFactorConfig {
  category: LoadCategory;
  bnName: string;
  defaultDF: number;
  dfRange: string;
  defaultPF: number;
  note: string;
  isCustom?: boolean;
  standardBasis?: StandardBasis;
  clauseRef?: string;
}

export interface DemandFactorProfile {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  dfMap: Record<string, number>;
  customCategories?: CategoryFactorConfig[];
}

export interface AppliancePreset {
  id: string;
  name: string;
  bnName: string;
  category: LoadCategory;
  defaultWatts: number;
  defaultPF: number;
  defaultPhase?: AppliancePhase;
  isCustom?: boolean;
}

export interface RoomLoadItem {
  id: string;
  presetId: string;
  name: string;
  category: LoadCategory;
  watts: number;
  pf: number;
  qty: number;
  phase?: AppliancePhase;
  voltageV?: number;
  efficiencyPercent?: number;
  dfOverride?: number | null;
}

export interface FloorEntry {
  id: string;
  name: string;
}

export interface RoomEntry {
  id: string;
  floor: string;
  floorId?: string;
  name: string;
  defaultPhase?: 'R' | 'Y' | 'B';
  items: RoomLoadItem[];
}

export interface CategoryBreakdownRow {
  category: LoadCategory;
  connectedW: number;
  demandFactor: number;
  demandW: number;
  demandKW: number;
  demandKVAR: number;
  effectivePF: number;
  standardBasis?: StandardBasis;
  clauseRef?: string;
}

export interface CableAuditInputs {
  lengthMeters: number | null;
  installationMethod: 'conduit_enclosed' | 'clipped_direct' | 'cable_tray' | 'underground_duct' | '';
  ambientTempC: number | null;
  groupingCircuits: number | null;
  conductorMaterial: ConductorType | '';
  insulationType: InsulationType | '';
  faultCurrentKA: number | null;
  disconnectionTimeSec: number | null;
  eccMaterial: ConductorType;
  eccMethodPreference?: 'governing' | 'table_54_2' | 'adiabatic';
}

export interface LoadProjectPayload {
  version: 2;
  calcMode: 'detailed' | 'area_density';
  projectName: string;
  buildingType: BuildingType;
  floors: FloorEntry[];
  rooms: RoomEntry[];
  dfMode: 'category' | 'manual';
  categoryDFs: Record<string, number>;
  customCategories: CategoryFactorConfig[];
  activeDfProfileId?: string;
  manualDemandFactor: number;
  manualPowerFactor: number;
  safetyFactor: number;
  singlePhaseV: number;
  threePhaseV: number;
  cableAuditInputs: CableAuditInputs;
  areaEstimate?: {
    areaValue: number;
    areaUnit: 'sqm' | 'sqft';
    loadDensity: number;
    areaDF: number;
    areaPF: number;
  };
}

export interface LoadCalculationResult {
  projectName: string;
  buildingType: BuildingType;
  mode: 'detailed' | 'area_density';
  dfMode: 'category' | 'manual';
  roomTotals: { id: string; floor: string; name: string; watts: number; kw: number; itemCount: number }[];
  categoryBreakdown: CategoryBreakdownRow[];
  totalConnectedW: number;
  totalConnectedKW: number;
  overallDemandFactor: number;
  overallPowerFactor: number; // Vector PF = Total kW / sqrt(kW^2 + kVAR^2)
  totalDemandKVAR: number;
  maxDemandKW: number;
  maxDemandKVA: number;
  safetyFactor: number; // e.g., 1.20, 1.25, 1.30
  designLoadKW: number;
  designLoadKVA: number;
  current1Phase: number; // based on Final Design Load
  current3Phase: number; // based on Final Design Load
  maxDemandCurrent1Phase: number;
  maxDemandCurrent3Phase: number;
  phaseBalance: {
    R: { rooms: string[]; watts: number; amps: number };
    Y: { rooms: string[]; watts: number; amps: number };
    B: { rooms: string[]; watts: number; amps: number };
    imbalancePercent: number;
  };
  recommendedPhase: PhaseType;
  mainCableSizeMm2: number;
  mainCableSpec: string;
  eccSizeMm2: number;
  mainMccbAmps: number;
  mainMccbSpec: string;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export interface CableSpec {
  sizeMm2: number;
  cuAmpacity: number; // PVC/XLPE 30C ambient clipped/conduit BNBC ref
  alAmpacity: number;
  cuResistanceOhmPerKm: number; // at 70C
  alResistanceOhmPerKm: number; // at 70C
  reactanceOhmPerKm: number;
}

export interface TariffSlab {
  id: string;
  label: string;
  minUnit: number;
  maxUnit: number | null; // null = infinity
  rateBdt: number;
}

export type UtilityProvider = 'DESCO' | 'DPDC' | 'NESCO' | 'BREB' | 'WZPDCL';

export type CalculatorCategory =
  | 'Electrical Load & Building Design'
  | 'Electrical Protection'
  | 'Cable & Wiring'
  | 'Power System'
  | 'Energy & Utility'
  | 'Industrial Automation';

export interface EngineeringProjectWorkspace {
  id: string;
  name: string;
  location: string;
  projectType: BuildingType;
  estimatedCostBdt?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavedCalculation {
  id: string;
  name: string;
  calculatorId: PageId;
  calculatorTitle: string;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string;
  workspaceProjectId?: string;
  location?: string;
  projectType?: BuildingType;
  verificationStatus?: string;
  summary: string;
  primaryAnswer: string;
  inputs: Record<string, unknown>;
  projectPayload?: LoadProjectPayload;
  resultSnapshot: {
    formulaUsed: string;
    steps: string[];
    metrics: { label: string; value: string }[];
    recommendationEn: string;
    recommendationBn: string;
  };
}

export interface CalculatorMeta {
  id: PageId;
  title: string;
  bnTitle: string;
  shortDesc: string;
  category: CalculatorCategory;
  iconName: string;
  keywords: string[];
  subTopics?: string[];
  featured?: boolean;
}
