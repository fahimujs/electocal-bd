import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Clock,
  Copy,
  Download,
  Edit2,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  FolderOpen,
  FolderPlus,
  MapPin,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BuildingType,
  EngineeringProjectWorkspace,
  PageId,
  SavedCalculation,
} from '../types/electrical';
import {
  computeProjectOverviewMetrics,
  exportMasterProjectExcel,
  exportMasterProjectPdf,
} from '../utils/projectReportExport';
import {
  exportStandardCalculationExcel,
  exportStandardCalculationPdf,
} from '../utils/standardReportExport';

interface ProjectsPageProps {
  projects: SavedCalculation[];
  workspaceProjects: EngineeringProjectWorkspace[];
  deletedProjects: SavedCalculation[];
  history: SavedCalculation[];
  onSaveWorkspaceProject: (project: EngineeringProjectWorkspace) => void;
  onDuplicateWorkspaceProject: (id: string) => void;
  onDeleteWorkspaceProject: (id: string) => void;
  onAssignCalculationToWorkspace: (calcId: string, workspaceProjectId: string | undefined) => void;
  onDeleteProject: (id: string) => void;
  onDuplicateProject: (id: string) => void;
  onRenameProject: (id: string, name: string) => void;
  onEditProject: (project: SavedCalculation) => void;
  onRestoreDeletedProject: (id: string) => void;
  onPermanentlyDeleteProject: (id: string) => void;
  onEmptyDeletedProjects: () => void;
  onImportProjectsJson: (rawJson: string) => { importedCount: number; error?: string };
  onClearHistory: () => void;
  onNavigate: (page: PageId) => void;
}

const BUILDING_TYPES: BuildingType[] = [
  'Residential',
  'Apartment',
  'Commercial',
  'Office',
  'Hospital',
  'Educational',
  'Hotel',
  'Mosque',
  'Industrial',
  'Market',
];

export function ProjectsPage({
  projects,
  workspaceProjects,
  deletedProjects,
  history,
  onSaveWorkspaceProject,
  onDuplicateWorkspaceProject,
  onDeleteWorkspaceProject,
  onAssignCalculationToWorkspace,
  onDeleteProject,
  onDuplicateProject,
  onRenameProject,
  onEditProject,
  onRestoreDeletedProject,
  onPermanentlyDeleteProject,
  onEmptyDeletedProjects,
  onImportProjectsJson,
  onClearHistory,
  onNavigate,
}: ProjectsPageProps) {
  const [tab, setTab] = useState<'saved' | 'trash' | 'history'>('saved');
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [moduleFilter, setModuleFilter] = useState<string>('all');

  // Create / Edit Project Workspace Form state
  const [wsFormOpen, setWsFormOpen] = useState(false);
  const [editingWsId, setEditingWsId] = useState<string | null>(null);
  const [wsName, setWsName] = useState('');
  const [wsLocation, setWsLocation] = useState('');
  const [wsType, setWsType] = useState<BuildingType>('Residential');
  const [wsCost, setWsCost] = useState('');
  const [wsNotes, setWsNotes] = useState('');
  const [confirmDeleteWsId, setConfirmDeleteWsId] = useState<string | null>(null);

  // Saved calculation item state
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const activeWorkspace = useMemo(
    () => workspaceProjects.find((w) => w.id === activeWorkspaceId) ?? null,
    [workspaceProjects, activeWorkspaceId]
  );

  // Calculations scoped to the selected Engineering Project Workspace (or all)
  const scopedSavedProjects = useMemo(() => {
    if (activeWorkspaceId === 'all') return projects;
    return projects.filter((p) => p.workspaceProjectId === activeWorkspaceId);
  }, [projects, activeWorkspaceId]);

  const overviewMetrics = useMemo(
    () => computeProjectOverviewMetrics(scopedSavedProjects, activeWorkspace),
    [scopedSavedProjects, activeWorkspace]
  );

  const rawItems =
    tab === 'saved' ? scopedSavedProjects : tab === 'trash' ? deletedProjects : history;

  const items = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rawItems.filter((item) => {
      if (moduleFilter !== 'all' && item.calculatorId !== moduleFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.calculatorTitle.toLowerCase().includes(q) ||
        item.primaryAnswer.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [rawItems, searchQuery, moduleFilter]);

  const availableModules = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) {
      map.set(p.calculatorId, p.calculatorTitle);
    }
    return Array.from(map.entries());
  }, [projects]);

  const notify = (type: 'ok' | 'err', text: string) => {
    setStatusBanner({ type, text });
    setTimeout(() => setStatusBanner(null), 3500);
  };

  const openCreateWsForm = () => {
    setEditingWsId(null);
    setWsName('');
    setWsLocation('Dhaka, Bangladesh');
    setWsType('Residential');
    setWsCost('');
    setWsNotes('');
    setWsFormOpen(true);
  };

  const openEditWsForm = (ws: EngineeringProjectWorkspace) => {
    setEditingWsId(ws.id);
    setWsName(ws.name);
    setWsLocation(ws.location);
    setWsType(ws.projectType);
    setWsCost(ws.estimatedCostBdt ? String(ws.estimatedCostBdt) : '');
    setWsNotes(ws.notes || '');
    setWsFormOpen(true);
  };

  const handleSubmitWsForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = wsName.trim();
    if (!trimmed) {
      notify('err', 'Please enter a Project Name before saving.');
      return;
    }
    const existing = editingWsId
      ? workspaceProjects.find((w) => w.id === editingWsId)
      : undefined;
    const costNum = parseFloat(wsCost);
    const now = new Date().toISOString();
    const record: EngineeringProjectWorkspace = {
      id: existing?.id ?? `ws_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      location: wsLocation.trim() || 'Bangladesh',
      projectType: wsType,
      estimatedCostBdt: Number.isFinite(costNum) && costNum > 0 ? costNum : undefined,
      notes: wsNotes.trim() || undefined,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    onSaveWorkspaceProject(record);
    setActiveWorkspaceId(record.id);
    setWsFormOpen(false);
    setEditingWsId(null);
    notify('ok', existing ? `Updated project "${record.name}".` : `Created project "${record.name}".`);
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const exportSingleJson = (item: SavedCalculation) => {
    const blob = new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${item.name.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 45)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportAllJson = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            workspaceProjects,
            projects,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ElectroCalc_BD_Projects_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImportProjectsJson(String(reader.result || ''));
      if (res.error) {
        notify('err', res.error);
      } else {
        notify('ok', `Imported ${res.importedCount} calculation(s) successfully.`);
        setTab('saved');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Master Export Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#0B1F3A] dark:bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
              <FolderKanban className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A] dark:text-white">
                Engineering Project Workspace &amp; Reports
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Multi-project management, A4 PDF export, and multi-sheet Excel reports
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={openCreateWsForm}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>New Project</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (scopedSavedProjects.length === 0) {
                  notify('err', 'No saved calculations to export. Save at least one calculation first before exporting Master PDF.');
                  return;
                }
                exportMasterProjectPdf(activeWorkspace, scopedSavedProjects);
                notify('ok', 'Generated Master Project A4 PDF Report.');
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 border border-red-200 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Master PDF</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (scopedSavedProjects.length === 0) {
                  notify('err', 'No saved calculations to export. Save at least one calculation first before exporting 8-Sheet Excel.');
                  return;
                }
                exportMasterProjectExcel(activeWorkspace, scopedSavedProjects);
                notify('ok', 'Exported 8-Sheet Master Project Excel Workbook (.xlsx).');
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>8-Sheet Excel</span>
            </button>

            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON</span>
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            {projects.length > 0 && (
              <button
                type="button"
                onClick={exportAllJson}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Backup JSON</span>
              </button>
            )}
          </div>
        </div>

        {/* Create / Edit Project Workspace Form */}
        {wsFormOpen && (
          <form
            onSubmit={handleSubmitWsForm}
            className="no-print p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                {editingWsId ? 'Edit Project Information' : 'Create New Engineering Project'}
              </h2>
              <button
                type="button"
                onClick={() => setWsFormOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label
                  htmlFor="ws-name"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Project Name *
                </label>
                <input
                  id="ws-name"
                  type="text"
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  placeholder="e.g. Uttara 10-Story Apartment"
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="ws-location"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Location (City / Area)
                </label>
                <input
                  id="ws-location"
                  type="text"
                  value={wsLocation}
                  onChange={(e) => setWsLocation(e.target.value)}
                  placeholder="e.g. Dhaka, Bangladesh"
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="ws-type"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Project Type
                </label>
                <select
                  id="ws-type"
                  value={wsType}
                  onChange={(e) => setWsType(e.target.value as BuildingType)}
                  className="w-full h-10 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  {BUILDING_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="ws-cost"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Estimated Electrical Cost (BDT — Optional)
                </label>
                <input
                  id="ws-cost"
                  type="number"
                  min={0}
                  step="any"
                  value={wsCost}
                  onChange={(e) => setWsCost(e.target.value)}
                  placeholder="e.g. 2500000"
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                {editingWsId ? 'Save Changes' : 'Create Project Workspace'}
              </button>
              <button
                type="button"
                onClick={() => setWsFormOpen(false)}
                className="min-h-[38px] px-4 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Independent Engineering Project Selector Strip */}
        <div className="no-print space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Active Project Scope ({workspaceProjects.length} project{workspaceProjects.length === 1 ? '' : 's'})
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveWorkspaceId('all')}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                activeWorkspaceId === 'all'
                  ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              All Calculations ({projects.length})
            </button>

            {workspaceProjects.map((ws) => {
              const count = projects.filter((p) => p.workspaceProjectId === ws.id).length;
              const active = activeWorkspaceId === ws.id;
              return (
                <div
                  key={ws.id}
                  className={`inline-flex items-center rounded-xl border transition-colors ${
                    active
                      ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                      : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveWorkspaceId(ws.id)}
                    className="min-h-[36px] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{ws.name}</span>
                    <span className="opacity-75 font-mono-num">({count})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditWsForm(ws)}
                    title="Edit project details"
                    aria-label={`Edit ${ws.name}`}
                    className="p-1.5 opacity-75 hover:opacity-100 cursor-pointer"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDuplicateWorkspaceProject(ws.id);
                      notify('ok', `Duplicated project "${ws.name}".`);
                    }}
                    title="Duplicate project"
                    aria-label={`Duplicate ${ws.name}`}
                    className="p-1.5 opacity-75 hover:opacity-100 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteWsId(ws.id)}
                    title="Delete project"
                    aria-label={`Delete ${ws.name}`}
                    className="p-1.5 pr-2.5 opacity-75 hover:opacity-100 text-red-400 dark:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>

          {confirmDeleteWsId && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-red-800 dark:text-red-200">
                Delete this project folder? (Saved calculations remain safe under &quot;All Calculations&quot;.)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteWorkspaceProject(confirmDeleteWsId);
                    if (activeWorkspaceId === confirmDeleteWsId) setActiveWorkspaceId('all');
                    setConfirmDeleteWsId(null);
                    notify('ok', 'Project workspace removed.');
                  }}
                  className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteWsId(null)}
                  className="px-3 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Project Overview Dashboard (8 Engineering KPIs) */}
      <section className="rounded-2xl bg-emerald-50/75 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#0B1F3A] dark:text-white">
              Project Overview Dashboard:{' '}
              <span className="text-emerald-800 dark:text-emerald-300">
                {activeWorkspace ? activeWorkspace.name : 'All Saved Engineering Calculations'}
              </span>
            </h2>
            {activeWorkspace && (
              <p className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> {activeWorkspace.location}
                </span>
                <span>·</span>
                <span>{activeWorkspace.projectType}</span>
                <span>·</span>
                <span>Updated {formatDate(activeWorkspace.updatedAt)}</span>
              </p>
            )}
          </div>
          <span className="text-xs font-mono-num font-semibold text-emerald-800 dark:text-emerald-300">
            {scopedSavedProjects.length} linked calculation{scopedSavedProjects.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              label: 'Total Connected Load',
              value:
                overviewMetrics.totalConnectedKw > 0
                  ? `${overviewMetrics.totalConnectedKw} kW`
                  : '—',
            },
            {
              label: 'Maximum Demand',
              value:
                overviewMetrics.maxDemandKw > 0 ? `${overviewMetrics.maxDemandKw} kW` : '—',
            },
            {
              label: 'Design Load (kW / kVA)',
              value:
                overviewMetrics.designLoadKw > 0
                  ? overviewMetrics.designLoadKva > 0
                    ? `${overviewMetrics.designLoadKw} kW (${overviewMetrics.designLoadKva} kVA)`
                    : `${overviewMetrics.designLoadKw} kW`
                  : overviewMetrics.designLoadKva > 0
                  ? `${overviewMetrics.designLoadKva} kVA`
                  : '—',
            },
            {
              label: 'Transformer Capacity',
              value: overviewMetrics.transformerKvaLabel,
            },
            {
              label: 'Generator Capacity',
              value: overviewMetrics.generatorKvaLabel,
            },
            {
              label: 'Total Feeders / Circuits',
              value: String(overviewMetrics.totalFeeders),
            },
            {
              label: 'Total Cable Runs',
              value: String(overviewMetrics.totalCableRuns),
            },
            {
              label: 'Estimated Cost (Optional)',
              value:
                overviewMetrics.estimatedCostBdt !== null
                  ? `৳ ${overviewMetrics.estimatedCostBdt.toLocaleString('en-US')}`
                  : 'Not entered',
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="p-3.5 rounded-xl bg-white/95 dark:bg-slate-900/90 border border-emerald-200/70 dark:border-emerald-800/50"
            >
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {kpi.label}
              </p>
              <p className="mt-1 text-sm sm:text-base font-extrabold font-mono-num text-[#0B1F3A] dark:text-slate-100 truncate">
                {kpi.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {statusBanner && (
        <div
          className={`no-print rounded-xl px-4 py-2.5 text-xs font-semibold border ${
            statusBanner.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700 text-red-900 dark:text-red-200'
          }`}
        >
          {statusBanner.text}
        </div>
      )}

      {/* Tabs + Search & Module Filter Bar */}
      <div className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('saved')}
            className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
              tab === 'saved'
                ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            Saved Calculations ({scopedSavedProjects.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('trash')}
            className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              tab === 'trash'
                ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Deleted / Restore ({deletedProjects.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              tab === 'history'
                ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Last 20 History ({history.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search saved calculations..."
              aria-label="Search saved calculations"
              className="w-full h-9 pl-8 pr-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          {availableModules.length > 0 && (
            <select
              aria-label="Filter by calculator module"
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              className="h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Modules</option>
              {availableModules.map(([id, title]) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Trash & History Secondary Controls */}
      {tab === 'trash' && deletedProjects.length > 0 && (
        <div className="flex justify-end no-print">
          {confirmEmptyTrash ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-red-700 dark:text-red-300">
                Permanently erase all {deletedProjects.length} deleted item(s)?
              </span>
              <button
                type="button"
                onClick={() => {
                  onEmptyDeletedProjects();
                  setConfirmEmptyTrash(false);
                }}
                className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
              >
                Confirm Empty
              </button>
              <button
                type="button"
                onClick={() => setConfirmEmptyTrash(false)}
                className="px-3 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmEmptyTrash(true)}
              className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
            >
              Empty Deleted Projects Bin
            </button>
          )}
        </div>
      )}

      {tab === 'history' && history.length > 0 && (
        <div className="flex justify-end no-print">
          {confirmClearHistory ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-red-700 dark:text-red-300">
                Clear all history entries?
              </span>
              <button
                type="button"
                onClick={() => {
                  onClearHistory();
                  setConfirmClearHistory(false);
                }}
                className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearHistory(false)}
                className="px-3 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearHistory(true)}
              className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
            >
              Clear Calculation History
            </button>
          )}
        </div>
      )}

      {/* List or Empty State */}
      {items.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
          <p className="text-base font-bold text-[#0B1F3A] dark:text-white">
            {tab === 'saved'
              ? activeWorkspace
                ? `No Calculations Linked to "${activeWorkspace.name}" Yet`
                : 'No Saved Calculations Yet'
              : tab === 'trash'
              ? 'Recycle Bin Is Empty'
              : 'No Recent History Yet'}
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {tab === 'trash'
              ? 'Deleted projects stay here so you can restore them anytime.'
              : 'Save any calculation from a tool, then link it to a project to export PDF or Excel reports.'}
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('load')}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
            >
              Start Load Calculation
            </button>
            <button
              type="button"
              onClick={() => onNavigate('calculators')}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              Browse All Calculators
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const isExpanded = expandedId === item.id;
            const isEditing = editingId === item.id;
            const isConfirmingDel = confirmDeleteId === item.id;
            const canEditInCalculator = item.calculatorId === 'load' && !!item.projectPayload;

            return (
              <article
                key={item.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        {item.calculatorTitle}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{formatDate(item.createdAt)}</span>
                      {item.verificationStatus && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-slate-700 dark:text-slate-300">
                            {item.verificationStatus}
                          </span>
                        </>
                      )}
                      {item.deletedAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-red-600 dark:text-red-400 font-semibold">
                            Deleted {formatDate(item.deletedAt)}
                          </span>
                        </>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              onRenameProject(item.id, editDraft);
                              setEditingId(null);
                            }
                          }}
                          aria-label="Edit calculation name"
                          className="flex-1 max-w-md h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onRenameProject(item.id, editDraft);
                            setEditingId(null);
                          }}
                          aria-label="Save name"
                          className="min-h-[38px] min-w-[38px] rounded-lg bg-emerald-600 text-white flex items-center justify-center cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel rename"
                          className="min-h-[38px] min-w-[38px] rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A] dark:text-white truncate">
                        {item.name}
                      </h2>
                    )}

                    <p className="text-sm font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                      Result: {item.primaryAnswer}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{item.summary}</p>

                    {/* Project Workspace Assignment */}
                    {tab === 'saved' && workspaceProjects.length > 0 && (
                      <div className="pt-1.5 flex items-center gap-2 text-xs no-print">
                        <span className="text-slate-500 dark:text-slate-400">Assigned Project:</span>
                        <select
                          aria-label={`Assign ${item.name} to project`}
                          value={item.workspaceProjectId || ''}
                          onChange={(e) => {
                            const val = e.target.value || undefined;
                            onAssignCalculationToWorkspace(item.id, val);
                            notify('ok', 'Updated project assignment.');
                          }}
                          className="h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
                        >
                          <option value="">Unassigned (General)</option>
                          {workspaceProjects.map((ws) => (
                            <option key={ws.id} value={ws.id}>
                              {ws.name} ({ws.location})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0 no-print">
                    {tab === 'saved' && canEditInCalculator && (
                      <button
                        type="button"
                        onClick={() => onEditProject(item)}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Open in Calc</span>
                      </button>
                    )}

                    {tab === 'trash' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onRestoreDeletedProject(item.id);
                            notify('ok', `Restored "${item.name}".`);
                          }}
                          className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPermanentlyDeleteProject(item.id)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-bold cursor-pointer"
                        >
                          Delete Forever
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : item.id)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
                        >
                          {isExpanded ? 'Hide Details' : 'View Details'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            exportStandardCalculationPdf({
                              calculatorTitle: item.calculatorTitle,
                              projectName: item.name,
                              primaryLabel: 'Saved Result',
                              primaryAnswer: item.primaryAnswer,
                              statusText: item.verificationStatus,
                              metrics: item.resultSnapshot.metrics,
                              inputsRecord: item.inputs,
                              formulaUsed: item.resultSnapshot.formulaUsed,
                              steps: item.resultSnapshot.steps,
                              recommendationEn: item.resultSnapshot.recommendationEn,
                              recommendationBn: item.resultSnapshot.recommendationBn,
                            })
                          }
                          title="Export A4 PDF"
                          className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            exportStandardCalculationExcel({
                              calculatorTitle: item.calculatorTitle,
                              projectName: item.name,
                              primaryLabel: 'Saved Result',
                              primaryAnswer: item.primaryAnswer,
                              statusText: item.verificationStatus,
                              metrics: item.resultSnapshot.metrics,
                              inputsRecord: item.inputs,
                              formulaUsed: item.resultSnapshot.formulaUsed,
                              steps: item.resultSnapshot.steps,
                              recommendationEn: item.resultSnapshot.recommendationEn,
                              recommendationBn: item.resultSnapshot.recommendationBn,
                            })
                          }
                          title="Export Excel"
                          className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                          <span>Excel</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => exportSingleJson(item)}
                          title="Export JSON"
                          aria-label={`Export ${item.name} JSON`}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>JSON</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedId(item.id);
                            setTimeout(() => window.print(), 100);
                          }}
                          aria-label={`Print ${item.name}`}
                          className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>

                        {tab === 'saved' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onDuplicateProject(item.id);
                                notify('ok', `Duplicated "${item.name}".`);
                              }}
                              title="Duplicate"
                              aria-label={`Duplicate ${item.name}`}
                              className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(item.id);
                                setEditDraft(item.name);
                              }}
                              title="Rename"
                              aria-label={`Rename ${item.name}`}
                              className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteId(isConfirmingDel ? null : item.id)
                              }
                              title="Delete"
                              aria-label={`Delete ${item.name}`}
                              className="min-h-[36px] min-w-[36px] rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Inline Delete Confirmation */}
                {isConfirmingDel && tab === 'saved' && (
                  <div className="no-print p-3 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-red-800 dark:text-red-200">
                      Move &quot;{item.name}&quot; to Deleted / Restore bin?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteProject(item.id);
                          setConfirmDeleteId(null);
                          notify('ok', `Moved "${item.name}" to Deleted / Restore bin.`);
                        }}
                        className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-3 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {isExpanded && (
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {item.resultSnapshot.metrics.map((m, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50"
                        >
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.label}</p>
                          <p className="text-sm font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                            {m.value}
                          </p>
                        </div>
                      ))}
                    </div>

                    <pre className="p-3 rounded-xl bg-slate-900 text-amber-300 text-xs font-mono-num whitespace-pre-wrap">
                      Formula: {item.resultSnapshot.formulaUsed}
                    </pre>

                    <ol className="space-y-1.5 text-xs sm:text-sm font-mono-num text-slate-700 dark:text-slate-300">
                      {item.resultSnapshot.steps.map((st, idx) => (
                        <li key={idx}>{st}</li>
                      ))}
                    </ol>

                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs sm:text-sm">
                      <p className="text-slate-800 dark:text-slate-200">
                        {item.resultSnapshot.recommendationEn}
                      </p>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
