import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  Copy,
  Droplets,
  Fan,
  Gauge,
  MoveHorizontal,
  RefreshCw,
  RotateCcw,
  Wind,
} from 'lucide-react';
import { ResultCard } from './ResultCard';
import { SavedCalculation } from '../types/electrical';
import {
  calculateVfdQuickStart,
  VFD_LOAD_PROFILES,
  VfdCommandSource,
  VfdInertiaLevel,
  VfdLoadProfileId,
  VfdQuickStartParamRow,
  VfdSpeedRefSource,
} from '../utils/automationEngine';

interface VfdQuickStartModuleProps {
  onSaveProject: (entry: SavedCalculation) => void;
}

const inputCls =
  'w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500';
const labelCls = 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5';

function ProfileIcon({ id, className }: { id: VfdLoadProfileId; className?: string }) {
  switch (id) {
    case 'centrifugal_pump':
      return <Droplets className={className} />;
    case 'hvac_fan':
      return <Fan className={className} />;
    case 'conveyor':
      return <MoveHorizontal className={className} />;
    case 'compressor':
      return <Wind className={className} />;
    case 'mixer_extruder':
      return <RefreshCw className={className} />;
    case 'crane_hoist':
      return <ArrowUpDown className={className} />;
  }
}

export function VfdQuickStartModule({ onSaveProject }: VfdQuickStartModuleProps) {
  const [loadProfile, setLoadProfile] = useState<VfdLoadProfileId>('centrifugal_pump');
  const [powerUnit, setPowerUnit] = useState<'kW' | 'HP'>('kW');
  const [powerValue, setPowerValue] = useState(15);
  const [ratedVoltageV, setRatedVoltageV] = useState(415);
  const [ratedFreqHz, setRatedFreqHz] = useState(50);
  const [ratedRpm, setRatedRpm] = useState(1455);
  const [nameplateFlcStr, setNameplateFlcStr] = useState('');
  const [loadInertia, setLoadInertia] = useState<VfdInertiaLevel>('medium');
  const [commandSource, setCommandSource] = useState<VfdCommandSource>('two_wire');
  const [speedRefSource, setSpeedRefSource] = useState<VfdSpeedRefSource>('analog_4_20ma');

  // Optional commissioning overrides (blank = auto-calculated from load profile)
  const [minFreqOverride, setMinFreqOverride] = useState('');
  const [maxFreqOverride, setMaxFreqOverride] = useState('');
  const [accelOverride, setAccelOverride] = useState('');
  const [decelOverride, setDecelOverride] = useState('');

  const [paramGroupFilter, setParamGroupFilter] = useState<
    'All' | VfdQuickStartParamRow['group']
  >('All');
  const [sheetCopied, setSheetCopied] = useState(false);

  const motorPowerKw = powerUnit === 'HP' ? powerValue * 0.7457 : powerValue;

  const parseOptionalNum = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  const result = useMemo(
    () =>
      calculateVfdQuickStart({
        loadProfile,
        motorPowerKw,
        ratedVoltageV,
        ratedFreqHz,
        ratedRpm,
        nameplateFlcA: parseOptionalNum(nameplateFlcStr),
        loadInertia,
        commandSource,
        speedRefSource,
        overrideMinFreqHz: parseOptionalNum(minFreqOverride),
        overrideMaxFreqHz: parseOptionalNum(maxFreqOverride),
        overrideAccelSec: parseOptionalNum(accelOverride),
        overrideDecelSec: parseOptionalNum(decelOverride),
      }),
    [
      loadProfile,
      motorPowerKw,
      ratedVoltageV,
      ratedFreqHz,
      ratedRpm,
      nameplateFlcStr,
      loadInertia,
      commandSource,
      speedRefSource,
      minFreqOverride,
      maxFreqOverride,
      accelOverride,
      decelOverride,
    ]
  );

  const handleSelectProfile = (nextId: VfdLoadProfileId) => {
    setLoadProfile(nextId);
    // Clear manual ramp/frequency overrides so the newly chosen load profile applies cleanly
    setMinFreqOverride('');
    setMaxFreqOverride('');
    setAccelOverride('');
    setDecelOverride('');
  };

  const handleResetOverrides = () => {
    setMinFreqOverride('');
    setMaxFreqOverride('');
    setAccelOverride('');
    setDecelOverride('');
    setNameplateFlcStr('');
  };

  const hasCustomOverrides = Boolean(
    minFreqOverride.trim() ||
      maxFreqOverride.trim() ||
      accelOverride.trim() ||
      decelOverride.trim() ||
      nameplateFlcStr.trim()
  );

  const visibleParameters = useMemo(
    () =>
      paramGroupFilter === 'All'
        ? result.parameters
        : result.parameters.filter((row) => row.group === paramGroupFilter),
    [result.parameters, paramGroupFilter]
  );

  const handleCopyParameterSheet = async () => {
    const lines = [
      `VFD Quick Start Commissioning Sheet — ${result.profile.name}`,
      `Motor: ${motorPowerKw.toFixed(2)} kW | ${ratedVoltageV}V 3Φ | ${ratedFreqHz}Hz | ${ratedRpm} RPM | FLA ${result.effectiveMotorFlcA.toFixed(2)}A`,
      `Recommended VFD: ${result.recommendedVfdKw} kW (${result.profile.dutyClass})`,
      '',
      ...result.parameters.map(
        (p) => `[${p.group}] ${p.parameter}: ${p.recommendedValue} — ${p.rationale}`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
    } catch {
      // Clipboard fallback ignored cleanly
    }
    setSheetCopied(true);
    window.setTimeout(() => setSheetCopied(false), 2000);
  };

  // SVG V/f Characteristic Chart geometry
  const vfW = 360;
  const vfH = 180;
  const vfPadL = 42;
  const vfPadR = 18;
  const vfPadT = 16;
  const vfPadB = 30;
  const vfPlotW = vfW - vfPadL - vfPadR;
  const vfPlotH = vfH - vfPadT - vfPadB;
  const vfMaxHz = Math.max(result.baseFreqHz, result.maxFreqHz, 50);
  const vfMaxV = Math.max(ratedVoltageV, 230);

  const mapVfX = (hz: number) => vfPadL + (hz / vfMaxHz) * vfPlotW;
  const mapVfY = (v: number) => vfPadT + vfPlotH - (v / vfMaxV) * vfPlotH;

  const vfPolyline = result.vfCurvePoints
    .map((pt) => `${mapVfX(pt.freqHz).toFixed(1)},${mapVfY(pt.voltageV).toFixed(1)}`)
    .join(' ');

  const linearRefPath = `${mapVfX(0).toFixed(1)},${mapVfY(0).toFixed(1)} ${mapVfX(
    result.baseFreqHz
  ).toFixed(1)},${mapVfY(vfMaxV).toFixed(1)} ${mapVfX(vfMaxHz).toFixed(1)},${mapVfY(vfMaxV).toFixed(
    1
  )}`;

  // SVG Speed Ramp Profile geometry (Accel -> Steady Run -> Decel/Coast)
  const runHoldSec = Math.max(result.accelTimeSec, result.decelTimeSec) * 0.65;
  const totalRampSec = result.accelTimeSec + runHoldSec + result.decelTimeSec;
  const mapRampX = (t: number) => vfPadL + (t / Math.max(1, totalRampSec)) * vfPlotW;
  const mapRampY = (hz: number) => vfPadT + vfPlotH - (hz / vfMaxHz) * vfPlotH;

  const rampPoints = [
    `${mapRampX(0).toFixed(1)},${mapRampY(0).toFixed(1)}`,
    `${mapRampX(result.accelTimeSec).toFixed(1)},${mapRampY(result.maxFreqHz).toFixed(1)}`,
    `${mapRampX(result.accelTimeSec + runHoldSec).toFixed(1)},${mapRampY(result.maxFreqHz).toFixed(
      1
    )}`,
    `${mapRampX(totalRampSec).toFixed(1)},${mapRampY(0).toFixed(1)}`,
  ].join(' ');

  const isCoastStop = result.profile.stopMode.toLowerCase().includes('coast');

  return (
    <div className="space-y-6">
      {/* Step 1: Select Industrial Motor Load Profile */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
              <Gauge className="w-4 h-4 text-amber-500 shrink-0" />
              <span>01. Select Motor Load Profile</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Choose the driven machine to automatically configure V/f curve, overload duty, ramp times, and protection limits.
            </p>
          </div>
          <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {result.profile.torqueCategory} · {result.profile.dutyClass}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {VFD_LOAD_PROFILES.map((prof) => {
            const active = prof.id === loadProfile;
            return (
              <button
                key={prof.id}
                type="button"
                aria-pressed={active}
                data-testid={`vfd-profile-${prof.id}`}
                onClick={() => handleSelectProfile(prof.id)}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                  active
                    ? 'bg-[#0B1F3A] text-white border-[#0B1F3A] dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500 shadow-xs'
                    : 'bg-slate-50/70 dark:bg-slate-800/50 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-amber-400/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-amber-400/20 text-amber-300 dark:bg-slate-950/15 dark:text-slate-950'
                          : 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-amber-400 border border-slate-200/80 dark:border-slate-700'
                      }`}
                    >
                      <ProfileIcon id={prof.id} className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold leading-tight truncate">{prof.name}</p>
                      <p
                        className={`text-[11px] mt-0.5 ${
                          active
                            ? 'text-amber-200 dark:text-slate-900/80'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {prof.torqueCategory} · {prof.vfCurveType}
                      </p>
                    </div>
                  </div>
                </div>
                <p
                  className={`text-xs leading-relaxed ${
                    active ? 'text-slate-200 dark:text-slate-900/90' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {prof.shortNote}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2: Motor Nameplate & Control Setup */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A] dark:text-white">
              02. Motor Nameplate &amp; Control Channel Setup
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Enter nameplate values from the motor tag and select how the VFD receives start/stop and speed commands.
            </p>
          </div>
          {hasCustomOverrides && (
            <button
              type="button"
              onClick={handleResetOverrides}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to Profile Defaults</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Motor Power + Unit Toggle */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="qs-power" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Motor Power ({powerUnit})
              </label>
              <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(['kW', 'HP'] as const).map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => setPowerUnit(unit)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                      powerUnit === unit
                        ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {unit}
                  </button>
                ))}
              </div>
            </div>
            <input
              id="qs-power"
              type="number"
              step="0.5"
              min={0.25}
              value={powerValue}
              onChange={(e) => setPowerValue(Math.max(0.25, Number(e.target.value) || 0.25))}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="qs-voltage" className={labelCls}>
              Motor Rated Voltage (3Φ V)
            </label>
            <select
              id="qs-voltage"
              value={ratedVoltageV}
              onChange={(e) => setRatedVoltageV(Number(e.target.value))}
              className={inputCls}
            >
              <option value={230}>230 V (3Φ Delta)</option>
              <option value={400}>400 V (3Φ IEC)</option>
              <option value={415}>415 V (3Φ Bangladesh)</option>
              <option value={440}>440 V (3Φ Industrial)</option>
            </select>
          </div>

          <div>
            <label htmlFor="qs-freq" className={labelCls}>
              Base Frequency (Hz)
            </label>
            <select
              id="qs-freq"
              value={ratedFreqHz}
              onChange={(e) => setRatedFreqHz(Number(e.target.value))}
              className={inputCls}
            >
              <option value={50}>50 Hz (Bangladesh / IEC)</option>
              <option value={60}>60 Hz</option>
            </select>
          </div>

          <div>
            <label htmlFor="qs-rpm" className={labelCls}>
              Nameplate Speed (RPM)
            </label>
            <input
              id="qs-rpm"
              type="number"
              min={300}
              max={3600}
              value={ratedRpm}
              onChange={(e) => setRatedRpm(Math.max(300, Number(e.target.value) || 1450))}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="qs-flc" className={labelCls}>
              Nameplate FLA (A) — Optional
            </label>
            <input
              id="qs-flc"
              type="number"
              step="0.1"
              min={0}
              value={nameplateFlcStr}
              onChange={(e) => setNameplateFlcStr(e.target.value)}
              placeholder={`Auto: ${result.effectiveMotorFlcA.toFixed(1)} A`}
              className={inputCls}
            />
          </div>

          {/* Load Inertia Segmented Control */}
          <div>
            <span className={labelCls}>Driven Load Inertia</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 h-11">
              {(['low', 'medium', 'high'] as VfdInertiaLevel[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  data-testid={`vfd-inertia-${level}`}
                  onClick={() => setLoadInertia(level)}
                  className={`rounded-lg text-xs font-bold capitalize transition-colors cursor-pointer ${
                    loadInertia === level
                      ? 'bg-[#0B1F3A] text-amber-300 dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="qs-cmd" className={labelCls}>
              Start / Stop Command Source
            </label>
            <select
              id="qs-cmd"
              value={commandSource}
              onChange={(e) => setCommandSource(e.target.value as VfdCommandSource)}
              className={inputCls}
            >
              <option value="two_wire">2-Wire Terminal (DI1 FWD / DI2 REV)</option>
              <option value="three_wire">3-Wire Pushbutton (Start NO / Stop NC)</option>
              <option value="keypad">Local VFD Keypad</option>
              <option value="modbus_485">Modbus RTU (RS-485 PLC)</option>
            </select>
          </div>

          <div>
            <label htmlFor="qs-ref" className={labelCls}>
              Speed Reference Source
            </label>
            <select
              id="qs-ref"
              value={speedRefSource}
              onChange={(e) => setSpeedRefSource(e.target.value as VfdSpeedRefSource)}
              className={inputCls}
            >
              <option value="analog_4_20ma">Analog 4–20 mA (PLC / Sensor)</option>
              <option value="analog_0_10v">Analog 0–10 V DC (Potentiometer)</option>
              <option value="keypad">Local Keypad</option>
              <option value="modbus_485">Modbus RTU (RS-485)</option>
            </select>
          </div>
        </div>

        {/* Fine-Tune Overrides (Optional) */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-3">
            Optional Frequency &amp; Ramp Overrides (leave blank to use calculated load-profile values)
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="qs-fmin" className={labelCls}>
                Min Freq (Hz)
              </label>
              <input
                id="qs-fmin"
                type="number"
                step="0.5"
                min={0}
                max={ratedFreqHz}
                value={minFreqOverride}
                onChange={(e) => setMinFreqOverride(e.target.value)}
                placeholder={`Auto: ${result.minFreqHz.toFixed(1)}`}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="qs-fmax" className={labelCls}>
                Max Freq (Hz)
              </label>
              <input
                id="qs-fmax"
                type="number"
                step="0.5"
                min={5}
                max={120}
                value={maxFreqOverride}
                onChange={(e) => setMaxFreqOverride(e.target.value)}
                placeholder={`Auto: ${result.maxFreqHz.toFixed(1)}`}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="qs-acc" className={labelCls}>
                Accel Time (s)
              </label>
              <input
                id="qs-acc"
                type="number"
                step="0.5"
                min={0.5}
                value={accelOverride}
                onChange={(e) => setAccelOverride(e.target.value)}
                placeholder={`Auto: ${result.accelTimeSec.toFixed(1)}`}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="qs-dec" className={labelCls}>
                Decel Time (s)
              </label>
              <input
                id="qs-dec"
                type="number"
                step="0.5"
                min={0.5}
                value={decelOverride}
                onChange={(e) => setDecelOverride(e.target.value)}
                placeholder={`Auto: ${result.decelTimeSec.toFixed(1)}`}
                className={inputCls}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Safety / Commissioning Alerts (if any) */}
      {result.warnings.length > 0 && (
        <section
          aria-label="VFD Commissioning Safety Notes"
          data-testid="vfd-quickstart-warnings"
          className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/80 dark:border-amber-700/70 p-4 sm:p-5 space-y-2"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Commissioning &amp; Safety Checks ({result.warnings.length})</span>
          </div>
          <ul className="space-y-1.5 text-xs sm:text-sm text-amber-950 dark:text-amber-100 list-disc pl-5">
            {result.warnings.map((w, idx) => (
              <li key={idx} className="leading-relaxed">
                {w}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Dual Visual Engineering Charts: V/f Characteristic & Speed Ramp Profile */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: V/f Characteristic Curve */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                V/f Voltage–Frequency Characteristic
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {result.profile.vfCurveType} · Boost {result.profile.torqueBoostPercent.toFixed(1)}% · Base {result.baseFreqHz} Hz
              </p>
            </div>
            <span className="text-xs font-mono-num font-bold text-amber-600 dark:text-amber-400">
              {result.vfRatio.toFixed(2)} V/Hz
            </span>
          </div>

          <div className="rounded-xl bg-[#0B1F3A] p-3 overflow-x-auto">
            <svg
              viewBox={`0 0 ${vfW} ${vfH}`}
              role="img"
              aria-label={`V/f curve for ${result.profile.name}`}
              className="w-full h-auto max-h-52"
            >
              {/* Grid lines */}
              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y = vfPadT + vfPlotH * (1 - frac);
                return (
                  <g key={frac}>
                    <line
                      x1={vfPadL}
                      y1={y}
                      x2={vfW - vfPadR}
                      y2={y}
                      stroke="rgba(255,255,255,0.1)"
                      strokeWidth="1"
                    />
                    <text
                      x={vfPadL - 6}
                      y={y + 3}
                      textAnchor="end"
                      fill="#94A3B8"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {Math.round(vfMaxV * frac)}V
                    </text>
                  </g>
                );
              })}

              {/* Axes */}
              <line x1={vfPadL} y1={vfPadT} x2={vfPadL} y2={vfPadT + vfPlotH} stroke="#64748B" strokeWidth="1" />
              <line
                x1={vfPadL}
                y1={vfPadT + vfPlotH}
                x2={vfW - vfPadR}
                y2={vfPadT + vfPlotH}
                stroke="#64748B"
                strokeWidth="1"
              />

              {/* Min Freq operating boundary */}
              <line
                x1={mapVfX(result.minFreqHz)}
                y1={vfPadT}
                x2={mapVfX(result.minFreqHz)}
                y2={vfPadT + vfPlotH}
                stroke="#38BDF8"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={mapVfX(result.minFreqHz) + 3}
                y={vfPadT + 10}
                fill="#7DD3FC"
                fontSize="8.5"
                fontFamily="JetBrains Mono, monospace"
              >
                f_min {result.minFreqHz}Hz
              </text>

              {/* Dashed Linear Reference */}
              <polyline
                fill="none"
                stroke="rgba(148,163,184,0.45)"
                strokeDasharray="4 3"
                strokeWidth="1.2"
                points={linearRefPath}
              />

              {/* Active Profile V/f Curve */}
              <polyline
                fill="none"
                stroke="#F59E0B"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={vfPolyline}
              />

              {/* X-axis tick labels */}
              {[0, Math.round(vfMaxHz / 2), vfMaxHz].map((hz) => (
                <text
                  key={hz}
                  x={mapVfX(hz)}
                  y={vfH - 10}
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {hz} Hz
                </text>
              ))}
            </svg>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Amber solid line: selected {result.profile.vfCurveType} curve · Dashed gray line: linear reference · Blue line: min frequency floor.
          </p>
        </div>

        {/* Chart 2: Accel / Run / Decel Speed Ramp */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                Acceleration &amp; Deceleration Ramp Profile
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Stop Mode: {result.profile.stopMode}
              </p>
            </div>
            <span className="text-xs font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
              {result.accelTimeSec.toFixed(1)}s / {result.decelTimeSec.toFixed(1)}s
            </span>
          </div>

          <div className="rounded-xl bg-[#0B1F3A] p-3 overflow-x-auto">
            <svg
              viewBox={`0 0 ${vfW} ${vfH}`}
              role="img"
              aria-label={`Speed ramp profile for ${result.profile.name}`}
              className="w-full h-auto max-h-52"
            >
              {[0.5, 1].map((frac) => {
                const y = vfPadT + vfPlotH * (1 - frac);
                return (
                  <g key={frac}>
                    <line
                      x1={vfPadL}
                      y1={y}
                      x2={vfW - vfPadR}
                      y2={y}
                      stroke="rgba(255,255,255,0.1)"
                      strokeWidth="1"
                    />
                    <text
                      x={vfPadL - 6}
                      y={y + 3}
                      textAnchor="end"
                      fill="#94A3B8"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {Math.round(vfMaxHz * frac)}Hz
                    </text>
                  </g>
                );
              })}

              <line x1={vfPadL} y1={vfPadT} x2={vfPadL} y2={vfPadT + vfPlotH} stroke="#64748B" strokeWidth="1" />
              <line
                x1={vfPadL}
                y1={vfPadT + vfPlotH}
                x2={vfW - vfPadR}
                y2={vfPadT + vfPlotH}
                stroke="#64748B"
                strokeWidth="1"
              />

              {/* Min freq band */}
              <line
                x1={vfPadL}
                y1={mapRampY(result.minFreqHz)}
                x2={vfW - vfPadR}
                y2={mapRampY(result.minFreqHz)}
                stroke="rgba(56,189,248,0.4)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />

              {/* Ramp polyline */}
              <polyline
                fill="none"
                stroke="#10B981"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={rampPoints}
              />

              {/* Segment annotations */}
              <text
                x={mapRampX(result.accelTimeSec * 0.5)}
                y={vfH - 10}
                textAnchor="middle"
                fill="#FCD34D"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                Accel {result.accelTimeSec.toFixed(1)}s
              </text>
              <text
                x={mapRampX(result.accelTimeSec + runHoldSec * 0.5)}
                y={vfH - 10}
                textAnchor="middle"
                fill="#CBD5E1"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                Run ({result.maxFreqHz}Hz)
              </text>
              <text
                x={mapRampX(result.accelTimeSec + runHoldSec + result.decelTimeSec * 0.5)}
                y={vfH - 10}
                textAnchor="middle"
                fill="#6EE7B7"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {isCoastStop ? 'Coast' : `Decel ${result.decelTimeSec.toFixed(1)}s`}
              </text>
            </svg>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Inertia level: <span className="font-semibold capitalize">{loadInertia}</span> · Adjust ramp times upward if Overcurrent (OC) or Overvoltage (OV) trips occur during trial run.
          </p>
        </div>
      </section>

      {/* Step 3: Complete VFD Commissioning Parameter Sheet */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A] dark:text-white">
              03. Recommended VFD Commissioning Parameter Sheet
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Universal quick-start parameters applicable to ABB, Siemens, Schneider, Delta, Yaskawa, and Mitsubishi VFDs.
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopyParameterSheet}
            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 self-start whitespace-nowrap cursor-pointer"
          >
            {sheetCopied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{sheetCopied ? 'Sheet Copied' : 'Copy Parameter Sheet'}</span>
          </button>
        </div>

        {/* Group Filter Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {(
            ['All', 'Motor Nameplate', 'Speed & Ramps', 'Control & Torque', 'I/O & Protection'] as const
          ).map((grp) => (
            <button
              key={grp}
              type="button"
              onClick={() => setParamGroupFilter(grp)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                paramGroupFilter === grp
                  ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {grp}
            </button>
          ))}
        </div>

        {/* Parameter Table */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-xs text-left min-w-[600px]">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Group</th>
                <th className="px-4 py-3">VFD Parameter</th>
                <th className="px-4 py-3">Recommended Setting</th>
                <th className="px-4 py-3">Engineering Basis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleParameters.map((row, idx) => (
                <tr
                  key={`${row.group}-${idx}`}
                  className="bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400 whitespace-nowrap font-medium">
                    {row.group}
                  </td>
                  <td className="px-4 py-2.5 font-bold text-[#0B1F3A] dark:text-white whitespace-nowrap">
                    {row.parameter}
                  </td>
                  <td className="px-4 py-2.5 font-mono-num font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    {row.recommendedValue}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                    {row.rationale}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Summary ResultCard with PDF / Excel / Save Project Export */}
      <ResultCard
        calculatorId="automation"
        calculatorTitle={`VFD Quick Start — ${result.profile.name}`}
        defaultProjectName={`VFD Quick Start (${result.profile.name} ${motorPowerKw.toFixed(1)}kW)`}
        primaryLabel="Quick Start Drive Frame & Control Mode"
        primaryAnswer={`${result.recommendedVfdKw} kW VFD · ${result.profile.controlMode}`}
        statusBadge={{
          text: result.profile.brakingResistorRequired
            ? 'EXTERNAL BRAKING RESISTOR REQUIRED'
            : result.profile.dutyClass.toUpperCase(),
          variant: result.profile.brakingResistorRequired ? 'warn' : 'pass',
        }}
        metrics={[
          {
            label: `Motor FLA (${result.flcSource === 'nameplate' ? 'Nameplate' : 'Est.'})`,
            value: `${result.effectiveMotorFlcA.toFixed(2)} A · ${result.poles}-Pole`,
          },
          {
            label: 'Frequency Limits',
            value: `${result.minFreqHz.toFixed(1)} – ${result.maxFreqHz.toFixed(1)} Hz`,
          },
          {
            label: 'Accel / Decel Ramps',
            value: `${result.accelTimeSec.toFixed(1)} s / ${result.decelTimeSec.toFixed(1)} s`,
          },
          {
            label: 'Thermal OL / Current Limit',
            value: `${result.thermalOverloadA.toFixed(1)} A / ${result.currentLimitA.toFixed(1)} A (${result.currentLimitPercent}%)`,
          },
        ]}
        formulaUsed={result.formulaUsed}
        steps={result.steps}
        recommendationEn={result.recommendationEn}
        recommendationBn=""
        inputsRecord={{
          loadProfile: result.profile.name,
          motorPowerKw: Number(motorPowerKw.toFixed(2)),
          ratedVoltageV,
          ratedFreqHz,
          ratedRpm,
          loadInertia,
          commandSource: result.commandSourceLabel,
          speedRefSource: result.speedRefLabel,
        }}
        extraExportSections={[
          {
            title: `VFD Quick Start Commissioning Parameter Sheet (${result.profile.name})`,
            headers: ['Group', 'Parameter', 'Recommended Value', 'Engineering Basis'],
            rows: result.parameters.map((p) => [
              p.group,
              p.parameter,
              p.recommendedValue,
              p.rationale,
            ]),
          },
        ]}
        onSaveProject={onSaveProject}
      />
    </div>
  );
}
