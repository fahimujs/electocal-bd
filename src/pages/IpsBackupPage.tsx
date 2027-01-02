import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  BookmarkCheck,
  Info,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { PageId, SavedCalculation } from '../types/electrical';
import {
  IPS_LOAD_PRESETS,
  IpsBackupInput,
  IpsCalcMode,
  IpsLoadItem,
  IpsLoadPreset,
  calculateIpsBackup,
  createDefaultIpsInput,
  validateIpsInput,
} from '../utils/ipsBackupEngine';
import { CalculatorShell } from '../components/CalculatorShell';
import { ResultCard } from '../components/ResultCard';

interface IpsBackupPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
}

function parseStrictNumber(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === '') return Number.NaN;
  return Number(trimmed);
}

export function IpsBackupPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
}: IpsBackupPageProps) {
  const [form, setForm] = useState<IpsBackupInput>(() => createDefaultIpsInput());
  const [batteryAhStr, setBatteryAhStr] = useState<string>('200');
  const [parallelStr, setParallelStr] = useState<string>('1');
  const [dodStr, setDodStr] = useState<string>('0.5');
  const [effStr, setEffStr] = useState<string>('0.85');
  const [pfStr, setPfStr] = useState<string>('0.8');
  const [marginStr, setMarginStr] = useState<string>('1.25');
  const [desiredHoursStr, setDesiredHoursStr] = useState<string>('3');
  const [chargerCurrentStr, setChargerCurrentStr] = useState<string>('15');
  const [historyToast, setHistoryToast] = useState<boolean>(false);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const effectiveInput: IpsBackupInput = useMemo(
    () => ({
      ...form,
      batteryAh: parseStrictNumber(batteryAhStr),
      batteryParallelStrings: parseStrictNumber(parallelStr),
      dod: parseStrictNumber(dodStr),
      efficiency: parseStrictNumber(effStr),
      inverterPF: parseStrictNumber(pfStr),
      sizingMargin: parseStrictNumber(marginStr),
      desiredBackupHours: parseStrictNumber(desiredHoursStr),
      chargingCurrentA: parseStrictNumber(chargerCurrentStr),
    }),
    [
      form,
      batteryAhStr,
      parallelStr,
      dodStr,
      effStr,
      pfStr,
      marginStr,
      desiredHoursStr,
      chargerCurrentStr,
    ]
  );

  const { validation, result } = useMemo(() => {
    const v = validateIpsInput(effectiveInput);
    if (!v.valid) {
      return { validation: v, result: null };
    }
    try {
      return { validation: v, result: calculateIpsBackup(effectiveInput) };
    } catch (err) {
      return {
        validation: {
          valid: false,
          errorMessage: err instanceof Error ? err.message : 'Invalid IPS input.',
        },
        result: null,
      };
    }
  }, [effectiveInput]);

  const handleAddPreset = (preset: IpsLoadPreset) => {
    const newItem: IpsLoadItem = {
      id: `ips_${preset.key}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: preset.name,
      bnName: preset.bnName,
      watts: preset.defaultWatts,
      qty: preset.defaultQty,
      hasSurge: preset.hasSurge,
      isAcLoad: preset.isAcLoad,
    };
    setForm((prev) => ({
      ...prev,
      loads: [...prev.loads, newItem],
    }));
  };

  const handleAddCustomLoad = () => {
    const newItem: IpsLoadItem = {
      id: `ips_custom_${Date.now()}`,
      name: 'Custom Device',
      bnName: 'অন্যান্য যন্ত্র',
      watts: 50,
      qty: 1,
      hasSurge: false,
    };
    setForm((prev) => ({
      ...prev,
      loads: [...prev.loads, newItem],
    }));
  };

  const handleUpdateLoad = <K extends keyof IpsLoadItem>(
    id: string,
    key: K,
    value: IpsLoadItem[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      loads: prev.loads.map((item) => (item.id === id ? { ...item, [key]: value } : item)),
    }));
  };

  const handleRemoveLoad = (id: string) => {
    setForm((prev) => ({
      ...prev,
      loads: prev.loads.filter((item) => item.id !== id),
    }));
  };

  const handleFullReset = () => {
    const defaults = createDefaultIpsInput();
    setForm(defaults);
    setBatteryAhStr(String(defaults.batteryAh));
    setParallelStr(String(defaults.batteryParallelStrings));
    setDodStr(String(defaults.dod));
    setEffStr(String(defaults.efficiency));
    setPfStr(String(defaults.inverterPF));
    setMarginStr(String(defaults.sizingMargin));
    setDesiredHoursStr(String(defaults.desiredBackupHours));
    setChargerCurrentStr(String(defaults.chargingCurrentA));
  };

  const handleLogHistory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    onRecordHistory({
      id: `hist_ips_${Date.now()}`,
      name: `IPS ${result.totalLoadW}W → ${result.recommendedIpsVA} VA (${result.backupHours}h)`,
      calculatorId: 'ips',
      calculatorTitle: 'IPS Backup & Battery Calculator',
      createdAt: new Date().toISOString(),
      summary: `${result.totalLoadW}W · ${result.totalBatteryAh}Ah ${effectiveInput.systemVoltageV}V · ${result.backupHours}h backup · ${result.recommendedIpsVA} VA IPS`,
      primaryAnswer: `${result.backupHours} hours · ${result.recommendedIpsVA} VA IPS`,
      inputs: {
        totalLoadW: result.totalLoadW,
        batteryAh: effectiveInput.batteryAh,
        systemVoltageV: effectiveInput.systemVoltageV,
        dod: effectiveInput.dod,
        efficiency: effectiveInput.efficiency,
        inverterPF: effectiveInput.inverterPF,
        sizingMargin: effectiveInput.sizingMargin,
      },
      resultSnapshot: {
        formulaUsed: result.formulaUsed,
        steps: result.steps,
        metrics: [
          { label: 'Total Backup Load', value: `${result.totalLoadW} W` },
          { label: 'Recommended IPS', value: `${result.recommendedIpsVA} VA` },
          { label: 'Backup Time', value: `${result.backupHours} h (${result.backupHoursFormatted})` },
          { label: 'Recharge Time', value: `~${result.chargingTimeHours} hours` },
        ],
        recommendationEn: result.recommendationEn,
        recommendationBn: result.recommendationBn,
      },
    });
    setHistoryToast(true);
    window.setTimeout(() => setHistoryToast(false), 2400);
    resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const inputCls =
    'w-full min-h-[48px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500';
  const smallInputCls =
    'w-full min-h-[44px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500';

  return (
    <CalculatorShell
      pageId="ips"
      iconName="BatteryCharging"
      title="IPS Backup & Battery Calculator"
      bnTitle="আইপিএস ব্যাকআপ সময়, VA ও ব্যাটারি (Ah) ক্যালকুলেটর"
      description="Size the right Pure Sine Wave IPS VA rating, calculate exact backup hours for your 12V/24V/48V battery bank, find battery Ah for target backup hours, and check fridge/AC surge warnings."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={!validation.valid ? validation.errorMessage ?? 'Please check your inputs.' : null}
      showUnitConverter={false}
    >
      <form
        onSubmit={handleLogHistory}
        className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-5"
      >
        {/* Calculation Mode Toggle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {(
            [
              {
                id: 'backup_hours',
                en: 'Calculate Backup Hours (I have a battery Ah)',
                bn: 'আমার ব্যাটারিতে কত ঘণ্টা ব্যাকআপ পাবো?',
              },
              {
                id: 'desired_hours',
                en: 'Size Battery Ah (For desired backup hours)',
                bn: 'নির্দিষ্ট ঘণ্টা ব্যাকআপের জন্য কত Ah ব্যাটারি লাগবে?',
              },
            ] as { id: IpsCalcMode; en: string; bn: string }[]
          ).map((mode) => {
            const active = form.calcMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, calcMode: mode.id }))}
                className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                }`}
              >
                <p className="text-xs sm:text-sm font-bold leading-tight">{mode.en}</p>
                <p
                  className={`font-bangla text-[11px] mt-0.5 ${
                    active ? 'text-amber-200 dark:text-slate-900/80' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {mode.bn}
                </p>
              </button>
            );
          })}
        </div>

        {/* Quick Load Presets */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
              1. Add Appliances Running on IPS
            </p>
            <span className="font-bangla text-[11px] text-slate-500 dark:text-slate-400">
              লোডশেডিংয়ে আইপিএস দিয়ে যা যা চালাবেন তা যোগ করুন
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {IPS_LOAD_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => handleAddPreset(preset)}
                title={`${preset.noteEn} — ${preset.noteBn}`}
                className={`min-h-[48px] px-3 py-2 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                  preset.hasSurge
                    ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700/70 hover:bg-amber-100/70'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <Plus className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-tight">
                    {preset.name}
                  </p>
                  <p className="font-bangla text-[10px] text-slate-500 dark:text-slate-400">
                    {preset.bnName} · {preset.defaultWatts}W
                  </p>
                </div>
              </button>
            ))}
            <button
              type="button"
              onClick={handleAddCustomLoad}
              className="min-h-[48px] px-3.5 py-2 rounded-xl bg-[#0B1F3A]/5 dark:bg-white/5 border border-dashed border-slate-400 dark:border-slate-600 text-xs font-bold text-[#0B1F3A] dark:text-amber-300 flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Custom / অন্যান্য</span>
            </button>
          </div>
        </div>

        {/* Active Backup Load Rows */}
        <div className="space-y-2.5">
          {form.loads.map((item, idx) => {
            const subW =
              Number.isFinite(item.watts) && Number.isFinite(item.qty)
                ? Math.round(item.watts * item.qty * 100) / 100
                : 0;
            return (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
              >
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Load #{idx + 1}{' '}
                    <span className="font-bangla font-normal text-slate-500">({item.bnName})</span>
                    {item.hasSurge && (
                      <span className="ml-1.5 text-[10px] font-bold text-amber-700 dark:text-amber-400">
                        · SURGE LOAD
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    aria-label={`IPS load ${idx + 1} name`}
                    value={item.name}
                    onChange={(e) => handleUpdateLoad(item.id, 'name', e.target.value)}
                    className={smallInputCls}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Watts (W) · <span className="font-bangla font-normal">ওয়াট</span>
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    aria-label={`${item.name} Watts`}
                    value={Number.isFinite(item.watts) ? item.watts : ''}
                    onChange={(e) =>
                      handleUpdateLoad(item.id, 'watts', parseStrictNumber(e.target.value))
                    }
                    className={smallInputCls}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Qty · <span className="font-bangla font-normal">সংখ্যা</span>
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="1"
                    aria-label={`${item.name} Quantity`}
                    value={Number.isFinite(item.qty) ? item.qty : ''}
                    onChange={(e) =>
                      handleUpdateLoad(item.id, 'qty', parseStrictNumber(e.target.value))
                    }
                    className={smallInputCls}
                  />
                </div>
                <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                  <span className="text-xs font-bold font-mono-num text-[#0B1F3A] dark:text-amber-300">
                    {subW} W
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveLoad(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="min-h-[44px] min-w-[44px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-red-50 hover:text-red-600 text-slate-500 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Step 2: Battery Bank & IPS Parameters */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
              2. Battery Bank &amp; IPS Specifications (All Editable — Typical Practice Defaults)
            </p>
            <span className="font-bangla text-[11px] text-slate-500 dark:text-slate-400">
              ব্যাটারির ক্ষমতা (Ah), ভোল্টেজ ও আইপিএস প্যারামিটার দিন
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label
                htmlFor="ips-ah"
                className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
              >
                Battery Capacity (Ah)
                <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  ব্যাটারির গায়ে লেখা Ah (যেমন: ২০০ Ah)
                </span>
              </label>
              <input
                id="ips-ah"
                type="text"
                inputMode="decimal"
                value={batteryAhStr}
                onChange={(e) => setBatteryAhStr(e.target.value)}
                placeholder="200"
                className={inputCls}
              />
            </div>

            <div>
              <label
                htmlFor="ips-voltage"
                className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
              >
                System Voltage (12V / 24V / 48V)
                <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  ১ ব্যাটারি ১২V, ২ ব্যাটারি ২৪V, ৪ ব্যাটারি ৪৮V
                </span>
              </label>
              <select
                id="ips-voltage"
                value={form.systemVoltageV}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    systemVoltageV: Number(e.target.value) as 12 | 24 | 48,
                  }))
                }
                className={inputCls}
              >
                <option value={12}>12V (Single 12V Battery — Standard Home IPS)</option>
                <option value={24}>24V (2 × 12V in Series — 1500–3000 VA)</option>
                <option value={48}>48V (4 × 12V in Series — Heavy Hybrid)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="ips-desired-hrs"
                className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
              >
                Desired Backup Hours
                <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  কত ঘণ্টা ব্যাকআপ চান (ব্যাটারি সাইজিংয়ের জন্য)
                </span>
              </label>
              <input
                id="ips-desired-hrs"
                type="text"
                inputMode="decimal"
                value={desiredHoursStr}
                onChange={(e) => setDesiredHoursStr(e.target.value)}
                placeholder="3"
                className={inputCls}
              />
            </div>

            <div>
              <label
                htmlFor="ips-charger"
                className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
              >
                IPS Charger Current (A)
                <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  চার্জিং কারেন্ট (সাধারণত ১০–২০ অ্যাম্পিয়ার)
                </span>
              </label>
              <input
                id="ips-charger"
                type="text"
                inputMode="decimal"
                value={chargerCurrentStr}
                onChange={(e) => setChargerCurrentStr(e.target.value)}
                placeholder="15"
                className={inputCls}
              />
            </div>

            <div>
              <label
                htmlFor="ips-dod"
                className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
              >
                Depth of Discharge (DoD)
                <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  টিউবুলার ০.৫০ (৫০%), লিথিয়াম ০.৮০ (৮০%)
                </span>
              </label>
              <div className="flex gap-1.5">
                <input
                  id="ips-dod"
                  type="text"
                  inputMode="decimal"
                  value={dodStr}
                  onChange={(e) => setDodStr(e.target.value)}
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={() => setDodStr('0.5')}
                  className="min-h-[48px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer shrink-0"
                >
                  0.5
                </button>
                <button
                  type="button"
                  onClick={() => setDodStr('0.8')}
                  className="min-h-[48px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer shrink-0"
                >
                  0.8
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="ips-eff"
                className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
              >
                Inverter Efficiency (η)
                <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  আইপিএস দক্ষতা — সাধারণত ০.৮৫ (৮৫%)
                </span>
              </label>
              <input
                id="ips-eff"
                type="text"
                inputMode="decimal"
                value={effStr}
                onChange={(e) => setEffStr(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label
                htmlFor="ips-pf"
                className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
              >
                IPS Power Factor (PF)
                <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  পাওয়ার ফ্যাক্টর — সাধারণ আইপিএসে ০.৮০
                </span>
              </label>
              <input
                id="ips-pf"
                type="text"
                inputMode="decimal"
                value={pfStr}
                onChange={(e) => setPfStr(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label
                htmlFor="ips-margin"
                className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
              >
                Safety Margin &amp; Parallel Strings
                <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  সেফটি মার্জিন (১.২৫) ও প্যারালাল স্ট্রিং (১)
                </span>
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  id="ips-margin"
                  type="text"
                  inputMode="decimal"
                  aria-label="Safety Sizing Margin"
                  value={marginStr}
                  onChange={(e) => setMarginStr(e.target.value)}
                  className={inputCls}
                />
                <input
                  id="ips-parallel"
                  type="text"
                  inputMode="numeric"
                  aria-label="Parallel Battery Strings"
                  value={parallelStr}
                  onChange={(e) => setParallelStr(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Form Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={!result}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] disabled:opacity-50 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <BookmarkCheck className="w-4 h-4" />
            <span>Save to History / হিসাব সংরক্ষণ</span>
          </button>

          <button
            type="button"
            onClick={handleFullReset}
            className="min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset / রিসেট</span>
          </button>

          {historyToast && (
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
              Saved to Calculation History!
            </span>
          )}
        </div>
      </form>

      {/* Result Section (Cleared on Validation Error) */}
      <div ref={resultRef}>
        {result && (
          <ResultCard
            calculatorId="ips"
            calculatorTitle="IPS Backup & Battery Calculator"
            defaultProjectName={`IPS ${result.totalLoadW}W (${result.recommendedIpsVA} VA · ${result.backupHours}h)`}
            primaryLabel={
              form.calcMode === 'desired_hours'
                ? `Battery Needed for ${effectiveInput.desiredBackupHours}h Backup & Recommended IPS`
                : 'Estimated Backup Time & Recommended IPS Rating'
            }
            primaryAnswer={
              form.calcMode === 'desired_hours'
                ? `${result.recommendedStandardBatteryAh} Ah @ ${effectiveInput.systemVoltageV}V · ${result.recommendedIpsVA} VA IPS`
                : `${result.backupHours} hours (${result.backupHoursFormatted}) · ${result.recommendedIpsVA} VA IPS`
            }
            statusBadge={
              result.hasAcLoad
                ? { text: 'AC HEAVY SURGE WARNING', variant: 'fail' }
                : result.hasSurgeLoads
                ? { text: 'PURE SINE WAVE REQUIRED', variant: 'warn' }
                : { text: `RAW ${result.rawRequiredVA} VA → ${result.recommendedIpsVA} VA`, variant: 'pass' }
            }
            metrics={[
              { label: 'Total Backup Load', value: `${result.totalLoadW} W` },
              {
                label: 'IPS VA (Raw → Std)',
                value: `${result.rawRequiredVA} → ${result.recommendedIpsVA} VA`,
              },
              {
                label: 'Usable Battery Energy',
                value: `${result.usableBatteryWh} Wh (${result.total12VBatteries}×12V)`,
              },
              {
                label: 'Est. Recharge Time',
                value: `~${result.chargingTimeHours} hours @ ${effectiveInput.chargingCurrentA}A`,
              },
            ]}
            formulaUsed={result.formulaUsed}
            steps={result.steps}
            recommendationEn={result.recommendationEn}
            recommendationBn={result.recommendationBn}
            inputsRecord={{
              totalLoadW: result.totalLoadW,
              batteryAh: effectiveInput.batteryAh,
              systemVoltageV: effectiveInput.systemVoltageV,
              dod: effectiveInput.dod,
              efficiency: effectiveInput.efficiency,
              inverterPF: effectiveInput.inverterPF,
              sizingMargin: effectiveInput.sizingMargin,
              desiredBackupHours: effectiveInput.desiredBackupHours,
              chargingCurrentA: effectiveInput.chargingCurrentA,
            }}
            onSaveProject={onSaveProject}
            extraExportSections={[
              {
                title: 'IPS Connected Load Schedule',
                headers: ['Appliance', 'Watts (W)', 'Qty', 'Total (W)', 'Surge Load'],
                rows: effectiveInput.loads.map((l) => [
                  l.name,
                  l.watts,
                  l.qty,
                  l.watts * l.qty,
                  l.hasSurge ? 'Yes (Pure Sine)' : 'No',
                ]),
              },
            ]}
            extraContent={
              <div className="space-y-4">
                {/* Surge / Pure Sine Wave Warning Banner (Fridge / AC) */}
                {result.surgeWarningEn && (
                  <div
                    className={`p-4 rounded-xl border space-y-1.5 ${
                      result.hasAcLoad
                        ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800'
                        : 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700/70'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          result.hasAcLoad ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'
                        }`}
                      />
                      <div className="space-y-1">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          {result.hasAcLoad
                            ? 'Air Conditioner Heavy Surge Warning'
                            : 'Pure Sine Wave & Compressor Surge Warning'}
                        </p>
                        <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                          {result.surgeWarningEn}
                        </p>
                        <p className="font-bangla text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {result.surgeWarningBn}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Dual Summary Cards: IPS Sizing + Target Hours Battery Sizing */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center gap-2">
                      <BatteryCharging className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        IPS VA Sizing &amp; Current Battery Backup
                      </h3>
                    </div>
                    <p className="text-xs font-mono-num text-slate-700 dark:text-slate-200">
                      VA = ({result.totalLoadW}W / {effectiveInput.inverterPF}) ×{' '}
                      {effectiveInput.sizingMargin} = <strong>{result.rawRequiredVA} VA</strong> →{' '}
                      <strong className="text-[#0B1F3A] dark:text-amber-300">
                        {result.recommendedIpsVA} VA
                      </strong>
                    </p>
                    <p className="text-xs font-mono-num text-slate-700 dark:text-slate-200">
                      Backup = ({result.totalBatteryAh}Ah × {effectiveInput.systemVoltageV}V ×{' '}
                      {effectiveInput.dod} × {effectiveInput.efficiency}) / {result.totalLoadW}W ={' '}
                      <strong className="text-emerald-700 dark:text-emerald-300">
                        {result.backupHours} hours ({result.backupHoursFormatted})
                      </strong>
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Battery Size for {effectiveInput.desiredBackupHours}h Target &amp; Recharge
                    </h3>
                    <p className="text-xs font-mono-num text-slate-700 dark:text-slate-200">
                      Req Ah = ({result.totalLoadW}W × {effectiveInput.desiredBackupHours}h) / (
                      {effectiveInput.dod} × {effectiveInput.efficiency} ×{' '}
                      {effectiveInput.systemVoltageV}V) ={' '}
                      <strong>{result.requiredBatteryAhForDesiredHours} Ah</strong> →{' '}
                      <strong className="text-[#0B1F3A] dark:text-amber-300">
                        {result.recommendedStandardBatteryAh} Ah @ {effectiveInput.systemVoltageV}V
                      </strong>
                    </p>
                    <p className="text-xs font-mono-num text-slate-700 dark:text-slate-200">
                      Recharge = ({result.totalBatteryAh}Ah × {effectiveInput.dod} ×{' '}
                      {effectiveInput.chargeLossFactor}) / {effectiveInput.chargingCurrentA}A ={' '}
                      <strong>~{result.chargingTimeHours} hours</strong>
                    </p>
                  </div>
                </div>

                {/* Bangla Advice + Typical Practice Disclaimer */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <p className="font-bangla text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
                    {result.recommendationBn}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Typical practice — verify from BNBC 2020, battery C10/C20 datasheet, and IPS
                      manufacturer surge specs. Educational &amp; preliminary design only; consult a
                      licensed electrician for IPS wiring, changeover protection, and earthing.
                    </span>
                  </p>
                </div>
              </div>
            }
          />
        )}
      </div>
    </CalculatorShell>
  );
}
