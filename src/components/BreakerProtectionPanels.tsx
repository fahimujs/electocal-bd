import React, { useState } from 'react';
import {
  BookOpen,
  Cable,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  CableCoordinationConfig,
  RccbConfig,
  RccbProtectionMode,
  RccbPurpose,
  RccbTypeCode,
  STANDARD_BREAKER_DATABASE,
  ShortCircuitConfig,
} from '../utils/breakerEngine';
import {
  CableInstallMethodCode,
  CableInsulationType,
  CableTypeMode,
  STANDARD_CABLE_SIZES_MM2,
} from '../utils/cableEngine';
import { ConductorType } from '../types/electrical';

interface BreakerProtectionPanelsProps {
  cableConfig: CableCoordinationConfig;
  onCableConfigChange: (next: CableCoordinationConfig) => void;
  scConfig: ShortCircuitConfig;
  onScConfigChange: (next: ShortCircuitConfig) => void;
  rccbConfig: RccbConfig;
  onRccbConfigChange: (next: RccbConfig) => void;
}

export function BreakerProtectionPanels({
  cableConfig,
  onCableConfigChange,
  scConfig,
  onScConfigChange,
  rccbConfig,
  onRccbConfigChange,
}: BreakerProtectionPanelsProps) {
  const [openPanel, setOpenPanel] = useState<'none' | 'coord' | 'db'>('none');

  const summaryTag = `Cable: ${cableConfig.mode === 'auto' ? 'Auto' : `${cableConfig.manualSizeMm2}mm²`} · RCD: ${
    rccbConfig.protectionMode === 'none'
      ? 'Off'
      : rccbConfig.protectionMode === 'rccb_only'
      ? 'RCCB Only'
      : rccbConfig.purpose === 'fire_300mA'
      ? '300mA'
      : rccbConfig.purpose === 'shock_30mA'
      ? '30mA'
      : '100mA'
  } · Ik: ${scConfig.mode === 'direct' ? `${scConfig.directFaultKA ?? '—'}kA` : `${scConfig.transformerKVA}kVA`}`;

  return (
    <div className="no-print space-y-3">
      {/* Compact Toggle Row */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpenPanel(openPanel === 'coord' ? 'none' : 'coord')}
          aria-expanded={openPanel === 'coord'}
          className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold border flex flex-wrap items-center gap-1.5 cursor-pointer ${
            openPanel === 'coord'
              ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400'
          }`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Cable, RCCB/RCBO & Short-Circuit Settings</span>
          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-mono-num text-slate-600 dark:text-slate-300">
            {summaryTag}
          </span>
          {openPanel === 'coord' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={() => setOpenPanel(openPanel === 'db' ? 'none' : 'db')}
          aria-expanded={openPanel === 'db'}
          className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
            openPanel === 'db'
              ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>IEC Standard Rating Database (60898 / 60947 / 61008)</span>
          {openPanel === 'db' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Coordination Settings Panel */}
      {openPanel === 'coord' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* A. Cable & Breaker Coordination (IB <= In <= Iz) */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-3 min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0B1F3A] dark:text-amber-400">
              <Cable className="w-4 h-4 shrink-0" />
              <span>Cable Coordination (IB ≤ In ≤ Iz)</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Cable Sizing Mode
                </label>
                <select
                  aria-label="Cable sizing mode"
                  value={cableConfig.mode}
                  onChange={(e) =>
                    onCableConfigChange({
                      ...cableConfig,
                      mode: e.target.value as 'auto' | 'manual',
                    })
                  }
                  className="w-full min-w-0 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="auto">Auto-Size Compliant Cable</option>
                  <option value="manual">Verify Installed Cable</option>
                </select>
              </div>

              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Conductor / Insulation
                </label>
                <div className="grid grid-cols-2 gap-1">
                  <select
                    aria-label="Cable conductor"
                    value={cableConfig.conductor}
                    onChange={(e) =>
                      onCableConfigChange({
                        ...cableConfig,
                        conductor: e.target.value as ConductorType,
                      })
                    }
                    className="w-full min-w-0 h-9 px-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="Cu">Cu</option>
                    <option value="Al">Al</option>
                  </select>
                  <select
                    aria-label="Cable insulation"
                    value={cableConfig.insulation}
                    onChange={(e) =>
                      onCableConfigChange({
                        ...cableConfig,
                        insulation: e.target.value as CableInsulationType,
                      })
                    }
                    className="w-full min-w-0 h-9 px-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="XLPE">XLPE</option>
                    <option value="PVC">PVC</option>
                  </select>
                </div>
              </div>

              {cableConfig.mode === 'manual' && (
                <>
                  <div className="min-w-0">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Installed Size (mm²)
                    </label>
                    <select
                      aria-label="Installed cable size mm2"
                      value={cableConfig.manualSizeMm2}
                      onChange={(e) =>
                        onCableConfigChange({
                          ...cableConfig,
                          manualSizeMm2: parseFloat(e.target.value),
                        })
                      }
                      className="w-full min-w-0 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                    >
                      {STANDARD_CABLE_SIZES_MM2.map((sz) => (
                        <option key={sz} value={sz}>
                          {sz} {sz <= 2.5 ? 're' : 'rm'} ({sz} mm²)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Parallel Runs / Phase
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={cableConfig.manualParallelRuns}
                      onChange={(e) =>
                        onCableConfigChange({
                          ...cableConfig,
                          manualParallelRuns: Math.max(1, parseInt(e.target.value, 10) || 1),
                        })
                      }
                      className="w-full min-w-0 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </>
              )}

              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Install Method
                </label>
                <select
                  aria-label="Cable installation method"
                  value={cableConfig.installMethod}
                  onChange={(e) =>
                    onCableConfigChange({
                      ...cableConfig,
                      installMethod: e.target.value as CableInstallMethodCode,
                    })
                  }
                  className="w-full min-w-0 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="tray_perforated">Perforated Tray (E/F)</option>
                  <option value="clipped_direct">Clipped Direct (C)</option>
                  <option value="conduit_wall">Conduit / Trunking (B)</option>
                  <option value="buried_ground">Direct Buried (D)</option>
                </select>
              </div>

              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Cable Type
                </label>
                <select
                  aria-label="Cable core type"
                  value={cableConfig.cableType}
                  onChange={(e) =>
                    onCableConfigChange({
                      ...cableConfig,
                      cableType: e.target.value as CableTypeMode,
                    })
                  }
                  className="w-full min-w-0 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="single_core">Single-Core (1C)</option>
                  <option value="multi_core">Multi-Core (MC)</option>
                </select>
              </div>

              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Length (m) / Ambient (°C)
                </label>
                <div className="grid grid-cols-2 gap-1">
                  <input
                    type="number"
                    min={1}
                    aria-label="Cable one-way length meters"
                    value={cableConfig.oneWayLengthM}
                    onChange={(e) =>
                      onCableConfigChange({
                        ...cableConfig,
                        oneWayLengthM: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full min-w-0 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="number"
                    min={10}
                    max={65}
                    aria-label="Ambient temperature Celsius"
                    value={cableConfig.ambientTempC}
                    onChange={(e) =>
                      onCableConfigChange({
                        ...cableConfig,
                        ambientTempC: parseFloat(e.target.value) || 35,
                      })
                    }
                    className="w-full min-w-0 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Grouping Factor / ΔV%
                </label>
                <div className="grid grid-cols-2 gap-1">
                  <input
                    type="number"
                    step="0.05"
                    min={0.35}
                    max={1}
                    aria-label="Cable grouping factor"
                    value={cableConfig.groupingFactor}
                    onChange={(e) =>
                      onCableConfigChange({
                        ...cableConfig,
                        groupingFactor: parseFloat(e.target.value) || 1,
                      })
                    }
                    className="w-full min-w-0 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="number"
                    step="0.5"
                    min={1}
                    max={10}
                    aria-label="Max voltage drop percent"
                    value={cableConfig.maxVDropPercent}
                    onChange={(e) =>
                      onCableConfigChange({
                        ...cableConfig,
                        maxVDropPercent: parseFloat(e.target.value) || 5,
                      })
                    }
                    className="w-full min-w-0 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* B. RCCB / RCD / RCBO Protection */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-3 min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0B1F3A] dark:text-amber-400">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>RCCB / RCD / RCBO Protection</span>
            </div>

            <div className="space-y-2.5">
              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Residual Current Scheme
                </label>
                <select
                  aria-label="Residual current protection scheme"
                  value={rccbConfig.protectionMode}
                  onChange={(e) =>
                    onRccbConfigChange({
                      ...rccbConfig,
                      protectionMode: e.target.value as RccbProtectionMode,
                    })
                  }
                  className="w-full min-w-0 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="rccb_with_ocpd">RCCB + Upstream MCB/MCCB (Coordinated)</option>
                  <option value="rcbo">RCBO (Combined Overcurrent + RCD)</option>
                  <option value="elr_cbct">ELR + CBCT + Shunt Trip (MCCB/ACB)</option>
                  <option value="rccb_only">RCCB Only (No Upstream OCPD — Unsafe Check)</option>
                  <option value="none">None (Overcurrent Protection Only)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    RCD Type (Waveform)
                  </label>
                  <select
                    aria-label="RCD waveform type"
                    value={rccbConfig.rcdType}
                    onChange={(e) =>
                      onRccbConfigChange({
                        ...rccbConfig,
                        rcdType: e.target.value as RccbTypeCode,
                      })
                    }
                    className="w-full min-w-0 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="auto">Auto by Load Waveform</option>
                    <option value="AC">Type AC (Pure AC)</option>
                    <option value="A">Type A (AC + Pulsating DC)</option>
                    <option value="F">Type F (1Φ Inverter / Mixed Freq)</option>
                    <option value="B">Type B (3Φ VFD / EV / Smooth DC)</option>
                  </select>
                </div>

                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Sensitivity / Purpose
                  </label>
                  <select
                    aria-label="RCD sensitivity and purpose"
                    value={rccbConfig.purpose}
                    onChange={(e) =>
                      onRccbConfigChange({
                        ...rccbConfig,
                        purpose: e.target.value as RccbPurpose,
                        manualSensitivityMA: null,
                      })
                    }
                    className="w-full min-w-0 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="shock_30mA">30 mA — Personal Shock</option>
                    <option value="equipment_100mA">100 mA — Equipment / Sub-Main</option>
                    <option value="fire_300mA">300 mA — Fire Protection / Main DB</option>
                    <option value="special_electronic">100 mA — Special Electronic Loads</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* C. Short-Circuit & Breaking Capacity */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-3 min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0B1F3A] dark:text-amber-400">
              <Zap className="w-4 h-4 shrink-0" />
              <span>Short-Circuit & Breaking Capacity</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2 min-w-0">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Fault Current Source
                </label>
                <select
                  aria-label="Short circuit fault calculation mode"
                  value={scConfig.mode}
                  onChange={(e) =>
                    onScConfigChange({
                      ...scConfig,
                      mode: e.target.value as 'direct' | 'transformer',
                    })
                  }
                  className="w-full min-w-0 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="direct">Direct Prospective Fault Current (kA)</option>
                  <option value="transformer">Calculate from Transformer kVA & %Z</option>
                </select>
              </div>

              {scConfig.mode === 'direct' ? (
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Prospective Fault Ik (kA)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    placeholder="Empty = DATA REQUIRED"
                    aria-label="Prospective fault current kA"
                    value={scConfig.directFaultKA ?? ''}
                    onChange={(e) =>
                      onScConfigChange({
                        ...scConfig,
                        directFaultKA: e.target.value === '' ? null : parseFloat(e.target.value),
                      })
                    }
                    className="w-full min-w-0 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                  />
                </div>
              ) : (
                <>
                  <div className="min-w-0">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Transformer (kVA) / %Z
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      <input
                        type="number"
                        aria-label="Transformer kVA"
                        value={scConfig.transformerKVA}
                        onChange={(e) =>
                          onScConfigChange({
                            ...scConfig,
                            transformerKVA: parseFloat(e.target.value) || 500,
                          })
                        }
                        className="w-full min-w-0 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                      />
                      <input
                        type="number"
                        step="0.1"
                        aria-label="Transformer percent impedance"
                        value={scConfig.transformerImpedancePercent}
                        onChange={(e) =>
                          onScConfigChange({
                            ...scConfig,
                            transformerImpedancePercent: parseFloat(e.target.value) || 5,
                          })
                        }
                        className="w-full min-w-0 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Upstream Fault (MVA)
                    </label>
                    <input
                      type="number"
                      aria-label="Upstream fault MVA"
                      value={scConfig.upstreamFaultMVA}
                      onChange={(e) =>
                        onScConfigChange({
                          ...scConfig,
                          upstreamFaultMVA: parseFloat(e.target.value) || 250,
                        })
                      }
                      className="w-full min-w-0 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </>
              )}

              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Breaker Icu Override (kA)
                </label>
                <input
                  type="number"
                  step="1"
                  min={0}
                  placeholder="Auto"
                  aria-label="Manual breaker Icu kA override"
                  value={scConfig.manualBreakerIcuKA ?? ''}
                  onChange={(e) =>
                    onScConfigChange({
                      ...scConfig,
                      manualBreakerIcuKA: e.target.value === '' ? null : parseFloat(e.target.value),
                    })
                  }
                  className="w-full min-w-0 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Standard Rating Database Panel */}
      {openPanel === 'db' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {[
            {
              title: 'MCB — Miniature Circuit Breakers',
              std: STANDARD_BREAKER_DATABASE.mcb.standard,
              ratings: `${STANDARD_BREAKER_DATABASE.mcb.ratingsA.join(', ')} A`,
              extra: `Curves: ${STANDARD_BREAKER_DATABASE.mcb.curves.join(' / ')} · Icn: ${STANDARD_BREAKER_DATABASE.mcb.standardIcnKA.join(', ')} kA`,
              scope: STANDARD_BREAKER_DATABASE.mcb.standardScopeNote,
              oem: STANDARD_BREAKER_DATABASE.mcb.manufacturerNote,
            },
            {
              title: 'MCCB — Molded Case Circuit Breakers',
              std: STANDARD_BREAKER_DATABASE.mccb.standard,
              ratings: `Frames: ${STANDARD_BREAKER_DATABASE.mccb.framesA.join(', ')} A`,
              extra: `Adjustable Ir: ${STANDARD_BREAKER_DATABASE.mccb.adjustableIrMinRatio}–${STANDARD_BREAKER_DATABASE.mccb.adjustableIrMaxRatio}× Frame · Icu: ${STANDARD_BREAKER_DATABASE.mccb.standardIcuKA.join(', ')} kA`,
              scope: STANDARD_BREAKER_DATABASE.mccb.standardScopeNote,
              oem: STANDARD_BREAKER_DATABASE.mccb.manufacturerNote,
            },
            {
              title: 'ACB — Air Circuit Breakers',
              std: STANDARD_BREAKER_DATABASE.acb.standard,
              ratings: `Frames: ${STANDARD_BREAKER_DATABASE.acb.framesA.join(', ')} A`,
              extra: `Icu: ${STANDARD_BREAKER_DATABASE.acb.standardIcuKA.join(', ')} kA (Draw-out / Fixed, 3P / 4P)`,
              scope: STANDARD_BREAKER_DATABASE.acb.lsigNote,
              oem: STANDARD_BREAKER_DATABASE.acb.manufacturerNote,
            },
            {
              title: 'RCCB & RCBO — Residual Current Devices',
              std: `${STANDARD_BREAKER_DATABASE.rccbRcbo.rccbStandard} | ${STANDARD_BREAKER_DATABASE.rccbRcbo.rcboStandard}`,
              ratings: `RCCB: ${STANDARD_BREAKER_DATABASE.rccbRcbo.rccbRatingsA.join(', ')} A · RCBO: ${STANDARD_BREAKER_DATABASE.rccbRcbo.rcboRatingsA.join(', ')} A`,
              extra: `Types: ${STANDARD_BREAKER_DATABASE.rccbRcbo.types.join(', ')} · IΔn: ${STANDARD_BREAKER_DATABASE.rccbRcbo.sensitivitiesMA.join(', ')} mA`,
              scope: STANDARD_BREAKER_DATABASE.rccbRcbo.standardScopeNote,
              oem: STANDARD_BREAKER_DATABASE.rccbRcbo.manufacturerNote,
            },
          ].map((item) => (
            <div
              key={item.title}
              className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5"
            >
              <div className="font-extrabold text-[#0B1F3A] dark:text-amber-400">{item.title}</div>
              <div className="font-semibold text-slate-700 dark:text-slate-200">{item.std}</div>
              <div className="font-mono-num text-slate-800 dark:text-slate-100">{item.ratings}</div>
              <div className="text-slate-600 dark:text-slate-300">{item.extra}</div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                <strong>IEC Standard Scope:</strong> {item.scope}
              </p>
              <p className="text-amber-800 dark:text-amber-300/90 leading-relaxed">
                <strong>Manufacturer Verification:</strong> {item.oem}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
