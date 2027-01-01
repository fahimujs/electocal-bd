import {
  AppliancePreset,
  CategoryFactorConfig,
  DemandFactorProfile,
  EngineeringProjectWorkspace,
  LoadCalculationResult,
  PageId,
  SavedCalculation,
} from '../types/electrical';

const KEYS = {
  PROJECTS: 'electrocalc_bd_projects_v1',
  WORKSPACE_PROJECTS: 'electrocalc_bd_workspace_projects_v1',
  DELETED_PROJECTS: 'electrocalc_bd_deleted_projects_v1',
  HISTORY: 'electrocalc_bd_history_v1',
  FAVOURITES: 'electrocalc_bd_favs_v1',
  RECENT: 'electrocalc_bd_recent_v1',
  LAST_LOAD: 'electrocalc_bd_last_load_v1',
  THEME: 'electrocalc_bd_theme_v1',
  CUSTOM_PRESETS: 'electrocalc_bd_custom_presets_v1',
  PRESET_OVERRIDES: 'electrocalc_bd_preset_overrides_v1',
  CUSTOM_CATEGORIES: 'electrocalc_bd_custom_categories_v1',
  DF_PROFILES: 'electrocalc_bd_df_profiles_v1',
};

function safeGet<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSet(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function getSavedProjects(): SavedCalculation[] {
  return safeGet<SavedCalculation[]>(KEYS.PROJECTS, []);
}

export function saveProject(entry: SavedCalculation): SavedCalculation[] {
  const existing = getSavedProjects();
  const nextEntry: SavedCalculation = {
    ...entry,
    updatedAt: new Date().toISOString(),
  };
  const updated = [nextEntry, ...existing.filter((p) => p.id !== entry.id)];
  safeSet(KEYS.PROJECTS, updated);
  return updated;
}

export function duplicateProject(id: string): SavedCalculation[] {
  const existing = getSavedProjects();
  const target = existing.find((p) => p.id === id);
  if (!target) return existing;
  const copy: SavedCalculation = {
    ...target,
    id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: `${target.name} (Copy)`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    projectPayload: target.projectPayload
      ? {
          ...JSON.parse(JSON.stringify(target.projectPayload)),
          projectName: `${target.projectPayload.projectName} (Copy)`,
        }
      : undefined,
  };
  const updated = [copy, ...existing];
  safeSet(KEYS.PROJECTS, updated);
  return updated;
}

export function getDeletedProjects(): SavedCalculation[] {
  return safeGet<SavedCalculation[]>(KEYS.DELETED_PROJECTS, []);
}

// Soft-delete moves project to Recycle Bin so user can restore it anytime
export function deleteProject(id: string): SavedCalculation[] {
  const existing = getSavedProjects();
  const target = existing.find((p) => p.id === id);
  const updated = existing.filter((p) => p.id !== id);
  safeSet(KEYS.PROJECTS, updated);

  if (target) {
    const deleted = getDeletedProjects();
    const nextDeleted = [
      { ...target, deletedAt: new Date().toISOString() },
      ...deleted.filter((d) => d.id !== id),
    ].slice(0, 30);
    safeSet(KEYS.DELETED_PROJECTS, nextDeleted);
  }

  return updated;
}

export function restoreDeletedProject(id: string): {
  projects: SavedCalculation[];
  deletedProjects: SavedCalculation[];
} {
  const deleted = getDeletedProjects();
  const target = deleted.find((p) => p.id === id);
  if (!target) {
    return { projects: getSavedProjects(), deletedProjects: deleted };
  }
  const rest: SavedCalculation = { ...target };
  delete rest.deletedAt;

  const nextDeleted = deleted.filter((d) => d.id !== id);
  safeSet(KEYS.DELETED_PROJECTS, nextDeleted);

  const projects = saveProject(rest);
  return { projects, deletedProjects: nextDeleted };
}

export function permanentlyDeleteProject(id: string): SavedCalculation[] {
  const nextDeleted = getDeletedProjects().filter((d) => d.id !== id);
  safeSet(KEYS.DELETED_PROJECTS, nextDeleted);
  return nextDeleted;
}

export function emptyDeletedProjects(): SavedCalculation[] {
  safeSet(KEYS.DELETED_PROJECTS, []);
  return [];
}

export function renameProject(id: string, newName: string): SavedCalculation[] {
  const trimmed = newName.trim();
  const updated = getSavedProjects().map((p) => {
    if (p.id !== id) return p;
    const finalName = trimmed || p.name;
    return {
      ...p,
      name: finalName,
      updatedAt: new Date().toISOString(),
      projectPayload: p.projectPayload
        ? { ...p.projectPayload, projectName: finalName }
        : undefined,
    };
  });
  safeSet(KEYS.PROJECTS, updated);
  return updated;
}

export function importProjectsFromJson(rawJson: string): {
  projects: SavedCalculation[];
  importedCount: number;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    const incomingList: SavedCalculation[] = [];

    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item === 'object' && 'name' in item && 'calculatorId' in item) {
          incomingList.push(item as SavedCalculation);
        }
      }
    } else if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      if (Array.isArray(obj.projects)) {
        for (const item of obj.projects) {
          if (item && typeof item === 'object' && 'name' in item && 'calculatorId' in item) {
            incomingList.push(item as SavedCalculation);
          }
        }
      } else if ('name' in obj && 'calculatorId' in obj) {
        incomingList.push(obj as unknown as SavedCalculation);
      } else if ('projectPayload' in obj && obj.projectPayload && typeof obj.projectPayload === 'object') {
        const payload = obj.projectPayload as SavedCalculation['projectPayload'];
        incomingList.push({
          id: `proj_imp_${Date.now()}`,
          name: payload?.projectName || 'Imported Load Project',
          calculatorId: 'load',
          calculatorTitle: 'Load Calculation (BNBC 2020)',
          createdAt: new Date().toISOString(),
          summary: 'Imported project JSON',
          primaryAnswer: 'Open in Load Calculator to view',
          inputs: {},
          projectPayload: payload,
          resultSnapshot: {
            formulaUsed: '',
            steps: [],
            metrics: [],
            recommendationEn: 'Imported project JSON.',
            recommendationBn: 'ইমপোর্ট করা প্রজেক্ট।',
          },
        });
      }
    }

    if (incomingList.length === 0) {
      return {
        projects: getSavedProjects(),
        importedCount: 0,
        error: 'No valid ElectroCalc BD project records found in the JSON file.',
      };
    }

    const existing = getSavedProjects();
    const existingIds = new Set(existing.map((e) => e.id));
    const normalized = incomingList.map((item, idx) => ({
      ...item,
      id: existingIds.has(item.id) ? `proj_imp_${Date.now()}_${idx}` : item.id || `proj_imp_${Date.now()}_${idx}`,
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    const merged = [...normalized, ...existing];
    safeSet(KEYS.PROJECTS, merged);
    return { projects: merged, importedCount: normalized.length };
  } catch {
    return {
      projects: getSavedProjects(),
      importedCount: 0,
      error: 'Invalid JSON file format. Please select an exported ElectroCalc BD JSON file.',
    };
  }
}

// Custom Appliance Presets (never overwritten when default presets update)
export function getCustomAppliancePresets(): AppliancePreset[] {
  return safeGet<AppliancePreset[]>(KEYS.CUSTOM_PRESETS, []);
}

export function saveCustomAppliancePresets(presets: AppliancePreset[]): AppliancePreset[] {
  safeSet(KEYS.CUSTOM_PRESETS, presets);
  return presets;
}

export function getPresetWattOverrides(): Record<string, { watts: number; pf?: number }> {
  return safeGet<Record<string, { watts: number; pf?: number }>>(KEYS.PRESET_OVERRIDES, {});
}

export function savePresetWattOverrides(
  overrides: Record<string, { watts: number; pf?: number }>
): void {
  safeSet(KEYS.PRESET_OVERRIDES, overrides);
}

// Custom Load Categories & DF Profiles
export function getCustomCategories(): CategoryFactorConfig[] {
  return safeGet<CategoryFactorConfig[]>(KEYS.CUSTOM_CATEGORIES, []);
}

export function saveCustomCategories(cats: CategoryFactorConfig[]): CategoryFactorConfig[] {
  safeSet(KEYS.CUSTOM_CATEGORIES, cats);
  return cats;
}

export function getDfProfiles(): DemandFactorProfile[] {
  return safeGet<DemandFactorProfile[]>(KEYS.DF_PROFILES, []);
}

export function saveDfProfiles(profiles: DemandFactorProfile[]): DemandFactorProfile[] {
  safeSet(KEYS.DF_PROFILES, profiles);
  return profiles;
}

export function getHistory(): SavedCalculation[] {
  return safeGet<SavedCalculation[]>(KEYS.HISTORY, []);
}

export function pushHistory(entry: SavedCalculation): SavedCalculation[] {
  const existing = getHistory();
  const updated = [entry, ...existing].slice(0, 20);
  safeSet(KEYS.HISTORY, updated);
  return updated;
}

export function clearHistory(): void {
  safeSet(KEYS.HISTORY, []);
}

export function getFavourites(): PageId[] {
  return safeGet<PageId[]>(KEYS.FAVOURITES, ['load', 'cable', 'substation', 'pfi']);
}

export function toggleFavourite(id: PageId): PageId[] {
  const favs = getFavourites();
  const updated = favs.includes(id) ? favs.filter((f) => f !== id) : [id, ...favs];
  safeSet(KEYS.FAVOURITES, updated);
  return updated;
}

export function getRecentCalculators(): PageId[] {
  return safeGet<PageId[]>(KEYS.RECENT, ['load', 'basic', 'cable', 'breaker']);
}

export function recordRecentCalculator(id: PageId): PageId[] {
  const excluded: PageId[] = ['home', 'calculators', 'projects', 'reference'];
  if (excluded.includes(id)) return getRecentCalculators();
  const recent = getRecentCalculators().filter((r) => r !== id);
  const updated = [id, ...recent].slice(0, 6);
  safeSet(KEYS.RECENT, updated);
  return updated;
}

export function saveLastLoadResult(res: LoadCalculationResult): void {
  safeSet(KEYS.LAST_LOAD, res);
}

export function getLastLoadResult(): LoadCalculationResult | null {
  return safeGet<LoadCalculationResult | null>(KEYS.LAST_LOAD, null);
}

export function getStoredTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem(KEYS.THEME);
  if (stored === 'dark' || stored === 'light') return stored;
  return 'light';
}

export function setStoredTheme(theme: 'light' | 'dark'): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(KEYS.THEME, theme);
}

// Engineering Project Workspaces (Section 7 Project Management)
export function getWorkspaceProjects(): EngineeringProjectWorkspace[] {
  return safeGet<EngineeringProjectWorkspace[]>(KEYS.WORKSPACE_PROJECTS, []);
}

export function saveWorkspaceProject(
  project: EngineeringProjectWorkspace
): EngineeringProjectWorkspace[] {
  const existing = getWorkspaceProjects();
  const next: EngineeringProjectWorkspace = {
    ...project,
    updatedAt: new Date().toISOString(),
  };
  const updated = [next, ...existing.filter((p) => p.id !== project.id)];
  safeSet(KEYS.WORKSPACE_PROJECTS, updated);
  return updated;
}

export function duplicateWorkspaceProject(id: string): EngineeringProjectWorkspace[] {
  const existing = getWorkspaceProjects();
  const target = existing.find((p) => p.id === id);
  if (!target) return existing;
  const now = new Date().toISOString();
  const copy: EngineeringProjectWorkspace = {
    ...target,
    id: `ws_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: `${target.name} (Copy)`,
    createdAt: now,
    updatedAt: now,
  };
  const updated = [copy, ...existing];
  safeSet(KEYS.WORKSPACE_PROJECTS, updated);
  return updated;
}

export function deleteWorkspaceProject(id: string): EngineeringProjectWorkspace[] {
  const updated = getWorkspaceProjects().filter((p) => p.id !== id);
  safeSet(KEYS.WORKSPACE_PROJECTS, updated);
  return updated;
}

export function assignCalculationToWorkspace(
  calcId: string,
  workspaceProjectId: string | undefined
): SavedCalculation[] {
  const updated = getSavedProjects().map((c) =>
    c.id === calcId
      ? { ...c, workspaceProjectId, updatedAt: new Date().toISOString() }
      : c
  );
  safeSet(KEYS.PROJECTS, updated);
  return updated;
}

