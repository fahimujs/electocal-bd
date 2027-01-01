import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Layers,
  RotateCcw,
  Scale,
} from 'lucide-react';
import { PageId, PhaseType, SavedCalculation } from '../types/electrical';
import { CalculatorShell } from '../components/CalculatorShell';
import { BreakerReportView } from '../components/BreakerReportView';
import { LoadManagerToolbar, LoadRowActions } from '../components/BreakerLoadManager';
import { BreakerProtectionPanels } from '../components/BreakerProtectionPanels';
import {
  AcUnitItem,
  BreakerTabMode,
  CableCoordinationConfig,
  DEFAULT_CABLE_COORD_CONFIG,
  DEFAULT_RCCB_CONFIG,
  DEFAULT_SHORT_CIRCUIT_CONFIG,
  DbCircuitItem,
  DbPhaseSlot,
  GeneralLoadItem,
  LOAD_CATEGORIES,
  LoadCategoryId,
  MotorLoadItem,
  MotorStarterType,
  PowerInputUnit,
  RccbConfig,
  ShortCircuitConfig,
  evaluateAcBreakerSchedule,
  evaluateGeneralBreaker,
  evaluateMainDbSchedule,
  evaluateMotorBreakerSchedule,
  exportLoadsToCsv,
  getDefaultStartingMultiplier,
  getLoadCategoryMeta,
  parseCsvRows,
} from '../utils/breakerEngine';
import {
  buildAcExportPayload,
  buildGeneralExportPayload,
  buildMainDbExportPayload,
  buildMotorExportPayload,
} from '../utils/breakerExport';

interface BreakerSizingPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function BreakerSizingPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
}: BreakerSizingPageProps) {
  const [mode, setMode] = useState<BreakerTabMode>('general');
  const [projectName, setProjectName] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Shared Coordination Configs
  const [cableConfig, setCableConfig] = useState<CableCoordinationConfig>(DEFAULT_CABLE_COORD_CONFIG);
  const [scConfig, setScConfig] = useState<ShortCircuitConfig>(DEFAULT_SHORT_CIRCUIT_CONFIG);
  const [rccbConfig, setRccbConfig] = useState<RccbConfig>(DEFAULT_RCCB_CONFIG);

  // ------------------------------------------------------------
  // TAB 1: GENERAL MCB / MCCB STATE
  // ------------------------------------------------------------
  const [genEntryMode, setGenEntryMode] = useState<'single' | 'multi'>('single');
  const [genInputVal, setGenInputVal] = useState<string>('');
  const [genUnit, setGenUnit] = useState<PowerInputUnit>('kW');
  const [genPhase, setGenPhase] = useState<PhaseType>('3-phase');
  const [genVoltage, setGenVoltage] = useState<string>('415');
  const [genPf, setGenPf] = useState<string>('0.85');
  const [genMarginPct, setGenMarginPct] = useState<string>('25');
  const [genCategory, setGenCategory] = useState<LoadCategoryId>('general_distribution');
  const [genDiversity, setGenDiversity] = useState<string>('0.85');
  const [genLoads, setGenLoads] = useState<GeneralLoadItem[]>([]);
  const [genSearch, setGenSearch] = useState<string>('');

  // ------------------------------------------------------------
  // TAB 2: AC BREAKER STATE
  // ------------------------------------------------------------
  const [acUnits, setAcUnits] = useState<AcUnitItem[]>([]);
  const [acSearch, setAcSearch] = useState<string>('');
  const [acFeederPhase, setAcFeederPhase] = useState<PhaseType>('3-phase');
  const [acFeederVoltage, setAcFeederVoltage] = useState<string>('415');
  const [acDiversity, setAcDiversity] = useState<string>('0.85');
  const [acMarginPct, setAcMarginPct] = useState<string>('25');

  // ------------------------------------------------------------
  // TAB 3: MOTOR BREAKER STATE
  // ------------------------------------------------------------
  const [motors, setMotors] = useState<MotorLoadItem[]>([]);
  const [motorSearch, setMotorSearch] = useState<string>('');
  const [motorFeederPhase, setMotorFeederPhase] = useState<PhaseType>('3-phase');
  const [motorFeederVoltage, setMotorFeederVoltage] = useState<string>('415');
  const [motorDiversity, setMotorDiversity] = useState<string>('0.85');

  // ------------------------------------------------------------
  // TAB 4: MAIN DB BREAKER STATE
  // ------------------------------------------------------------
  const [dbPanelName, setDbPanelName] = useState<string>('');
  const [dbSupplyPhase, setDbSupplyPhase] = useState<PhaseType>('3-phase');
  const [dbLineVoltage, setDbLineVoltage] = useState<string>('415');
  const [dbDiversity, setDbDiversity] = useState<string>('0.80');
  const [dbMarginPct, setDbMarginPct] = useState<string>('25');
  const [dbPreferAcb, setDbPreferAcb] = useState<boolean>(true);
  const [dbCircuits, setDbCircuits] = useState<DbCircuitItem[]>([]);
  const [dbSearch, setDbSearch] = useState<string>('');

  const showToast = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 3000);
  };

  // ============================================================
  // LIVE COMPUTED RESULTS (100% DYNAMIC — NEVER HARDCODED)
  // ============================================================
  const generalResult = useMemo(() => {
    const val = parseFloat(genInputVal);
    const v = parseFloat(genVoltage);
    const pf = parseFloat(genPf);
    const margin = parseFloat(genMarginPct);
    const div = parseFloat(genDiversity);

    if (genEntryMode === 'single') {
      if (isNaN(val) || val <= 0 || isNaN(v) || v <= 0 || isNaN(pf) || pf <= 0 || pf > 1) {
        return null;
      }
    } else if (genLoads.length === 0) {
      return null;
    }

    return evaluateGeneralBreaker({
      entryMode: genEntryMode,
      singleValue: isNaN(val) ? 0 : val,
      singleUnit: genUnit,
      phase: genPhase,
      voltageV: isNaN(v) || v <= 0 ? 415 : v,
      pf: isNaN(pf) || pf <= 0 || pf > 1 ? 0.85 : pf,
      category: genCategory,
      marginPercent: isNaN(margin) || margin < 0 ? 0 : margin,
      loads: genLoads,
      overallDiversityFactor: isNaN(div) ? 0.85 : div,
      cableConfig,
      scConfig,
      rccbConfig,
    });
  }, [
    genEntryMode,
    genInputVal,
    genUnit,
    genPhase,
    genVoltage,
    genPf,
    genMarginPct,
    genCategory,
    genDiversity,
    genLoads,
    cableConfig,
    scConfig,
    rccbConfig,
  ]);

  const acResult = useMemo(() => {
    if (acUnits.length === 0) return null;
    const v = parseFloat(acFeederVoltage) || 415;
    const div = parseFloat(acDiversity) || 0.85;
    const margin = parseFloat(acMarginPct);
    return evaluateAcBreakerSchedule({
      units: acUnits,
      feederPhase: acFeederPhase,
      feederVoltageV: v,
      groupDiversityFactor: div,
      marginPercent: isNaN(margin) ? 25 : margin,
      cableConfig,
      scConfig,
      rccbConfig,
    });
  }, [acUnits, acFeederPhase, acFeederVoltage, acDiversity, acMarginPct, cableConfig, scConfig, rccbConfig]);

  const motorResult = useMemo(() => {
    if (motors.length === 0) return null;
    const v = parseFloat(motorFeederVoltage) || 415;
    const div = parseFloat(motorDiversity) || 0.85;
    return evaluateMotorBreakerSchedule({
      motors,
      feederPhase: motorFeederPhase,
      feederVoltageV: v,
      groupDiversityFactor: div,
      cableConfig,
      scConfig,
      rccbConfig,
    });
  }, [motors, motorFeederPhase, motorFeederVoltage, motorDiversity, cableConfig, scConfig, rccbConfig]);

  const mainDbResult = useMemo(() => {
    if (dbCircuits.length === 0) return null;
    const v = parseFloat(dbLineVoltage) || 415;
    const div = parseFloat(dbDiversity) || 0.8;
    const margin = parseFloat(dbMarginPct);
    return evaluateMainDbSchedule({
      panelName: dbPanelName,
      supplyPhase: dbSupplyPhase,
      lineVoltageV: v,
      overallDiversityFactor: div,
      marginPercent: isNaN(margin) ? 25 : margin,
      preferAcbAbove800A: dbPreferAcb,
      circuits: dbCircuits,
      cableConfig,
      scConfig,
      rccbConfig,
    });
  }, [
    dbPanelName,
    dbSupplyPhase,
    dbLineVoltage,
    dbDiversity,
    dbMarginPct,
    dbPreferAcb,
    dbCircuits,
    cableConfig,
    scConfig,
    rccbConfig,
  ]);

  // ============================================================
  // RECORD CALCULATION TO HISTORY ON EXPLICIT CALCULATE CLICK
  // ============================================================
  const handleRecordCurrentCalculation = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);

    if (mode === 'general' && genEntryMode === 'single') {
      const val = parseFloat(genInputVal);
      const v = parseFloat(genVoltage);
      const pf = parseFloat(genPf);
      if (isNaN(val) || val <= 0) {
        setErrorMsg('Please enter a valid positive Load Current or Power value.');
        return;
      }
      if (isNaN(v) || v <= 0 || isNaN(pf) || pf <= 0 || pf > 1) {
        setErrorMsg('Voltage must be > 0 and Power Factor must be between 0.01 and 1.0.');
        return;
      }
    }

    const activeReport =
      mode === 'general'
        ? generalResult?.report
        : mode === 'ac'
        ? acResult?.groupFeederReport
        : mode === 'motor'
        ? motorResult?.primaryReport
        : mainDbResult?.incomerReport;

    if (!activeReport) {
      setErrorMsg('Add at least one valid load entry to calculate protective devices.');
      return;
    }

    onRecordHistory({
      id: `hist_${Date.now()}`,
      name: `Breaker (${activeReport.recommendedBreaker})`,
      calculatorId: 'breaker',
      calculatorTitle: 'Circuit Breaker Sizing',
      createdAt: new Date().toISOString(),
      summary: `${activeReport.verificationStatus} · IB ${activeReport.loadCurrentIB}A → ${activeReport.recommendedBreaker}`,
      primaryAnswer: activeReport.recommendedBreaker,
      inputs: { mode, IB: activeReport.loadCurrentIB, designA: activeReport.designCurrentA },
      resultSnapshot: {
        formulaUsed: activeReport.formulaUsed,
        steps: activeReport.steps,
        metrics: [
          { label: 'Status', value: activeReport.verificationStatus },
          { label: 'Recommended Breaker', value: activeReport.recommendedBreaker },
          { label: 'Load / Design Current', value: `${activeReport.loadCurrentIB} A / ${activeReport.designCurrentA} A` },
          { label: 'Cable Ampacity (Iz)', value: `${activeReport.cable.totalDeratedAmpacityA} A` },
        ],
        recommendationEn: activeReport.recommendationEn,
        recommendationBn: activeReport.recommendationBn,
      },
    });
    showToast(`Recorded ${activeReport.recommendedBreaker} to calculation history.`);
  };

  // ============================================================
  // GENERAL LOAD HANDLERS
  // ============================================================
  const addGeneralLoad = () => {
    const idx = genLoads.length + 1;
    setGenLoads((prev) => [
      ...prev,
      {
        id: `gl_${Date.now()}`,
        name: `Load-${String(idx).padStart(2, '0')}`,
        category: 'sockets_general',
        value: 2.0,
        unit: 'kW',
        quantity: 1,
        phase: '1-phase',
        voltageV: 230,
        pf: 0.9,
        demandFactor: 0.8,
        notes: '',
      },
    ]);
  };

  const updateGeneralLoad = (id: string, patch: Partial<GeneralLoadItem>) => {
    setGenLoads((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const duplicateGeneralLoad = (item: GeneralLoadItem) => {
    setGenLoads((prev) => [
      ...prev,
      { ...item, id: `gl_${Date.now()}`, name: `${item.name} (Copy)` },
    ]);
  };

  const deleteGeneralLoad = (id: string) => {
    setGenLoads((prev) => prev.filter((item) => item.id !== id));
  };

  const handleImportGeneral = (text: string, fileName: string) => {
    try {
      if (fileName.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
          const mapped: GeneralLoadItem[] = parsed.map((row, idx) => ({
            id: `gl_imp_${Date.now()}_${idx}`,
            name: String(row.name || `Imported-${idx + 1}`),
            category: (row.category as LoadCategoryId) || 'general_distribution',
            value: Number(row.value) || 1,
            unit: (['A', 'W', 'kW', 'kVA'].includes(row.unit) ? row.unit : 'kW') as PowerInputUnit,
            quantity: Math.max(1, Number(row.quantity) || 1),
            phase: row.phase === '3-phase' ? '3-phase' : '1-phase',
            voltageV: Number(row.voltageV) || (row.phase === '3-phase' ? 415 : 230),
            pf: Number(row.pf) || 0.85,
            demandFactor: Number(row.demandFactor) || 0.85,
            notes: String(row.notes || ''),
          }));
          setGenLoads(mapped);
          setGenEntryMode('multi');
          showToast(`Imported ${mapped.length} loads from JSON.`);
          return;
        }
      } else {
        const rows = parseCsvRows(text);
        if (rows.length > 0) {
          const mapped: GeneralLoadItem[] = rows.map((r, idx) => ({
            id: `gl_csv_${Date.now()}_${idx}`,
            name: r.name || `CSV Load ${idx + 1}`,
            category: (r.category as LoadCategoryId) || 'general_distribution',
            value: parseFloat(r.value) || 1,
            unit: (['A', 'W', 'kW', 'kVA'].includes(r.unit) ? r.unit : 'kW') as PowerInputUnit,
            quantity: Math.max(1, parseInt(r.quantity, 10) || 1),
            phase: r.phase === '3-phase' ? '3-phase' : '1-phase',
            voltageV: parseFloat(r.voltageV) || (r.phase === '3-phase' ? 415 : 230),
            pf: parseFloat(r.pf) || 0.85,
            demandFactor: parseFloat(r.demandFactor) || 0.85,
            notes: r.notes || '',
          }));
          setGenLoads(mapped);
          setGenEntryMode('multi');
          showToast(`Imported ${mapped.length} loads from CSV.`);
          return;
        }
      }
      setErrorMsg('Could not parse imported load list. Check JSON array or CSV headers.');
    } catch {
      setErrorMsg('Invalid JSON/CSV format in imported file.');
    }
  };

  // ============================================================
  // AC UNIT HANDLERS
  // ============================================================
  const addAcUnit = () => {
    const idx = acUnits.length + 1;
    setAcUnits((prev) => [
      ...prev,
      {
        id: `ac_${Date.now()}`,
        name: `AC-${String(idx).padStart(2, '0')}`,
        manufacturerModel: '1.5T Inverter Split',
        capacityMode: 'ton',
        capacityValue: 1.5,
        copEer: 3.5,
        ratedInputPowerW: null,
        ratedCurrentOverrideA: null,
        isInverter: true,
        lraAmps: null,
        phase: '1-phase',
        voltageV: 230,
        pf: 0.92,
        quantity: 1,
        demandFactor: 0.85,
        notes: '',
      },
    ]);
  };

  const updateAcUnit = (id: string, patch: Partial<AcUnitItem>) => {
    setAcUnits((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
  };

  const handleImportAc = (text: string, fileName: string) => {
    try {
      const arr = fileName.toLowerCase().endsWith('.json') ? JSON.parse(text) : parseCsvRows(text);
      if (Array.isArray(arr) && arr.length > 0) {
        const mapped: AcUnitItem[] = arr.map((r: Record<string, unknown>, idx: number) => ({
          id: `ac_imp_${Date.now()}_${idx}`,
          name: String(r.name || `AC-${idx + 1}`),
          manufacturerModel: String(r.manufacturerModel || ''),
          capacityMode: (['ton', 'btu', 'kw', 'amp'].includes(String(r.capacityMode))
            ? r.capacityMode
            : 'ton') as AcUnitItem['capacityMode'],
          capacityValue: Number(r.capacityValue) || 1.5,
          copEer: Number(r.copEer) || 3.3,
          ratedInputPowerW: r.ratedInputPowerW ? Number(r.ratedInputPowerW) : null,
          ratedCurrentOverrideA: r.ratedCurrentOverrideA ? Number(r.ratedCurrentOverrideA) : null,
          isInverter: String(r.isInverter) !== 'false',
          lraAmps: r.lraAmps ? Number(r.lraAmps) : null,
          phase: r.phase === '3-phase' ? '3-phase' : '1-phase',
          voltageV: Number(r.voltageV) || (r.phase === '3-phase' ? 415 : 230),
          pf: Number(r.pf) || 0.9,
          quantity: Math.max(1, Number(r.quantity) || 1),
          demandFactor: Number(r.demandFactor) || 0.85,
          notes: String(r.notes || ''),
        }));
        setAcUnits(mapped);
        showToast(`Imported ${mapped.length} AC units.`);
      }
    } catch {
      setErrorMsg('Invalid AC schedule JSON/CSV file.');
    }
  };

  // ============================================================
  // MOTOR HANDLERS
  // ============================================================
  const addMotor = () => {
    const idx = motors.length + 1;
    setMotors((prev) => [
      ...prev,
      {
        id: `mot_${Date.now()}`,
        name: `Motor M-${String(idx).padStart(2, '0')}`,
        ratingMode: 'kW',
        ratingValue: 7.5,
        phase: '3-phase',
        voltageV: 415,
        pf: 0.85,
        efficiencyPercent: 89,
        ratedCurrentOverrideA: null,
        starterType: 'Star-Delta',
        startingCurrentMultiplier: 2.5,
        startingTimeS: 6,
        serviceFactor: 1.15,
        quantity: 1,
        demandFactor: 0.9,
        notes: '',
      },
    ]);
  };

  const updateMotor = (id: string, patch: Partial<MotorLoadItem>) => {
    setMotors((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const handleImportMotors = (text: string, fileName: string) => {
    try {
      const arr = fileName.toLowerCase().endsWith('.json') ? JSON.parse(text) : parseCsvRows(text);
      if (Array.isArray(arr) && arr.length > 0) {
        const mapped: MotorLoadItem[] = arr.map((r: Record<string, unknown>, idx: number) => ({
          id: `mot_imp_${Date.now()}_${idx}`,
          name: String(r.name || `Motor-${idx + 1}`),
          ratingMode: (['kW', 'HP', 'A'].includes(String(r.ratingMode))
            ? r.ratingMode
            : 'kW') as MotorLoadItem['ratingMode'],
          ratingValue: Number(r.ratingValue) || 5.5,
          phase: r.phase === '1-phase' ? '1-phase' : '3-phase',
          voltageV: Number(r.voltageV) || 415,
          pf: Number(r.pf) || 0.85,
          efficiencyPercent: Number(r.efficiencyPercent) || 88,
          ratedCurrentOverrideA: r.ratedCurrentOverrideA ? Number(r.ratedCurrentOverrideA) : null,
          starterType: (['DOL', 'Star-Delta', 'Soft Starter', 'VFD'].includes(String(r.starterType))
            ? r.starterType
            : 'DOL') as MotorStarterType,
          startingCurrentMultiplier: r.startingCurrentMultiplier ? Number(r.startingCurrentMultiplier) : null,
          startingTimeS: Number(r.startingTimeS) || 5,
          serviceFactor: Number(r.serviceFactor) || 1.15,
          quantity: Math.max(1, Number(r.quantity) || 1),
          demandFactor: Number(r.demandFactor) || 0.9,
          notes: String(r.notes || ''),
        }));
        setMotors(mapped);
        showToast(`Imported ${mapped.length} motors.`);
      }
    } catch {
      setErrorMsg('Invalid motor schedule JSON/CSV file.');
    }
  };

  // ============================================================
  // MAIN DB CIRCUIT HANDLERS
  // ============================================================
  const addDbCircuit = () => {
    const idx = dbCircuits.length + 1;
    const nextSlot: DbPhaseSlot = (['R', 'Y', 'B'] as const)[idx % 3];
    setDbCircuits((prev) => [
      ...prev,
      {
        id: `db_${Date.now()}`,
        name: `CKT-${String(idx).padStart(2, '0')} Sub-Circuit`,
        category: 'sockets_general',
        value: 2.5,
        unit: 'kW',
        quantity: 1,
        demandFactor: 0.7,
        phaseSlot: dbSupplyPhase === '3-phase' ? nextSlot : 'R',
        voltageV: 230,
        pf: 0.9,
        manualBreakerA: null,
        manualCableMm2: null,
        notes: '',
      },
    ]);
  };

  const updateDbCircuit = (id: string, patch: Partial<DbCircuitItem>) => {
    setDbCircuits((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const applyAutoPhaseBalance = () => {
    if (!mainDbResult) return;
    const map = mainDbResult.balancing.optimizedAssignments;
    setDbCircuits((prev) =>
      prev.map((c) => ({
        ...c,
        phaseSlot: map[c.id] ?? c.phaseSlot,
      }))
    );
    showToast(
      `Applied automatic phase balancing — projected imbalance reduced to ${mainDbResult.balancing.projectedImbalancePercent}%.`
    );
  };

  const handleImportDb = (text: string, fileName: string) => {
    try {
      const arr = fileName.toLowerCase().endsWith('.json') ? JSON.parse(text) : parseCsvRows(text);
      if (Array.isArray(arr) && arr.length > 0) {
        const mapped: DbCircuitItem[] = arr.map((r: Record<string, unknown>, idx: number) => ({
          id: `db_imp_${Date.now()}_${idx}`,
          name: String(r.name || `CKT-${idx + 1}`),
          category: (r.category as LoadCategoryId) || 'general_distribution',
          value: Number(r.value) || 2,
          unit: (['A', 'W', 'kW', 'kVA'].includes(String(r.unit)) ? r.unit : 'kW') as PowerInputUnit,
          quantity: Math.max(1, Number(r.quantity) || 1),
          demandFactor: Number(r.demandFactor) || 0.8,
          phaseSlot: (['R', 'Y', 'B', '3-Phase'].includes(String(r.phaseSlot))
            ? r.phaseSlot
            : 'R') as DbPhaseSlot,
          voltageV: Number(r.voltageV) || (r.phaseSlot === '3-Phase' ? 415 : 230),
          pf: Number(r.pf) || 0.85,
          manualBreakerA: r.manualBreakerA ? Number(r.manualBreakerA) : null,
          manualCableMm2: r.manualCableMm2 ? Number(r.manualCableMm2) : null,
          notes: String(r.notes || ''),
        }));
        setDbCircuits(mapped);
        showToast(`Imported ${mapped.length} DB circuits.`);
      }
    } catch {
      setErrorMsg('Invalid DB schedule JSON/CSV file.');
    }
  };

  // Filtered lists for Search
  const filteredGenRows = useMemo(() => {
    const q = genSearch.trim().toLowerCase();
    const rows = generalResult?.rows ?? [];
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.item.name.toLowerCase().includes(q) ||
        r.item.category.toLowerCase().includes(q) ||
        r.item.phase.toLowerCase().includes(q) ||
        r.item.notes.toLowerCase().includes(q)
    );
  }, [generalResult, genSearch]);

  const filteredAcRows = useMemo(() => {
    const q = acSearch.trim().toLowerCase();
    const rows = acResult?.rows ?? [];
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.unit.name.toLowerCase().includes(q) ||
        r.unit.manufacturerModel.toLowerCase().includes(q) ||
        r.unit.notes.toLowerCase().includes(q)
    );
  }, [acResult, acSearch]);

  const filteredMotorRows = useMemo(() => {
    const q = motorSearch.trim().toLowerCase();
    const rows = motorResult?.rows ?? [];
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.motor.name.toLowerCase().includes(q) ||
        r.motor.starterType.toLowerCase().includes(q) ||
        r.motor.notes.toLowerCase().includes(q)
    );
  }, [motorResult, motorSearch]);

  const filteredDbRows = useMemo(() => {
    const q = dbSearch.trim().toLowerCase();
    const rows = mainDbResult?.rows ?? [];
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.circuit.name.toLowerCase().includes(q) ||
        r.circuit.category.toLowerCase().includes(q) ||
        r.circuit.phaseSlot.toLowerCase().includes(q) ||
        r.circuit.notes.toLowerCase().includes(q)
    );
  }, [mainDbResult, dbSearch]);

  const marginMultiplierLabel = (() => {
    const m = parseFloat(genMarginPct);
    return isNaN(m) || m < 0 ? '1.00×' : `${(1 + m / 100).toFixed(2)}×`;
  })();

  return (
    <CalculatorShell
      pageId="breaker"
      iconName="ShieldCheck"
      title="Circuit Breaker Sizing & Load Management (MCB / MCCB / ACB / RCCB)"
      description="MCB, MCCB, ACB, MPCB, and RCCB/RCBO sizing with multi-load schedules, cable coordination, and short-circuit checks."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={errorMsg}
    >
      {/* Inline Status Notice */}
      {statusNotice && (
        <div
          role="status"
          className="no-print px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
        >
          {statusNotice}
        </div>
      )}

      {/* Preserved 4-Section Navigation Tabs */}
      <div className="no-print flex flex-wrap gap-2" role="tablist" aria-label="Breaker calculator sections">
        {(
          [
            { id: 'general', label: 'General MCB / MCCB' },
            { id: 'ac', label: 'AC Breaker' },
            { id: 'motor', label: 'Motor Breaker' },
            { id: 'main', label: 'Main DB Breaker' },
          ] as { id: BreakerTabMode; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mode === tab.id}
            onClick={() => {
              setMode(tab.id);
              setErrorMsg(null);
              if (tab.id === 'main' && rccbConfig.purpose === 'shock_30mA') {
                setRccbConfig((prev) => ({ ...prev, purpose: 'fire_300mA' }));
              } else if ((tab.id === 'general' || tab.id === 'ac') && rccbConfig.purpose === 'fire_300mA') {
                setRccbConfig((prev) => ({ ...prev, purpose: 'shock_30mA' }));
              }
            }}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
              mode === tab.id
                ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ============================================================
          SECTION 1: GENERAL MCB / MCCB (SINGLE OR MULTI-LOAD)
         ============================================================ */}
      {mode === 'general' && (
        <form
          onSubmit={handleRecordCurrentCalculation}
          className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5"
        >
          {/* Single vs Multi-Load Mode Switcher + Quick Test Presets */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 gap-1">
              <button
                type="button"
                onClick={() => setGenEntryMode('single')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  genEntryMode === 'single'
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Single Load
              </button>
              <button
                type="button"
                onClick={() => setGenEntryMode('multi')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  genEntryMode === 'multi'
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Multiple Loads ({genLoads.length})</span>
              </button>
            </div>
          </div>

          {genEntryMode === 'single' ? (
            /* FIXED RESPONSIVE GRID: Every child has min-w-0; input+select uses grid-cols-[minmax(0,1fr)_auto] so ZERO overlap can ever occur! */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="min-w-0">
                <label
                  htmlFor="brk-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Load Current or Power
                </label>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5 w-full min-w-0">
                  <input
                    id="brk-input"
                    type="number"
                    step="any"
                    value={genInputVal}
                    onChange={(e) => setGenInputVal(e.target.value)}
                    placeholder="e.g. 15"
                    className="w-full min-w-0 h-12 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100"
                  />
                  <select
                    aria-label="Breaker load unit"
                    value={genUnit}
                    onChange={(e) => setGenUnit(e.target.value as PowerInputUnit)}
                    className="shrink-0 h-12 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-slate-100"
                  >
                    <option value="A">Amp (A)</option>
                    <option value="W">Watt (W)</option>
                    <option value="kW">kW</option>
                    <option value="kVA">kVA</option>
                  </select>
                </div>
              </div>

              <div className="min-w-0">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Phase System
                </label>
                <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl min-w-0">
                  {[
                    { label: '1Φ 230V', ph: '1-phase' as PhaseType, v: '230' },
                    { label: '3Φ 400V', ph: '3-phase' as PhaseType, v: '400' },
                    { label: '3Φ 415V', ph: '3-phase' as PhaseType, v: '415' },
                  ].map((opt) => {
                    const active = genPhase === opt.ph && genVoltage === opt.v;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => {
                          setGenPhase(opt.ph);
                          setGenVoltage(opt.v);
                        }}
                        className={`min-h-[40px] px-1.5 rounded-lg text-[11px] font-bold cursor-pointer truncate ${
                          active
                            ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700/60'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="brk-margin"
                  className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  <span>Design Margin (%)</span>
                  <span className="font-mono-num text-[11px] text-amber-700 dark:text-amber-400">
                    Multiplier: {marginMultiplierLabel}
                  </span>
                </label>
                <input
                  id="brk-margin"
                  type="number"
                  min={0}
                  max={100}
                  value={genMarginPct}
                  onChange={(e) => setGenMarginPct(e.target.value)}
                  className="w-full min-w-0 h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="brk-category"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Load Category (Intelligent Curve & RCD)
                </label>
                <select
                  id="brk-category"
                  value={genCategory}
                  onChange={(e) => {
                    const cat = e.target.value as LoadCategoryId;
                    setGenCategory(cat);
                    const meta = getLoadCategoryMeta(cat);
                    setGenPf(String(meta.defaultPf));
                  }}
                  className="w-full min-w-0 h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  {LOAD_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} (Curve {c.defaultCurve})
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="brk-voltage"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Voltage (V) — Custom Editable
                </label>
                <input
                  id="brk-voltage"
                  type="number"
                  value={genVoltage}
                  onChange={(e) => setGenVoltage(e.target.value)}
                  className="w-full min-w-0 h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="brk-pf"
                  className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  <span>Power Factor (PF)</span>
                  {genUnit === 'A' && (
                    <span className="text-[10px] text-slate-400">Display only in Amp mode</span>
                  )}
                </label>
                <input
                  id="brk-pf"
                  type="number"
                  step="0.01"
                  min={0.1}
                  max={1}
                  value={genPf}
                  onChange={(e) => setGenPf(e.target.value)}
                  className="w-full min-w-0 h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          ) : (
            /* GENERAL MULTIPLE LOAD MANAGEMENT TABLE */
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Feeder Supply System
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { label: '1Φ 230V', ph: '1-phase' as PhaseType, v: '230' },
                      { label: '3Φ 400V', ph: '3-phase' as PhaseType, v: '400' },
                      { label: '3Φ 415V', ph: '3-phase' as PhaseType, v: '415' },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => {
                          setGenPhase(opt.ph);
                          setGenVoltage(opt.v);
                        }}
                        className={`h-9 rounded-lg text-[11px] font-bold cursor-pointer ${
                          genPhase === opt.ph && genVoltage === opt.v
                            ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Group Diversity Factor (0.2–1.0)
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min={0.2}
                    max={1}
                    value={genDiversity}
                    onChange={(e) => setGenDiversity(e.target.value)}
                    className="w-full min-w-0 h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Design Margin (%) — {marginMultiplierLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={genMarginPct}
                    onChange={(e) => setGenMarginPct(e.target.value)}
                    className="w-full min-w-0 h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <LoadManagerToolbar
                title="Individual Electrical Loads"
                count={genLoads.length}
                searchQuery={genSearch}
                onSearchChange={setGenSearch}
                onAdd={addGeneralLoad}
                addLabel="Add Load"
                onExportJson={() =>
                  downloadTextFile('electrocalc-general-loads.json', JSON.stringify(genLoads, null, 2), 'application/json')
                }
                onExportCsv={() =>
                  downloadTextFile(
                    'electrocalc-general-loads.csv',
                    exportLoadsToCsv(genLoads as unknown as Record<string, unknown>[]),
                    'text/csv'
                  )
                }
                onImportFile={handleImportGeneral}
                onClearAll={() => setGenLoads([])}
                summaryBadges={
                  generalResult
                    ? [
                        { label: 'Connected', value: `${generalResult.totalConnectedKW} kW` },
                        { label: 'Max Demand', value: `${generalResult.diversifiedDemandKW} kW / ${generalResult.diversifiedDemandKVA} kVA`, tone: 'amber' },
                        { label: 'Feeder IB', value: `${generalResult.report.loadCurrentIB} A`, tone: 'emerald' },
                      ]
                    : []
                }
              />

              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs min-w-[820px]">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                    <tr>
                      <th className="p-2.5">Load Name</th>
                      <th className="p-2.5">Category</th>
                      <th className="p-2.5">Rating & Unit</th>
                      <th className="p-2.5 w-16">Qty</th>
                      <th className="p-2.5">Phase / V</th>
                      <th className="p-2.5 w-20">PF / DF</th>
                      <th className="p-2.5">Current / Ind. Breaker</th>
                      <th className="p-2.5 w-20">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filteredGenRows.map(({ item, demandCurrentA, individualBreakerLabel, individualCableLabel }) => (
                      <tr key={item.id} className="bg-white dark:bg-slate-900">
                        <td className="p-2">
                          <input
                            type="text"
                            aria-label="Load name"
                            value={item.name}
                            onChange={(e) => updateGeneralLoad(item.id, { name: e.target.value })}
                            className="w-full min-w-[120px] h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                          />
                        </td>
                        <td className="p-2">
                          <select
                            aria-label={`Category for ${item.name}`}
                            value={item.category}
                            onChange={(e) => {
                              const cat = e.target.value as LoadCategoryId;
                              const meta = getLoadCategoryMeta(cat);
                              updateGeneralLoad(item.id, {
                                category: cat,
                                pf: meta.defaultPf,
                                demandFactor: meta.defaultDemandFactor,
                              });
                            }}
                            className="w-full max-w-[175px] h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-900 dark:text-white"
                          >
                            {LOAD_CATEGORIES.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2">
                          <div className="flex gap-1">
                            <input
                              type="number"
                              step="any"
                              aria-label={`Power value for ${item.name}`}
                              value={item.value}
                              onChange={(e) =>
                                updateGeneralLoad(item.id, { value: parseFloat(e.target.value) || 0 })
                              }
                              className="w-20 h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-xs text-slate-900 dark:text-white"
                            />
                            <select
                              aria-label={`Unit for ${item.name}`}
                              value={item.unit}
                              onChange={(e) =>
                                updateGeneralLoad(item.id, { unit: e.target.value as PowerInputUnit })
                              }
                              className="h-8 px-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[11px] text-slate-900 dark:text-white"
                            >
                              <option value="kW">kW</option>
                              <option value="W">W</option>
                              <option value="kVA">kVA</option>
                              <option value="A">A</option>
                            </select>
                          </div>
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min={1}
                            aria-label={`Quantity for ${item.name}`}
                            value={item.quantity}
                            onChange={(e) =>
                              updateGeneralLoad(item.id, {
                                quantity: Math.max(1, parseInt(e.target.value, 10) || 1),
                              })
                            }
                            className="w-14 h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-xs text-slate-900 dark:text-white"
                          />
                        </td>
                        <td className="p-2">
                          <div className="flex gap-1">
                            <select
                              aria-label={`Phase for ${item.name}`}
                              value={item.phase}
                              onChange={(e) => {
                                const ph = e.target.value as PhaseType;
                                updateGeneralLoad(item.id, {
                                  phase: ph,
                                  voltageV: ph === '3-phase' ? 415 : 230,
                                });
                              }}
                              className="h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-900 dark:text-white"
                            >
                              <option value="1-phase">1Φ</option>
                              <option value="3-phase">3Φ</option>
                            </select>
                            <input
                              type="number"
                              aria-label={`Voltage for ${item.name}`}
                              value={item.voltageV}
                              onChange={(e) =>
                                updateGeneralLoad(item.id, { voltageV: parseFloat(e.target.value) || 230 })
                              }
                              className="w-16 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-xs text-slate-900 dark:text-white"
                            />
                          </div>
                        </td>
                        <td className="p-2">
                          <div className="flex gap-1">
                            <input
                              type="number"
                              step="0.05"
                              min={0.1}
                              max={1}
                              aria-label={`PF for ${item.name}`}
                              value={item.pf}
                              onChange={(e) =>
                                updateGeneralLoad(item.id, { pf: parseFloat(e.target.value) || 0.85 })
                              }
                              className="w-14 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-900 dark:text-white"
                            />
                            <input
                              type="number"
                              step="0.05"
                              min={0.1}
                              max={1}
                              aria-label={`Demand factor for ${item.name}`}
                              value={item.demandFactor}
                              onChange={(e) =>
                                updateGeneralLoad(item.id, {
                                  demandFactor: parseFloat(e.target.value) || 1,
                                })
                              }
                              className="w-14 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-900 dark:text-white"
                            />
                          </div>
                        </td>
                        <td className="p-2">
                          <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                            {demandCurrentA} A
                          </div>
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                            {individualBreakerLabel}
                          </div>
                          <div className="text-[10px] font-mono-num text-slate-500 dark:text-slate-400">
                            {individualCableLabel}
                          </div>
                        </td>
                        <td className="p-2">
                          <LoadRowActions
                            itemName={item.name}
                            onDuplicate={() => duplicateGeneralLoad(item)}
                            onDelete={() => deleteGeneralLoad(item.id)}
                          />
                        </td>
                      </tr>
                    ))}
                    {filteredGenRows.length === 0 && (
                      <tr>
                        <td colSpan={8} className="p-6 text-center text-slate-500">
                          No loads match. Click &ldquo;Add Load&rdquo; to insert an electrical load.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              <Calculator className="w-4 h-4" />
              <span>Calculate & Record</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setGenInputVal('');
                setGenUnit('kW');
                setGenPhase('3-phase');
                setGenVoltage('415');
                setGenPf('0.85');
                setGenMarginPct('25');
                setGenLoads([]);
                setCableConfig(DEFAULT_CABLE_COORD_CONFIG);
                setScConfig(DEFAULT_SHORT_CIRCUIT_CONFIG);
                setRccbConfig(DEFAULT_RCCB_CONFIG);
                setErrorMsg(null);
              }}
              className="min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset</span>
            </button>
          </div>
        </form>
      )}

      {/* ============================================================
          SECTION 2: AC BREAKER (MULTIPLE AC UNITS + GROUP FEEDER)
         ============================================================ */}
      {mode === 'ac' && (
        <div className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                AC Group Feeder System
              </label>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { label: '1Φ 230V', ph: '1-phase' as PhaseType, v: '230' },
                  { label: '3Φ 400V', ph: '3-phase' as PhaseType, v: '400' },
                  { label: '3Φ 415V', ph: '3-phase' as PhaseType, v: '415' },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setAcFeederPhase(opt.ph);
                      setAcFeederVoltage(opt.v);
                    }}
                    className={`h-9 rounded-lg text-[11px] font-bold cursor-pointer ${
                      acFeederPhase === opt.ph && acFeederVoltage === opt.v
                        ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                AC Group Diversity Factor
              </label>
              <input
                type="number"
                step="0.05"
                min={0.3}
                max={1}
                value={acDiversity}
                onChange={(e) => setAcDiversity(e.target.value)}
                className="w-full min-w-0 h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Feeder Margin (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={acMarginPct}
                onChange={(e) => setAcMarginPct(e.target.value)}
                className="w-full min-w-0 h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <LoadManagerToolbar
            title="AC Units Schedule (Individual & Group Feeder)"
            count={acUnits.length}
            searchQuery={acSearch}
            onSearchChange={setAcSearch}
            onAdd={addAcUnit}
            addLabel="Add AC Unit"
            onExportJson={() =>
              downloadTextFile('electrocalc-ac-schedule.json', JSON.stringify(acUnits, null, 2), 'application/json')
            }
            onExportCsv={() =>
              downloadTextFile(
                'electrocalc-ac-schedule.csv',
                exportLoadsToCsv(acUnits as unknown as Record<string, unknown>[]),
                'text/csv'
              )
            }
            onImportFile={handleImportAc}
            onClearAll={() => setAcUnits([])}
            summaryBadges={
              acResult
                ? [
                    { label: 'Total Cooling', value: `${acResult.totalCoolingTons} Ton` },
                    { label: 'Demand Power', value: `${acResult.totalDemandKW} kW`, tone: 'amber' },
                    { label: 'Group Feeder IB', value: `${acResult.diversifiedFeederCurrentA} A`, tone: 'emerald' },
                  ]
                : []
            }
          />

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs min-w-[960px]">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                <tr>
                  <th className="p-2.5">AC Name & Model</th>
                  <th className="p-2.5">Capacity / COP</th>
                  <th className="p-2.5">Rated I (A) / Input (W) / LRA</th>
                  <th className="p-2.5">Type & Phase</th>
                  <th className="p-2.5 w-16">Qty</th>
                  <th className="p-2.5">Running I & Source</th>
                  <th className="p-2.5">Individual Breaker / RCD / Cable</th>
                  <th className="p-2.5 w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredAcRows.map((row) => (
                  <tr key={row.unit.id} className="bg-white dark:bg-slate-900">
                    <td className="p-2 space-y-1">
                      <input
                        type="text"
                        aria-label="AC unit name"
                        value={row.unit.name}
                        onChange={(e) => updateAcUnit(row.unit.id, { name: e.target.value })}
                        className="w-full min-w-[130px] h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Brand / Model"
                        aria-label={`Model for ${row.unit.name}`}
                        value={row.unit.manufacturerModel}
                        onChange={(e) => updateAcUnit(row.unit.id, { manufacturerModel: e.target.value })}
                        className="w-full h-7 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300"
                      />
                    </td>
                    <td className="p-2 space-y-1">
                      <div className="flex gap-1">
                        <input
                          type="number"
                          step="any"
                          aria-label={`Capacity for ${row.unit.name}`}
                          value={row.unit.capacityValue}
                          onChange={(e) =>
                            updateAcUnit(row.unit.id, { capacityValue: parseFloat(e.target.value) || 0 })
                          }
                          className="w-16 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-xs text-slate-900 dark:text-white"
                        />
                        <select
                          aria-label={`Capacity unit for ${row.unit.name}`}
                          value={row.unit.capacityMode}
                          onChange={(e) =>
                            updateAcUnit(row.unit.id, {
                              capacityMode: e.target.value as AcUnitItem['capacityMode'],
                            })
                          }
                          className="h-8 px-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-900 dark:text-white"
                        >
                          <option value="ton">Ton</option>
                          <option value="btu">BTU/h</option>
                          <option value="kw">kW</option>
                          <option value="amp">Amp</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-1 text-[10px] text-slate-500">
                        <span>COP:</span>
                        <input
                          type="number"
                          step="0.1"
                          aria-label={`COP for ${row.unit.name}`}
                          value={row.unit.copEer}
                          onChange={(e) =>
                            updateAcUnit(row.unit.id, { copEer: parseFloat(e.target.value) || 3.2 })
                          }
                          className="w-14 h-6 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-900 dark:text-white"
                        />
                      </div>
                    </td>
                    <td className="p-2 space-y-1">
                      <div className="flex gap-1">
                        <input
                          type="number"
                          step="0.1"
                          placeholder="Rated A"
                          title="Manufacturer Nameplate Rated Current (A) — Highest Priority"
                          aria-label={`Manufacturer rated current override for ${row.unit.name}`}
                          value={row.unit.ratedCurrentOverrideA ?? ''}
                          onChange={(e) =>
                            updateAcUnit(row.unit.id, {
                              ratedCurrentOverrideA: e.target.value === '' ? null : parseFloat(e.target.value),
                            })
                          }
                          className="w-20 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-xs text-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          step="10"
                          placeholder="Input W"
                          title="Manufacturer Rated Input Power (W)"
                          aria-label={`Rated input power in watts for ${row.unit.name}`}
                          value={row.unit.ratedInputPowerW ?? ''}
                          onChange={(e) =>
                            updateAcUnit(row.unit.id, {
                              ratedInputPowerW: e.target.value === '' ? null : parseFloat(e.target.value),
                            })
                          }
                          className="w-20 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <input
                        type="number"
                        step="1"
                        placeholder={`LRA (~${row.estimatedLraA}A)`}
                        aria-label={`LRA for ${row.unit.name}`}
                        value={row.unit.lraAmps ?? ''}
                        onChange={(e) =>
                          updateAcUnit(row.unit.id, {
                            lraAmps: e.target.value === '' ? null : parseFloat(e.target.value),
                          })
                        }
                        className="w-full h-7 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-600 dark:text-slate-300"
                      />
                    </td>
                    <td className="p-2 space-y-1">
                      <select
                        aria-label={`Inverter type for ${row.unit.name}`}
                        value={row.unit.isInverter ? 'inverter' : 'fixed'}
                        onChange={(e) =>
                          updateAcUnit(row.unit.id, {
                            isInverter: e.target.value === 'inverter',
                            pf: e.target.value === 'inverter' ? 0.92 : 0.85,
                          })
                        }
                        className="w-full h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-900 dark:text-white"
                      >
                        <option value="inverter">Inverter</option>
                        <option value="fixed">Non-Inverter</option>
                      </select>
                      <div className="flex gap-1">
                        <select
                          aria-label={`Phase for ${row.unit.name}`}
                          value={row.unit.phase}
                          onChange={(e) => {
                            const ph = e.target.value as PhaseType;
                            updateAcUnit(row.unit.id, {
                              phase: ph,
                              voltageV: ph === '3-phase' ? 415 : 230,
                            });
                          }}
                          className="h-7 px-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-900 dark:text-white"
                        >
                          <option value="1-phase">1Φ</option>
                          <option value="3-phase">3Φ</option>
                        </select>
                        <input
                          type="number"
                          aria-label={`Voltage for ${row.unit.name}`}
                          value={row.unit.voltageV}
                          onChange={(e) =>
                            updateAcUnit(row.unit.id, { voltageV: parseFloat(e.target.value) || 230 })
                          }
                          className="w-16 h-7 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-900 dark:text-white"
                        />
                      </div>
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={1}
                        aria-label={`Quantity for ${row.unit.name}`}
                        value={row.unit.quantity}
                        onChange={(e) =>
                          updateAcUnit(row.unit.id, {
                            quantity: Math.max(1, parseInt(e.target.value, 10) || 1),
                          })
                        }
                        className="w-14 h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-xs text-slate-900 dark:text-white"
                      />
                    </td>
                    <td className="p-2">
                      <div className="font-mono-num font-extrabold text-slate-900 dark:text-white">
                        {row.runningCurrentPerUnitA} A/unit
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {row.currentSource} · LRA {row.estimatedLraA} A
                      </div>
                    </td>
                    <td className="p-2 space-y-0.5">
                      <div className="font-bold text-emerald-700 dark:text-emerald-400">
                        {row.individualBreaker}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        RCD: {row.individualRcd}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                        Cable: {row.individualCable}
                      </div>
                    </td>
                    <td className="p-2">
                      <LoadRowActions
                        itemName={row.unit.name}
                        onDuplicate={() =>
                          setAcUnits((prev) => [
                            ...prev,
                            { ...row.unit, id: `ac_${Date.now()}`, name: `${row.unit.name} (Copy)` },
                          ])
                        }
                        onDelete={() => setAcUnits((prev) => prev.filter((u) => u.id !== row.unit.id))}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================
          SECTION 3: MOTOR BREAKER (MPCB/MCCB + OLR + CONTACTOR + CABLE)
         ============================================================ */}
      {mode === 'motor' && (
        <div className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
          <LoadManagerToolbar
            title="Motor Protection Schedule (MPCB / MCCB / OLR / Contactor)"
            count={motors.length}
            searchQuery={motorSearch}
            onSearchChange={setMotorSearch}
            onAdd={addMotor}
            addLabel="Add Motor"
            onExportJson={() =>
              downloadTextFile('electrocalc-motor-schedule.json', JSON.stringify(motors, null, 2), 'application/json')
            }
            onExportCsv={() =>
              downloadTextFile(
                'electrocalc-motor-schedule.csv',
                exportLoadsToCsv(motors as unknown as Record<string, unknown>[]),
                'text/csv'
              )
            }
            onImportFile={handleImportMotors}
            onClearAll={() => setMotors([])}
            summaryBadges={
              motorResult
                ? [
                    { label: 'Total Shaft', value: `${motorResult.totalShaftKW} kW` },
                    { label: 'Elec. Input', value: `${motorResult.totalElectricalInputKW} kW`, tone: 'amber' },
                    { label: 'Feeder / FLC', value: `${motorResult.groupFeederCurrentA} A`, tone: 'emerald' },
                  ]
                : []
            }
          />

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs min-w-[980px]">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                <tr>
                  <th className="p-2.5">Motor Name</th>
                  <th className="p-2.5">Rating & Phase/V</th>
                  <th className="p-2.5">PF / Eff% / SF</th>
                  <th className="p-2.5">Starter & Start I/Time</th>
                  <th className="p-2.5">FLC & Start A</th>
                  <th className="p-2.5">SC Device, OLR, Contactor & Cable</th>
                  <th className="p-2.5 w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredMotorRows.map((row) => (
                  <tr key={row.motor.id} className="bg-white dark:bg-slate-900 align-top">
                    <td className="p-2 space-y-1">
                      <input
                        type="text"
                        aria-label="Motor name"
                        value={row.motor.name}
                        onChange={(e) => updateMotor(row.motor.id, { name: e.target.value })}
                        className="w-full min-w-[130px] h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                      />
                      <div className="flex items-center gap-1 text-[11px] text-slate-500">
                        <span>Qty:</span>
                        <input
                          type="number"
                          min={1}
                          aria-label={`Quantity for ${row.motor.name}`}
                          value={row.motor.quantity}
                          onChange={(e) =>
                            updateMotor(row.motor.id, {
                              quantity: Math.max(1, parseInt(e.target.value, 10) || 1),
                            })
                          }
                          className="w-12 h-6 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-slate-900 dark:text-white"
                        />
                      </div>
                    </td>
                    <td className="p-2 space-y-1">
                      <div className="flex gap-1">
                        <input
                          type="number"
                          step="any"
                          aria-label={`Rating for ${row.motor.name}`}
                          value={row.motor.ratingValue}
                          onChange={(e) =>
                            updateMotor(row.motor.id, { ratingValue: parseFloat(e.target.value) || 0 })
                          }
                          className="w-16 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-xs text-slate-900 dark:text-white"
                        />
                        <select
                          aria-label={`Rating unit for ${row.motor.name}`}
                          value={row.motor.ratingMode}
                          onChange={(e) =>
                            updateMotor(row.motor.id, {
                              ratingMode: e.target.value as MotorLoadItem['ratingMode'],
                            })
                          }
                          className="h-8 px-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[11px] text-slate-900 dark:text-white"
                        >
                          <option value="kW">kW</option>
                          <option value="HP">HP</option>
                          <option value="A">A</option>
                        </select>
                      </div>
                      <div className="flex gap-1">
                        <select
                          aria-label={`Phase for ${row.motor.name}`}
                          value={row.motor.phase}
                          onChange={(e) => {
                            const ph = e.target.value as PhaseType;
                            updateMotor(row.motor.id, {
                              phase: ph,
                              voltageV: ph === '3-phase' ? 415 : 230,
                            });
                          }}
                          className="h-7 px-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-900 dark:text-white"
                        >
                          <option value="3-phase">3Φ</option>
                          <option value="1-phase">1Φ</option>
                        </select>
                        <input
                          type="number"
                          aria-label={`Voltage for ${row.motor.name}`}
                          value={row.motor.voltageV}
                          onChange={(e) =>
                            updateMotor(row.motor.id, { voltageV: parseFloat(e.target.value) || 415 })
                          }
                          className="w-16 h-7 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-900 dark:text-white"
                        />
                      </div>
                    </td>
                    <td className="p-2 space-y-1">
                      <div className="flex gap-1">
                        <input
                          type="number"
                          step="0.01"
                          min={0.4}
                          max={1}
                          title="Power Factor"
                          aria-label={`PF for ${row.motor.name}`}
                          value={row.motor.pf}
                          onChange={(e) => updateMotor(row.motor.id, { pf: parseFloat(e.target.value) || 0.85 })}
                          className="w-14 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={50}
                          max={99}
                          title="Efficiency %"
                          aria-label={`Efficiency percent for ${row.motor.name}`}
                          value={row.motor.efficiencyPercent}
                          onChange={(e) =>
                            updateMotor(row.motor.id, { efficiencyPercent: parseFloat(e.target.value) || 88 })
                          }
                          className="w-14 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="flex items-center gap-1 text-[10px] text-slate-500">
                        <span>SF:</span>
                        <input
                          type="number"
                          step="0.05"
                          min={1}
                          max={1.35}
                          aria-label={`Service factor for ${row.motor.name}`}
                          value={row.motor.serviceFactor}
                          onChange={(e) =>
                            updateMotor(row.motor.id, { serviceFactor: parseFloat(e.target.value) || 1.15 })
                          }
                          className="w-12 h-6 px-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          step="0.1"
                          placeholder="FLC A"
                          title="Optional Nameplate Rated Current (A) Override"
                          aria-label={`Nameplate current override for ${row.motor.name}`}
                          value={row.motor.ratedCurrentOverrideA ?? ''}
                          onChange={(e) =>
                            updateMotor(row.motor.id, {
                              ratedCurrentOverrideA: e.target.value === '' ? null : parseFloat(e.target.value),
                            })
                          }
                          className="w-16 h-6 px-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-900 dark:text-white"
                        />
                      </div>
                    </td>
                    <td className="p-2 space-y-1">
                      <select
                        aria-label={`Starter type for ${row.motor.name}`}
                        value={row.motor.starterType}
                        onChange={(e) => {
                          const st = e.target.value as MotorStarterType;
                          updateMotor(row.motor.id, {
                            starterType: st,
                            startingCurrentMultiplier: getDefaultStartingMultiplier(st),
                          });
                        }}
                        className="w-full h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-900 dark:text-white"
                      >
                        <option value="DOL">DOL Starter</option>
                        <option value="Star-Delta">Star-Delta</option>
                        <option value="Soft Starter">Soft Starter</option>
                        <option value="VFD">VFD / Inverter</option>
                      </select>
                      <div className="flex items-center gap-1 text-[10px] text-slate-500">
                        <input
                          type="number"
                          step="0.5"
                          min={1}
                          max={12}
                          title="Starting Current Multiplier (× FLC)"
                          aria-label={`Starting current multiplier for ${row.motor.name}`}
                          value={row.motor.startingCurrentMultiplier ?? row.startingMultiplierUsed}
                          onChange={(e) =>
                            updateMotor(row.motor.id, {
                              startingCurrentMultiplier: parseFloat(e.target.value) || null,
                            })
                          }
                          className="w-12 h-6 px-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-900 dark:text-white"
                        />
                        <span>×FLC /</span>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          title="Starting Time (seconds)"
                          aria-label={`Starting time seconds for ${row.motor.name}`}
                          value={row.motor.startingTimeS}
                          onChange={(e) =>
                            updateMotor(row.motor.id, { startingTimeS: parseFloat(e.target.value) || 5 })
                          }
                          className="w-12 h-6 px-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-900 dark:text-white"
                        />
                        <span>s</span>
                      </div>
                    </td>
                    <td className="p-2">
                      <div className="font-mono-num font-extrabold text-slate-900 dark:text-white">
                        FLC: {row.flcAmps} A
                      </div>
                      <div className="text-[11px] font-mono-num text-amber-700 dark:text-amber-400">
                        Start: {row.startingCurrentA} A ({row.startingMultiplierUsed}×)
                      </div>
                    </td>
                    <td className="p-2 space-y-1 max-w-[300px]">
                      <div className="font-bold text-emerald-700 dark:text-emerald-400">
                        SC: {row.shortCircuitDevice}
                      </div>
                      <div className="text-[11px] text-slate-700 dark:text-slate-200">
                        <strong>OLR:</strong> {row.overloadRelayRange}
                      </div>
                      <div className="text-[11px] text-slate-700 dark:text-slate-200">
                        <strong>Contactor:</strong> {row.contactorRating}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-600 dark:text-slate-300">
                        <strong>Cable:</strong> {row.feederCable}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                        {row.curveAndStarterNote}
                      </div>
                    </td>
                    <td className="p-2">
                      <LoadRowActions
                        itemName={row.motor.name}
                        onDuplicate={() =>
                          setMotors((prev) => [
                            ...prev,
                            { ...row.motor, id: `mot_${Date.now()}`, name: `${row.motor.name} (Copy)` },
                          ])
                        }
                        onDelete={() => setMotors((prev) => prev.filter((m) => m.id !== row.motor.id))}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================
          SECTION 4: MAIN DB BREAKER (10+ CIRCUITS & PHASE BALANCING)
         ============================================================ */}
      {mode === 'main' && (
        <div className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Panel / DB Name
              </label>
              <input
                type="text"
                value={dbPanelName}
                onChange={(e) => setDbPanelName(e.target.value)}
                className="w-full min-w-0 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Supply System & Custom Voltage (V)
              </label>
              <div className="flex gap-1">
                <div className="grid grid-cols-3 gap-1 flex-1">
                  {[
                    { label: '3Φ 400V', ph: '3-phase' as PhaseType, v: '400' },
                    { label: '3Φ 415V', ph: '3-phase' as PhaseType, v: '415' },
                    { label: '1Φ 230V', ph: '1-phase' as PhaseType, v: '230' },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => {
                        setDbSupplyPhase(opt.ph);
                        setDbLineVoltage(opt.v);
                      }}
                      className={`h-9 rounded-lg text-[10px] font-bold cursor-pointer ${
                        dbSupplyPhase === opt.ph && dbLineVoltage === opt.v
                          ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  aria-label="Custom Main DB voltage"
                  value={dbLineVoltage}
                  onChange={(e) => setDbLineVoltage(e.target.value)}
                  className="w-16 h-9 px-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-white"
                  title="Custom Voltage (V)"
                />
              </div>
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Overall Diversity / Margin %
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  step="0.05"
                  min={0.3}
                  max={1}
                  aria-label="DB overall diversity factor"
                  value={dbDiversity}
                  onChange={(e) => setDbDiversity(e.target.value)}
                  className="w-full min-w-0 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  aria-label="DB design margin percent"
                  value={dbMarginPct}
                  onChange={(e) => setDbMarginPct(e.target.value)}
                  className="w-full min-w-0 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="min-w-0 flex items-end">
              <label className="flex items-center gap-2 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 w-full cursor-pointer">
                <input
                  type="checkbox"
                  checked={dbPreferAcb}
                  onChange={(e) => setDbPreferAcb(e.target.checked)}
                />
                <span className="truncate">Prefer ACB &gt; 800 A</span>
              </label>
            </div>
          </div>

          <LoadManagerToolbar
            title="Outgoing Circuits Schedule"
            count={dbCircuits.length}
            searchQuery={dbSearch}
            onSearchChange={setDbSearch}
            onAdd={addDbCircuit}
            addLabel="Add Circuit"
            onExportJson={() =>
              downloadTextFile('electrocalc-main-db-schedule.json', JSON.stringify(dbCircuits, null, 2), 'application/json')
            }
            onExportCsv={() =>
              downloadTextFile(
                'electrocalc-main-db-schedule.csv',
                exportLoadsToCsv(dbCircuits as unknown as Record<string, unknown>[]),
                'text/csv'
              )
            }
            onImportFile={handleImportDb}
            onClearAll={() => setDbCircuits([])}
            summaryBadges={
              mainDbResult
                ? [
                    { label: 'Connected', value: `${mainDbResult.totalConnectedKW} kW` },
                    { label: 'Max Demand', value: `${mainDbResult.diversifiedDemandKW} kW / ${mainDbResult.diversifiedDemandKVA} kVA`, tone: 'amber' },
                    {
                      label: 'R/Y/B Peak',
                      value: `${mainDbResult.phaseCurrentsA.max} A (${mainDbResult.phaseCurrentsA.imbalancePercent}% imb.)`,
                      tone: 'emerald',
                    },
                  ]
                : []
            }
          />

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs min-w-[960px]">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                <tr>
                  <th className="p-2.5">Circuit Name</th>
                  <th className="p-2.5">Category</th>
                  <th className="p-2.5">Connected Load</th>
                  <th className="p-2.5 w-16">Qty</th>
                  <th className="p-2.5">Phase (L1/L2/L3/3Φ)</th>
                  <th className="p-2.5">DF / PF</th>
                  <th className="p-2.5">Demand I & Breaker / Cable</th>
                  <th className="p-2.5 w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredDbRows.map((row) => (
                  <tr key={row.circuit.id} className="bg-white dark:bg-slate-900">
                    <td className="p-2">
                      <input
                        type="text"
                        aria-label="Circuit name"
                        value={row.circuit.name}
                        onChange={(e) => updateDbCircuit(row.circuit.id, { name: e.target.value })}
                        className="w-full min-w-[195px] h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                      />
                    </td>
                    <td className="p-2">
                      <select
                        aria-label={`Category for ${row.circuit.name}`}
                        value={row.circuit.category}
                        onChange={(e) => {
                          const cat = e.target.value as LoadCategoryId;
                          const meta = getLoadCategoryMeta(cat);
                          updateDbCircuit(row.circuit.id, {
                            category: cat,
                            pf: meta.defaultPf,
                            demandFactor: meta.defaultDemandFactor,
                          });
                        }}
                        className="w-full max-w-[165px] h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-900 dark:text-white"
                      >
                        {LOAD_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-2">
                      <div className="flex gap-1">
                        <input
                          type="number"
                          step="any"
                          aria-label={`Load value for ${row.circuit.name}`}
                          value={row.circuit.value}
                          onChange={(e) =>
                            updateDbCircuit(row.circuit.id, { value: parseFloat(e.target.value) || 0 })
                          }
                          className="w-16 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-xs text-slate-900 dark:text-white"
                        />
                        <select
                          aria-label={`Load unit for ${row.circuit.name}`}
                          value={row.circuit.unit}
                          onChange={(e) =>
                            updateDbCircuit(row.circuit.id, { unit: e.target.value as PowerInputUnit })
                          }
                          className="h-8 px-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[11px] text-slate-900 dark:text-white"
                        >
                          <option value="kW">kW</option>
                          <option value="W">W</option>
                          <option value="kVA">kVA</option>
                          <option value="A">A</option>
                        </select>
                      </div>
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={1}
                        aria-label={`Quantity for ${row.circuit.name}`}
                        value={row.circuit.quantity}
                        onChange={(e) =>
                          updateDbCircuit(row.circuit.id, {
                            quantity: Math.max(1, parseInt(e.target.value, 10) || 1),
                          })
                        }
                        className="w-14 h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-xs text-slate-900 dark:text-white"
                      />
                    </td>
                    <td className="p-2">
                      <select
                        aria-label={`Phase slot for ${row.circuit.name}`}
                        value={row.circuit.phaseSlot}
                        onChange={(e) => {
                          const slot = e.target.value as DbPhaseSlot;
                          updateDbCircuit(row.circuit.id, {
                            phaseSlot: slot,
                            voltageV: slot === '3-Phase' ? parseFloat(dbLineVoltage) || 415 : 230,
                          });
                        }}
                        className={`h-8 px-2 rounded-lg border font-bold text-[11px] ${
                          row.circuit.phaseSlot === 'R'
                            ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200'
                            : row.circuit.phaseSlot === 'Y'
                            ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                            : row.circuit.phaseSlot === 'B'
                            ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-200'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white'
                        }`}
                      >
                        <option value="R">L1 (R) 1Φ</option>
                        <option value="Y">L2 (Y) 1Φ</option>
                        <option value="B">L3 (B) 1Φ</option>
                        <option value="3-Phase">3-Phase</option>
                      </select>
                    </td>
                    <td className="p-2">
                      <div className="flex gap-1">
                        <input
                          type="number"
                          step="0.05"
                          min={0.1}
                          max={1}
                          title="Demand Factor"
                          aria-label={`Demand factor for ${row.circuit.name}`}
                          value={row.circuit.demandFactor}
                          onChange={(e) =>
                            updateDbCircuit(row.circuit.id, {
                              demandFactor: parseFloat(e.target.value) || 0.8,
                            })
                          }
                          className="w-14 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          step="0.05"
                          min={0.1}
                          max={1}
                          title="Power Factor"
                          aria-label={`Power factor for ${row.circuit.name}`}
                          value={row.circuit.pf}
                          onChange={(e) =>
                            updateDbCircuit(row.circuit.id, { pf: parseFloat(e.target.value) || 0.85 })
                          }
                          className="w-14 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] text-slate-900 dark:text-white"
                        />
                      </div>
                    </td>
                    <td className="p-2 space-y-0.5">
                      <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {row.demandCurrentA} A ({row.demandKW} kW)
                      </div>
                      <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.recommendedBreaker}
                      </div>
                      <div className="text-[10px] font-mono-num text-slate-500 dark:text-slate-400">
                        {row.recommendedCable}
                      </div>
                    </td>
                    <td className="p-2">
                      <LoadRowActions
                        itemName={row.circuit.name}
                        onDuplicate={() =>
                          setDbCircuits((prev) => [
                            ...prev,
                            { ...row.circuit, id: `db_${Date.now()}`, name: `${row.circuit.name} (Copy)` },
                          ])
                        }
                        onDelete={() =>
                          setDbCircuits((prev) => prev.filter((c) => c.id !== row.circuit.id))
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {mainDbResult && mainDbResult.balancing.suggestions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={applyAutoPhaseBalance}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Scale className="w-4 h-4" />
                <span>Auto Balance Phases</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          SHARED PROTECTION COORDINATION & STANDARD DATABASE PANELS
         ============================================================ */}
      <BreakerProtectionPanels
        cableConfig={cableConfig}
        onCableConfigChange={setCableConfig}
        scConfig={scConfig}
        onScConfigChange={setScConfig}
        rccbConfig={rccbConfig}
        onRccbConfigChange={setRccbConfig}
      />

      {/* ============================================================
          LIVE AUDITED BREAKER ENGINEERING REPORT
         ============================================================ */}
      {mode === 'general' && generalResult && (
        <BreakerReportView
          report={generalResult.report}
          sectionTitle={
            genEntryMode === 'single'
              ? 'General MCB / MCCB / ACB Sizing'
              : `General Multi-Load Feeder (${genLoads.length} Loads)`
          }
          totalLoadDisplay={`${generalResult.diversifiedDemandKW} kW (${generalResult.diversifiedDemandKVA} kVA)`}
          totalLoadSub={`Connected: ${generalResult.totalConnectedKW} kW · Effective PF: ${generalResult.effectivePF}`}
          projectName={projectName}
          onProjectNameChange={setProjectName}
          defaultProjectName={`${generalResult.report.recommendedBreaker} (General)`}
          inputsRecord={{
            mode: 'general',
            entryMode: genEntryMode,
            loadCount: genEntryMode === 'multi' ? genLoads.length : 1,
            phase: genPhase,
            voltageV: genVoltage,
            marginPct: genMarginPct,
          }}
          exportPayload={buildGeneralExportPayload(projectName, generalResult, {
            name: getLoadCategoryMeta(genCategory).label,
            voltageV: parseFloat(genVoltage) || 415,
            phase: genPhase,
            pf: parseFloat(genPf) || 0.85,
          })}
          onSaveProject={onSaveProject}
        />
      )}

      {mode === 'ac' && acResult && (
        <BreakerReportView
          report={acResult.groupFeederReport}
          sectionTitle={`AC Group Feeder (${acUnits.length} AC Line Items · ${acResult.totalCoolingTons} Ton)`}
          totalLoadDisplay={`${acResult.totalDemandKW} kW (${acResult.totalCoolingTons} Ton)`}
          totalLoadSub={`Connected: ${acResult.totalConnectedKW} kW · Group Diversity: ${acDiversity}`}
          projectName={projectName}
          onProjectNameChange={setProjectName}
          defaultProjectName={`${acResult.groupFeederReport.recommendedBreaker} (AC Group)`}
          inputsRecord={{
            mode: 'ac',
            unitCount: acUnits.length,
            totalTons: acResult.totalCoolingTons,
            feederPhase: acFeederPhase,
            feederVoltageV: acFeederVoltage,
          }}
          exportPayload={buildAcExportPayload(projectName, acResult)}
          onSaveProject={onSaveProject}
        />
      )}

      {mode === 'motor' && motorResult && (
        <BreakerReportView
          report={motorResult.primaryReport}
          sectionTitle={
            motors.length === 1 && motors[0].quantity === 1
              ? `Motor Protection — ${motors[0].name} (${motors[0].starterType})`
              : `Motor Control Center (MCC) Feeder (${motors.length} Motors · ${motorResult.totalShaftKW} kW)`
          }
          totalLoadDisplay={`${motorResult.totalShaftKW} kW Shaft (${motorResult.totalElectricalInputKW} kW Elec.)`}
          totalLoadSub={`${motors.length} Motor${motors.length > 1 ? 's' : ''} · Group / FLC: ${motorResult.groupFeederCurrentA} A`}
          projectName={projectName}
          onProjectNameChange={setProjectName}
          defaultProjectName={`${motorResult.primaryReport.recommendedBreaker} (Motor)`}
          inputsRecord={{
            mode: 'motor',
            motorCount: motors.length,
            totalShaftKW: motorResult.totalShaftKW,
            feederVoltageV: motorFeederVoltage,
          }}
          exportPayload={buildMotorExportPayload(projectName, motorResult)}
          onSaveProject={onSaveProject}
        />
      )}

      {mode === 'main' && mainDbResult && (
        <BreakerReportView
          report={mainDbResult.incomerReport}
          sectionTitle={`Main DB Incomer — ${dbPanelName} (${dbCircuits.length} Circuits)`}
          totalLoadDisplay={`${mainDbResult.diversifiedDemandKW} kW (${mainDbResult.diversifiedDemandKVA} kVA)`}
          totalLoadSub={`Connected: ${mainDbResult.totalConnectedKW} kW · Busbar: ${mainDbResult.busbarDesignCurrentA} A`}
          projectName={dbPanelName}
          onProjectNameChange={setDbPanelName}
          defaultProjectName={`${dbPanelName} (${mainDbResult.incomerReport.recommendedBreaker})`}
          inputsRecord={{
            mode: 'main',
            panelName: dbPanelName,
            circuitCount: dbCircuits.length,
            connectedKW: mainDbResult.totalConnectedKW,
            maxDemandKW: mainDbResult.diversifiedDemandKW,
          }}
          exportPayload={buildMainDbExportPayload(dbPanelName, mainDbResult)}
          onSaveProject={onSaveProject}
          mainDbResult={mainDbResult}
          onApplyPhaseBalance={applyAutoPhaseBalance}
        />
      )}
    </CalculatorShell>
  );
}
