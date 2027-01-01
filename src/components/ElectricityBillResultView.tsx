import React, { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileSpreadsheet,
  FileText,
  Printer,
  Share2,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { SavedCalculation } from '../types/electrical';
import {
  ElectricityBillInput,
  ElectricityBillReport,
  MonthlyComparisonInput,
  comparePerFlatVsSingleMeter,
} from '../utils/electricityBillEngine';
import {
  buildBillPlainTextSummary,
  exportBillToExcel,
  exportBillToPdf,
} from '../utils/electricityBillExport';
import { MathFormula } from './MathFormula';

interface ElectricityBillResultViewProps {
  report: ElectricityBillReport;
  billInput?: ElectricityBillInput;
  comparisonInput: MonthlyComparisonInput;
  onUpdateComparison: (patch: Partial<MonthlyComparisonInput>) => void;
  onSaveProject: (entry: SavedCalculation) => void;
}

function fmtTaka(amount: number): string {
  return `৳ ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function ElectricityBillResultView({
  report,
  billInput,
  comparisonInput,
  onUpdateComparison,
  onSaveProject,
}: ElectricityBillResultViewProps) {
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [projectName, setProjectName] = useState(report.projectOrConsumerName);
  const [savedNotice, setSavedNotice] = useState(false);
  const [showDetailedCalc, setShowDetailedCalc] = useState(true);
  const [showFlatVsSingle, setShowFlatVsSingle] = useState(false);
  const [compareFlats, setCompareFlats] = useState(6);
  const [compareUnitsPerFlat, setCompareUnitsPerFlat] = useState(200);
  const [compareSanctionedPerFlat, setCompareSanctionedPerFlat] = useState(2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildBillPlainTextSummary(report));
    } catch {
      // Clipboard fallback ignored
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    const text = buildBillPlainTextSummary(report);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `ElectroCalc BD: ${report.utility} Electricity Bill`,
          text,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore
    }
    setShared(true);
    setTimeout(() => setShared(false), 2200);
  };

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName =
      projectName.trim() || `${report.utility} Bill (${report.totalMonthlyUnits} kWh)`;

    const entry: SavedCalculation = {
      id: `proj_${Date.now()}`,
      name: finalName,
      calculatorId: 'bill',
      calculatorTitle: `${report.utility} Electricity Bill (${report.category})`,
      createdAt: new Date().toISOString(),
      summary: `${report.utility} · ${report.category} · ${report.totalMonthlyUnits} kWh · Avg ৳${report.averageCostPerUnitBdt.toFixed(2)}/kWh`,
      primaryAnswer: fmtTaka(report.estimatedMonthlyBillBdt),
      inputs: {
        utility: report.utility,
        category: report.categoryDisplayName,
        billingType: report.billingType,
        totalUnits: report.totalMonthlyUnits,
        sanctionedLoadKW: report.sanctionedLoadKW,
        tariffIsDemo: report.tariffMetadata.isDemoTariff,
      },
      resultSnapshot: {
        formulaUsed: report.formulaSummary,
        steps: report.steps,
        metrics: [
          { label: 'Total Monthly Units', value: `${report.totalMonthlyUnits} kWh` },
          { label: 'Energy Charge', value: fmtTaka(report.energyChargeBdt) },
          { label: 'Demand Charge', value: fmtTaka(report.demandChargeBdt) },
          { label: `VAT (${report.vatPercent}%)`, value: fmtTaka(report.vatBdt) },
          { label: 'Meter Rent & Other Charges', value: fmtTaka(report.meterRentAndOtherChargesBdt) },
          { label: 'Estimated Monthly Bill', value: fmtTaka(report.estimatedMonthlyBillBdt) },
          { label: 'Average Cost Per Unit', value: `৳ ${report.averageCostPerUnitBdt.toFixed(2)} / kWh` },
        ],
        recommendationEn: report.recommendationEn,
        recommendationBn: report.recommendationBn,
      },
    };

    onSaveProject(entry);
    setSaveOpen(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const primaryMetrics = [
    {
      label: 'Total Monthly Units',
      value: `${report.totalMonthlyUnits.toLocaleString('en-US', { maximumFractionDigits: 2 })} kWh`,
      sub: `${report.billingPeriodDays} days · ${report.calcMode === 'appliances' ? `${report.appliances.length} appliances` : report.directSubMode === 'meter_reading' ? 'Meter reading' : 'Direct entry'}`,
      accent: false,
    },
    {
      label: 'Energy Charge',
      value: fmtTaka(report.energyChargeBdt),
      sub: report.lifelineApplied
        ? `Lifeline applied (≤ ${report.lifelineMaxUnits}u @ ৳${report.lifelineRateBdt.toFixed(2)}/u)`
        : `${report.slabBreakdown.length} progressive slab${report.slabBreakdown.length === 1 ? '' : 's'}${report.category === 'Residential' ? ' (Lifeline OFF)' : ''}`,
      accent: false,
    },
    {
      label: 'Demand Charge',
      value: fmtTaka(report.demandChargeBdt),
      sub: `Sanctioned ${report.sanctionedLoadKW} kW × ৳${report.demandChargePerKw}/kW`,
      accent: false,
    },
    {
      label: `VAT (${report.vatPercent}%)`,
      value: fmtTaka(report.vatBdt),
      sub: `Base: ${fmtTaka(report.vatBaseAmountBdt)}`,
      accent: false,
    },
    {
      label: 'Meter Rent & Other Charges',
      value: fmtTaka(report.meterRentAndOtherChargesBdt),
      sub: `Meter Rent: ${fmtTaka(report.meterRentBdt)} (editable)`,
      accent: false,
    },
    {
      label: 'Estimated Monthly Bill',
      value: fmtTaka(report.estimatedMonthlyBillBdt),
      sub: report.billingType === 'prepaid' ? 'Monthly energy + charges equiv.' : 'Grand total payable',
      accent: true,
    },
    {
      label: 'Average Cost Per Unit',
      value: `৳ ${report.averageCostPerUnitBdt.toFixed(2)} / kWh`,
      sub: 'Effective all-inclusive rate',
      accent: false,
    },
  ];

  // Bar Chart scaling helper for Monthly Comparison
  const comp = report.comparisonResult;
  const maxUnitsBar = comp ? Math.max(comp.currentUnits, comp.previousUnits, 1) : 1;
  const maxBillBar = comp ? Math.max(comp.currentBillBdt, comp.previousBillBdt, 1) : 1;

  return (
    <section
      aria-label="Electricity Bill Calculation Result"
      data-testid="bill-result-card"
      className="rounded-2xl bg-emerald-50/85 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 p-5 sm:p-6 shadow-sm space-y-5"
    >
      {/* Top Primary Answer & Toolbar (Preserves Emerald Green Result Card Aesthetic) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-emerald-200/80 dark:border-emerald-800/60">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {report.billingType === 'prepaid'
                ? `Estimated Monthly Usage Cost (${report.utility} Prepaid)`
                : `Estimated Monthly Bill (${report.utility} · ${report.category})`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 font-bold text-[11px]">
              <ShieldCheck className="w-3 h-3" />
              {report.tariffMetadata.effectiveDate || 'Editable Tariff'}
            </span>
          </div>
          <p
            data-testid="bill-primary-total"
            className="mt-1.5 text-2xl sm:text-3xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-emerald-100 tracking-tight"
          >
            {fmtTaka(report.estimatedMonthlyBillBdt)}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            {report.projectOrConsumerName} · {report.totalMonthlyUnits} kWh ({report.billingPeriodDays} days) · Avg{' '}
            <span className="font-mono-num font-semibold text-emerald-900 dark:text-emerald-200">
              ৳ {report.averageCostPerUnitBdt.toFixed(2)}/kWh
            </span>
          </p>
        </div>

        {/* Action Toolbar: Copy, Share, Save Project, PDF, Excel, Print */}
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{shared ? 'Summary Copied' : 'Share'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setProjectName(report.projectOrConsumerName);
              setSaveOpen((prev) => !prev);
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-[#132f55] dark:hover:bg-amber-400 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Save Project</span>
          </button>

          <button
            type="button"
            onClick={() => exportBillToPdf(report)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={() => exportBillToExcel(report)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Inline Save Project Form */}
      {saveOpen && (
        <form
          onSubmit={handleConfirmSave}
          className="no-print p-4 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="bill-save-project-name"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Project / Consumer Name
            </label>
            <input
              id="bill-save-project-name"
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Mirpur Flat 4B — March Bill"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              Confirm Save
            </button>
            <button
              type="button"
              onClick={() => setSaveOpen(false)}
              className="min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-medium whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {savedNotice && (
        <div className="no-print text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/50 px-3.5 py-2 rounded-lg">
          Saved to My Projects.
        </div>
      )}

      {/* 7 Clear Primary Metrics Grid (4 + 4 balanced layout: Estimated Monthly Bill spans 2 cols on desktop) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {primaryMetrics.map((m) => (
          <div
            key={m.label}
            className={`p-3.5 rounded-xl border ${
              m.accent
                ? 'lg:col-span-2 bg-emerald-700 dark:bg-emerald-800/90 border-emerald-700 dark:border-emerald-700 text-white'
                : 'bg-white/95 dark:bg-slate-900/85 border-emerald-200/75 dark:border-emerald-800/50'
            }`}
          >
            <p
              className={`text-xs font-semibold ${
                m.accent ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {m.label}
            </p>
            <p
              className={`mt-1 text-lg font-extrabold font-mono-num ${
                m.accent ? 'text-white' : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {m.value}
            </p>
            <p
              className={`mt-0.5 text-[11px] ${
                m.accent ? 'text-emerald-100/90' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {m.sub}
            </p>
          </div>
        ))}
      </div>

      {/* Prepaid Meter Summary Panel (Only when Prepaid is selected) */}
      {report.billingType === 'prepaid' && report.prepaidResult && (
        <div className="rounded-xl bg-white/95 dark:bg-slate-900/90 border border-emerald-300/80 dark:border-emerald-700/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-white flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Prepaid Meter Recharge &amp; Usable Balance Summary ({report.utility})</span>
            </h3>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {report.prepaidResult.vatMethodLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500 dark:text-slate-400">Recharge Amount</p>
              <p className="font-mono-num font-bold text-slate-900 dark:text-white mt-0.5">
                {fmtTaka(report.prepaidResult.rechargeAmountBdt)}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500 dark:text-slate-400">Total Deductions</p>
              <p className="font-mono-num font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                − {fmtTaka(report.prepaidResult.totalDeductionsBdt)}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800">
              <p className="text-emerald-800 dark:text-emerald-300 font-semibold">
                Estimated Usable Balance
              </p>
              <p className="font-mono-num font-extrabold text-emerald-900 dark:text-emerald-100 mt-0.5">
                {fmtTaka(report.prepaidResult.estimatedUsableBalanceBdt)}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70">
              <p className="text-slate-500 dark:text-slate-400">Est. Units / Days Covered</p>
              <p className="font-mono-num font-bold text-slate-900 dark:text-white mt-0.5">
                {report.prepaidResult.estimatedUnitsCoveredByBalance} kWh
                {report.prepaidResult.estimatedDaysCoveredByBalance !== null
                  ? ` (~${report.prepaidResult.estimatedDaysCoveredByBalance}d)`
                  : ''}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            Deductions: Demand {fmtTaka(report.prepaidResult.demandDeductionBdt)} · Meter Rent{' '}
            {fmtTaka(report.prepaidResult.meterRentDeductionBdt)} · Fixed/Service{' '}
            {fmtTaka(report.prepaidResult.fixedServiceDeductionBdt)} · VAT{' '}
            {fmtTaka(report.prepaidResult.vatDeductionBdt)} · Net Credit Added:{' '}
            <strong>{fmtTaka(report.prepaidResult.netRechargeCreditBdt)}</strong> (+ Prev Balance{' '}
            {fmtTaka(report.prepaidResult.previousBalanceBdt)}). Prepaid vending deductions vary by
            utility — adjust toggles in Advanced Settings.
          </p>
        </div>
      )}

      {/* Warnings / Engineering & Tariff Assumptions */}
      {report.warnings.length > 0 && (
        <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-3.5 space-y-1.5">
          {report.warnings.map((w, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2 text-xs text-amber-950 dark:text-amber-200"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Collapsible Toggle Bar: Detailed Bill Calculation + Monthly Comparison */}
      <div className="flex flex-wrap items-center gap-2.5 no-print">
        <button
          type="button"
          aria-expanded={showDetailedCalc}
          onClick={() => setShowDetailedCalc((prev) => !prev)}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-xs font-bold text-[#0B1F3A] dark:text-emerald-100 hover:bg-emerald-100/50 dark:hover:bg-emerald-900/40 flex items-center gap-2 cursor-pointer transition-colors"
        >
          <span>View Detailed Bill Calculation</span>
          {showDetailedCalc ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        <button
          type="button"
          aria-expanded={comparisonInput.enabled}
          onClick={() => onUpdateComparison({ enabled: !comparisonInput.enabled })}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-xs font-bold text-[#0B1F3A] dark:text-emerald-100 hover:bg-emerald-100/50 dark:hover:bg-emerald-900/40 flex items-center gap-2 cursor-pointer transition-colors"
        >
          <BarChart3 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <span>
            {comparisonInput.enabled ? 'Hide Monthly Bill Comparison' : 'Compare With Previous Month'}
          </span>
          {comparisonInput.enabled ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>

        {billInput && report.category === 'Residential' && (
          <button
            type="button"
            aria-expanded={showFlatVsSingle}
            onClick={() => setShowFlatVsSingle((prev) => !prev)}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-xs font-bold text-[#0B1F3A] dark:text-emerald-100 hover:bg-emerald-100/50 dark:hover:bg-emerald-900/40 flex items-center gap-2 cursor-pointer transition-colors"
          >
            <span>
              {showFlatVsSingle ? 'Hide Flat vs Single Meter' : 'Per-Flat vs Single Building Meter'}
            </span>
            {showFlatVsSingle ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Per-Flat Separate Meters vs Single Building Meter Comparison */}
      {showFlatVsSingle && billInput && report.category === 'Residential' && (() => {
        const flatCmp = comparePerFlatVsSingleMeter({
          baseInput: billInput,
          numFlats: compareFlats,
          unitsPerFlat: compareUnitsPerFlat,
          sanctionedPerFlatKW: compareSanctionedPerFlat,
        });
        return (
          <div
            data-testid="flat-vs-single-meter"
            className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/70 p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                Per-Flat Separate Meters vs Single Building Meter (Progressive Slab Effect)
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Uses your active {report.utility} LT-A tariff slabs
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 no-print">
              <div>
                <label htmlFor="cmp-flats" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Number of Flats
                </label>
                <input
                  id="cmp-flats"
                  type="number"
                  min={2}
                  max={60}
                  value={compareFlats}
                  onChange={(e) => setCompareFlats(Math.max(2, parseInt(e.target.value, 10) || 2))}
                  className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                />
              </div>
              <div>
                <label htmlFor="cmp-units" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Monthly Units per Flat (kWh)
                </label>
                <input
                  id="cmp-units"
                  type="number"
                  min={10}
                  value={compareUnitsPerFlat}
                  onChange={(e) => setCompareUnitsPerFlat(Math.max(10, parseFloat(e.target.value) || 100))}
                  className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                />
              </div>
              <div>
                <label htmlFor="cmp-sanction" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Sanctioned Load / Flat (kW)
                </label>
                <input
                  id="cmp-sanction"
                  type="number"
                  step="0.5"
                  min={0.5}
                  value={compareSanctionedPerFlat}
                  onChange={(e) => setCompareSanctionedPerFlat(Math.max(0.5, parseFloat(e.target.value) || 2))}
                  className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                <p className="text-slate-600 dark:text-slate-400">
                  Separate Meters ({flatCmp.numFlats} × {flatCmp.unitsPerFlat}u)
                </p>
                <p className="mt-1 text-base font-extrabold font-mono-num text-emerald-800 dark:text-emerald-200">
                  {fmtTaka(flatCmp.totalSeparateMetersBdt)} / mo
                </p>
                <p className="text-[11px] text-slate-500">{fmtTaka(flatCmp.perFlatBillEachBdt)} per flat</p>
              </div>
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                <p className="text-slate-600 dark:text-slate-400">
                  1 Combined Meter ({flatCmp.totalUnits}u)
                </p>
                <p className="mt-1 text-base font-extrabold font-mono-num text-amber-800 dark:text-amber-200">
                  {fmtTaka(flatCmp.singleMeterTotalBdt)} / mo
                </p>
                <p className="text-[11px] text-slate-500">Pushes units into highest ৳17.35 slab</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <p className="text-slate-600 dark:text-slate-400">Savings with Separate Flat Meters</p>
                <p className="mt-1 text-base font-extrabold font-mono-num text-[#0B1F3A] dark:text-white">
                  {fmtTaka(flatCmp.monthlySavingsWithSeparateBdt)} / mo
                </p>
                <p className="text-[11px] text-slate-500">
                  ≈ {fmtTaka(flatCmp.annualSavingsWithSeparateBdt)} / year
                </p>
              </div>
            </div>
            <p className="text-[11px] font-mono-num text-slate-600 dark:text-slate-400">
              {flatCmp.formulaText}
            </p>
          </div>
        );
      })()}

      {/* Collapsible Detailed Bill Calculation Section */}
      {showDetailedCalc && (
        <div
          data-testid="detailed-bill-calculation"
          className="space-y-4 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/70 p-4 sm:p-5"
        >
          {/* Progressive Slab Breakdown Table */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                {report.utility} Progressive Slab-Wise Bill Breakdown
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Progressive billing — never applies highest slab rate to all units
              </span>
            </div>

            <div className="overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Tariff Slab</th>
                    <th className="py-2 px-3 text-right font-semibold">Units (kWh)</th>
                    <th className="py-2 px-3 text-right font-semibold">Rate (BDT)</th>
                    <th className="py-2 pl-3 text-right font-semibold">Amount (BDT)</th>
                  </tr>
                </thead>
                <tbody className="font-mono-num divide-y divide-slate-100 dark:divide-slate-800">
                  {report.slabBreakdown.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2 pr-3 font-sans font-medium text-slate-700 dark:text-slate-200">
                        {s.rangeText}
                      </td>
                      <td className="py-2 px-3 text-right">{s.unitsInSlab.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right">৳ {s.rateBdt.toFixed(2)}</td>
                      <td className="py-2 pl-3 text-right font-semibold">
                        ৳ {s.amountBdt.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="font-mono-num text-xs sm:text-sm border-t border-slate-300 dark:border-slate-700">
                  <tr className="font-bold text-slate-900 dark:text-white">
                    <td className="py-2 pr-3 font-sans">Energy Charge Subtotal</td>
                    <td className="py-2 px-3 text-right">{report.totalMonthlyUnits.toFixed(2)}</td>
                    <td className="py-2 px-3 text-right">—</td>
                    <td className="py-2 pl-3 text-right">৳ {report.energyChargeBdt.toFixed(2)}</td>
                  </tr>
                  <tr className="text-slate-600 dark:text-slate-300">
                    <td colSpan={3} className="py-1.5 font-sans">
                      Demand Charge ({report.sanctionedLoadKW} kW × ৳{report.demandChargePerKw}/kW)
                    </td>
                    <td className="py-1.5 pl-3 text-right">৳ {report.demandChargeBdt.toFixed(2)}</td>
                  </tr>
                  <tr className="text-slate-600 dark:text-slate-300">
                    <td colSpan={3} className="py-1.5 font-sans">
                      VAT ({report.vatPercent}% on ৳{report.vatBaseAmountBdt.toFixed(2)})
                    </td>
                    <td className="py-1.5 pl-3 text-right">৳ {report.vatBdt.toFixed(2)}</td>
                  </tr>
                  <tr className="text-slate-600 dark:text-slate-300">
                    <td colSpan={3} className="py-1 font-sans">
                      Meter Rent (Editable, default ৳0.00)
                    </td>
                    <td className="py-1 pl-3 text-right">৳ {report.meterRentBdt.toFixed(2)}</td>
                  </tr>
                  {report.fixedChargeBdt > 0 && (
                    <tr className="text-slate-600 dark:text-slate-300">
                      <td colSpan={3} className="py-1 font-sans">
                        Fixed Charge
                      </td>
                      <td className="py-1 pl-3 text-right">৳ {report.fixedChargeBdt.toFixed(2)}</td>
                    </tr>
                  )}
                  {report.serviceChargeBdt > 0 && (
                    <tr className="text-slate-600 dark:text-slate-300">
                      <td colSpan={3} className="py-1 font-sans">
                        Service Charge
                      </td>
                      <td className="py-1 pl-3 text-right">৳ {report.serviceChargeBdt.toFixed(2)}</td>
                    </tr>
                  )}
                  {report.otherChargesBdt !== 0 && (
                    <tr className="text-slate-600 dark:text-slate-300">
                      <td colSpan={3} className="py-1 font-sans">
                        Other Charges / Adjustments
                      </td>
                      <td className="py-1 pl-3 text-right">৳ {report.otherChargesBdt.toFixed(2)}</td>
                    </tr>
                  )}
                  {report.latePaymentFeeBdt > 0 && (
                    <tr className="text-slate-600 dark:text-slate-300">
                      <td colSpan={3} className="py-1 font-sans">
                        Late Payment Fee
                      </td>
                      <td className="py-1 pl-3 text-right">৳ {report.latePaymentFeeBdt.toFixed(2)}</td>
                    </tr>
                  )}
                  <tr className="font-extrabold text-emerald-800 dark:text-emerald-300 border-t border-slate-300 dark:border-slate-700">
                    <td colSpan={3} className="py-2 font-sans">
                      Grand Total Estimated Monthly Bill
                    </td>
                    <td className="py-2 pl-3 text-right">
                      ৳ {report.estimatedMonthlyBillBdt.toFixed(2)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Exact Formulas & VAT Calculation */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-2">
              <h4 className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                Units &amp; Average Cost Formulas
              </h4>
              {report.calcMode === 'appliances' ? (
                <MathFormula
                  expression="Monthly Units = (Watt × Qty × Hours × Days × Duty%) / 1000"
                  className="text-xs text-slate-800 dark:text-slate-200"
                />
              ) : report.directSubMode === 'meter_reading' ? (
                <MathFormula
                  expression={
                    report.meterRolloverApplied
                      ? `Units = (${report.meterMaxReading} − ${report.previousMeterReading}) + ${report.currentMeterReading} = ${report.totalMonthlyUnits} kWh`
                      : `Units = ${report.currentMeterReading} − ${report.previousMeterReading} = ${report.totalMonthlyUnits} kWh`
                  }
                  className="text-xs text-slate-800 dark:text-slate-200"
                />
              ) : (
                <p className="text-xs font-mono-num text-slate-700 dark:text-slate-200">
                  Direct Entry = {report.totalMonthlyUnits} kWh ({report.billingPeriodDays} days)
                </p>
              )}
              <MathFormula
                expression={`Avg Cost = ${report.estimatedMonthlyBillBdt.toFixed(2)} / ${report.totalMonthlyUnits || 1} = ৳${report.averageCostPerUnitBdt.toFixed(2)} per kWh`}
                className="text-xs text-slate-800 dark:text-slate-200"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-2">
              <h4 className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                Exact VAT &amp; Tariff Reference
              </h4>
              <p className="text-xs font-mono-num text-slate-800 dark:text-slate-200">
                {report.vatFormulaText} = <strong>৳ {report.vatBdt.toFixed(2)}</strong>
              </p>
              {report.prepaidResult && (
                <p className="text-xs font-mono-num text-slate-700 dark:text-slate-300">
                  {report.prepaidResult.deductionFormulaText}
                </p>
              )}
              <div className="pt-1 text-[11px] text-slate-600 dark:text-slate-400 space-y-0.5">
                <p>
                  <strong>Effective Date:</strong> {report.tariffMetadata.effectiveDate} ·{' '}
                  <strong>Updated:</strong> {report.tariffMetadata.lastUpdatedDate}
                </p>
                <p>
                  <strong>Source:</strong> {report.tariffMetadata.sourceReference}
                </p>
              </div>
            </div>
          </div>

          {/* Calculation Steps */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-bold text-[#0B1F3A] dark:text-white mb-1.5">
              Calculation Audit Trail
            </h4>
            <ol className="space-y-1 text-xs text-slate-700 dark:text-slate-300 font-mono-num">
              {report.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {/* Optional Monthly Bill Comparison & Visual Bar Chart */}
      {comparisonInput.enabled && comp && (
        <div
          data-testid="monthly-comparison-panel"
          className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/70 p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-white flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>Monthly Consumption &amp; Bill Comparison</span>
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Enter last month&apos;s bill to track savings or increases
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 no-print">
            <div>
              <label
                htmlFor="comp-prev-units"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Previous Month Units (kWh)
              </label>
              <input
                id="comp-prev-units"
                type="number"
                min="0"
                step="any"
                value={comparisonInput.previousMonthUnits ?? ''}
                onChange={(e) =>
                  onUpdateComparison({
                    previousMonthUnits: e.target.value === '' ? 0 : Math.max(0, parseFloat(e.target.value) || 0),
                  })
                }
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num"
              />
            </div>
            <div>
              <label
                htmlFor="comp-prev-bill"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Previous Month Bill (BDT ৳)
              </label>
              <input
                id="comp-prev-bill"
                type="number"
                min="0"
                step="any"
                value={comparisonInput.previousMonthBillBdt ?? ''}
                onChange={(e) =>
                  onUpdateComparison({
                    previousMonthBillBdt: e.target.value === '' ? 0 : Math.max(0, parseFloat(e.target.value) || 0),
                  })
                }
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num"
              />
            </div>
          </div>

          {/* Comparison Delta Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Unit Consumption Difference
              </p>
              <p
                className={`mt-1 text-base font-extrabold font-mono-num ${
                  comp.unitDiff > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {comp.unitDiff >= 0 ? '+' : ''}
                {comp.unitDiff.toFixed(2)} kWh
                {comp.unitDiffPercent !== null
                  ? ` (${comp.unitDiffPercent >= 0 ? '+' : ''}${comp.unitDiffPercent.toFixed(1)}%)`
                  : ''}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Previous: {comp.previousUnits} kWh → Current: {comp.currentUnits} kWh
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Monthly Bill Difference
              </p>
              <p
                className={`mt-1 text-base font-extrabold font-mono-num ${
                  comp.billDiffBdt > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {comp.billDiffBdt >= 0 ? '+' : '−'} {fmtTaka(Math.abs(comp.billDiffBdt))}
                {comp.billDiffPercent !== null
                  ? ` (${comp.billDiffPercent >= 0 ? '+' : ''}${comp.billDiffPercent.toFixed(1)}%)`
                  : ''}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Previous: {fmtTaka(comp.previousBillBdt)} → Current: {fmtTaka(comp.currentBillBdt)}
              </p>
            </div>
          </div>

          {/* Visual Monthly Comparison Bar Chart */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Monthly Energy Consumption (kWh)
              </p>
              <div className="space-y-2">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600 dark:text-slate-400">Previous Month</span>
                    <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                      {comp.previousUnits} kWh
                    </span>
                  </div>
                  <div className="h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-slate-400 dark:bg-slate-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, (comp.previousUnits / maxUnitsBar) * 100)}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                      Current Month
                    </span>
                    <span className="font-mono-num font-bold text-emerald-900 dark:text-emerald-200">
                      {comp.currentUnits} kWh
                    </span>
                  </div>
                  <div className="h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, (comp.currentUnits / maxUnitsBar) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Monthly Bill Amount (BDT ৳)
              </p>
              <div className="space-y-2">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600 dark:text-slate-400">Previous Month</span>
                    <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                      {fmtTaka(comp.previousBillBdt)}
                    </span>
                  </div>
                  <div className="h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-slate-400 dark:bg-slate-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, (comp.previousBillBdt / maxBillBar) * 100)}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-[#0B1F3A] dark:text-amber-300">
                      Current Month
                    </span>
                    <span className="font-mono-num font-bold text-[#0B1F3A] dark:text-amber-200">
                      {fmtTaka(comp.currentBillBdt)}
                    </span>
                  </div>
                  <div className="h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0B1F3A] dark:bg-amber-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, (comp.currentBillBdt / maxBillBar) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recommendation */}
      <div className="p-4 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-emerald-200/70 dark:border-emerald-800/50 space-y-1.5">
        <h3 className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
          Recommendation
        </h3>
        <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
          {report.recommendationEn}
        </p>
      </div>
    </section>
  );
}
