import React, { useMemo, useState } from 'react';
import { Eye, Fan, Flame, Grid3X3, RotateCcw, Sliders } from 'lucide-react';
import type { IlluminationReport } from '../utils/illuminationEngine';

interface IlluminationRoomLayout2DProps {
  report: IlluminationReport;
  overrideRows: number | null;
  overrideCols: number | null;
  onChangeGridOverride: (rows: number | null, cols: number | null) => void;
}

function luxToHeatColor(ratio: number): string {
  // Smooth, readable preliminary heatmap scale relative to target Lux
  if (ratio < 0.65) return 'rgba(59, 130, 246, 0.34)'; // low (blue)
  if (ratio < 0.85) return 'rgba(14, 165, 233, 0.34)'; // slightly below target (cyan)
  if (ratio < 1.15) return 'rgba(16, 185, 129, 0.36)'; // near target (emerald)
  if (ratio < 1.45) return 'rgba(245, 158, 11, 0.38)'; // bright (amber)
  return 'rgba(239, 68, 68, 0.36)'; // high concentration (red)
}

export function IlluminationRoomLayout2D({
  report,
  overrideRows,
  overrideCols,
  onChangeGridOverride,
}: IlluminationRoomLayout2DProps) {
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showSpacing, setShowSpacing] = useState(true);
  const [showFans, setShowFans] = useState(true);
  const [selectedFixtureId, setSelectedFixtureId] = useState<string | null>(null);

  // Compute responsive SVG coordinate mapping keeping exact room aspect ratio
  const svgLayout = useMemo(() => {
    const padLeft = 64;
    const padRight = 36;
    const padTop = 48;
    const padBottom = 52;
    const maxDrawW = 560;
    const maxDrawH = 340;

    const L = Math.max(report.lengthM, 0.5);
    const W = Math.max(report.widthM, 0.5);
    const scale = Math.min(maxDrawW / L, maxDrawH / W);

    const drawW = L * scale;
    const drawH = W * scale;
    const totalW = drawW + padLeft + padRight;
    const totalH = drawH + padTop + padBottom;

    return {
      padLeft,
      padTop,
      drawW,
      drawH,
      totalW,
      totalH,
      scale,
      toX: (xm: number) => padLeft + (xm / L) * drawW,
      toY: (ym: number) => padTop + (ym / W) * drawH,
    };
  }, [report.lengthM, report.widthM]);

  const fanCoords = useMemo(() => {
    const { gridRows, gridCols } = report.ceilingFan;
    const list: { id: string; xM: number; yM: number }[] = [];
    const sx = report.lengthM / Math.max(gridCols, 1);
    const sy = report.widthM / Math.max(gridRows, 1);
    let idx = 1;
    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        list.push({
          id: `FAN-${idx++}`,
          xM: sx * (c + 0.5),
          yM: sy * (r + 0.5),
        });
      }
    }
    return list;
  }, [report.ceilingFan, report.lengthM, report.widthM]);

  const selectedFixture = useMemo(
    () => report.fixtures.find((f) => f.id === selectedFixtureId) ?? null,
    [report.fixtures, selectedFixtureId]
  );

  // Determine heatmap cell dimensions from preliminaryLuxGrid
  const gridMeta = useMemo(() => {
    if (report.preliminaryLuxGrid.length === 0) return { cols: 1, rows: 1 };
    const maxC = Math.max(...report.preliminaryLuxGrid.map((c) => c.col)) + 1;
    const maxR = Math.max(...report.preliminaryLuxGrid.map((c) => c.row)) + 1;
    return { cols: maxC, rows: maxR };
  }, [report.preliminaryLuxGrid]);

  const formatDim = (meters: number) => {
    if (report.dimUnit === 'ft') {
      return `${(meters / 0.3048).toFixed(2)} ft (${meters.toFixed(2)} m)`;
    }
    return `${meters.toFixed(2)} m`;
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-sm space-y-4">
      {/* Header & Interactive Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
            <Grid3X3 className="w-4 h-4 text-amber-500" />
            <span>Interactive 2D Room Lighting Layout &amp; Preliminary Lux Map</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {report.gridCols} cols × {report.gridRows} rows = {report.recommendedFixtures} fixtures ·
            Spacing Sx = {report.spacingX_m} m, Sy = {report.spacingY_m} m · SHR = {report.actualSHR}{' '}
            (max {report.maxRecommendedSHR})
          </p>
        </div>

        {/* Layer Toggles & Grid Stepper */}
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 border cursor-pointer transition-colors ${
              showHeatmap
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-700 dark:text-emerald-300'
                : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Lux Heatmap</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSpacing((v) => !v)}
            className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 border cursor-pointer transition-colors ${
              showSpacing
                ? 'bg-slate-900 border-slate-900 text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Spacing</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFans((v) => !v)}
            className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 border cursor-pointer transition-colors ${
              showFans
                ? 'bg-sky-50 border-sky-300 text-sky-800 dark:bg-sky-950/50 dark:border-sky-700 dark:text-sky-300'
                : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            <Fan className="w-3.5 h-3.5" />
            <span>Fans ({report.ceilingFan.recommendedCount})</span>
          </button>
        </div>
      </div>

      {/* Interactive Rows / Cols Adjustment Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-[#0B1F3A] dark:text-slate-200 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-amber-500" />
            <span>Adjust Fixture Grid:</span>
          </span>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 dark:text-slate-400">Cols (along L):</span>
            <button
              type="button"
              onClick={() =>
                onChangeGridOverride(
                  overrideRows ?? report.gridRows,
                  Math.max(1, (overrideCols ?? report.gridCols) - 1)
                )
              }
              aria-label="Decrease fixture columns"
              className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-bold cursor-pointer"
            >
              -
            </button>
            <span className="w-6 text-center font-mono-num font-bold text-slate-900 dark:text-white">
              {report.gridCols}
            </span>
            <button
              type="button"
              onClick={() =>
                onChangeGridOverride(
                  overrideRows ?? report.gridRows,
                  Math.min(16, (overrideCols ?? report.gridCols) + 1)
                )
              }
              aria-label="Increase fixture columns"
              className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-bold cursor-pointer"
            >
              +
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 dark:text-slate-400">Rows (along W):</span>
            <button
              type="button"
              onClick={() =>
                onChangeGridOverride(
                  Math.max(1, (overrideRows ?? report.gridRows) - 1),
                  overrideCols ?? report.gridCols
                )
              }
              aria-label="Decrease fixture rows"
              className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-bold cursor-pointer"
            >
              -
            </button>
            <span className="w-6 text-center font-mono-num font-bold text-slate-900 dark:text-white">
              {report.gridRows}
            </span>
            <button
              type="button"
              onClick={() =>
                onChangeGridOverride(
                  Math.min(16, (overrideRows ?? report.gridRows) + 1),
                  overrideCols ?? report.gridCols
                )
              }
              aria-label="Increase fixture rows"
              className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-bold cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        {(overrideRows !== null || overrideCols !== null) && (
          <button
            type="button"
            onClick={() => onChangeGridOverride(null, null)}
            className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 font-semibold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Auto Grid</span>
          </button>
        )}
      </div>

      {/* SVG 2D Room Plan */}
      <div className="w-full overflow-x-auto rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2">
        <svg
          viewBox={`0 0 ${svgLayout.totalW} ${svgLayout.totalH}`}
          role="img"
          aria-label={`2D room lighting layout ${report.lengthM}m by ${report.widthM}m with ${report.recommendedFixtures} fixtures`}
          className="w-full max-w-[680px] h-auto mx-auto block"
        >
          {/* Room Floor Fill */}
          <rect
            x={svgLayout.padLeft}
            y={svgLayout.padTop}
            width={svgLayout.drawW}
            height={svgLayout.drawH}
            fill="#ffffff"
            className="dark:fill-slate-900"
            stroke="#0B1F3A"
            strokeWidth={2.5}
            rx={2}
          />

          {/* Preliminary Lux Heatmap Overlay */}
          {showHeatmap &&
            report.preliminaryLuxGrid.map((cell) => {
              const cw = svgLayout.drawW / gridMeta.cols;
              const ch = svgLayout.drawH / gridMeta.rows;
              return (
                <rect
                  key={`heat-${cell.row}-${cell.col}`}
                  x={svgLayout.padLeft + cell.col * cw}
                  y={svgLayout.padTop + cell.row * ch}
                  width={cw + 0.4}
                  height={ch + 0.4}
                  fill={luxToHeatColor(cell.relativeRatio)}
                >
                  <title>{`Preliminary ~${cell.estimatedLux} Lux (x=${cell.xMeters}m, y=${cell.yMeters}m)`}</title>
                </rect>
              );
            })}

          {/* Room Outer Border Redraw crisp */}
          <rect
            x={svgLayout.padLeft}
            y={svgLayout.padTop}
            width={svgLayout.drawW}
            height={svgLayout.drawH}
            fill="none"
            stroke="#0B1F3A"
            strokeWidth={2.5}
          />

          {/* Length Dimension Line (Top) */}
          <line
            x1={svgLayout.padLeft}
            y1={svgLayout.padTop - 16}
            x2={svgLayout.padLeft + svgLayout.drawW}
            y2={svgLayout.padTop - 16}
            stroke="#475569"
            strokeWidth={1.2}
          />
          <line
            x1={svgLayout.padLeft}
            y1={svgLayout.padTop - 22}
            x2={svgLayout.padLeft}
            y2={svgLayout.padTop - 10}
            stroke="#475569"
            strokeWidth={1.2}
          />
          <line
            x1={svgLayout.padLeft + svgLayout.drawW}
            y1={svgLayout.padTop - 22}
            x2={svgLayout.padLeft + svgLayout.drawW}
            y2={svgLayout.padTop - 10}
            stroke="#475569"
            strokeWidth={1.2}
          />
          <text
            x={svgLayout.padLeft + svgLayout.drawW / 2}
            y={svgLayout.padTop - 22}
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill="#0B1F3A"
            className="dark:fill-slate-200"
          >
            Length L = {formatDim(report.lengthM)}
          </text>

          {/* Width Dimension Line (Left) */}
          <line
            x1={svgLayout.padLeft - 16}
            y1={svgLayout.padTop}
            x2={svgLayout.padLeft - 16}
            y2={svgLayout.padTop + svgLayout.drawH}
            stroke="#475569"
            strokeWidth={1.2}
          />
          <line
            x1={svgLayout.padLeft - 22}
            y1={svgLayout.padTop}
            x2={svgLayout.padLeft - 10}
            y2={svgLayout.padTop}
            stroke="#475569"
            strokeWidth={1.2}
          />
          <line
            x1={svgLayout.padLeft - 22}
            y1={svgLayout.padTop + svgLayout.drawH}
            x2={svgLayout.padLeft - 10}
            y2={svgLayout.padTop + svgLayout.drawH}
            stroke="#475569"
            strokeWidth={1.2}
          />
          <text
            x={svgLayout.padLeft - 26}
            y={svgLayout.padTop + svgLayout.drawH / 2}
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill="#0B1F3A"
            className="dark:fill-slate-200"
            transform={`rotate(-90, ${svgLayout.padLeft - 26}, ${
              svgLayout.padTop + svgLayout.drawH / 2
            })`}
          >
            Width W = {formatDim(report.widthM)}
          </text>

          {/* Spacing Guide Lines (Wall offset & Sx / Sy) */}
          {showSpacing && report.fixtures.length > 0 && (
            <g opacity={0.85}>
              {/* Wall Offset X */}
              <line
                x1={svgLayout.padLeft}
                y1={svgLayout.toY(report.fixtures[0].yMeters)}
                x2={svgLayout.toX(report.fixtures[0].xMeters)}
                y2={svgLayout.toY(report.fixtures[0].yMeters)}
                stroke="#0f766e"
                strokeWidth={1.2}
                strokeDasharray="4 3"
              />
              <text
                x={(svgLayout.padLeft + svgLayout.toX(report.fixtures[0].xMeters)) / 2}
                y={svgLayout.toY(report.fixtures[0].yMeters) - 6}
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill="#0f766e"
              >
                {report.wallOffsetX_m}m
              </text>

              {/* Horizontal Sx between Col 0 and Col 1 */}
              {report.gridCols > 1 && report.fixtures[1] && (
                <>
                  <line
                    x1={svgLayout.toX(report.fixtures[0].xMeters)}
                    y1={svgLayout.toY(report.fixtures[0].yMeters)}
                    x2={svgLayout.toX(report.fixtures[1].xMeters)}
                    y2={svgLayout.toY(report.fixtures[1].yMeters)}
                    stroke="#0B1F3A"
                    strokeWidth={1.3}
                    strokeDasharray="4 3"
                  />
                  <text
                    x={
                      (svgLayout.toX(report.fixtures[0].xMeters) +
                        svgLayout.toX(report.fixtures[1].xMeters)) /
                      2
                    }
                    y={svgLayout.toY(report.fixtures[0].yMeters) - 6}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="700"
                    fill="#0B1F3A"
                  >
                    Sx={report.spacingX_m}m
                  </text>
                </>
              )}

              {/* Vertical Sy between Row 0 and Row 1 */}
              {report.gridRows > 1 && report.fixtures[report.gridCols] && (
                <>
                  <line
                    x1={svgLayout.toX(report.fixtures[0].xMeters)}
                    y1={svgLayout.toY(report.fixtures[0].yMeters)}
                    x2={svgLayout.toX(report.fixtures[report.gridCols].xMeters)}
                    y2={svgLayout.toY(report.fixtures[report.gridCols].yMeters)}
                    stroke="#0B1F3A"
                    strokeWidth={1.3}
                    strokeDasharray="4 3"
                  />
                  <text
                    x={svgLayout.toX(report.fixtures[0].xMeters) + 8}
                    y={
                      (svgLayout.toY(report.fixtures[0].yMeters) +
                        svgLayout.toY(report.fixtures[report.gridCols].yMeters)) /
                      2
                    }
                    fontSize="9.5"
                    fontWeight="700"
                    fill="#0B1F3A"
                  >
                    Sy={report.spacingY_m}m
                  </text>
                </>
              )}
            </g>
          )}

          {/* Optional Ceiling Fan Overlay */}
          {showFans &&
            fanCoords.map((fan) => {
              const cx = svgLayout.toX(fan.xM);
              const cy = svgLayout.toY(fan.yM);
              return (
                <g key={fan.id} opacity={0.85}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={14}
                    fill="rgba(14, 165, 233, 0.12)"
                    stroke="#0284c7"
                    strokeWidth={1.2}
                    strokeDasharray="3 2"
                  />
                  <line x1={cx - 10} y1={cy} x2={cx + 10} y2={cy} stroke="#0284c7" strokeWidth={1.3} />
                  <line x1={cx} y1={cy - 10} x2={cx} y2={cy + 10} stroke="#0284c7" strokeWidth={1.3} />
                  <circle cx={cx} cy={cy} r={2.5} fill="#0284c7" />
                  <title>{`${fan.id} (${report.ceilingFan.recommendedSweepInch}" sweep) at x=${fan.xM.toFixed(
                    2
                  )}m, y=${fan.yM.toFixed(2)}m`}</title>
                </g>
              );
            })}

          {/* Light Fixtures */}
          {report.fixtures.map((fx) => {
            const cx = svgLayout.toX(fx.xMeters);
            const cy = svgLayout.toY(fx.yMeters);
            const isSelected = selectedFixtureId === fx.id;
            return (
              <g
                key={fx.id}
                onClick={() => setSelectedFixtureId(isSelected ? null : fx.id)}
                className="cursor-pointer"
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 12 : 9.5}
                  fill={fx.isEmergency ? '#dc2626' : '#f59e0b'}
                  stroke={isSelected ? '#0B1F3A' : '#ffffff'}
                  strokeWidth={isSelected ? 2.5 : 1.8}
                />
                <text
                  x={cx}
                  y={cy + 3}
                  textAnchor="middle"
                  fontSize="7.5"
                  fontWeight="800"
                  fill={fx.isEmergency ? '#ffffff' : '#0B1F3A'}
                >
                  {fx.isEmergency ? 'EM' : fx.id.replace('L', '')}
                </text>
                <title>{`${fx.id}${fx.isEmergency ? ' (Emergency)' : ''} — x=${fx.xMeters}m, y=${
                  fx.yMeters
                }m`}</title>
              </g>
            );
          })}

          {/* Bottom Legend Strip inside SVG */}
          <g transform={`translate(${svgLayout.padLeft}, ${svgLayout.padTop + svgLayout.drawH + 22})`}>
            <circle cx={6} cy={0} r={5} fill="#f59e0b" />
            <text x={15} y={3.5} fontSize="9.5" fill="#334155" fontWeight="600">
              Standard Luminaire ({report.recommendedFixtures - report.emergencyLighting.emergencyFixtureCount})
            </text>

            {report.emergencyLighting.enabled && (
              <g transform="translate(155, 0)">
                <circle cx={6} cy={0} r={5} fill="#dc2626" />
                <text x={15} y={3.5} fontSize="9.5" fill="#334155" fontWeight="600">
                  Emergency ({report.emergencyLighting.emergencyFixtureCount})
                </text>
              </g>
            )}

            {showFans && (
              <g transform="translate(265, 0)">
                <circle
                  cx={6}
                  cy={0}
                  r={5}
                  fill="rgba(14,165,233,0.18)"
                  stroke="#0284c7"
                  strokeWidth={1.2}
                />
                <text x={15} y={3.5} fontSize="9.5" fill="#334155" fontWeight="600">
                  Ceiling Fan ({report.ceilingFan.recommendedCount} × {report.ceilingFan.recommendedSweepInch}&quot;)
                </text>
              </g>
            )}
          </g>
        </svg>
      </div>

      {/* Selected Fixture Details */}
      {selectedFixture && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-amber-900 dark:text-amber-200">
            Selected Luminaire {selectedFixture.id}
            {selectedFixture.isEmergency ? ' (Emergency Backup Circuit)' : ''}:
          </span>
          <span className="font-mono-num text-slate-800 dark:text-slate-200">
            Position X = {selectedFixture.xMeters} m from left wall · Y = {selectedFixture.yMeters} m
            from top wall · Row {selectedFixture.row + 1}, Col {selectedFixture.col + 1}
          </span>
        </div>
      )}

      {/* Heatmap Scale & Honest Preliminary Disclaimer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-[11px] text-slate-600 dark:text-slate-400">
        {showHeatmap && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Preliminary Lux Range (~{report.preliminaryMinLux} – {report.preliminaryMaxLux} Lux):
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-blue-500/45 inline-block" /> Low
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-emerald-500/50 inline-block" /> Target ({report.targetLux} lx)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-amber-500/55 inline-block" /> High
            </span>
          </div>
        )}
        <p className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
          {report.simulationDisclaimer}
        </p>
      </div>
    </div>
  );
}
