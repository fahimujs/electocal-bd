import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Info,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  VerificationStatus,
  VerificationSummary,
} from '../utils/electricalCore';

interface EngineeringVerificationPanelProps {
  summary: VerificationSummary;
  title?: string;
}

export function getStatusBadgeClasses(status: VerificationStatus): string {
  switch (status) {
    case 'PASS':
      return 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700';
    case 'WARNING':
      return 'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700';
    case 'FAIL':
      return 'bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-200 border-red-300 dark:border-red-700';
    case 'DATA REQUIRED':
      return 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-600';
    case 'PRELIMINARY':
      return 'bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200 border-blue-300 dark:border-blue-700';
    case 'REQUIRES ENGINEER VERIFICATION':
    default:
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-400/80 dark:border-amber-700';
  }
}

function StatusIcon({ status }: { status: VerificationStatus }) {
  if (status === 'PASS') return <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />;
  if (status === 'FAIL') return <XCircle className="w-3.5 h-3.5 shrink-0" />;
  if (status === 'WARNING') return <AlertTriangle className="w-3.5 h-3.5 shrink-0" />;
  if (status === 'REQUIRES ENGINEER VERIFICATION') return <ShieldAlert className="w-3.5 h-3.5 shrink-0" />;
  return <Info className="w-3.5 h-3.5 shrink-0" />;
}

export function EngineeringVerificationPanel({
  summary,
  title = 'Engineering Verification & Basis',
}: EngineeringVerificationPanelProps) {
  return (
    <div
      data-testid="engineering-verification-panel"
      className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200/90 dark:border-emerald-800/70 p-4 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
        <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-white flex items-center gap-1.5">
          <ClipboardCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <span>{title}</span>
        </h3>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${getStatusBadgeClasses(
            summary.overallStatus
          )}`}
        >
          <StatusIcon status={summary.overallStatus} />
          <span>Overall: {summary.overallStatus}</span>
        </span>
      </div>

      {/* Individual Check Rows */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {summary.checks.map((chk) => (
          <div
            key={chk.id}
            className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-1"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {chk.label}
              </p>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap shrink-0 ${getStatusBadgeClasses(
                  chk.status
                )}`}
              >
                <StatusIcon status={chk.status} />
                <span>{chk.status}</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {chk.detail}
            </p>
            <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              Basis: {chk.layer}
              {chk.reference ? ` · ${chk.reference}` : ''}
            </p>
          </div>
        ))}
      </div>

      {/* Assumptions, Limitations & References */}
      {(summary.assumptions.length > 0 ||
        summary.limitations.length > 0 ||
        summary.references.length > 0) && (
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px] text-slate-600 dark:text-slate-300">
          {summary.assumptions.length > 0 && (
            <div>
              <p className="font-bold text-slate-800 dark:text-slate-200 mb-1">
                Engineering Assumptions
              </p>
              <ul className="space-y-0.5 list-disc pl-3.5">
                {summary.assumptions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          )}
          {summary.limitations.length > 0 && (
            <div>
              <p className="font-bold text-amber-800 dark:text-amber-300 mb-1">
                Limitations &amp; Field Checks
              </p>
              <ul className="space-y-0.5 list-disc pl-3.5">
                {summary.limitations.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </div>
          )}
          {summary.references.length > 0 && (
            <div>
              <p className="font-bold text-[#0B1F3A] dark:text-slate-200 mb-1">
                Reference / Standard Source
              </p>
              <ul className="space-y-0.5 list-disc pl-3.5">
                {summary.references.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
