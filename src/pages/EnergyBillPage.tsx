import React, { useMemo, useRef, useState } from 'react';
import {
  BookmarkCheck,
  Calculator,
  ChevronDown,
  ChevronUp,
  Copy,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  Trash2,
} from 'lucide-react';
import { PageId, SavedCalculation } from '../types/electrical';
import {
  APPLIANCE_PRESETS,
  BD_UTILITY_INFO,
  BillApplianceItem,
  BillUtilityId,
  CONSUMER_CATEGORIES,
  ConsumerCategory,
  EditableTariffSlab,
  ElectricityBillInput,
  PrepaidVatMethod,
  SavedCustomTariff,
  VAT_BASE_OPTIONS,
  VatBaseMode,
  calculateElectricityBillAudit,
  createDefaultBillInput,
  deleteCustomTariffProfile,
  formatSlabLabel,
  getDemoTariffPreset,
  loadSavedCustomTariffs,
  round2,
  saveCustomTariffProfile,
} from '../utils/electricityBillEngine';
import { CalculatorShell } from '../components/CalculatorShell';
import { ElectricityBillResultView } from '../components/ElectricityBillResultView';

interface EnergyBillPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
}

const ALL_UTILITIES: BillUtilityId[] = ['DESCO', 'DPDC', 'NESCO', 'BREB', 'BPDB', 'WZPDCL'];

function createCleanBillInput(): ElectricityBillInput {
  const base = createDefaultBillInput();
  return {
    ...base,
    projectOrConsumerName: '',
    calcMode: 'direct_units',
    directSubMode: 'total_units',
    directTotalUnits: 0,
    appliances: [],
    tariffMetadata: {
      ...base.tariffMetadata,
      isDemoTariff: false,
    },
  };
}

export function EnergyBillPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
}: EnergyBillPageProps) {
  const [form, setForm] = useState<ElectricityBillInput>(() => createCleanBillInput());
  const [selectedPresetKey, setSelectedPresetKey] = useState<string>('ac');
  const [showAdvancedSettings, setShowAdvancedSettings] = useState<boolean>(false);
  const [customTariffName, setCustomTariffName] = useState<string>('');
  const [savedTariffs, setSavedTariffs] = useState<SavedCustomTariff[]>(() =>
    loadSavedCustomTariffs()
  );
  const [tariffSavedMsg, setTariffSavedMsg] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  // Live audited calculation
  const report = useMemo(() => calculateElectricityBillAudit(form), [form]);

  const hasUsageInput =
    form.calcMode === 'direct_units'
      ? form.directSubMode === 'total_units'
        ? form.directTotalUnits > 0
        : form.currentMeterReading > form.previousMeterReading || form.allowMeterRollover
      : form.appliances.length > 0;

  const primaryErrorMsg =
    hasUsageInput && !report.isValid && report.validationErrors.length > 0
      ? report.validationErrors.join(' ')
      : null;

  // Apply tariff schedule when Utility or Category changes
  const applyUtilityOrCategory = (nextUtility: BillUtilityId, nextCategory: ConsumerCategory) => {
    const preset = getDemoTariffPreset(nextUtility, nextCategory);
    setForm((prev) => ({
      ...prev,
      utility: nextUtility,
      category: nextCategory,
      demandChargePerKw: preset.demandChargePerKw,
      meterRentBdt: preset.meterRentBdt,
      fixedChargeBdt: preset.fixedChargeBdt,
      serviceChargeBdt: preset.serviceChargeBdt,
      vatPercent: preset.vatPercent,
      vatBaseMode: preset.vatBaseMode,
      lifelineEnabled: preset.lifelineEnabled,
      lifelineMaxUnits: preset.lifelineMaxUnits,
      lifelineRateBdt: preset.lifelineRateBdt,
      slabs: preset.slabs.map((s) => ({ ...s })),
      tariffMetadata: { ...preset.metadata, isDemoTariff: false },
    }));
  };

  // Appliance CRUD (Add Preset, Add Custom, Edit, Duplicate, Delete)
  const handleAddPresetAppliance = () => {
    const preset =
      APPLIANCE_PRESETS.find((p) => p.key === selectedPresetKey) ?? APPLIANCE_PRESETS[0];
    const newItem: BillApplianceItem = {
      id: `app_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: preset.label,
      watts: preset.defaultWatts,
      qty: preset.defaultQty,
      hoursPerDay: preset.defaultHoursPerDay,
      daysPerMonth: preset.defaultDaysPerMonth,
      dutyCyclePercent: preset.defaultDutyCyclePercent,
      note: preset.note,
    };
    setForm((prev) => ({ ...prev, appliances: [...prev.appliances, newItem] }));
  };

  const handleUpdateAppliance = (
    id: string,
    field: keyof BillApplianceItem,
    rawVal: string
  ) => {
    setForm((prev) => ({
      ...prev,
      appliances: prev.appliances.map((row) => {
        if (row.id !== id) return row;
        if (field === 'name') return { ...row, name: rawVal };
        const n = parseFloat(rawVal);
        const safe = Number.isFinite(n) && n >= 0 ? n : 0;
        if (field === 'dutyCyclePercent') {
          return { ...row, dutyCyclePercent: Math.min(100, safe) };
        }
        if (field === 'hoursPerDay') {
          return { ...row, hoursPerDay: Math.min(24, safe) };
        }
        return { ...row, [field]: safe };
      }),
    }));
  };

  const handleDuplicateAppliance = (item: BillApplianceItem) => {
    const clone: BillApplianceItem = {
      ...item,
      id: `app_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${item.name} (Copy)`,
    };
    setForm((prev) => {
      const idx = prev.appliances.findIndex((a) => a.id === item.id);
      const next = [...prev.appliances];
      next.splice(idx + 1, 0, clone);
      return { ...prev, appliances: next };
    });
  };

  const handleRemoveAppliance = (id: string) => {
    setForm((prev) => ({
      ...prev,
      appliances: prev.appliances.filter((r) => r.id !== id),
    }));
  };

  // Slab Editor CRUD (auto-chains slab bounds so there are zero gaps or overlaps)
  const handleSlabRateChange = (index: number, rateBdt: number) => {
    setForm((prev) => {
      const nextSlabs = prev.slabs.map((s, i) =>
        i === index ? { ...s, rateBdt: Math.max(0, rateBdt) } : s
      );
      return {
        ...prev,
        slabs: nextSlabs,
        tariffMetadata: {
          ...prev.tariffMetadata,
          lastUpdatedDate: new Date().toISOString().slice(0, 10),
        },
      };
    });
  };

  const handleSlabMaxUnitChange = (index: number, rawVal: string) => {
    setForm((prev) => {
      const parsed = rawVal.trim() === '' ? null : Math.max(1, parseInt(rawVal, 10) || 1);
      const nextSlabs = prev.slabs.map((s) => ({ ...s }));
      nextSlabs[index].maxUnit = parsed;

      // Keep subsequent slabs strictly continuous
      for (let i = index + 1; i < nextSlabs.length; i++) {
        const prevMax = nextSlabs[i - 1].maxUnit;
        if (prevMax !== null) {
          nextSlabs[i].minUnit = prevMax;
          if (nextSlabs[i].maxUnit !== null && nextSlabs[i].maxUnit! <= prevMax) {
            nextSlabs[i].maxUnit = prevMax + 100;
          }
        }
      }
      nextSlabs.forEach((s, i) => {
        s.label = formatSlabLabel(s.minUnit, s.maxUnit, i);
      });
      return { ...prev, slabs: nextSlabs };
    });
  };

  const handleAddSlab = () => {
    setForm((prev) => {
      const nextSlabs = prev.slabs.map((s) => ({ ...s }));
      if (nextSlabs.length === 0) {
        return {
          ...prev,
          slabs: [{ id: `s_${Date.now()}`, label: '0+ Units', minUnit: 0, maxUnit: null, rateBdt: 8.0 }],
        };
      }
      const lastIdx = nextSlabs.length - 1;
      const last = nextSlabs[lastIdx];
      const newSplit = last.maxUnit ?? last.minUnit + 200;
      nextSlabs[lastIdx] = {
        ...last,
        maxUnit: newSplit,
        label: formatSlabLabel(last.minUnit, newSplit, lastIdx),
      };
      const added: EditableTariffSlab = {
        id: `s_${Date.now()}`,
        minUnit: newSplit,
        maxUnit: null,
        rateBdt: round2(last.rateBdt + 1.5),
        label: formatSlabLabel(newSplit, null, nextSlabs.length),
      };
      nextSlabs.push(added);
      return { ...prev, slabs: nextSlabs };
    });
  };

  const handleDeleteSlab = (index: number) => {
    setForm((prev) => {
      if (prev.slabs.length <= 1) return prev;
      const nextSlabs = prev.slabs.filter((_, i) => i !== index).map((s) => ({ ...s }));
      nextSlabs[0].minUnit = 0;
      for (let i = 1; i < nextSlabs.length; i++) {
        nextSlabs[i].minUnit = nextSlabs[i - 1].maxUnit ?? nextSlabs[i - 1].minUnit + 100;
      }
      nextSlabs[nextSlabs.length - 1].maxUnit = null;
      nextSlabs.forEach((s, i) => {
        s.label = formatSlabLabel(s.minUnit, s.maxUnit, i);
      });
      return { ...prev, slabs: nextSlabs };
    });
  };

  const handleSaveCustomTariff = () => {
    const label =
      customTariffName.trim() || `${form.utility} ${form.category} (${new Date().toISOString().slice(0, 10)})`;
    const updated = saveCustomTariffProfile(label, {
      utility: form.utility,
      category: form.category,
      demandChargePerKw: form.demandChargePerKw,
      meterRentBdt: form.meterRentBdt,
      fixedChargeBdt: form.fixedChargeBdt,
      serviceChargeBdt: form.serviceChargeBdt,
      vatPercent: form.vatPercent,
      vatBaseMode: form.vatBaseMode,
      lifelineEnabled: form.lifelineEnabled ?? false,
      lifelineMaxUnits: form.lifelineMaxUnits ?? 50,
      lifelineRateBdt: form.lifelineRateBdt ?? 4.63,
      metadata: {
        ...form.tariffMetadata,
        isDemoTariff: false,
        customProfileName: label,
      },
      slabs: form.slabs.map((s) => ({ ...s })),
    });
    setSavedTariffs(updated);
    setForm((prev) => ({
      ...prev,
      tariffMetadata: {
        ...prev.tariffMetadata,
        isDemoTariff: false,
        customProfileName: label,
      },
    }));
    setCustomTariffName('');
    setTariffSavedMsg(`Saved custom tariff "${label}" and marked as user-verified.`);
    setTimeout(() => setTariffSavedMsg(null), 3500);
  };

  const handleLoadCustomTariff = (tariffId: string) => {
    const found = savedTariffs.find((t) => t.id === tariffId);
    if (!found) return;
    setForm((prev) => ({
      ...prev,
      utility: found.utility,
      category: found.category,
      demandChargePerKw: found.demandChargePerKw,
      meterRentBdt: found.meterRentBdt,
      fixedChargeBdt: found.fixedChargeBdt,
      serviceChargeBdt: found.serviceChargeBdt,
      vatPercent: found.vatPercent,
      vatBaseMode: found.vatBaseMode,
      lifelineEnabled: found.lifelineEnabled ?? (found.category === 'Residential'),
      lifelineMaxUnits: found.lifelineMaxUnits ?? 50,
      lifelineRateBdt: found.lifelineRateBdt ?? 4.63,
      slabs: found.slabs.map((s) => ({ ...s })),
      tariffMetadata: { ...found.metadata },
    }));
  };

  const handleDeleteSavedTariff = (tariffId: string) => {
    setSavedTariffs(deleteCustomTariffProfile(tariffId));
  };

  const handleCalculateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!report.isValid) return;

    onRecordHistory({
      id: `hist_${Date.now()}`,
      name: `${report.utility} ${report.category} (${report.totalMonthlyUnits} kWh — ৳${report.estimatedMonthlyBillBdt.toFixed(2)})`,
      calculatorId: 'bill',
      calculatorTitle: 'BD Electricity Bill',
      createdAt: new Date().toISOString(),
      summary: `${report.utility} · ${report.category} · ${report.totalMonthlyUnits} kWh · Avg ৳${report.averageCostPerUnitBdt.toFixed(2)}/kWh`,
      primaryAnswer: `৳ ${report.estimatedMonthlyBillBdt.toLocaleString('en-US', {
        minimumFractionDigits: 2,
      })}`,
      inputs: {
        utility: report.utility,
        category: report.category,
        billingType: report.billingType,
        totalUnits: report.totalMonthlyUnits,
        sanctionedLoadKW: report.sanctionedLoadKW,
      },
      resultSnapshot: {
        formulaUsed: report.formulaSummary,
        steps: report.steps,
        metrics: [
          { label: 'Total Monthly Units', value: `${report.totalMonthlyUnits} kWh` },
          { label: 'Energy Charge', value: `৳ ${report.energyChargeBdt.toFixed(2)}` },
          { label: 'Demand Charge', value: `৳ ${report.demandChargeBdt.toFixed(2)}` },
          { label: `VAT (${report.vatPercent}%)`, value: `৳ ${report.vatBdt.toFixed(2)}` },
          { label: 'Estimated Monthly Bill', value: `৳ ${report.estimatedMonthlyBillBdt.toFixed(2)}` },
        ],
        recommendationEn: report.recommendationEn,
        recommendationBn: report.recommendationBn,
      },
    });

    resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleReset = () => {
    setForm(createCleanBillInput());
  };

  const liveApplianceUnits = round2(
    form.appliances.reduce(
      (sum, a) =>
        sum + (a.watts * a.qty * a.hoursPerDay * a.daysPerMonth * (a.dutyCyclePercent / 100)) / 1000,
      0
    )
  );

  return (
    <CalculatorShell
      pageId="bill"
      iconName="Receipt"
      title="Energy & Electricity Bill Calculator (Bangladesh)"
      description="Progressive slab electricity bill estimation with appliance scheduling, meter reading rollover, VAT, and Prepaid/Postpaid modes."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={primaryErrorMsg}
      headerAction={
        <button
          type="button"
          aria-expanded={showAdvancedSettings}
          onClick={() => setShowAdvancedSettings((prev) => !prev)}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
        >
          <Settings2 className="w-4 h-4" />
          <span>{showAdvancedSettings ? 'Hide Tariff & VAT Settings' : 'Edit Tariff & Charges'}</span>
        </button>
      }
    >
      {/* Main Uncluttered Calculator Form */}
      <form
        onSubmit={handleCalculateSubmit}
        className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5"
      >
        {/* Row 1: Consumer/Project, Utility, Category */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="bill-consumer-name"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Consumer / Project Name
            </label>
            <input
              id="bill-consumer-name"
              type="text"
              value={form.projectOrConsumerName}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, projectOrConsumerName: e.target.value }))
              }
              placeholder="e.g. Uttara Flat 5A"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="bill-utility"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Distribution Utility
            </label>
            <select
              id="bill-utility"
              value={form.utility}
              onChange={(e) =>
                applyUtilityOrCategory(e.target.value as BillUtilityId, form.category)
              }
              className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              {ALL_UTILITIES.map((u) => (
                <option key={u} value={u}>
                  {BD_UTILITY_INFO[u].fullName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="bill-category"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Consumer Category
            </label>
            <select
              id="bill-category"
              value={form.category}
              onChange={(e) =>
                applyUtilityOrCategory(form.utility, e.target.value as ConsumerCategory)
              }
              className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              {CONSUMER_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Custom Category Name (Only when Other selected) */}
        {form.category === 'Other' && (
          <div className="max-w-sm">
            <label
              htmlFor="bill-custom-category"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Custom Category Label
            </label>
            <input
              id="bill-custom-category"
              type="text"
              value={form.customCategoryName ?? ''}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, customCategoryName: e.target.value }))
              }
              placeholder="e.g. Irrigation / Construction / EV Charging"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
            />
          </div>
        )}

        {/* Row 2: Mode, Billing Type, Sanctioned Load, Billing Period */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Calculation Mode
            </span>
            <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, calcMode: 'appliances' }))}
                className={`min-h-[38px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  form.calcMode === 'appliances'
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                By Appliances
              </button>
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, calcMode: 'direct_units' }))}
                className={`min-h-[38px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  form.calcMode === 'direct_units'
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Direct Units
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Billing Type
            </span>
            <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, billingType: 'postpaid' }))}
                className={`min-h-[38px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  form.billingType === 'postpaid'
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Postpaid
              </button>
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, billingType: 'prepaid' }))}
                className={`min-h-[38px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  form.billingType === 'prepaid'
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Prepaid
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="bill-sanction"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Sanctioned Load (kW) · ৳{form.demandChargePerKw}/kW
            </label>
            <input
              id="bill-sanction"
              type="number"
              min="0"
              step="0.5"
              value={form.sanctionedLoadKW}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  sanctionedLoadKW: Math.max(0, parseFloat(e.target.value) || 0),
                }))
              }
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="bill-meter-rent-main"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Meter Rent (৳/mo · Default 0)
            </label>
            <input
              id="bill-meter-rent-main"
              type="number"
              min="0"
              step="1"
              value={form.meterRentBdt}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  meterRentBdt: Math.max(0, parseFloat(e.target.value) || 0),
                }))
              }
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Active Tariff Basis Disclosure Strip */}
        <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          <span>
            <strong className="text-[#0B1F3A] dark:text-amber-300">Active Tariff:</strong>{' '}
            {form.tariffMetadata.sourceReference} · Effective:{' '}
            <strong>{form.tariffMetadata.effectiveDate}</strong>
            {form.category === 'Residential' && form.lifelineEnabled !== false
              ? ` · Lifeline: ≤ ${form.lifelineMaxUnits ?? 50}u @ ৳${(form.lifelineRateBdt ?? 4.63).toFixed(2)}/u`
              : ''}
          </span>
          <button
            type="button"
            onClick={() => setShowAdvancedSettings((prev) => !prev)}
            className="font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
          >
            {showAdvancedSettings ? 'Hide Slabs' : 'Edit Slabs & Lifeline'}
          </button>
        </div>

        {/* Compact Prepaid Inputs Strip (Only when Prepaid is active) */}
        {form.billingType === 'prepaid' && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="prepaid-recharge"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Meter Recharge Amount (BDT ৳)
              </label>
              <input
                id="prepaid-recharge"
                type="number"
                min="0"
                step="50"
                value={form.prepaid.rechargeAmountBdt}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    prepaid: {
                      ...prev.prepaid,
                      rechargeAmountBdt: Math.max(0, parseFloat(e.target.value) || 0),
                    },
                  }))
                }
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-mono-num"
              />
            </div>

            <div>
              <label
                htmlFor="prepaid-prev-balance"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Previous Meter Balance (BDT ৳)
              </label>
              <input
                id="prepaid-prev-balance"
                type="number"
                min="0"
                step="10"
                value={form.prepaid.previousBalanceBdt}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    prepaid: {
                      ...prev.prepaid,
                      previousBalanceBdt: Math.max(0, parseFloat(e.target.value) || 0),
                    },
                  }))
                }
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-mono-num"
              />
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={() => setShowAdvancedSettings(true)}
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Configure Prepaid Deductions &amp; VAT
              </button>
            </div>
          </div>
        )}

        {/* Mode A: Appliance-Based Schedule OR Mode B: Direct Units / Meter Readings */}
        {form.calcMode === 'appliances' ? (
          <div className="space-y-3 pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Appliance Schedule — Total Monthly Units:{' '}
                  <span className="font-mono-num text-amber-700 dark:text-amber-400">
                    {liveApplianceUnits} kWh
                  </span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Formula: (Watt × Qty × Hours/Day × Days × Duty%) ÷ 1000
                </p>
              </div>

              {/* Add Preset Appliance Selector */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Select appliance preset"
                  value={selectedPresetKey}
                  onChange={(e) => setSelectedPresetKey(e.target.value)}
                  className="h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-slate-100"
                >
                  {APPLIANCE_PRESETS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label} ({p.defaultWatts}W, {p.defaultDutyCyclePercent}% duty)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddPresetAppliance}
                  className="min-h-[36px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Appliance</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                    <th className="py-2 pr-2 font-semibold">Appliance</th>
                    <th className="py-2 px-1.5 font-semibold text-right">Watt</th>
                    <th className="py-2 px-1.5 font-semibold text-right">Qty</th>
                    <th className="py-2 px-1.5 font-semibold text-right">Hrs/Day</th>
                    <th className="py-2 px-1.5 font-semibold text-right">Days</th>
                    <th className="py-2 px-1.5 font-semibold text-right">Duty %</th>
                    <th className="py-2 px-2 font-semibold text-right">kWh/Mo</th>
                    <th className="py-2 pl-2 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {form.appliances.map((row) => {
                    const rowUnits = round2(
                      (row.watts *
                        row.qty *
                        row.hoursPerDay *
                        row.daysPerMonth *
                        (row.dutyCyclePercent / 100)) /
                        1000
                    );
                    return (
                      <tr
                        key={row.id}
                        className="border-b border-slate-100 dark:border-slate-800"
                      >
                        <td className="py-2 pr-2">
                          <input
                            type="text"
                            aria-label={`Appliance name for ${row.name}`}
                            value={row.name}
                            onChange={(e) =>
                              handleUpdateAppliance(row.id, 'name', e.target.value)
                            }
                            className="w-40 sm:w-52 h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </td>
                        <td className="py-2 px-1.5 text-right">
                          <input
                            type="number"
                            min="0"
                            aria-label={`${row.name} watts`}
                            value={row.watts}
                            onChange={(e) =>
                              handleUpdateAppliance(row.id, 'watts', e.target.value)
                            }
                            className="w-20 h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-right font-mono-num text-xs"
                          />
                        </td>
                        <td className="py-2 px-1.5 text-right">
                          <input
                            type="number"
                            min="0"
                            aria-label={`${row.name} quantity`}
                            value={row.qty}
                            onChange={(e) =>
                              handleUpdateAppliance(row.id, 'qty', e.target.value)
                            }
                            className="w-14 h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-right font-mono-num text-xs"
                          />
                        </td>
                        <td className="py-2 px-1.5 text-right">
                          <input
                            type="number"
                            min="0"
                            max="24"
                            step="0.5"
                            aria-label={`${row.name} hours per day`}
                            value={row.hoursPerDay}
                            onChange={(e) =>
                              handleUpdateAppliance(row.id, 'hoursPerDay', e.target.value)
                            }
                            className="w-16 h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-right font-mono-num text-xs"
                          />
                        </td>
                        <td className="py-2 px-1.5 text-right">
                          <input
                            type="number"
                            min="0"
                            max="366"
                            aria-label={`${row.name} days per month`}
                            value={row.daysPerMonth}
                            onChange={(e) =>
                              handleUpdateAppliance(row.id, 'daysPerMonth', e.target.value)
                            }
                            className="w-16 h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-right font-mono-num text-xs"
                          />
                        </td>
                        <td className="py-2 px-1.5 text-right">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="5"
                            aria-label={`${row.name} duty cycle percent`}
                            value={row.dutyCyclePercent}
                            onChange={(e) =>
                              handleUpdateAppliance(row.id, 'dutyCyclePercent', e.target.value)
                            }
                            className="w-16 h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-right font-mono-num text-xs"
                          />
                        </td>
                        <td className="py-2 px-2 text-right font-mono-num font-bold text-slate-900 dark:text-slate-100">
                          {rowUnits}
                        </td>
                        <td className="py-2 pl-2 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleDuplicateAppliance(row)}
                            aria-label={`Duplicate ${row.name}`}
                            title="Duplicate appliance"
                            className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#0B1F3A] dark:hover:text-amber-400 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveAppliance(row.id)}
                            aria-label={`Delete ${row.name}`}
                            title="Delete appliance"
                            className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="space-y-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, directSubMode: 'total_units' }))}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  form.directSubMode === 'total_units'
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                Enter Total Monthly Units
              </button>
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, directSubMode: 'meter_reading' }))}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  form.directSubMode === 'meter_reading'
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                Use Previous &amp; Current Meter Reading
              </button>
            </div>

            {form.directSubMode === 'total_units' ? (
              <div className="max-w-sm">
                <label
                  htmlFor="bill-direct-units"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Total Monthly Units (kWh)
                </label>
                <input
                  id="bill-direct-units"
                  type="number"
                  min="0"
                  step="any"
                  value={form.directTotalUnits}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      directTotalUnits: Math.max(0, parseFloat(e.target.value) || 0),
                    }))
                  }
                  placeholder="e.g. 513"
                  className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                  <div>
                    <label
                      htmlFor="meter-prev-reading"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Previous Meter Reading (kWh)
                    </label>
                    <input
                      id="meter-prev-reading"
                      type="number"
                      min="0"
                      step="any"
                      value={form.previousMeterReading}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          previousMeterReading: Math.max(0, parseFloat(e.target.value) || 0),
                        }))
                      }
                      className="w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="meter-curr-reading"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Current Meter Reading (kWh)
                    </label>
                    <input
                      id="meter-curr-reading"
                      type="number"
                      min="0"
                      step="any"
                      value={form.currentMeterReading}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          currentMeterReading: Math.max(0, parseFloat(e.target.value) || 0),
                        }))
                      }
                      className="w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-mono-num"
                    />
                  </div>
                  <div className="h-11 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                    <span className="text-xs text-slate-500">Computed Units:</span>
                    <span className="text-sm font-extrabold font-mono-num text-[#0B1F3A] dark:text-amber-300">
                      {report.isValid ? `${report.totalMonthlyUnits} kWh` : 'Check readings'}
                    </span>
                  </div>
                </div>

                {/* Explicit Meter Rollover Control */}
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.allowMeterRollover}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, allowMeterRollover: e.target.checked }))
                      }
                      className="w-4 h-4 rounded accent-[#0B1F3A]"
                    />
                    <span>Enable Meter Rollover (if dial wrapped past max digits)</span>
                  </label>

                  {form.allowMeterRollover && (
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="meter-max-dial"
                        className="text-xs font-semibold text-slate-600 dark:text-slate-400"
                      >
                        Meter Rollover Limit:
                      </label>
                      <input
                        id="meter-max-dial"
                        type="number"
                        min="10"
                        value={form.meterMaxReading}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            meterMaxReading: Math.max(10, parseFloat(e.target.value) || 100000),
                          }))
                        }
                        className="w-28 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Collapsible Advanced Tariff, Charges & VAT Settings */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
          <button
            type="button"
            aria-expanded={showAdvancedSettings}
            onClick={() => setShowAdvancedSettings((prev) => !prev)}
            className="w-full flex items-center justify-between py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-xs font-bold text-[#0B1F3A] dark:text-slate-100 cursor-pointer transition-colors"
          >
            <span className="flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>
                Advanced Tariff Slabs, Custom Presets, VAT Rules &amp; Additional Charges
              </span>
            </span>
            {showAdvancedSettings ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {showAdvancedSettings && (
            <div
              data-testid="advanced-tariff-panel"
              className="mt-3 p-4 sm:p-5 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-5"
            >
              {/* 1. Tariff Metadata & Custom Saved Profiles */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                    Tariff Metadata &amp; Schedule
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => applyUtilityOrCategory(form.utility, form.category)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      Reset {form.utility} Default Rates
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="tariff-effective-date"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Tariff Effective Date
                    </label>
                    <input
                      id="tariff-effective-date"
                      type="text"
                      value={form.tariffMetadata.effectiveDate}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          tariffMetadata: { ...prev.tariffMetadata, effectiveDate: e.target.value },
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tariff-updated-date"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Last Updated Date
                    </label>
                    <input
                      id="tariff-updated-date"
                      type="text"
                      value={form.tariffMetadata.lastUpdatedDate}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          tariffMetadata: {
                            ...prev.tariffMetadata,
                            lastUpdatedDate: e.target.value,
                          },
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tariff-source-ref"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Tariff Source / Reference
                    </label>
                    <input
                      id="tariff-source-ref"
                      type="text"
                      value={form.tariffMetadata.sourceReference}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          tariffMetadata: {
                            ...prev.tariffMetadata,
                            sourceReference: e.target.value,
                          },
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                    />
                  </div>
                </div>

                {/* Save / Load Custom Tariff */}
                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <input
                    type="text"
                    aria-label="Custom tariff profile name"
                    value={customTariffName}
                    onChange={(e) => setCustomTariffName(e.target.value)}
                    placeholder="Name this custom tariff (e.g. DPDC Residential 2025 Verified)"
                    className="flex-1 h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomTariff}
                    className="min-h-[36px] px-3.5 rounded-lg bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Custom Tariff</span>
                  </button>
                </div>

                {tariffSavedMsg && (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <BookmarkCheck className="w-4 h-4" />
                    <span>{tariffSavedMsg}</span>
                  </p>
                )}

                {savedTariffs.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[11px] font-semibold text-slate-500">
                      Saved Custom Tariffs:
                    </span>
                    {savedTariffs.map((t) => (
                      <div
                        key={t.id}
                        className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => handleLoadCustomTariff(t.id)}
                          className="font-semibold text-[#0B1F3A] dark:text-amber-300 hover:underline cursor-pointer"
                        >
                          {t.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedTariff(t.id)}
                          aria-label={`Delete saved tariff ${t.name}`}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Editable Residential Lifeline & Progressive Tariff Slabs */}
              <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                {form.category === 'Residential' && (
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200 cursor-pointer pb-1.5">
                      <input
                        type="checkbox"
                        checked={form.lifelineEnabled ?? true}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, lifelineEnabled: e.target.checked }))
                        }
                        className="w-4 h-4 accent-emerald-700"
                      />
                      <span>Enable Lifeline Rate (Applies ONLY if Total Units ≤ Max)</span>
                    </label>
                    <div>
                      <label
                        htmlFor="adv-lifeline-max"
                        className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5"
                      >
                        Lifeline Max Units (kWh)
                      </label>
                      <input
                        id="adv-lifeline-max"
                        type="number"
                        min="0"
                        value={form.lifelineMaxUnits ?? 50}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            lifelineMaxUnits: Math.max(0, parseFloat(e.target.value) || 0),
                          }))
                        }
                        className="w-full h-8 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="adv-lifeline-rate"
                        className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5"
                      >
                        Lifeline Rate (৳/kWh)
                      </label>
                      <input
                        id="adv-lifeline-rate"
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.lifelineRateBdt ?? 4.63}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            lifelineRateBdt: Math.max(0, parseFloat(e.target.value) || 0),
                          }))
                        }
                        className="w-full h-8 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                    Editable Progressive Tariff Slabs ({form.utility} · {form.category})
                  </h3>
                  <button
                    type="button"
                    onClick={handleAddSlab}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Slab</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {form.slabs.map((slab, i) => {
                    const isLast = i === form.slabs.length - 1;
                    return (
                      <div
                        key={slab.id}
                        className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                            {formatSlabLabel(slab.minUnit, slab.maxUnit, i)}
                          </span>
                          {form.slabs.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSlab(i)}
                              aria-label={`Remove slab ${slab.label}`}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex-1">
                            <label className="block text-[10px] text-slate-500 mb-0.5">
                              Upper Limit (kWh)
                            </label>
                            <input
                              type="number"
                              min={slab.minUnit + 1}
                              disabled={isLast}
                              value={slab.maxUnit ?? ''}
                              placeholder={isLast ? '∞ (No limit)' : 'Max'}
                              onChange={(e) => handleSlabMaxUnitChange(i, e.target.value)}
                              aria-label={`Slab ${i + 1} upper unit limit`}
                              className="w-full h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs font-mono-num disabled:opacity-60"
                            />
                          </div>
                          <div className="flex-1">
                            <label className="block text-[10px] text-slate-500 mb-0.5">
                              Rate (৳/kWh)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={slab.rateBdt}
                              onChange={(e) =>
                                handleSlabRateChange(i, parseFloat(e.target.value) || 0)
                              }
                              aria-label={`Slab ${i + 1} rate in BDT`}
                              className="w-full h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs font-mono-num text-right"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3. Demand Charge, VAT Base Rules & Additional Charges */}
              <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                  Demand Charge, VAT Rules &amp; Additional Charges
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  <div>
                    <label
                      htmlFor="adv-demand-rate"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Demand Rate (৳/kW)
                    </label>
                    <input
                      id="adv-demand-rate"
                      type="number"
                      min="0"
                      step="1"
                      value={form.demandChargePerKw}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          demandChargePerKw: Math.max(0, parseFloat(e.target.value) || 0),
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="adv-vat-percent"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      VAT (%)
                    </label>
                    <input
                      id="adv-vat-percent"
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={form.vatPercent}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          vatPercent: Math.max(0, parseFloat(e.target.value) || 0),
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="adv-meter-rent"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Meter Rent (৳)
                    </label>
                    <input
                      id="adv-meter-rent"
                      type="number"
                      min="0"
                      step="1"
                      value={form.meterRentBdt}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          meterRentBdt: Math.max(0, parseFloat(e.target.value) || 0),
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="adv-fixed-charge"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Fixed Charge (৳)
                    </label>
                    <input
                      id="adv-fixed-charge"
                      type="number"
                      min="0"
                      step="1"
                      value={form.fixedChargeBdt}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          fixedChargeBdt: Math.max(0, parseFloat(e.target.value) || 0),
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="adv-service-charge"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Service Charge (৳)
                    </label>
                    <input
                      id="adv-service-charge"
                      type="number"
                      min="0"
                      step="1"
                      value={form.serviceChargeBdt}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          serviceChargeBdt: Math.max(0, parseFloat(e.target.value) || 0),
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="adv-late-fee"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Late Payment Fee (৳)
                    </label>
                    <input
                      id="adv-late-fee"
                      type="number"
                      min="0"
                      step="1"
                      value={form.latePaymentFeeBdt}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          latePaymentFeeBdt: Math.max(0, parseFloat(e.target.value) || 0),
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="adv-other-charges"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Other Adjustments (৳)
                    </label>
                    <input
                      id="adv-other-charges"
                      type="number"
                      step="1"
                      value={form.otherChargesBdt}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          otherChargesBdt: parseFloat(e.target.value) || 0,
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-3 lg:col-span-4">
                    <label
                      htmlFor="adv-vat-base"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      VAT Calculation Base Rule
                    </label>
                    <select
                      id="adv-vat-base"
                      value={form.vatBaseMode}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          vatBaseMode: e.target.value as VatBaseMode,
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      {VAT_BASE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label} — {opt.formulaDesc}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* 4. Prepaid Deduction Rules (Configurable per utility) */}
              {form.billingType === 'prepaid' && (
                <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-700">
                  <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                    Prepaid Recharge Deduction Settings ({form.utility})
                  </h3>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-700 dark:text-slate-300">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.prepaid.deductDemandCharge}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            prepaid: { ...prev.prepaid, deductDemandCharge: e.target.checked },
                          }))
                        }
                        className="w-4 h-4 accent-[#0B1F3A]"
                      />
                      <span>Deduct Demand Charge (৳{report.demandChargeBdt.toFixed(2)})</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.prepaid.deductMeterRent}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            prepaid: { ...prev.prepaid, deductMeterRent: e.target.checked },
                          }))
                        }
                        className="w-4 h-4 accent-[#0B1F3A]"
                      />
                      <span>Deduct Meter Rent (৳{form.meterRentBdt.toFixed(2)})</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.prepaid.deductFixedAndService}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            prepaid: { ...prev.prepaid, deductFixedAndService: e.target.checked },
                          }))
                        }
                        className="w-4 h-4 accent-[#0B1F3A]"
                      />
                      <span>Deduct Fixed &amp; Service Charges</span>
                    </label>
                  </div>
                  <div className="max-w-md">
                    <label
                      htmlFor="prepaid-vat-method"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Prepaid VAT Deduction Method
                    </label>
                    <select
                      id="prepaid-vat-method"
                      value={form.prepaid.vatMethod}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          prepaid: {
                            ...prev.prepaid,
                            vatMethod: e.target.value as PrepaidVatMethod,
                          },
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      <option value="tax_inclusive_recharge">
                        Tax-Inclusive Vending VAT: Recharge − Recharge / (1 + VAT%)
                      </option>
                      <option value="percent_of_recharge">
                        Direct Percentage of Recharge: Recharge × VAT%
                      </option>
                      <option value="on_billed_energy">
                        Use Calculated Monthly VAT Amount
                      </option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Form Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={!hasUsageInput}
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] disabled:opacity-50 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Calculator className="w-4 h-4" />
            <span>Calculate Electricity Bill</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
        </div>
      </form>

      {/* Audited Green Result Dashboard */}
      {hasUsageInput && report.isValid ? (
        <div ref={resultRef}>
          <ElectricityBillResultView
            report={report}
            billInput={form}
            comparisonInput={form.comparison}
            onUpdateComparison={(patch) =>
              setForm((prev) => ({
                ...prev,
                comparison: { ...prev.comparison, ...patch },
              }))
            }
            onSaveProject={onSaveProject}
          />
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 text-center space-y-1.5">
          <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
            Enter Monthly Units (kWh), Meter Readings, or Add Appliances above
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Progressive slab breakdown, demand charge, VAT, and monthly bill summary will appear automatically.
          </p>
        </div>
      )}
    </CalculatorShell>
  );
}
