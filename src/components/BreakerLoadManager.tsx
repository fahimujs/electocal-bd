import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

interface LoadManagerToolbarProps {
  title: string;
  count: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onAdd: () => void;
  addLabel: string;
  onExportJson: () => void;
  onExportCsv: () => void;
  onImportFile: (fileText: string, fileName: string) => void;
  onClearAll: () => void;
  summaryBadges?: { label: string; value: string; tone?: 'navy' | 'amber' | 'emerald' }[];
}

export function LoadManagerToolbar({
  title,
  count,
  searchQuery,
  onSearchChange,
  onAdd,
  addLabel,
  onExportJson,
  onExportCsv,
  onImportFile,
  onClearAll,
  summaryBadges = [],
}: LoadManagerToolbarProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportFile(reader.result, file.name);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
        <div className="min-w-0">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <span>{title}</span>
            <span className="px-2 py-0.5 rounded-lg bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950 text-[11px] font-mono-num">
              {count}
            </span>
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAdd}
            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{addLabel}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.csv,application/json,text/csv"
            onChange={handleFileChange}
            className="hidden"
            aria-label={`Import ${title} JSON or CSV`}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
          </button>

          <button
            type="button"
            onClick={onExportJson}
            disabled={count === 0}
            className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            disabled={count === 0}
            className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          {count > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[38px] px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/70 text-red-700 dark:text-red-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear All</span>
            </button>
          )}

          {confirmClear && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-red-100 dark:bg-red-950/80 border border-red-300 dark:border-red-800">
              <span className="text-[11px] font-bold text-red-800 dark:text-red-200">
                Clear {count} items?
              </span>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Search + Live Summary Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search loads by name, category, phase, or notes..."
            aria-label={`Search ${title}`}
            className="w-full min-w-0 h-10 pl-9 pr-8 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear load search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {summaryBadges.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {summaryBadges.map((b) => (
              <div
                key={b.label}
                className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-1.5 ${
                  b.tone === 'emerald'
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : b.tone === 'amber'
                    ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                }`}
              >
                <span className="text-[10px] font-semibold uppercase tracking-wide opacity-75">
                  {b.label}:
                </span>
                <span className="font-mono-num font-extrabold">{b.value}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface RowActionsProps {
  itemName: string;
  onDuplicate: () => void;
  onDelete: () => void;
}

export function LoadRowActions({ itemName, onDuplicate, onDelete }: RowActionsProps) {
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => {
            onDelete();
            setConfirming(false);
          }}
          aria-label={`Confirm delete ${itemName}`}
          className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold flex items-center gap-0.5 cursor-pointer"
        >
          <Check className="w-3 h-3" />
          <span>Del</span>
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          aria-label={`Cancel delete ${itemName}`}
          className="px-1.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onDuplicate}
        title={`Duplicate ${itemName}`}
        aria-label={`Duplicate ${itemName}`}
        className="p-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 dark:bg-slate-800 dark:hover:bg-amber-500/20 text-slate-600 dark:text-slate-300 cursor-pointer"
      >
        <Copy className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        title={`Delete ${itemName}`}
        aria-label={`Delete ${itemName}`}
        className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-100 dark:bg-slate-800 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 cursor-pointer"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
