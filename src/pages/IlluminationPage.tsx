import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Fan,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  Wand2,
} from 'lucide-react';
import { PageId, SavedCalculation } from '../types/electrical';
import {
  DimensionUnit,
  FIXTURE_PRESETS,
  FanUsageProfile,
  FixtureTypeId,
  IlluminationInput,
  REFLECTANCE_PROFILES,
  ROOM_LUX_PRESETS,
  ReflectanceProfileId,
  calculateIlluminationAudit,
  createDefaultIlluminationInput,
  estimateSuggestedUF,
} from '../utils/illuminationEngine';
import { CalculatorShell } from '../components/CalculatorShell';
import { DecimalInput } from '../components/DecimalInput';
import { IlluminationRoomLayout2D } from '../components/IlluminationRoomLayout2D';
import { ResultCard } from '../components/ResultCard';

interface IlluminationPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
}

const FAN_USAGES: FanUsageProfile[] = [
  'Residential',
  'Classroom',
  'Office',
  'Mosque / Hall',
  'Workshop / Industrial',
];

export function IlluminationPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
}: IlluminationPageProps) {
  const [input, setInput] = useState<IlluminationInput>(() => ({
    ...createDefaultIlluminationInput(),
    projectName: '',
  }));
  const [hasCalculated, setHasCalculated] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const report = useMemo(() => calculateIlluminationAudit(input), [input]);

  const updateField = <K extends keyof IlluminationInput>(
    key: K,
    value: IlluminationInput[K]
  ) => {
    setInput((prev) => ({ ...prev, [key]: value }));
  };

  const handleRoomPresetChange = (presetId: string) => {
    const found = ROOM_LUX_PRESETS.find((r) => r.id === presetId);
    if (!found) {
      updateField('roomPresetId', presetId);
      return;
    }
    const wpVal =
      input.dimUnit === 'ft'
        ? Number((found.defaultWorkingPlaneM / 0.3048).toFixed(2))
        : found.defaultWorkingPlaneM;
    setInput((prev) => ({
      ...prev,
      roomPresetId: presetId,
      roomName: found.name,
      targetLux: found.recommendedLux,
      workingPlaneHeightVal: wpVal,
      utilizationFactor: found.defaultUF,
      maintenanceFactor: found.defaultMF,
      overrideRows: null,
      overrideCols: null,
    }));
  };

  const handleFixturePresetChange = (fixtureType: FixtureTypeId) => {
    const found = FIXTURE_PRESETS.find((f) => f.id === fixtureType);
    if (!found) return;
    setInput((prev) => ({
      ...prev,
      fixtureType,
      lampWattageW: found.defaultWatts,
      lumensPerFixture: found.defaultLumens,
      beamAngleDeg: found.defaultBeamAngleDeg,
      overrideRows: null,
      overrideCols: null,
    }));
  };

  const handleUnitToggle = (nextUnit: DimensionUnit) => {
    if (nextUnit === input.dimUnit) return;
    const factor = nextUnit === 'ft' ? 1 / 0.3048 : 0.3048;
    setInput((prev) => ({
      ...prev,
      dimUnit: nextUnit,
      lengthVal: Number((prev.lengthVal * factor).toFixed(2)),
      widthVal: Number((prev.widthVal * factor).toFixed(2)),
      ceilingHeightVal: Number((prev.ceilingHeightVal * factor).toFixed(2)),
      workingPlaneHeightVal: Number((prev.workingPlaneHeightVal * factor).toFixed(2)),
      suspensionDropVal: Number((prev.suspensionDropVal * factor).toFixed(2)),
    }));
  };

  const handleAutoSuggestUF = () => {
    const suggested = estimateSuggestedUF(report.roomIndexK, input.reflectanceProfile);
    updateField('utilizationFactor', suggested);
  };

  const handleCalculate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const fresh = calculateIlluminationAudit(input);
    if (!fresh.isValid) {
      setErrorMsg(fresh.validationErrors.join(' '));
      return;
    }
    setErrorMsg(null);
    setHasCalculated(true);

    onRecordHistory({
      id: `hist_${Date.now()}`,
      name: `${input.roomName} Lighting (${fresh.recommendedFixtures} Nos)`,
      calculatorId: 'illumination',
      calculatorTitle: 'Lighting / Lux & Ceiling Fan',
      createdAt: new Date().toISOString(),
      verificationStatus: fresh.verification.overallStatus,
      summary: `${fresh.areaM2} m² · ${fresh.estimatedAverageLux} Lux · ${fresh.gridCols}×${fresh.gridRows} Grid · ${fresh.totalLightingWatts} W`,
      primaryAnswer: `${fresh.recommendedFixtures} Fixtures (${fresh.estimatedAverageLux} Lux)`,
      inputs: {
        room: input.roomName,
        dimensions: `${input.lengthVal} × ${input.widthVal} × ${input.ceilingHeightVal} ${input.dimUnit}`,
        targetLux: input.targetLux,
        fixtureType: input.fixtureType,
        lumensPerFixture: input.lumensPerFixture,
        UF: input.utilizationFactor,
        MF: input.maintenanceFactor,
      },
      resultSnapshot: {
        formulaUsed: fresh.formulaUsed,
        steps: fresh.steps,
        metrics: [
          { label: 'Fixtures Required', value: `${fresh.recommendedFixtures} Nos (${fresh.gridCols}×${fresh.gridRows})` },
          { label: 'Estimated Avg Lux', value: `${fresh.estimatedAverageLux} Lux` },
          { label: 'Total Lighting Power', value: `${fresh.totalLightingWatts} W (${fresh.powerDensityWPerM2} W/m²)` },
          { label: 'Ceiling Fans (Separate)', value: `${fresh.ceilingFan.recommendedCount} × ${fresh.ceilingFan.recommendedSweepInch}"` },
        ],
        recommendationEn: fresh.recommendationEn,
        recommendationBn: fresh.recommendationBn,
      },
    });
  };

  const handleReset = () => {
    setInput(createDefaultIlluminationInput());
    setErrorMsg(null);
    setHasCalculated(false);
  };

  const selectedRoomPreset = ROOM_LUX_PRESETS.find((r) => r.id === input.roomPresetId);

  return (
    <CalculatorShell
      pageId="illumination"
      iconName="Lightbulb"
      title="Lighting / Lux & Ceiling Fan Design Calculator"
      description="Lumen Method lighting design with Room Index, 2D fixture layout, SHR spacing check, emergency lighting, and ceiling fan sizing."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={errorMsg}
    >
      {/* Input Form */}
      <form
        onSubmit={handleCalculate}
        className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-6"
      >
        {/* Section A: Room Geometry */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-amber-500" />
              <span>1. Room Geometry &amp; Illuminance Target</span>
            </h2>
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              {(['m', 'ft'] as DimensionUnit[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => handleUnitToggle(u)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
                    input.dimUnit === u
                      ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {u === 'm' ? 'Meters (m)' : 'Feet (ft)'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="lux-room-preset"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Room Type Preset (BNBC / CIE Guidance)
              </label>
              <select
                id="lux-room-preset"
                value={input.roomPresetId}
                onChange={(e) => handleRoomPresetChange(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                {ROOM_LUX_PRESETS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.luxRange})
                  </option>
                ))}
              </select>
              {selectedRoomPreset && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {selectedRoomPreset.referenceNote}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="lux-room-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Room Label
              </label>
              <input
                id="lux-room-name"
                type="text"
                value={input.roomName}
                onChange={(e) => updateField('roomName', e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="lux-target"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Target Illuminance E (Lux)
              </label>
              <input
                id="lux-target"
                type="number"
                min={20}
                max={3000}
                step="any"
                value={input.targetLux}
                onChange={(e) => updateField('targetLux', parseFloat(e.target.value) || 0)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="lux-length"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Room Length L ({input.dimUnit})
              </label>
              <input
                id="lux-length"
                type="number"
                step="any"
                value={input.lengthVal}
                onChange={(e) => {
                  updateField('lengthVal', parseFloat(e.target.value) || 0);
                  updateField('overrideRows', null);
                  updateField('overrideCols', null);
                }}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="lux-width"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Room Width W ({input.dimUnit})
              </label>
              <input
                id="lux-width"
                type="number"
                step="any"
                value={input.widthVal}
                onChange={(e) => {
                  updateField('widthVal', parseFloat(e.target.value) || 0);
                  updateField('overrideRows', null);
                  updateField('overrideCols', null);
                }}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="lux-height"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Ceiling Height H ({input.dimUnit})
              </label>
              <input
                id="lux-height"
                type="number"
                step="any"
                value={input.ceilingHeightVal}
                onChange={(e) => updateField('ceilingHeightVal', parseFloat(e.target.value) || 0)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="lux-wp"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Working Plane Height ({input.dimUnit})
              </label>
              <input
                id="lux-wp"
                type="number"
                step="0.05"
                value={input.workingPlaneHeightVal}
                onChange={(e) =>
                  updateField('workingPlaneHeightVal', parseFloat(e.target.value) || 0)
                }
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Section B: Luminaire & Photometric Parameters */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
            2. Luminaire Specification, Reflectance &amp; Design Factors (UF / MF)
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="lux-fixture-type"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Fixture / Luminaire Type
              </label>
              <select
                id="lux-fixture-type"
                value={input.fixtureType}
                onChange={(e) => handleFixturePresetChange(e.target.value as FixtureTypeId)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                {FIXTURE_PRESETS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label} ({f.defaultLumens} lm)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="lux-watts"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Fixture Wattage (W)
              </label>
              <input
                id="lux-watts"
                type="number"
                step="any"
                value={input.lampWattageW}
                onChange={(e) => updateField('lampWattageW', parseFloat(e.target.value) || 0)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="lux-lumens"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Lumens per Fixture (lm)
              </label>
              <input
                id="lux-lumens"
                type="number"
                step="any"
                value={input.lumensPerFixture}
                onChange={(e) => updateField('lumensPerFixture', parseFloat(e.target.value) || 0)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="lux-reflectance"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Room Surface Reflectance (Ceiling / Wall / Floor)
              </label>
              <select
                id="lux-reflectance"
                value={input.reflectanceProfile}
                onChange={(e) =>
                  updateField('reflectanceProfile', e.target.value as ReflectanceProfileId)
                }
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                {REFLECTANCE_PROFILES.map((rp) => (
                  <option key={rp.id} value={rp.id}>
                    {rp.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="lux-uf"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Utilization Factor (UF)
                </label>
                <button
                  type="button"
                  onClick={handleAutoSuggestUF}
                  className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Wand2 className="w-3 h-3" />
                  <span>Auto ({report.suggestedUF})</span>
                </button>
              </div>
              <DecimalInput
                id="lux-uf"
                min={0.1}
                max={1.0}
                value={input.utilizationFactor}
                onChange={(val) => updateField('utilizationFactor', val)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="lux-mf"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Maintenance Factor (MF)
              </label>
              <DecimalInput
                id="lux-mf"
                min={0.1}
                max={1.0}
                value={input.maintenanceFactor}
                onChange={(val) => updateField('maintenanceFactor', val)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Section C: Emergency Lighting & Separate Ceiling Fan Options */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Emergency Lighting Option */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={input.includeEmergencyLighting}
                onChange={(e) => updateField('includeEmergencyLighting', e.target.checked)}
                className="w-4 h-4 rounded accent-[#0B1F3A]"
              />
              <span className="text-xs font-bold text-[#0B1F3A] dark:text-white flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                <span>Include Emergency / IPS Backup Lighting Allocation</span>
              </span>
            </label>

            {input.includeEmergencyLighting && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label
                    htmlFor="lux-em-pct"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Emergency Circuit Share (%)
                  </label>
                  <input
                    id="lux-em-pct"
                    type="number"
                    min={10}
                    max={100}
                    value={input.emergencyCoveragePercent}
                    onChange={(e) =>
                      updateField('emergencyCoveragePercent', parseFloat(e.target.value) || 20)
                    }
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lux-em-hrs"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Backup Duration (Hours)
                  </label>
                  <input
                    id="lux-em-hrs"
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={8}
                    value={input.emergencyBackupHours}
                    onChange={(e) =>
                      updateField('emergencyBackupHours', parseFloat(e.target.value) || 1.5)
                    }
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Separate Ceiling Fan Parameters */}
          <div className="p-4 rounded-xl bg-sky-50/60 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-800/50 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0B1F3A] dark:text-sky-200 flex items-center gap-1.5">
                <Fan className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>Separate Ceiling Fan Sizing (Airflow &amp; Geometry)</span>
              </span>
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={input.preferBldcFan}
                  onChange={(e) => updateField('preferBldcFan', e.target.checked)}
                  className="w-3.5 h-3.5 accent-sky-600"
                />
                <span>BLDC (~32W)</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="fan-usage"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                >
                  Room Usage Profile
                </label>
                <select
                  id="fan-usage"
                  value={input.fanUsage}
                  onChange={(e) => updateField('fanUsage', e.target.value as FanUsageProfile)}
                  className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                >
                  {FAN_USAGES.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="fan-sweep"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                >
                  Blade Sweep Size
                </label>
                <select
                  id="fan-sweep"
                  value={String(input.customFanSweepInch ?? 'auto')}
                  onChange={(e) => {
                    const v = e.target.value;
                    updateField(
                      'customFanSweepInch',
                      v === 'auto' ? 'auto' : (Number(v) as 48 | 52 | 56)
                    );
                  }}
                  className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                >
                  <option value="auto">Auto by Room Geometry</option>
                  <option value="48">48&quot; (1200 mm)</option>
                  <option value="52">52&quot; (1320 mm)</option>
                  <option value="56">56&quot; (1400 mm)</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <Calculator className="w-4 h-4" />
            <span>Calculate Lighting &amp; Layout</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
        </div>
      </form>

      {/* Results Area */}
      {hasCalculated && report.isValid && (
        <div className="space-y-6">
          {/* Warnings Banner if SHR or Height issues exist */}
          {report.warnings.length > 0 && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/70 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Engineering Review Notes ({report.warnings.length})</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-xs text-amber-900/90 dark:text-amber-200/90">
                {report.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Fixture Count & Layout Option Chooser (Exact Minimum vs Optional Symmetrical Grid) */}
          <div
            data-testid="lux-layout-choice"
            className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-sm space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                Choose Fixture Layout — Exact Required: {report.exactFixturesRequired} →{' '}
                {report.minFixturesRequired} Minimum Fixtures ({report.totalLumensRequired.toLocaleString()} lm required)
              </p>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Symmetrical grid is optional — never forced
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  setInput((prev) => ({
                    ...prev,
                    layoutMode: 'exact_min',
                    overrideRows: null,
                    overrideCols: null,
                  }))
                }
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  report.layoutMode === 'exact_min' && !input.overrideRows && !input.overrideCols
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 dark:border-emerald-500'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                }`}
              >
                <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                  Exact Minimum: {report.exactMinOption.fixtureCount} Fixtures ({report.exactMinOption.rows}×{report.exactMinOption.cols})
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 font-mono-num">
                  Achieved Avg Lux: ~{report.exactMinOption.achievedLux} lx (Target {report.targetLux} lx)
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  setInput((prev) => ({
                    ...prev,
                    layoutMode: 'symmetrical_grid',
                    overrideRows: null,
                    overrideCols: null,
                  }))
                }
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  report.layoutMode === 'symmetrical_grid' && !input.overrideRows && !input.overrideCols
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 dark:border-emerald-500'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                }`}
              >
                <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                  Optional Symmetrical Grid: {report.symmetricalOption.fixtureCount} Fixtures ({report.symmetricalOption.rows}×{report.symmetricalOption.cols})
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 font-mono-num">
                  Achieved Avg Lux: ~{report.symmetricalOption.achievedLux} lx (Target {report.targetLux} lx)
                </p>
              </button>
            </div>
          </div>

          {/* Primary Emerald-Green Result Card */}
          <ResultCard
            calculatorId="illumination"
            calculatorTitle="Lighting / Lux Design (Lumen Method)"
            defaultProjectName={`${input.roomName} (${report.recommendedFixtures} Fixtures · ${report.estimatedAverageLux} lx)`}
            primaryLabel={
              report.layoutMode === 'symmetrical_grid'
                ? `Symmetrical Lighting Grid (${report.gridRows} × ${report.gridCols})`
                : `Exact Minimum Lighting Layout (${report.gridRows} × ${report.gridCols})`
            }
            primaryAnswer={`${report.recommendedFixtures} Fixtures  ·  ~${report.estimatedAverageLux} Lux`}
            metrics={[
              { label: 'Total Required Lumens', value: `${report.totalLumensRequired.toLocaleString()} lm` },
              { label: 'Exact vs Chosen Fixtures', value: `${report.exactFixturesRequired} → ${report.minFixturesRequired} min (Chosen: ${report.recommendedFixtures})` },
              { label: 'Room Area & Index (K)', value: `${report.areaM2} m² (K = ${report.roomIndexK})` },
              { label: 'Fixture Spacing (Sx × Sy)', value: `${report.spacingX_m} m × ${report.spacingY_m} m` },
              { label: 'SHR Check (Actual / Max)', value: `${report.actualSHR} / ${report.maxRecommendedSHR} (${report.shrStatus})` },
              { label: 'Total Lighting Load', value: `${report.totalLightingWatts} W (${report.powerDensityWPerM2} W/m²)` },
              { label: 'Luminous Efficacy', value: `${report.luminousEfficacyLmPerW} lm/W` },
              {
                label: 'Ceiling Fan (Separate)',
                value: `${report.ceilingFan.recommendedCount} × ${report.ceilingFan.recommendedSweepInch}" (${report.ceilingFan.totalFanWatts} W)`,
              },
            ]}
            formulaUsed={report.formulaUsed}
            steps={report.steps}
            recommendationEn={report.recommendationEn}
            recommendationBn={report.recommendationBn}
            inputsRecord={{
              roomName: input.roomName,
              dimensions: `${report.lengthM}m × ${report.widthM}m × ${report.ceilingHeightM}m`,
              workingPlaneM: report.workingPlaneHeightM,
              targetLux: report.targetLux,
              fixtureType: input.fixtureType,
              wattsPerFixture: report.lampWattageW,
              lumensPerFixture: report.lumensPerFixture,
              UF: report.utilizationFactor,
              MF: report.maintenanceFactor,
            }}
            verification={report.verification}
            extraExportSections={[
              {
                title: 'Ceiling Fan Recommendation',
                headers: ['Parameter', 'Recommended Value', 'Engineering Basis'],
                rows: [
                  [
                    'Fan Quantity & Grid',
                    `${report.ceilingFan.recommendedCount} Nos (${report.ceilingFan.gridCols}×${report.ceilingFan.gridRows})`,
                    'Room geometry & airflow coverage (separate from lighting)',
                  ],
                  [
                    'Recommended Blade Sweep',
                    `${report.ceilingFan.recommendedSweepInch}"`,
                    `Usage profile: ${input.fanUsage}`,
                  ],
                  [
                    'Estimated Airflow',
                    `${report.ceilingFan.totalAirflowCfm} CFM (Target ${report.ceilingFan.targetAirflowCfm} CFM)`,
                    'Airflow estimation — verify catalog CFM',
                  ],
                  [
                    'Blade Clearance Check',
                    `${report.ceilingFan.clearanceHeightM} m (${report.ceilingFan.clearanceStatus})`,
                    'Minimum safe floor-to-blade clearance check',
                  ],
                  [
                    'Estimated Fan Load',
                    `${report.ceilingFan.totalFanWatts} W (${report.ceilingFan.estimatedFanWattsEach} W each)`,
                    input.preferBldcFan ? 'BLDC energy-efficient fan' : 'Conventional AC induction fan',
                  ],
                ],
              },
            ]}
            onSaveProject={onSaveProject}
          />

          {/* Interactive 2D Room Layout & Heatmap */}
          <IlluminationRoomLayout2D
            report={report}
            overrideRows={input.overrideRows ?? null}
            overrideCols={input.overrideCols ?? null}
            onChangeGridOverride={(rows, cols) => {
              setInput((prev) => ({
                ...prev,
                overrideRows: rows,
                overrideCols: cols,
              }));
            }}
          />

          {/* Separate Ceiling Fan Recommendation Card */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800/70 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Fan className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                    Separate Ceiling Fan Sizing Recommendation
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Calculated independently from lighting using room dimensions, ceiling height, and airflow coverage
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                  report.ceilingFan.clearanceStatus === 'FAIL'
                    ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                    : report.ceilingFan.clearanceStatus === 'WARNING'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                }`}
              >
                Clearance: {report.ceilingFan.clearanceHeightM} m ({report.ceilingFan.clearanceStatus})
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/60">
                <p className="text-xs text-slate-500 dark:text-slate-400">Recommended Fans</p>
                <p className="mt-1 text-lg font-extrabold font-mono-num text-[#0B1F3A] dark:text-white">
                  {report.ceilingFan.recommendedCount} × {report.ceilingFan.recommendedSweepInch}&quot;
                </p>
                <p className="text-[11px] text-slate-500">
                  Grid: {report.ceilingFan.gridCols} × {report.ceilingFan.gridRows}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/60">
                <p className="text-xs text-slate-500 dark:text-slate-400">Fan Spacing (Center-to-Center)</p>
                <p className="mt-1 text-lg font-extrabold font-mono-num text-[#0B1F3A] dark:text-white">
                  {report.ceilingFan.spacingX_m}m × {report.ceilingFan.spacingY_m}m
                </p>
                <p className="text-[11px] text-slate-500">Check light-blade strobing clearance</p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/60">
                <p className="text-xs text-slate-500 dark:text-slate-400">Estimated Total Airflow</p>
                <p className="mt-1 text-lg font-extrabold font-mono-num text-[#0B1F3A] dark:text-white">
                  {report.ceilingFan.totalAirflowCfm.toLocaleString()} CFM
                </p>
                <p className="text-[11px] text-slate-500">
                  Target: {report.ceilingFan.targetAirflowCfm.toLocaleString()} CFM
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/60">
                <p className="text-xs text-slate-500 dark:text-slate-400">Total Fan Power</p>
                <p className="mt-1 text-lg font-extrabold font-mono-num text-[#0B1F3A] dark:text-white">
                  {report.ceilingFan.totalFanWatts} W
                </p>
                <p className="text-[11px] text-slate-500">
                  {report.ceilingFan.estimatedFanWattsEach} W each ({input.preferBldcFan ? 'BLDC' : 'AC'})
                </p>
              </div>
            </div>

            <div className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              <p>{report.ceilingFan.rationaleEn}</p>
              <p className="text-[11px] text-amber-800 dark:text-amber-300 pt-1">
                Note: {report.ceilingFan.disclaimerNote}
              </p>
            </div>
          </section>
        </div>
      )}
    </CalculatorShell>
  );
}
