import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Calculator,
  Download,
  Edit3,
  Layers,
  Plus,
  RotateCcw,
  Ruler,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  APPLIANCE_PRESETS,
  BNBC_BUILDING_DEMAND_FACTORS,
  BNBC_CATEGORY_FACTORS,
} from '../data/bnbcData';
import {
  AppliancePhase,
  AppliancePreset,
  BuildingType,
  CableAuditInputs,
  CategoryFactorConfig,
  ConductorType,
  DemandFactorProfile,
  FloorEntry,
  InsulationType,
  LoadCalculationResult,
  LoadCategory,
  LoadProjectPayload,
  PageId,
  RoomEntry,
  RoomLoadItem,
  SavedCalculation,
} from '../types/electrical';
import { getDefaultCategoryDFMap } from '../utils/calculations';
import {
  calculateAuditedLoad,
  DEFAULT_CATEGORY_METADATA,
  INSTALLATION_METHOD_FACTORS,
  RedistributionMove,
} from '../utils/loadAuditEngine';
import {
  getCustomAppliancePresets,
  getCustomCategories,
  getDfProfiles,
  getPresetWattOverrides,
  saveCustomAppliancePresets,
  saveCustomCategories,
  saveDfProfiles,
  savePresetWattOverrides,
} from '../utils/storage';
import { CalculatorShell } from '../components/CalculatorShell';
import { LoadFloorRoomManager } from '../components/LoadFloorRoomManager';
import { LoadAuditReportView } from '../components/LoadAuditReportView';

interface LoadCalcPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
  onSaveLastLoad: (res: LoadCalculationResult) => void;
  onNavigate: (page: PageId) => void;
  projectToLoad?: SavedCalculation | null;
  onClearProjectToLoad?: () => void;
}

function createInitialFloors(): FloorEntry[] {
  return [{ id: 'fl_1', name: '1st Floor' }];
}

function createInitialRooms(): RoomEntry[] {
  return [
    {
      id: 'room_1',
      floor: '1st Floor',
      name: 'Room 1',
      defaultPhase: 'R',
      items: [],
    },
  ];
}

const DEFAULT_CABLE_AUDIT_INPUTS: CableAuditInputs = {
  lengthMeters: 25,
  installationMethod: 'conduit_enclosed',
  ambientTempC: 35,
  groupingCircuits: 1,
  conductorMaterial: 'Cu',
  insulationType: 'XLPE',
  faultCurrentKA: 10,
  disconnectionTimeSec: 0.1,
  eccMaterial: 'Cu',
  eccMethodPreference: 'governing',
};

export function LoadCalcPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
  onSaveLastLoad,
  onNavigate,
  projectToLoad,
  onClearProjectToLoad,
}: LoadCalcPageProps) {
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [calcMode, setCalcMode] = useState<'detailed' | 'area_density'>('detailed');
  const [projectName, setProjectName] = useState('');
  const [buildingType, setBuildingType] = useState<BuildingType>('Residential');

  // Floors & Rooms
  const [floors, setFloors] = useState<FloorEntry[]>(createInitialFloors);
  const [rooms, setRooms] = useState<RoomEntry[]>(createInitialRooms);

  // DF, Categories & Saved DF Profiles (Section 3)
  const [dfMode, setDfMode] = useState<'category' | 'manual'>('category');
  const [customCategories, setCustomCategories] = useState<CategoryFactorConfig[]>(() =>
    getCustomCategories()
  );
  const [categoryDFs, setCategoryDFs] = useState<Record<string, number>>(() => {
    const base: Record<string, number> = { ...getDefaultCategoryDFMap() };
    for (const c of getCustomCategories()) base[c.category] = c.defaultDF;
    return base;
  });
  const [dfProfiles, setDfProfiles] = useState<DemandFactorProfile[]>(() => getDfProfiles());
  const [activeDfProfileId, setActiveDfProfileId] = useState<string>('');
  const [newProfileName, setNewProfileName] = useState('');
  const [newCatDraft, setNewCatDraft] = useState({ name: '', df: '0.80', pf: '0.85' });
  const [showCategoryDFEditor, setShowCategoryDFEditor] = useState(false);

  const [manualDemandFactor, setManualDemandFactor] = useState<string>('0.65');
  const [manualPowerFactor, setManualPowerFactor] = useState<string>('0.85');
  const [safetyFactor, setSafetyFactor] = useState<string>('1.25');

  // Area × Load Density mode states
  const [areaValue, setAreaValue] = useState<string>('450');
  const [areaUnit, setAreaUnit] = useState<'sqm' | 'sqft'>('sqm');
  const [loadDensity, setLoadDensity] = useState<string>('35');
  const [areaDF, setAreaDF] = useState<string>('0.65');
  const [areaPF, setAreaPF] = useState<string>('0.85');

  // Cable, Fault & IEC 60364-5-54 ECC Audit Inputs (Sections 6 & 7)
  const [cableAuditInputs, setCableAuditInputs] = useState<CableAuditInputs>(
    DEFAULT_CABLE_AUDIT_INPUTS
  );
  const [showCableAuditPanel, setShowCableAuditPanel] = useState(false);

  // Appliance Presets & Custom Presets (Section 2)
  const [customPresets, setCustomPresets] = useState<AppliancePreset[]>(() =>
    getCustomAppliancePresets()
  );
  const [presetOverrides, setPresetOverrides] = useState<
    Record<string, { watts: number; pf?: number }>
  >(() => getPresetWattOverrides());
  const [showPresetEditor, setShowPresetEditor] = useState(false);
  const [newPresetDraft, setNewPresetDraft] = useState({
    name: '',
    bnName: '',
    category: 'Appliances' as LoadCategory,
    watts: '500',
    pf: '0.85',
    phase: 'R' as AppliancePhase,
  });

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  const allCategories = useMemo<CategoryFactorConfig[]>(
    () => [
      ...BNBC_CATEGORY_FACTORS.map((c) => ({
        ...c,
        standardBasis: DEFAULT_CATEGORY_METADATA[c.category]?.standardBasis ?? 'Engineering-Practice',
        clauseRef: DEFAULT_CATEGORY_METADATA[c.category]?.clauseRef ?? c.note,
      })),
      ...customCategories,
    ],
    [customCategories]
  );

  const allPresets = useMemo<AppliancePreset[]>(
    () => [...customPresets, ...APPLIANCE_PRESETS],
    [customPresets]
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  // Load saved project when "Edit Saved Project" clicked in ProjectsPage
  useEffect(() => {
    if (!projectToLoad?.projectPayload) return;
    const p = projectToLoad.projectPayload;
    setEditingProjectId(projectToLoad.id);
    setCalcMode(p.calcMode);
    setProjectName(p.projectName);
    setBuildingType(p.buildingType);
    setFloors(p.floors.length > 0 ? p.floors : createInitialFloors());
    setRooms(p.rooms.length > 0 ? p.rooms : createInitialRooms());
    setDfMode(p.dfMode);
    setCategoryDFs(p.categoryDFs);
    if (p.customCategories && p.customCategories.length > 0) {
      setCustomCategories(p.customCategories);
    }
    setActiveDfProfileId(p.activeDfProfileId ?? '');
    setManualDemandFactor(String(p.manualDemandFactor));
    setManualPowerFactor(String(p.manualPowerFactor));
    setSafetyFactor(String(p.safetyFactor));
    if (p.cableAuditInputs) {
      setCableAuditInputs(p.cableAuditInputs);
    }
    if (p.areaEstimate) {
      setAreaValue(String(p.areaEstimate.areaValue));
      setAreaUnit(p.areaEstimate.areaUnit);
      setLoadDensity(String(p.areaEstimate.loadDensity));
      setAreaDF(String(p.areaEstimate.areaDF));
      setAreaPF(String(p.areaEstimate.areaPF));
    }
    showToast(`Loaded saved project "${projectToLoad.name}" for editing.`);
    onClearProjectToLoad?.();
  }, [projectToLoad, onClearProjectToLoad]);

  // Live Auto-Updating Calculation Engine (Section 1: "Update all calculations automatically whenever any change occurs")
  const liveAudit = useMemo(() => {
    const sf = Math.min(2.0, Math.max(1.0, parseFloat(safetyFactor) || 1.25));
    const mdf = Math.min(1.0, Math.max(0.05, parseFloat(manualDemandFactor) || 0.65));
    const mpf = Math.min(1.0, Math.max(0.1, parseFloat(manualPowerFactor) || 0.85));

    if (calcMode === 'area_density') {
      const rawArea = Math.max(1, parseFloat(areaValue) || 0);
      const areaSqM = areaUnit === 'sqft' ? Math.round(rawArea * 0.092903 * 100) / 100 : rawArea;
      const density = Math.max(1, parseFloat(loadDensity) || 35);
      const df = Math.min(1.0, Math.max(0.05, parseFloat(areaDF) || 0.65));
      const pf = Math.min(1.0, Math.max(0.1, parseFloat(areaPF) || 0.85));
      return calculateAuditedLoad({
        projectName: projectName.trim() || 'Untitled Project',
        buildingType,
        mode: 'area_density',
        floors,
        rooms,
        dfMode: 'manual',
        categoryDFs,
        customCategories,
        manualDemandFactor: df,
        manualPowerFactor: pf,
        safetyFactor: sf,
        threePhaseV: 415,
        cableAuditInputs,
        areaEstimate: { areaSqM, loadDensityWPerSqM: density, demandFactor: df, powerFactor: pf },
      });
    }

    const totalWatts = rooms.reduce(
      (sum, r) => sum + r.items.reduce((s, i) => s + i.watts * i.qty, 0),
      0
    );
    if (totalWatts <= 0) return null;

    return calculateAuditedLoad({
      projectName: projectName.trim() || 'Untitled Project',
      buildingType,
      mode: 'detailed',
      floors,
      rooms,
      dfMode,
      categoryDFs,
      customCategories,
      manualDemandFactor: mdf,
      manualPowerFactor: mpf,
      safetyFactor: sf,
      threePhaseV: 415,
      cableAuditInputs,
    });
  }, [
    calcMode,
    projectName,
    buildingType,
    floors,
    rooms,
    dfMode,
    categoryDFs,
    customCategories,
    manualDemandFactor,
    manualPowerFactor,
    safetyFactor,
    cableAuditInputs,
    areaValue,
    areaUnit,
    loadDensity,
    areaDF,
    areaPF,
  ]);

  // Keep Substation & Generator pages synced with latest live result
  useEffect(() => {
    if (liveAudit) {
      onSaveLastLoad(liveAudit.baseResult);
    }
  }, [liveAudit, onSaveLastLoad]);

  const buildCurrentPayload = (overrideName?: string): LoadProjectPayload => ({
    version: 2,
    calcMode,
    projectName: overrideName ?? (projectName.trim() || 'Untitled Project'),
    buildingType,
    floors,
    rooms,
    dfMode,
    categoryDFs,
    customCategories,
    activeDfProfileId,
    manualDemandFactor: parseFloat(manualDemandFactor) || 0.65,
    manualPowerFactor: parseFloat(manualPowerFactor) || 0.85,
    safetyFactor: parseFloat(safetyFactor) || 1.25,
    singlePhaseV: 230,
    threePhaseV: 415,
    cableAuditInputs,
    areaEstimate: {
      areaValue: parseFloat(areaValue) || 450,
      areaUnit,
      loadDensity: parseFloat(loadDensity) || 35,
      areaDF: parseFloat(areaDF) || 0.65,
      areaPF: parseFloat(areaPF) || 0.85,
    },
  });

  const handleBuildingTypeChange = (nextType: BuildingType) => {
    setBuildingType(nextType);
    const found = BNBC_BUILDING_DEMAND_FACTORS.find((b) => b.type === nextType);
    if (found) {
      setManualDemandFactor(String(found.demandFactor));
      setAreaDF(String(found.demandFactor));
      setLoadDensity(String(found.defaultLoadDensityWPerSqM));
    }
  };

  // Floor Handlers
  const handleAddFloor = (name: string) => {
    setFloors((prev) => [...prev, { id: `fl_${Date.now()}`, name }]);
  };

  const handleRenameFloor = (floorId: string, newName: string) => {
    const target = floors.find((f) => f.id === floorId);
    const oldName = target?.name;
    setFloors((prev) => prev.map((f) => (f.id === floorId ? { ...f, name: newName } : f)));
    if (oldName) {
      setRooms((prev) => prev.map((r) => (r.floor === oldName ? { ...r, floor: newName } : r)));
    }
  };

  const handleDeleteFloor = (
    floorId: string,
    action: 'delete_rooms' | 'move_rooms',
    targetFloorName?: string
  ) => {
    const target = floors.find((f) => f.id === floorId);
    if (!target) return;
    setFloors((prev) => prev.filter((f) => f.id !== floorId));
    if (action === 'move_rooms' && targetFloorName) {
      setRooms((prev) =>
        prev.map((r) => (r.floor === target.name ? { ...r, floor: targetFloorName } : r))
      );
    } else {
      setRooms((prev) => {
        const remaining = prev.filter((r) => r.floor !== target.name);
        return remaining.length > 0 ? remaining : prev;
      });
    }
  };

  // Room Handlers
  const handleAddRoom = (floorName: string) => {
    const phaseCycle: ('R' | 'Y' | 'B')[] = ['R', 'Y', 'B'];
    const defaultPhase = phaseCycle[rooms.length % 3];
    const nextIdx = rooms.length + 1;
    setRooms((prev) => [
      ...prev,
      {
        id: `room_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        floor: floorName,
        name: `Room ${nextIdx}`,
        defaultPhase,
        items: [
          {
            id: `item_${Date.now()}`,
            presetId: 'led_15',
            name: 'LED Bulb (15W)',
            category: 'Lighting',
            watts: presetOverrides['led_15']?.watts ?? 15,
            pf: presetOverrides['led_15']?.pf ?? 0.9,
            qty: 2,
            phase: defaultPhase,
          },
        ],
      },
    ]);
  };

  const handleUpdateRoom = (roomId: string, patch: Partial<RoomEntry>) => {
    setRooms((prev) =>
      prev.map((r) => {
        if (r.id !== roomId) return r;
        const next = { ...r, ...patch };
        // If user changed room default phase, update single-phase items that matched previous defaultPhase
        if (patch.defaultPhase && patch.defaultPhase !== r.defaultPhase) {
          next.items = r.items.map((it) =>
            it.phase !== '3-Phase' ? { ...it, phase: patch.defaultPhase } : it
          );
        }
        return next;
      })
    );
  };

  const handleDeleteRoom = (roomId: string) => {
    if (rooms.length <= 1) return;
    setRooms((prev) => prev.filter((r) => r.id !== roomId));
  };

  const handleDuplicateRoom = (roomId: string) => {
    const source = rooms.find((r) => r.id === roomId);
    if (!source) return;
    // Smart numbering: "Flat 1" -> "Flat 2" -> "Flat 3" (avoiding existing names)
    const existingNames = new Set(rooms.map((r) => r.name.trim().toLowerCase()));
    const match = source.name.trim().match(/^(.*?)(\d+)$/);
    let nextName: string;
    if (match) {
      const prefix = match[1];
      let n = parseInt(match[2], 10) + 1;
      while (existingNames.has(`${prefix}${n}`.trim().toLowerCase())) {
        n += 1;
      }
      nextName = `${prefix}${n}`;
    } else {
      let n = 2;
      while (existingNames.has(`${source.name.trim()} ${n}`.toLowerCase())) {
        n += 1;
      }
      nextName = `${source.name.trim()} ${n}`;
    }
    const copy: RoomEntry = {
      ...source,
      id: `room_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: nextName,
      items: source.items.map((it, idx) => ({
        ...it,
        id: `item_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      })),
    };
    setRooms((prev) => [...prev, copy]);
  };

  const handleMoveRoom = (roomId: string, targetFloorName: string) => {
    setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, floor: targetFloorName } : r)));
  };

  const handleCopyAppliances = (sourceRoomId: string, targetRoomId: string) => {
    const src = rooms.find((r) => r.id === sourceRoomId);
    if (!src) return;
    setRooms((prev) =>
      prev.map((r) => {
        if (r.id !== targetRoomId) return r;
        const cloned: RoomLoadItem[] = src.items.map((it, idx) => ({
          ...it,
          id: `copy_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          phase:
            it.phase === '3-Phase'
              ? ('3-Phase' as AppliancePhase)
              : r.defaultPhase ?? it.phase,
        }));
        return { ...r, items: [...r.items, ...cloned] };
      })
    );
  };

  // Appliance Handlers
  const handleAddItemToRoom = (roomId: string, item: RoomLoadItem) => {
    setRooms((prev) =>
      prev.map((r) => {
        if (r.id !== roomId) return r;
        const existing = r.items.find(
          (i) =>
            i.presetId !== 'custom' &&
            i.presetId === item.presetId &&
            i.watts === item.watts &&
            i.phase === item.phase
        );
        if (existing) {
          return {
            ...r,
            items: r.items.map((i) =>
              i.id === existing.id ? { ...i, qty: i.qty + item.qty } : i
            ),
          };
        }
        return { ...r, items: [...r.items, item] };
      })
    );
  };

  const handleUpdateItem = (roomId: string, itemId: string, patch: Partial<RoomLoadItem>) => {
    setRooms((prev) =>
      prev.map((r) =>
        r.id === roomId
          ? { ...r, items: r.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) }
          : r
      )
    );
  };

  const handleDuplicateItem = (roomId: string, itemId: string) => {
    setRooms((prev) =>
      prev.map((r) => {
        if (r.id !== roomId) return r;
        const src = r.items.find((i) => i.id === itemId);
        if (!src) return r;
        return {
          ...r,
          items: [
            ...r.items,
            {
              ...src,
              id: `dup_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              name: `${src.name} (Copy)`,
            },
          ],
        };
      })
    );
  };

  const handleDeleteItem = (roomId: string, itemId: string) => {
    setRooms((prev) =>
      prev.map((r) =>
        r.id === roomId ? { ...r, items: r.items.filter((i) => i.id !== itemId) } : r
      )
    );
  };

  // Opt-In Phase Balance Apply (ONLY runs when user explicitly clicks button!)
  const handleApplyBalanceMoves = (moves: RedistributionMove[]) => {
    const moveMap = new Map(moves.map((m) => [m.roomId, m.toPhase]));
    setRooms((prev) =>
      prev.map((r) => {
        const nextPhase = moveMap.get(r.id);
        if (!nextPhase) return r;
        return {
          ...r,
          defaultPhase: nextPhase,
          items: r.items.map((it) =>
            it.phase === '3-Phase' ? it : { ...it, phase: nextPhase }
          ),
        };
      })
    );
    showToast(`Applied ${moves.length} recommended phase reassignment(s).`);
  };

  // Custom Category & DF Profile Handlers
  const handleAddCustomCategory = () => {
    const name = newCatDraft.name.trim();
    const df = parseFloat(newCatDraft.df);
    const pf = parseFloat(newCatDraft.pf);
    if (!name || isNaN(df) || df < 0.05 || df > 1 || isNaN(pf) || pf < 0.1 || pf > 1) {
      setErrorMsg('Enter valid Custom Category Name, DF (0.05–1.0), and PF (0.1–1.0).');
      return;
    }
    if (allCategories.some((c) => c.category.toLowerCase() === name.toLowerCase())) {
      setErrorMsg(`Category "${name}" already exists.`);
      return;
    }
    setErrorMsg(null);
    const newCat: CategoryFactorConfig = {
      category: name,
      bnName: name,
      defaultDF: df,
      dfRange: 'User-Defined',
      defaultPF: pf,
      note: 'User-defined custom category assumption',
      isCustom: true,
      standardBasis: 'User-Defined',
      clauseRef: 'User-defined engineering assumption',
    };
    const nextCustom = [...customCategories, newCat];
    setCustomCategories(nextCustom);
    saveCustomCategories(nextCustom);
    setCategoryDFs((prev) => ({ ...prev, [name]: df }));
    setNewCatDraft({ name: '', df: '0.80', pf: '0.85' });
    showToast(`Added custom category "${name}".`);
  };

  const handleDeleteCustomCategory = (catName: string) => {
    const nextCustom = customCategories.filter((c) => c.category !== catName);
    setCustomCategories(nextCustom);
    saveCustomCategories(nextCustom);
    setCategoryDFs((prev) => {
      const next = { ...prev };
      delete next[catName];
      return next;
    });
  };

  const handleSaveDfProfile = () => {
    const name = newProfileName.trim();
    if (!name) return;
    const profile: DemandFactorProfile = {
      id: `dfp_${Date.now()}`,
      name,
      createdAt: new Date().toISOString(),
      dfMap: { ...categoryDFs },
      customCategories: [...customCategories],
    };
    const updated = [profile, ...dfProfiles];
    setDfProfiles(updated);
    saveDfProfiles(updated);
    setActiveDfProfileId(profile.id);
    setNewProfileName('');
    showToast(`Saved DF Profile "${name}".`);
  };

  const handleApplyDfProfile = (profileId: string) => {
    setActiveDfProfileId(profileId);
    const found = dfProfiles.find((p) => p.id === profileId);
    if (!found) return;
    setCategoryDFs({ ...getDefaultCategoryDFMap(), ...found.dfMap });
    if (found.customCategories && found.customCategories.length > 0) {
      setCustomCategories(found.customCategories);
      saveCustomCategories(found.customCategories);
    }
    showToast(`Applied DF Profile "${found.name}".`);
  };

  const handleDeleteDfProfile = (profileId: string) => {
    const updated = dfProfiles.filter((p) => p.id !== profileId);
    setDfProfiles(updated);
    saveDfProfiles(updated);
    if (activeDfProfileId === profileId) setActiveDfProfileId('');
  };

  // Custom Appliance Preset CRUD
  const handleAddCustomPreset = () => {
    const w = parseFloat(newPresetDraft.watts);
    const pf = parseFloat(newPresetDraft.pf);
    if (!newPresetDraft.name.trim() || isNaN(w) || w <= 0 || isNaN(pf) || pf < 0.1 || pf > 1) {
      setErrorMsg('Enter valid Preset Name, Default Watts (>0), and Default PF (0.1–1.0).');
      return;
    }
    setErrorMsg(null);
    const item: AppliancePreset = {
      id: `cpreset_${Date.now()}`,
      name: newPresetDraft.name.trim(),
      bnName: newPresetDraft.name.trim(),
      category: newPresetDraft.category,
      defaultWatts: w,
      defaultPF: pf,
      defaultPhase: newPresetDraft.phase,
      isCustom: true,
    };
    const updated = [item, ...customPresets];
    setCustomPresets(updated);
    saveCustomAppliancePresets(updated);
    setNewPresetDraft({
      name: '',
      bnName: '',
      category: 'Appliances',
      watts: '500',
      pf: '0.85',
      phase: 'R',
    });
    showToast(`Saved custom appliance preset "${item.name}".`);
  };

  const handleDeleteCustomPreset = (presetId: string) => {
    const updated = customPresets.filter((p) => p.id !== presetId);
    setCustomPresets(updated);
    saveCustomAppliancePresets(updated);
  };

  const handleUpdatePresetOverride = (presetId: string, watts: number, pf?: number) => {
    const isCustom = customPresets.some((p) => p.id === presetId);
    if (isCustom) {
      const updated = customPresets.map((p) =>
        p.id === presetId ? { ...p, defaultWatts: watts, defaultPF: pf ?? p.defaultPF } : p
      );
      setCustomPresets(updated);
      saveCustomAppliancePresets(updated);
      return;
    }
    const next = {
      ...presetOverrides,
      [presetId]: { watts, pf: pf ?? presetOverrides[presetId]?.pf },
    };
    setPresetOverrides(next);
    savePresetWattOverrides(next);
  };

  // Save Project & History
  const buildSavedEntry = (customName?: string, forceNewId = false): SavedCalculation | null => {
    if (!liveAudit) return null;
    const finalName = customName || projectName.trim() || 'Untitled Load Project';
    const payload = buildCurrentPayload(finalName);
    return {
      id: !forceNewId && editingProjectId ? editingProjectId : `proj_${Date.now()}`,
      name: finalName,
      calculatorId: 'load',
      calculatorTitle: 'Load Calculation (BNBC 2020)',
      createdAt: new Date().toISOString(),
      summary: `CL: ${liveAudit.totalConnectedKW} kW · MD: ${liveAudit.maxDemandKW} kW (${liveAudit.maxDemandKVA} kVA, PF ${liveAudit.overallVectorPF}) · Design: ${liveAudit.finalDesignKW} kW (${liveAudit.finalDesignKVA} kVA)`,
      primaryAnswer: `MD ${liveAudit.maxDemandKW} kW · Design ${liveAudit.finalDesignKW} kW (${liveAudit.finalDesignKVA} kVA)`,
      inputs: {
        mode: calcMode,
        buildingType,
        dfMode,
        safetyFactor: liveAudit.safetyFactor,
        floorCount: floors.length,
        roomCount: rooms.length,
      },
      projectPayload: payload,
      resultSnapshot: {
        formulaUsed: liveAudit.baseResult.formulaUsed,
        steps: liveAudit.auditSteps,
        metrics: [
          { label: 'Total Connected Load', value: `${liveAudit.totalConnectedKW} kW` },
          { label: 'Maximum Demand', value: `${liveAudit.maxDemandKW} kW (${liveAudit.maxDemandKVA} kVA)` },
          { label: 'Overall Vector PF', value: `${liveAudit.overallVectorPF}` },
          { label: `Final Design Load (×${liveAudit.safetyFactor})`, value: `${liveAudit.finalDesignKW} kW (${liveAudit.finalDesignKVA} kVA)` },
        ],
        recommendationEn: liveAudit.baseResult.recommendationEn,
        recommendationBn: liveAudit.baseResult.recommendationBn,
      },
    };
  };

  const handleSaveCurrentProject = (customName?: string) => {
    const entry = buildSavedEntry(customName, false);
    if (!entry) return;
    setEditingProjectId(entry.id);
    if (customName) setProjectName(customName);
    onSaveProject(entry);
    showToast(`Saved project "${entry.name}" to My Projects.`);
  };

  const handleCalculateAndScroll = () => {
    if (!liveAudit) {
      setErrorMsg('Add at least one appliance with positive watts and quantity.');
      return;
    }
    setErrorMsg(null);
    const histEntry = buildSavedEntry(undefined, true);
    if (histEntry) {
      onRecordHistory({ ...histEntry, id: `hist_${Date.now()}` });
    }
    setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleReset = () => {
    setEditingProjectId(null);
    setCalcMode('detailed');
    setProjectName('New Building Project');
    setBuildingType('Residential');
    setDfMode('category');
    setCategoryDFs(getDefaultCategoryDFMap());
    setManualDemandFactor('0.65');
    setManualPowerFactor('0.85');
    setSafetyFactor('1.25');
    setCableAuditInputs({
      lengthMeters: null,
      installationMethod: '',
      ambientTempC: null,
      groupingCircuits: null,
      conductorMaterial: '',
      insulationType: '',
      faultCurrentKA: null,
      disconnectionTimeSec: null,
      eccMaterial: 'Cu',
      eccMethodPreference: 'governing',
    });
    setFloors([{ id: `fl_${Date.now()}`, name: 'Ground Floor' }]);
    setRooms([
      {
        id: `room_${Date.now()}`,
        floor: 'Ground Floor',
        name: 'Room 1',
        defaultPhase: 'R',
        items: [],
      },
    ]);
    setErrorMsg(null);
  };

  const handleExportProjectJson = () => {
    const payload = buildCurrentPayload();
    const blob = new Blob([JSON.stringify({ projectPayload: payload }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(projectName || 'load_project').replace(/[^a-zA-Z0-9_-]+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportProjectJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const payload: LoadProjectPayload | undefined =
          parsed?.projectPayload ?? (parsed?.version === 2 ? parsed : undefined);
        if (!payload || !Array.isArray(payload.rooms)) {
          setErrorMsg('Invalid Load Project JSON file.');
          return;
        }
        setEditingProjectId(null);
        setCalcMode(payload.calcMode || 'detailed');
        setProjectName(payload.projectName || 'Imported Project');
        setBuildingType(payload.buildingType || 'Residential');
        setFloors(payload.floors?.length ? payload.floors : createInitialFloors());
        setRooms(payload.rooms);
        setDfMode(payload.dfMode || 'category');
        if (payload.categoryDFs) setCategoryDFs(payload.categoryDFs);
        if (payload.customCategories) setCustomCategories(payload.customCategories);
        setManualDemandFactor(String(payload.manualDemandFactor ?? 0.65));
        setManualPowerFactor(String(payload.manualPowerFactor ?? 0.85));
        setSafetyFactor(String(payload.safetyFactor ?? 1.25));
        if (payload.cableAuditInputs) setCableAuditInputs(payload.cableAuditInputs);
        setErrorMsg(null);
        showToast(`Imported "${payload.projectName}" successfully.`);
      } catch {
        setErrorMsg('Could not parse JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <CalculatorShell
      pageId="load"
      iconName="Building2"
      title="Electrical Load Calculation (BNBC 2020)"
      description="Multi-floor room & appliance schedule, editable demand factors, vector PF, cable/breaker audit, and ECC sizing."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={errorMsg}
      headerAction={
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowPresetEditor((p) => !p)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{showPresetEditor ? 'Hide Presets' : 'Appliance Presets'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportProjectJson}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={() => importFileRef.current?.click()}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
          </button>
          <input
            ref={importFileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportProjectJson}
            className="hidden"
          />
        </div>
      }
    >
      {toastMsg && (
        <div className="no-print rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 px-4 py-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
          {toastMsg}
        </div>
      )}

      {/* Mode Switcher */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <button
          type="button"
          onClick={() => setCalcMode('detailed')}
          className={`min-h-[46px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            calcMode === 'detailed'
              ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Detailed Floor & Room Schedule</span>
        </button>
        <button
          type="button"
          onClick={() => setCalcMode('area_density')}
          className={`min-h-[46px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            calcMode === 'area_density'
              ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Ruler className="w-4 h-4" />
          <span>Quick Area × Load Density (Table 8.1.17)</span>
        </button>
      </div>

      {/* Custom & Default Appliance Preset Manager Drawer (Section 2) */}
      {showPresetEditor && (
        <section className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                Appliance Preset Library (Built-In + User Custom Presets)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create, edit, or delete custom presets. Your custom presets are stored separately and never overwritten when defaults reset.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPresetOverrides({});
                savePresetWattOverrides({});
                showToast('Restored default built-in preset wattages (custom presets preserved).');
              }}
              className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
            >
              Restore Built-In Defaults
            </button>
          </div>

          {/* Add New Custom Preset Form */}
          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 space-y-2">
            <p className="text-xs font-bold text-[#0B1F3A] dark:text-amber-300">
              + Create Custom Appliance Preset
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              <input
                type="text"
                placeholder="Preset Name (e.g. EV Charger)"
                value={newPresetDraft.name}
                onChange={(e) => setNewPresetDraft((p) => ({ ...p, name: e.target.value }))}
                className="col-span-2 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
              <select
                value={newPresetDraft.category}
                onChange={(e) =>
                  setNewPresetDraft((p) => ({ ...p, category: e.target.value as LoadCategory }))
                }
                aria-label="New preset category"
                className="h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              >
                {allCategories.map((c) => (
                  <option key={c.category} value={c.category}>
                    {c.category}
                  </option>
                ))}
              </select>
              <input
                type="number"
                placeholder="Watts"
                value={newPresetDraft.watts}
                onChange={(e) => setNewPresetDraft((p) => ({ ...p, watts: e.target.value }))}
                className="h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-white"
              />
              <input
                type="number"
                step="0.01"
                min="0.1"
                max="1"
                placeholder="PF"
                value={newPresetDraft.pf}
                onChange={(e) => setNewPresetDraft((p) => ({ ...p, pf: e.target.value }))}
                className="h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleAddCustomPreset}
                className="h-9 px-3 rounded-lg bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save Preset</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {allPresets.map((p) => {
              const currW = presetOverrides[p.id]?.watts ?? p.defaultWatts;
              const currPF = presetOverrides[p.id]?.pf ?? p.defaultPF;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${
                    p.isCustom
                      ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {p.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {p.category} · PF {currPF}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      min={1}
                      value={currW}
                      onChange={(e) =>
                        handleUpdatePresetOverride(p.id, Math.max(1, parseFloat(e.target.value) || 1))
                      }
                      aria-label={`${p.name} default watts`}
                      className="w-16 h-8 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs font-mono-num text-right text-slate-900 dark:text-slate-100"
                    />
                    <span className="text-[11px] text-slate-500">W</span>
                    {p.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomPreset(p.id)}
                        aria-label={`Delete custom preset ${p.name}`}
                        className="w-7 h-7 rounded text-red-500 hover:bg-red-100 dark:hover:bg-red-950/60 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Input Card */}
      <section className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
        {/* Project Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="load-project-name"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Project Name
            </label>
            <input
              id="load-project-name"
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Banani Commercial Tower"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label
              htmlFor="load-building-type"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Building Occupancy Type
            </label>
            <select
              id="load-building-type"
              value={buildingType}
              onChange={(e) => handleBuildingTypeChange(e.target.value as BuildingType)}
              className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              {BNBC_BUILDING_DEMAND_FACTORS.map((b) => (
                <option key={b.type} value={b.type}>
                  {b.type}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="load-sf"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Spare / Safety Factor (Applied ONLY after MD)
            </label>
            <div className="flex items-center gap-1.5">
              {(['1.20', '1.25', '1.30'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSafetyFactor(preset)}
                  className={`h-11 px-2.5 rounded-xl text-xs font-mono-num font-bold border transition-colors cursor-pointer ${
                    safetyFactor === preset
                      ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  ×{preset}
                </button>
              ))}
              <input
                id="load-sf"
                type="number"
                step="0.05"
                min="1.0"
                max="2.0"
                value={safetyFactor}
                onChange={(e) => setSafetyFactor(e.target.value)}
                aria-label="Custom safety factor"
                className="w-20 h-11 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-center text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* AREA × LOAD DENSITY MODE OR DETAILED MODE */}
        {calcMode === 'area_density' ? (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-3.5 text-xs text-amber-900 dark:text-amber-200">
              <strong>Preliminary Area × Load Density Estimator:</strong> All load density defaults are editable engineering assumptions — <strong>verify exact occupancy density from original BNBC 2020 Table 8.1.17</strong>.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="area-val" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Total Floor Area
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="area-val"
                    type="number"
                    step="any"
                    value={areaValue}
                    onChange={(e) => setAreaValue(e.target.value)}
                    className="flex-1 h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                  />
                  <select
                    aria-label="Area unit"
                    value={areaUnit}
                    onChange={(e) => setAreaUnit(e.target.value as 'sqm' | 'sqft')}
                    className="h-11 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-slate-100"
                  >
                    <option value="sqm">sq.m</option>
                    <option value="sqft">sq.ft</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="area-density" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Load Density (W/m²)
                </label>
                <input
                  id="area-density"
                  type="number"
                  step="any"
                  value={loadDensity}
                  onChange={(e) => setLoadDensity(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="area-df" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Demand Factor (0.1–1.0)
                </label>
                <input
                  id="area-df"
                  type="number"
                  step="0.05"
                  min="0.1"
                  max="1"
                  value={areaDF}
                  onChange={(e) => setAreaDF(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="area-pf" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Design Power Factor
                </label>
                <input
                  id="area-pf"
                  type="number"
                  step="0.01"
                  min="0.5"
                  max="1"
                  value={areaPF}
                  onChange={(e) => setAreaPF(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Section 3: Demand Factor Strategy, Custom Categories & Saved DF Profiles */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Demand Factor Mode:
                  </span>
                  <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl gap-1">
                    <button
                      type="button"
                      onClick={() => setDfMode('category')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        dfMode === 'category'
                          ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Category-Wise DF (Recommended)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDfMode('manual')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        dfMode === 'manual'
                          ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Manual Single DF
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {dfMode === 'category' && (
                    <button
                      type="button"
                      onClick={() => setShowCategoryDFEditor((v) => !v)}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>
                        {showCategoryDFEditor
                          ? 'Hide Category DFs & Profiles'
                          : `Edit Category DFs (${allCategories.length}) & Profiles`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowCableAuditPanel((v) => !v)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      liveAudit?.breakerCableAudit.status === 'DATA REQUIRED'
                        ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      {showCableAuditPanel
                        ? 'Hide Cable / ECC Audit Inputs'
                        : liveAudit?.breakerCableAudit.status === 'DATA REQUIRED'
                        ? 'Cable / ECC Audit (DATA REQUIRED)'
                        : 'Cable, Fault & ECC Inputs'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Category DF & Custom Profiles Editor */}
              {dfMode === 'category' && showCategoryDFEditor && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                        Category-Wise Demand Factors (Distinguishing Reference vs User Assumptions)
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Default DFs are editable engineering assumptions — NOT all values are mandatory under BNBC 2020. Life-safety Emergency/Fire defaults to 1.00.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const base: Record<string, number> = { ...getDefaultCategoryDFMap() };
                        for (const c of customCategories) base[c.category] = c.defaultDF;
                        setCategoryDFs(base);
                        setActiveDfProfileId('');
                        showToast('Restored default Category Demand Factors.');
                      }}
                      className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      Restore Default DFs
                    </button>
                  </div>

                  {/* Saved DF Profiles Toolbar */}
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-2 text-xs">
                    <Bookmark className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="font-bold text-slate-700 dark:text-slate-200">DF Profiles:</span>
                    <select
                      value={activeDfProfileId}
                      onChange={(e) => handleApplyDfProfile(e.target.value)}
                      aria-label="Apply saved DF profile"
                      className="h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="">-- Select Saved DF Profile ({dfProfiles.length}) --</option>
                      {dfProfiles.map((pr) => (
                        <option key={pr.id} value={pr.id}>
                          {pr.name}
                        </option>
                      ))}
                    </select>
                    {activeDfProfileId && (
                      <button
                        type="button"
                        onClick={() => handleDeleteDfProfile(activeDfProfileId)}
                        className="px-2 py-1 rounded bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 font-semibold cursor-pointer"
                      >
                        Delete Profile
                      </button>
                    )}
                    <div className="flex items-center gap-1.5 ml-auto">
                      <input
                        type="text"
                        placeholder="Profile name (e.g. Dhaka Office)"
                        value={newProfileName}
                        onChange={(e) => setNewProfileName(e.target.value)}
                        className="h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white w-48"
                      />
                      <button
                        type="button"
                        onClick={handleSaveDfProfile}
                        className="h-8 px-3 rounded-lg bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 font-bold cursor-pointer"
                      >
                        Save DF Profile
                      </button>
                    </div>
                  </div>

                  {/* Category Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {allCategories.map((cfg) => (
                      <div
                        key={cfg.category}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                              {cfg.category}
                            </p>
                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded font-bold shrink-0 ${
                                cfg.standardBasis === 'BNBC-Reference'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                                  : cfg.isCustom
                                  ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {cfg.standardBasis === 'BNBC-Reference'
                                ? 'BNBC Ref'
                                : cfg.isCustom
                                ? 'Custom'
                                : 'Editable'}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            Range: {cfg.dfRange} · PF {cfg.defaultPF.toFixed(2)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            step="0.05"
                            min="0.05"
                            max="1"
                            value={categoryDFs[cfg.category] ?? cfg.defaultDF}
                            onChange={(e) => {
                              const val = Math.min(
                                1,
                                Math.max(0.05, parseFloat(e.target.value) || cfg.defaultDF)
                              );
                              setCategoryDFs((prev) => ({ ...prev, [cfg.category]: val }));
                            }}
                            aria-label={`${cfg.category} demand factor`}
                            className="w-16 h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs font-mono-num text-right text-slate-900 dark:text-slate-100"
                          />
                          {cfg.isCustom && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomCategory(cfg.category)}
                              aria-label={`Delete custom category ${cfg.category}`}
                              className="w-7 h-7 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-950/60 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Add Custom Category */}
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      + Add Custom Category:
                    </span>
                    <input
                      type="text"
                      placeholder="e.g. EV Charging / Server Room"
                      value={newCatDraft.name}
                      onChange={(e) => setNewCatDraft((p) => ({ ...p, name: e.target.value }))}
                      className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white w-52"
                    />
                    <input
                      type="number"
                      step="0.05"
                      min="0.05"
                      max="1"
                      placeholder="DF"
                      value={newCatDraft.df}
                      onChange={(e) => setNewCatDraft((p) => ({ ...p, df: e.target.value }))}
                      className="h-8 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num w-16"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0.1"
                      max="1"
                      placeholder="PF"
                      value={newCatDraft.pf}
                      onChange={(e) => setNewCatDraft((p) => ({ ...p, pf: e.target.value }))}
                      className="h-8 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num w-16"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomCategory}
                      className="h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
                    >
                      Add Category
                    </button>
                  </div>
                </div>
              )}

              {/* Manual Single DF Inputs */}
              {dfMode === 'manual' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
                  <div>
                    <label
                      htmlFor="load-df"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Manual Single Demand Factor (0.1–1.0)
                    </label>
                    <input
                      id="load-df"
                      type="number"
                      step="0.05"
                      min="0.1"
                      max="1"
                      value={manualDemandFactor}
                      onChange={(e) => setManualDemandFactor(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="load-pf"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Manual Overall Power Factor (0.1–1.0)
                    </label>
                    <input
                      id="load-pf"
                      type="number"
                      step="0.01"
                      min="0.1"
                      max="1"
                      value={manualPowerFactor}
                      onChange={(e) => setManualPowerFactor(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}

              {/* Cable, Fault Current & IEC 60364-5-54 ECC Inputs Panel (Sections 6 & 7) */}
              {showCableAuditPanel && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                        Main Cable, Fault Level & IEC 60364-5-54 ECC Engineering Inputs
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        All 8 parameters are required to finalize main cable & adiabatic ECC sizing. Leave any blank to observe strict DATA REQUIRED behavior.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCableAuditInputs(DEFAULT_CABLE_AUDIT_INPUTS)}
                        className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Fill Typical BD Defaults
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCableAuditInputs({
                            lengthMeters: null,
                            installationMethod: '',
                            ambientTempC: null,
                            groupingCircuits: null,
                            conductorMaterial: '',
                            insulationType: '',
                            faultCurrentKA: null,
                            disconnectionTimeSec: null,
                            eccMaterial: 'Cu',
                            eccMethodPreference: 'governing',
                          })
                        }
                        className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        Clear All (Test DATA REQUIRED)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Cable Length (m)
                      </span>
                      <input
                        type="number"
                        min={1}
                        step="any"
                        placeholder="DATA REQUIRED"
                        value={cableAuditInputs.lengthMeters ?? ''}
                        onChange={(e) =>
                          setCableAuditInputs((p) => ({
                            ...p,
                            lengthMeters: e.target.value ? parseFloat(e.target.value) : null,
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono-num"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Installation Method
                      </span>
                      <select
                        value={cableAuditInputs.installationMethod}
                        onChange={(e) =>
                          setCableAuditInputs((p) => ({
                            ...p,
                            installationMethod: e.target.value as CableAuditInputs['installationMethod'],
                          }))
                        }
                        className="w-full h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                      >
                        <option value="">-- Select (DATA REQUIRED) --</option>
                        {Object.entries(INSTALLATION_METHOD_FACTORS).map(([key, info]) => (
                          <option key={key} value={key}>
                            {info.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Ambient Temp (°C)
                      </span>
                      <input
                        type="number"
                        min={10}
                        max={60}
                        placeholder="e.g. 35 or 40"
                        value={cableAuditInputs.ambientTempC ?? ''}
                        onChange={(e) =>
                          setCableAuditInputs((p) => ({
                            ...p,
                            ambientTempC: e.target.value ? parseFloat(e.target.value) : null,
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono-num"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Grouping (Circuits)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        placeholder="e.g. 1"
                        value={cableAuditInputs.groupingCircuits ?? ''}
                        onChange={(e) =>
                          setCableAuditInputs((p) => ({
                            ...p,
                            groupingCircuits: e.target.value ? parseInt(e.target.value, 10) : null,
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono-num"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Conductor Material
                      </span>
                      <select
                        value={cableAuditInputs.conductorMaterial}
                        onChange={(e) =>
                          setCableAuditInputs((p) => ({
                            ...p,
                            conductorMaterial: e.target.value as ConductorType | '',
                          }))
                        }
                        className="w-full h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                      >
                        <option value="">-- Select --</option>
                        <option value="Cu">Copper (Cu)</option>
                        <option value="Al">Aluminium (Al)</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Insulation Type
                      </span>
                      <select
                        value={cableAuditInputs.insulationType}
                        onChange={(e) =>
                          setCableAuditInputs((p) => ({
                            ...p,
                            insulationType: e.target.value as InsulationType | '',
                          }))
                        }
                        className="w-full h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                      >
                        <option value="">-- Select --</option>
                        <option value="XLPE">XLPE (90°C · k=143 Cu)</option>
                        <option value="PVC">PVC (70°C · k=115 Cu)</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Fault Current Ik (kA)
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min={0.5}
                        placeholder="e.g. 10"
                        value={cableAuditInputs.faultCurrentKA ?? ''}
                        onChange={(e) =>
                          setCableAuditInputs((p) => ({
                            ...p,
                            faultCurrentKA: e.target.value ? parseFloat(e.target.value) : null,
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono-num"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Disconnection Time t (s)
                      </span>
                      <input
                        type="number"
                        step="0.05"
                        min={0.01}
                        max={5}
                        placeholder="e.g. 0.1"
                        value={cableAuditInputs.disconnectionTimeSec ?? ''}
                        onChange={(e) =>
                          setCableAuditInputs((p) => ({
                            ...p,
                            disconnectionTimeSec: e.target.value ? parseFloat(e.target.value) : null,
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono-num"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        ECC / PE Material
                      </span>
                      <select
                        value={cableAuditInputs.eccMaterial}
                        onChange={(e) =>
                          setCableAuditInputs((p) => ({
                            ...p,
                            eccMaterial: e.target.value as ConductorType,
                          }))
                        }
                        className="w-full h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                      >
                        <option value="Cu">Copper (Cu)</option>
                        <option value="Al">Aluminium (Al)</option>
                      </select>
                    </label>

                    <label className="space-y-1 sm:col-span-2">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        ECC Sizing Basis (IEC 60364-5-54)
                      </span>
                      <select
                        value={cableAuditInputs.eccMethodPreference ?? 'governing'}
                        onChange={(e) =>
                          setCableAuditInputs((p) => ({
                            ...p,
                            eccMethodPreference: e.target.value as CableAuditInputs['eccMethodPreference'],
                          }))
                        }
                        className="w-full h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                      >
                        <option value="governing">Governing Safe Max (Table 54.2 & Adiabatic)</option>
                        <option value="adiabatic">Adiabatic Verified Only (Clause 543.1.2)</option>
                        <option value="table_54_2">Prescriptive Table 54.2 Only</option>
                      </select>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Section 1 & 2: Full Floor, Room & Appliance Manager */}
            <LoadFloorRoomManager
              floors={floors}
              rooms={rooms}
              allCategories={allCategories}
              allPresets={allPresets}
              presetOverrides={presetOverrides}
              onAddFloor={handleAddFloor}
              onRenameFloor={handleRenameFloor}
              onDeleteFloor={handleDeleteFloor}
              onAddRoom={handleAddRoom}
              onUpdateRoom={handleUpdateRoom}
              onDeleteRoom={handleDeleteRoom}
              onDuplicateRoom={handleDuplicateRoom}
              onMoveRoom={handleMoveRoom}
              onCopyAppliances={handleCopyAppliances}
              onAddItemToRoom={handleAddItemToRoom}
              onUpdateItem={handleUpdateItem}
              onDuplicateItem={handleDuplicateItem}
              onDeleteItem={handleDeleteItem}
            />
          </>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={handleCalculateAndScroll}
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Calculator className="w-4 h-4" />
            <span>View Audited Result & Log History</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
        </div>
      </section>

      {/* Live Audited Result & Expandable Report View (Section 10) */}
      <div ref={resultRef}>
        {liveAudit && (
          <LoadAuditReportView
            audit={liveAudit}
            rooms={rooms}
            onSaveCurrentProject={handleSaveCurrentProject}
            onApplyBalanceMoves={handleApplyBalanceMoves}
            onNavigate={onNavigate}
          />
        )}
      </div>
    </CalculatorShell>
  );
}
