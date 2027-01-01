import React, { useMemo, useRef, useState } from 'react';
import {
  BookmarkCheck,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { STANDARD_PFI_KVAR } from '../data/bnbcData';
import { PageId, PhaseType, SavedCalculation } from '../types/electrical';
import {
  ApfcOperatingMode,
  BankSelectionMode,
  CtLocationType,
  DEFAULT_PFI_AUDIT_INPUT,
  DetunedReactorPct,
  PfiAuditInput,
  calculatePfiAudit,
} from '../utils/pfiEngine';
import { CalculatorShell } from '../components/CalculatorShell';
import { PfiReportView } from '../components/PfiReportView';

interface PfiPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
}

type AdvTab = 'steps' | 'reactor' | 'relay_ct';

function createCleanPfiInput(): PfiAuditInput {
  return {
    ...DEFAULT_PFI_AUDIT_INPUT,
    projectName: '',
    loadKW: 0,
    existingPF: 0,
    targetPF: 0,
    voltageV: 415,
    capacitorVoltageRatingV: 525,
    isDemoData: false,
  };
}

export function PfiPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
}: PfiPageProps) {
  const [form, setForm] = useState<PfiAuditInput>(() => createCleanPfiInput());
  const [customStepsText, setCustomStepsText] = useState<string>('');
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [advTab, setAdvTab] = useState<AdvTab>('steps');
  const [historyToast, setHistoryToast] = useState<boolean>(false);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const hasRequiredInputs =
    form.loadKW > 0 && form.existingPF > 0 && form.targetPF > 0;

  // Dynamic reactive calculation engine: changing ANY input updates ALL results live
  const report = useMemo(() => calculatePfiAudit(form), [form]);

  const updateField = <K extends keyof PfiAuditInput>(
    key: K,
    value: PfiAuditInput[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleCustomStepsChange = (text: string) => {
    setCustomStepsText(text);
    const trimmed = text.trim();
    if (!trimmed) {
      updateField('customStepsKVAR', null);
      return;
    }
    const parsed = trimmed
      .split(/[+,\s]+/)
      .map((t) => parseFloat(t))
      .filter((n) => Number.isFinite(n) && n > 0);
    setForm((prev) => ({
      ...prev,
      customStepsKVAR: parsed.length > 0 ? parsed : null,
      manualStepOverrides: null,
    }));
  };

  const handleToggleManualStep = (stepIndex: number) => {
    setForm((prev) => {
      const baseFlags: Record<number, boolean> = prev.manualStepOverrides
        ? { ...prev.manualStepOverrides }
        : Object.fromEntries(
            report.bank.stepItems.map((st, idx) => [idx, st.isOn])
          );
      baseFlags[stepIndex] = !baseFlags[stepIndex];
      return { ...prev, manualStepOverrides: baseFlags };
    });
  };

  const handleLogHistory = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!report.isValid) return;

    onRecordHistory({
      id: `hist_${Date.now()}`,
      name: `${form.projectName || 'PFI Bank'} (${report.bank.selectedBankKVAR} kVAr for ${report.core.loadKW} kW)`,
      calculatorId: 'pfi',
      calculatorTitle: 'PFI / APFC Capacitor Bank',
      createdAt: new Date().toISOString(),
      summary: `PF ${report.core.existingPF}→${report.core.targetPF} · Req ${report.core.requiredKVAR} kVAr · Bank ${report.bank.selectedBankKVAR} kVAr (${report.bank.stepsLabel}) · ${report.core.currentReductionDisplay}`,
      primaryAnswer: `${report.bank.selectedBankKVAR} kVAr Bank (${report.verificationStatus})`,
      inputs: {
        loadKW: report.core.loadKW,
        existingPF: report.core.existingPF,
        targetPF: report.core.targetPF,
        voltageV: report.core.voltageV,
        phase: report.core.phase,
      },
      resultSnapshot: {
        formulaUsed: report.formulaUsed,
        steps: report.formulaSteps,
        metrics: [
          { label: 'Required kVAr', value: `${report.core.requiredKVAR} kVAr` },
          { label: 'Selected Bank', value: `${report.bank.selectedBankKVAR} kVAr` },
          { label: 'Capacitor Steps', value: report.bank.stepsLabel },
          { label: 'Current Reduction', value: report.core.currentReductionDisplay },
        ],
        recommendationEn: report.recommendationEn,
        recommendationBn: report.recommendationBn,
      },
    });
    setHistoryToast(true);
    window.setTimeout(() => setHistoryToast(false), 2400);
    resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleReset = () => {
    setForm(createCleanPfiInput());
    setCustomStepsText('');
  };

  const inputCls =
    'w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500';
  const selectCls =
    'w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500';
  const labelCls =
    'block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1';

  return (
    <CalculatorShell
      pageId="pfi"
      iconName="Gauge"
      title="PFI / APFC Calculation (Power Factor Correction)"
      description="Capacitor bank sizing, automatic & custom APFC steps, low-load overcompensation checks, detuned reactor compatibility, and CT/relay setup."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={hasRequiredInputs ? report.validationErrors[0] ?? null : null}
    >
      {/* Primary & Advanced Editable Inputs */}
      <form
        onSubmit={handleLogHistory}
        className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3.5">
          <div className="sm:col-span-2 lg:col-span-2">
            <label htmlFor="pfi-project" className={labelCls}>
              Project / Panel Name
            </label>
            <input
              id="pfi-project"
              type="text"
              value={form.projectName}
              onChange={(e) => updateField('projectName', e.target.value)}
              placeholder="e.g. Uttara Commercial Tower APFC"
              className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label htmlFor="pfi-kw" className={labelCls}>
              Active Load (kW)
            </label>
            <input
              id="pfi-kw"
              type="number"
              step="any"
              value={form.loadKW || ''}
              onChange={(e) => {
                setForm((prev) => ({
                  ...prev,
                  loadKW: parseFloat(e.target.value) || 0,
                  manualStepOverrides: null,
                }));
              }}
              placeholder="e.g. 150"
              className={`${inputCls} font-bold`}
            />
          </div>

          <div>
            <label htmlFor="pfi-pf1" className={labelCls}>
              Existing PF (PF₁)
            </label>
            <input
              id="pfi-pf1"
              type="number"
              step="0.01"
              min="0.2"
              max="0.99"
              value={form.existingPF || ''}
              placeholder="e.g. 0.80"
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  existingPF: parseFloat(e.target.value) || 0,
                  manualStepOverrides: null,
                }))
              }
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="pfi-pf2" className={labelCls}>
              Target PF (PF₂)
            </label>
            <input
              id="pfi-pf2"
              type="number"
              step="0.01"
              min="0.80"
              max="1.0"
              value={form.targetPF || ''}
              placeholder="e.g. 0.95"
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  targetPF: parseFloat(e.target.value) || 0,
                  manualStepOverrides: null,
                }))
              }
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="pfi-phase" className={labelCls}>
              Phase System
            </label>
            <select
              id="pfi-phase"
              aria-label="PFI phase"
              value={form.phase}
              onChange={(e) => {
                const ph = e.target.value as PhaseType;
                setForm((prev) => ({
                  ...prev,
                  phase: ph,
                  voltageV: ph === '3-phase' ? 415 : 230,
                }));
              }}
              className={selectCls}
            >
              <option value="3-phase">3-Phase</option>
              <option value="1-phase">1-Phase</option>
            </select>
          </div>

          <div>
            <label htmlFor="pfi-v" className={labelCls}>
              Voltage (V)
            </label>
            <input
              id="pfi-v"
              aria-label="Supply Voltage (V)"
              type="number"
              value={form.voltageV || ''}
              onChange={(e) =>
                updateField('voltageV', parseFloat(e.target.value) || 0)
              }
              className={inputCls}
            />
          </div>
        </div>

        {/* Collapsible Advanced APFC Configuration */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 p-3.5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A] dark:text-amber-300 cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>
                {showAdvanced
                  ? 'Hide Advanced APFC Settings (Bank, Steps, Reactor, Protection & CT)'
                  : 'Configure Bank, Steps, Reactor, Harmonics, Protection & CT'}
              </span>
            </button>

            {showAdvanced && (
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['steps', 'Bank & Steps'],
                    ['reactor', 'Capacitor & Reactor'],
                    ['relay_ct', 'Relay, CT & Safety'],
                  ] as const
                ).map(([tabId, label]) => (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => setAdvTab(tabId)}
                    className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      advTab === tabId
                        ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {showAdvanced && advTab === 'steps' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className={labelCls}>Bank Selection Mode</label>
                <select
                  value={form.bankMode}
                  onChange={(e) => {
                    const mode = e.target.value as BankSelectionMode;
                    setForm((prev) => ({
                      ...prev,
                      bankMode: mode,
                      manualBankKVAR:
                        mode === 'auto'
                          ? null
                          : prev.manualBankKVAR ?? report.bank.autoStandardBankKVAR,
                      customStepsKVAR: null,
                      manualStepOverrides: null,
                    }));
                    setCustomStepsText('');
                  }}
                  className={selectCls}
                >
                  <option value="auto">Automatic Next Standard Bank</option>
                  <option value="standard">Select Standard Rating (5–1000 kVAr)</option>
                  <option value="custom">Custom Bank Rating (kVAr)</option>
                </select>
              </div>

              {form.bankMode === 'standard' && (
                <div>
                  <label className={labelCls}>Standard Bank Rating (kVAr)</label>
                  <select
                    value={form.manualBankKVAR ?? report.bank.autoStandardBankKVAR}
                    onChange={(e) => {
                      updateField('manualBankKVAR', Number(e.target.value));
                      updateField('customStepsKVAR', null);
                      setCustomStepsText('');
                    }}
                    className={selectCls}
                  >
                    {STANDARD_PFI_KVAR.map((k) => (
                      <option key={k} value={k}>
                        {k} kVAr
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {form.bankMode === 'custom' && (
                <div>
                  <label className={labelCls}>Custom Bank Capacity (kVAr)</label>
                  <input
                    type="number"
                    step="any"
                    value={form.manualBankKVAR ?? ''}
                    onChange={(e) =>
                      updateField(
                        'manualBankKVAR',
                        parseFloat(e.target.value) || null
                      )
                    }
                    placeholder="e.g. 120"
                    className={inputCls}
                  />
                </div>
              )}

              <div className={form.bankMode === 'auto' ? 'sm:col-span-2' : ''}>
                <label className={labelCls}>
                  Custom Step Sequence (e.g. 5+10+10+25+25+25, blank = Auto)
                </label>
                <input
                  type="text"
                  value={customStepsText}
                  onChange={(e) => handleCustomStepsChange(e.target.value)}
                  placeholder={`Auto: ${report.bank.stepsKVAR.join(' + ')}`}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Delay (s) / Discharge (s) / Hyst (%)</label>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="number"
                    value={form.minSwitchingDelaySec}
                    onChange={(e) =>
                      updateField('minSwitchingDelaySec', parseFloat(e.target.value) || 30)
                    }
                    title="Min Switching Delay (s)"
                    className={inputCls}
                  />
                  <input
                    type="number"
                    value={form.dischargeTimeSec}
                    onChange={(e) =>
                      updateField('dischargeTimeSec', parseFloat(e.target.value) || 60)
                    }
                    title="Discharge Time (s)"
                    className={inputCls}
                  />
                  <input
                    type="number"
                    value={form.switchingHysteresisPct}
                    onChange={(e) =>
                      updateField('switchingHysteresisPct', parseFloat(e.target.value) || 15)
                    }
                    title="Switching Hysteresis (%)"
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.leadingPfProtectionEnabled}
                    onChange={(e) =>
                      updateField('leadingPfProtectionEnabled', e.target.checked)
                    }
                    className="w-4 h-4 accent-[#0B1F3A]"
                  />
                  <span>Leading PF Protection Enabled</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.overcompensationTripEnabled}
                    onChange={(e) =>
                      updateField('overcompensationTripEnabled', e.target.checked)
                    }
                    className="w-4 h-4 accent-[#0B1F3A]"
                  />
                  <span>Overcompensation Auto-Shed Protection</span>
                </label>
              </div>
            </div>
          )}

          {showAdvanced && advTab === 'reactor' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className={labelCls}>Capacitor Rated Voltage (V)</label>
                <select
                  value={form.capacitorVoltageRatingV}
                  onChange={(e) =>
                    updateField('capacitorVoltageRatingV', Number(e.target.value))
                  }
                  className={selectCls}
                >
                  <option value={440}>440 V (Standard / 0% Reactor)</option>
                  <option value={480}>480 V (Recommended w/ 7% @ 400V)</option>
                  <option value={525}>525 V (Heavy Duty / 14% or 415V)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Detuned Reactor Percentage (%)</label>
                <select
                  value={form.detunedReactorPct}
                  onChange={(e) =>
                    updateField(
                      'detunedReactorPct',
                      Number(e.target.value) as DetunedReactorPct
                    )
                  }
                  className={selectCls}
                >
                  <option value={7}>7% Detuned (189 Hz — 5th Harmonic)</option>
                  <option value={14}>14% Detuned (134 Hz — 3rd Harmonic)</option>
                  <option value={5.67}>5.67% Detuned (210 Hz)</option>
                  <option value={0}>0% Non-Detuned (Linear Loads Only)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Site Measured THD-V % (Blank = Pending)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.siteThdVoltagePct ?? ''}
                  placeholder="Pending Study"
                  onChange={(e) =>
                    updateField(
                      'siteThdVoltagePct',
                      e.target.value ? parseFloat(e.target.value) : null
                    )
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Site Measured THD-I % (Optional)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.siteThdCurrentPct ?? ''}
                  placeholder="Optional"
                  onChange={(e) =>
                    updateField(
                      'siteThdCurrentPct',
                      e.target.value ? parseFloat(e.target.value) : null
                    )
                  }
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.datasheetVerified}
                    onChange={(e) =>
                      updateField('datasheetVerified', e.target.checked)
                    }
                    className="w-4 h-4 accent-[#0B1F3A]"
                  />
                  <span>
                    Capacitor, Detuned Reactor &amp; Contactor Ratings Verified Against Manufacturer Datasheets
                  </span>
                </label>
              </div>
            </div>
          )}

          {showAdvanced && advTab === 'relay_ct' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className={labelCls}>CT Primary Ratio (/5 A, Blank = Auto)</label>
                <input
                  type="number"
                  value={form.ctRatioPrimaryOverride ?? ''}
                  placeholder={`Auto (${report.relayCt.recommendedCtPrimaryA}/5 A)`}
                  onChange={(e) =>
                    updateField(
                      'ctRatioPrimaryOverride',
                      e.target.value ? parseFloat(e.target.value) : null
                    )
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>CT Installation Location</label>
                <select
                  value={form.ctLocation}
                  onChange={(e) =>
                    updateField('ctLocation', e.target.value as CtLocationType)
                  }
                  className={selectCls}
                >
                  <option value="main_incoming_upstream">
                    Main Incoming Feeder (Upstream — Correct)
                  </option>
                  <option value="load_only_downstream">
                    Load Branch Only (Downstream — Wrong)
                  </option>
                </select>
              </div>
              <div>
                <label className={labelCls}>APFC Relay Stages &amp; Mode</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={form.relayStages}
                    onChange={(e) =>
                      updateField(
                        'relayStages',
                        Number(e.target.value) as 6 | 8 | 12 | 14
                      )
                    }
                    className={selectCls}
                  >
                    <option value={6}>6-Stage</option>
                    <option value={8}>8-Stage</option>
                    <option value={12}>12-Stage</option>
                    <option value={14}>14-Stage</option>
                  </select>
                  <select
                    value={form.operatingMode}
                    onChange={(e) =>
                      updateField(
                        'operatingMode',
                        e.target.value as ApfcOperatingMode
                      )
                    }
                    className={selectCls}
                  >
                    <option value="utility">Utility Mode</option>
                    <option value="generator">Generator Mode</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>Busbar Fault Level (kA) &amp; Ambient (°C)</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    step="0.5"
                    value={form.faultLevelKA ?? ''}
                    placeholder="Fault kA"
                    onChange={(e) =>
                      updateField(
                        'faultLevelKA',
                        e.target.value ? parseFloat(e.target.value) : null
                      )
                    }
                    className={inputCls}
                  />
                  <input
                    type="number"
                    value={form.ambientTempC}
                    onChange={(e) =>
                      updateField('ambientTempC', parseFloat(e.target.value) || 40)
                    }
                    title="Panel Ambient Temp (°C)"
                    className={inputCls}
                  />
                </div>
              </div>
              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.ctPolarityConfirmed}
                    onChange={(e) =>
                      updateField('ctPolarityConfirmed', e.target.checked)
                    }
                    className="w-4 h-4 accent-[#0B1F3A]"
                  />
                  <span>CT Polarity (P1→Source, P2→Load, S1/S2→k/l) Verified on Site</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Form Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={!hasRequiredInputs || !report.isValid}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] disabled:opacity-50 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <BookmarkCheck className="w-4 h-4" />
            <span>Log PFI Calculation to History</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>

          {historyToast && (
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
              Saved to Calculation History!
            </span>
          )}
        </div>
      </form>

      {/* Live Audited PFI / APFC Result View */}
      <div ref={resultRef}>
        {hasRequiredInputs && report.isValid ? (
          <PfiReportView
            report={report}
            onSaveProject={onSaveProject}
            onSimulationLoadPctChange={(pct) =>
              setForm((prev) => ({
                ...prev,
                simulationLoadPct: pct,
                manualStepOverrides: null,
              }))
            }
            onToggleManualStep={handleToggleManualStep}
            onResetManualSteps={() => updateField('manualStepOverrides', null)}
          />
        ) : (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 text-center space-y-1.5">
            <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
              Enter Active Load (kW), Existing PF (PF₁), and your Target PF (PF₂) above to calculate the PFI / APFC Capacitor Bank
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Required kVAr, standard bank steps, detuned reactor compatibility, and current reduction update automatically based on your entered PF values.
            </p>
          </div>
        )}
      </div>
    </CalculatorShell>
  );
}
