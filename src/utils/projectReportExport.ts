import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type {
  EngineeringProjectWorkspace,
  SavedCalculation,
} from '../types/electrical';

export interface ProjectOverviewMetrics {
  totalConnectedKw: number;
  maxDemandKw: number;
  designLoadKw: number;
  designLoadKva: number;
  transformerKvaLabel: string;
  generatorKvaLabel: string;
  totalFeeders: number;
  totalCableRuns: number;
  estimatedCostBdt: number | null;
}

function parseFirstNumber(text: string | undefined): number | null {
  if (!text) return null;
  const match = String(text).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  const num = parseFloat(match[0]);
  return Number.isFinite(num) ? num : null;
}

function parseUnitNumber(text: string | undefined, unit: 'kw' | 'kva'): number | null {
  if (!text) return null;
  const cleaned = String(text).replace(/,/g, '');
  const regex =
    unit === 'kva'
      ? /(-?\d+(?:\.\d+)?)\s*kva\b/i
      : /(-?\d+(?:\.\d+)?)\s*kw\b/i;
  const match = cleaned.match(regex);
  if (!match) return null;
  const num = parseFloat(match[1]);
  return Number.isFinite(num) ? num : null;
}

function findMetricValue(calc: SavedCalculation, keywords: string[]): string | undefined {
  for (const m of calc.resultSnapshot.metrics) {
    const lbl = m.label.toLowerCase();
    if (keywords.some((kw) => lbl.includes(kw))) {
      return m.value;
    }
  }
  return undefined;
}

/**
 * Aggregates real metrics across all saved calculations belonging to a project workspace
 * (or the entire workspace when workspace is null). Never fabricates numbers.
 */
export function computeProjectOverviewMetrics(
  calcs: SavedCalculation[],
  workspace: EngineeringProjectWorkspace | null
): ProjectOverviewMetrics {
  let totalConnectedKw = 0;
  let maxDemandKw = 0;
  let designLoadKw = 0;
  let designLoadKva = 0;
  let transformerKvaLabel = 'Not calculated';
  let generatorKvaLabel = 'Not calculated';
  let totalFeeders = 0;
  let totalCableRuns = 0;

  for (const c of calcs) {
    if (c.calculatorId === 'load') {
      const connVal = findMetricValue(c, ['connected load', 'total connected']);
      const mdVal = findMetricValue(c, ['max demand', 'maximum demand']);
      const designVal = findMetricValue(c, ['design load', 'final design', 'design kva']);

      const conn = parseUnitNumber(connVal, 'kw') ?? parseFirstNumber(connVal);
      const md = parseUnitNumber(mdVal, 'kw') ?? parseFirstNumber(mdVal);
      const dKw = parseUnitNumber(designVal, 'kw');
      const dKva = parseUnitNumber(designVal, 'kva');

      if (conn !== null) totalConnectedKw += conn;
      if (md !== null) maxDemandKw += md;
      if (dKw !== null) {
        designLoadKw += dKw;
      } else if (dKva === null) {
        const fallback = parseFirstNumber(designVal);
        if (fallback !== null) designLoadKw += fallback;
      }
      if (dKva !== null) designLoadKva += dKva;

      if (c.projectPayload?.rooms) {
        totalFeeders += c.projectPayload.rooms.length;
      } else {
        totalFeeders += 1;
      }
    } else if (c.calculatorId === 'substation') {
      const tx = findMetricValue(c, ['transformer', 'standard transformer']) ?? c.primaryAnswer;
      if (tx) transformerKvaLabel = tx;
    } else if (c.calculatorId === 'generator') {
      const gen = findMetricValue(c, ['generator', 'genset', 'standard']) ?? c.primaryAnswer;
      if (gen) generatorKvaLabel = gen;
    } else if (c.calculatorId === 'cable') {
      totalCableRuns += 1;
      totalFeeders += 1;
    } else if (c.calculatorId === 'breaker' || c.calculatorId === 'motor') {
      totalFeeders += 1;
    }
  }

  return {
    totalConnectedKw: Number(totalConnectedKw.toFixed(2)),
    maxDemandKw: Number(maxDemandKw.toFixed(2)),
    designLoadKw: Number(designLoadKw.toFixed(2)),
    designLoadKva: Number(designLoadKva.toFixed(2)),
    transformerKvaLabel,
    generatorKvaLabel,
    totalFeeders,
    totalCableRuns,
    estimatedCostBdt:
      workspace?.estimatedCostBdt && workspace.estimatedCostBdt > 0
        ? workspace.estimatedCostBdt
        : null,
  };
}

function sanitizeAscii(text: string): string {
  return String(text ?? '')
    .replace(/Ω/g, 'Ohm')
    .replace(/√/g, 'sqrt')
    .replace(/×/g, 'x')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≈/g, '~=')
    .replace(/Φ/g, 'Ph')
    .replace(/²/g, '^2')
    .replace(/→/g, '->')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/·/g, '|')
    .replace(/[^\x20-\x7E\n]/g, '');
}

function safeSlug(name: string): string {
  return (
    name
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'ElectroCalc_Project'
  );
}

/**
 * Generates an 8-sheet Master Engineering Project Excel (.xlsx) Workbook:
 * 1. Project Summary
 * 2. Load Schedule
 * 3. Cable Schedule
 * 4. Breaker Schedule
 * 5. Transformer & Generator
 * 6. PFI & APFC
 * 7. Earthing
 * 8. Detailed Calculations
 */
export function exportMasterProjectExcel(
  workspace: EngineeringProjectWorkspace | null,
  calcs: SavedCalculation[]
): void {
  const wb = XLSX.utils.book_new();
  const projectTitle = workspace?.name ?? 'ElectroCalc BD — All Saved Projects';
  const metrics = computeProjectOverviewMetrics(calcs, workspace);
  const generated = new Date().toLocaleString('en-GB');

  // 1. Project Summary
  const summarySheetRows: (string | number)[][] = [
    ['ElectroCalc BD — Master Electrical Engineering Project Workbook'],
    ['Project Name', projectTitle],
    ['Location', workspace?.location || 'Bangladesh (Not specified)'],
    ['Project Type', workspace?.projectType || 'Mixed / Multi-Project'],
    ['Generated On', generated],
    ['Saved Calculations Included', calcs.length],
    [],
    ['Project Overview KPIs', 'Value'],
    ['Total Connected Load (kW)', metrics.totalConnectedKw > 0 ? metrics.totalConnectedKw : 'Not calculated'],
    ['Maximum Demand (kW)', metrics.maxDemandKw > 0 ? metrics.maxDemandKw : 'Not calculated'],
    ['Design Load (kW)', metrics.designLoadKw > 0 ? metrics.designLoadKw : 'Not calculated'],
    ['Design Load (kVA)', metrics.designLoadKva > 0 ? metrics.designLoadKva : 'Not calculated'],
    ['Transformer Capacity', metrics.transformerKvaLabel],
    ['Generator Capacity', metrics.generatorKvaLabel],
    ['Total Feeders / Circuits Tracked', metrics.totalFeeders],
    ['Total Cable Runs Tracked', metrics.totalCableRuns],
    [
      'Estimated Cost (BDT)',
      metrics.estimatedCostBdt !== null ? metrics.estimatedCostBdt : 'Optional / Not entered',
    ],
    [],
    ['Engineering Disclaimer', 'Preliminary design schedules based on BNBC 2020 & IEC principles. Final verification by a licensed electrical engineer is required.'],
  ];
  const ws1 = XLSX.utils.aoa_to_sheet(summarySheetRows);
  ws1['!cols'] = [{ wch: 34 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, ws1, 'Project Summary');

  // 2. Load Schedule
  const loadCalcs = calcs.filter((c) => c.calculatorId === 'load' || c.calculatorId === 'illumination');
  const loadRows: (string | number)[][] = [
    ['Calculation Name', 'Module', 'Primary Result', 'Summary', 'Verification', 'Saved Date'],
    ...loadCalcs.map((c) => [
      c.name,
      c.calculatorTitle,
      c.primaryAnswer,
      c.summary,
      c.verificationStatus || 'PRELIMINARY',
      c.createdAt.slice(0, 10),
    ]),
  ];
  // Append room-wise schedules if load payloads exist
  const roomDetailRows: (string | number)[][] = [];
  for (const lc of loadCalcs) {
    if (lc.projectPayload?.rooms?.length) {
      for (const room of lc.projectPayload.rooms) {
        const roomWatts = room.items.reduce((acc, it) => acc + it.watts * it.qty, 0);
        roomDetailRows.push([
          lc.name,
          room.floor,
          room.name,
          room.items.length,
          roomWatts,
          Number((roomWatts / 1000).toFixed(3)),
        ]);
      }
    }
  }
  if (roomDetailRows.length > 0) {
    loadRows.push([], ['Room-Wise Load Breakdown'], ['Project', 'Floor', 'Room', 'Items', 'Connected (W)', 'Connected (kW)'], ...roomDetailRows);
  }
  if (loadCalcs.length === 0) {
    loadRows.push(['No load or lighting schedules saved in this project yet.']);
  }
  const ws2 = XLSX.utils.aoa_to_sheet(loadRows);
  ws2['!cols'] = [{ wch: 28 }, { wch: 24 }, { wch: 28 }, { wch: 42 }, { wch: 18 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws2, 'Load Schedule');

  // 3. Cable Schedule
  const cableCalcs = calcs.filter((c) => c.calculatorId === 'cable');
  const cableRows: (string | number)[][] = [
    ['Feeder / Cable Run', 'Selected Cable', 'Summary', 'Verification', 'Saved Date'],
    ...(cableCalcs.length > 0
      ? cableCalcs.map((c) => [
          c.name,
          c.primaryAnswer,
          c.summary,
          c.verificationStatus || 'PRELIMINARY',
          c.createdAt.slice(0, 10),
        ])
      : [['No cable sizing records saved in this project yet.']]),
  ];
  const ws3 = XLSX.utils.aoa_to_sheet(cableRows);
  ws3['!cols'] = [{ wch: 28 }, { wch: 30 }, { wch: 46 }, { wch: 20 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws3, 'Cable Schedule');

  // 4. Breaker Schedule
  const breakerCalcs = calcs.filter((c) => c.calculatorId === 'breaker' || c.calculatorId === 'motor');
  const breakerRows: (string | number)[][] = [
    ['Circuit / Motor Name', 'Module', 'Breaker / Starter Rating', 'Summary', 'Verification', 'Saved Date'],
    ...(breakerCalcs.length > 0
      ? breakerCalcs.map((c) => [
          c.name,
          c.calculatorTitle,
          c.primaryAnswer,
          c.summary,
          c.verificationStatus || 'PRELIMINARY',
          c.createdAt.slice(0, 10),
        ])
      : [['No breaker or motor protection records saved in this project yet.']]),
  ];
  const ws4 = XLSX.utils.aoa_to_sheet(breakerRows);
  ws4['!cols'] = [{ wch: 26 }, { wch: 24 }, { wch: 28 }, { wch: 44 }, { wch: 20 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws4, 'Breaker Schedule');

  // 5. Transformer & Generator
  const txGenCalcs = calcs.filter(
    (c) => c.calculatorId === 'substation' || c.calculatorId === 'generator' || c.calculatorId === 'solar'
  );
  const txGenRows: (string | number)[][] = [
    ['Equipment Record', 'Module', 'Primary Rating', 'Summary', 'Verification', 'Saved Date'],
    ...(txGenCalcs.length > 0
      ? txGenCalcs.map((c) => [
          c.name,
          c.calculatorTitle,
          c.primaryAnswer,
          c.summary,
          c.verificationStatus || 'PRELIMINARY',
          c.createdAt.slice(0, 10),
        ])
      : [['No substation, generator, or solar sizing records saved yet.']]),
  ];
  const ws5 = XLSX.utils.aoa_to_sheet(txGenRows);
  ws5['!cols'] = [{ wch: 28 }, { wch: 24 }, { wch: 28 }, { wch: 44 }, { wch: 20 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws5, 'Transformer & Generator');

  // 6. PFI & APFC
  const pfiCalcs = calcs.filter((c) => c.calculatorId === 'pfi');
  const pfiRows: (string | number)[][] = [
    ['PFI / APFC Bank', 'Selected Capacity', 'Summary', 'Verification', 'Saved Date'],
    ...(pfiCalcs.length > 0
      ? pfiCalcs.map((c) => [
          c.name,
          c.primaryAnswer,
          c.summary,
          c.verificationStatus || 'PRELIMINARY',
          c.createdAt.slice(0, 10),
        ])
      : [['No PFI / APFC records saved in this project yet.']]),
  ];
  const ws6 = XLSX.utils.aoa_to_sheet(pfiRows);
  ws6['!cols'] = [{ wch: 28 }, { wch: 28 }, { wch: 48 }, { wch: 20 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws6, 'PFI & APFC');

  // 7. Earthing
  const earthCalcs = calcs.filter((c) => c.calculatorId === 'earthing');
  const earthRows: (string | number)[][] = [
    ['Earthing / LPS Record', 'Primary Result', 'Summary', 'Verification', 'Saved Date'],
    ...(earthCalcs.length > 0
      ? earthCalcs.map((c) => [
          c.name,
          c.primaryAnswer,
          c.summary,
          c.verificationStatus || 'REQUIRES ENGINEER VERIFICATION',
          c.createdAt.slice(0, 10),
        ])
      : [['No earthing or lightning protection records saved yet.']]),
  ];
  const ws7 = XLSX.utils.aoa_to_sheet(earthRows);
  ws7['!cols'] = [{ wch: 28 }, { wch: 28 }, { wch: 48 }, { wch: 26 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws7, 'Earthing');

  // 8. Detailed Calculations
  const detailedRows: (string | number)[][] = [
    ['Calculation Name', 'Module', 'Primary Result', 'Formula Used', 'Step-by-Step Summary', 'Recommendation'],
    ...(calcs.length > 0
      ? calcs.map((c) => [
          c.name,
          c.calculatorTitle,
          c.primaryAnswer,
          c.resultSnapshot.formulaUsed,
          c.resultSnapshot.steps.join(' | '),
          c.resultSnapshot.recommendationEn,
        ])
      : [['No detailed calculation records saved yet.']]),
  ];
  const ws8 = XLSX.utils.aoa_to_sheet(detailedRows);
  ws8['!cols'] = [{ wch: 24 }, { wch: 22 }, { wch: 24 }, { wch: 36 }, { wch: 64 }, { wch: 48 }];
  XLSX.utils.book_append_sheet(wb, ws8, 'Detailed Calculations');

  XLSX.writeFile(wb, `${safeSlug(projectTitle)}_Master_Workbook.xlsx`);
}

/**
 * Generates a clean A4 Master Engineering Project PDF report.
 */
export function exportMasterProjectPdf(
  workspace: EngineeringProjectWorkspace | null,
  calcs: SavedCalculation[]
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const projectTitle = workspace?.name ?? 'ElectroCalc BD — Project Portfolio';
  const metrics = computeProjectOverviewMetrics(calcs, workspace);
  const generated = new Date().toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // Navy Header
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('ElectroCalc BD — Electrical Project Engineering Report', margin, 11);
  doc.setFontSize(10);
  doc.setTextColor(251, 191, 36);
  doc.text(sanitizeAscii(projectTitle), margin, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(226, 232, 240);
  doc.text(
    `Location: ${sanitizeAscii(workspace?.location || 'Bangladesh')} | Type: ${
      workspace?.projectType || 'Mixed'
    } | Generated: ${generated}`,
    margin,
    24
  );

  let y = 34;

  // Project Overview KPI Table
  autoTable(doc, {
    startY: y,
    head: [['Project Overview Metric', 'Aggregated Value', 'Notes']],
    body: [
      [
        'Total Connected Load',
        metrics.totalConnectedKw > 0 ? `${metrics.totalConnectedKw} kW` : 'Not calculated',
        'Sum of saved Load Calculation schedules',
      ],
      [
        'Maximum Demand',
        metrics.maxDemandKw > 0 ? `${metrics.maxDemandKw} kW` : 'Not calculated',
        'After category demand factors',
      ],
      [
        'Design Load',
        metrics.designLoadKw > 0
          ? metrics.designLoadKva > 0
            ? `${metrics.designLoadKw} kW (${metrics.designLoadKva} kVA)`
            : `${metrics.designLoadKw} kW`
          : metrics.designLoadKva > 0
          ? `${metrics.designLoadKva} kVA`
          : 'Not calculated',
        'Includes user-selected safety/spare factor (kW active & kVA apparent)',
      ],
      ['Transformer Capacity', sanitizeAscii(metrics.transformerKvaLabel), 'From Substation Design module'],
      ['Generator Capacity', sanitizeAscii(metrics.generatorKvaLabel), 'From Generator Sizing module'],
      ['Total Feeders / Circuits', String(metrics.totalFeeders), 'Rooms, breakers, motors & cable feeders'],
      ['Total Cable Runs', String(metrics.totalCableRuns), 'Saved Cable Sizing records'],
      [
        'Estimated Cost (BDT)',
        metrics.estimatedCostBdt !== null
          ? `BDT ${metrics.estimatedCostBdt.toLocaleString('en-US')}`
          : 'Not entered',
        'Optional project estimate',
      ],
    ],
    theme: 'grid',
    margin: { left: margin, right: margin },
    styles: { fontSize: 8.5, cellPadding: 2.3 },
    headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255], fontStyle: 'bold' },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;

  // Master Schedule of Saved Calculations
  autoTable(doc, {
    startY: y,
    head: [['#', 'Calculation', 'Module', 'Primary Result', 'Summary']],
    body:
      calcs.length > 0
        ? calcs.map((c, idx) => [
            String(idx + 1),
            sanitizeAscii(c.name),
            sanitizeAscii(c.calculatorTitle),
            sanitizeAscii(c.primaryAnswer),
            sanitizeAscii(c.summary),
          ])
        : [['-', 'No calculations attached yet', '-', '-', '-']],
    theme: 'striped',
    margin: { left: margin, right: margin },
    styles: { fontSize: 7.8, cellPadding: 2.1 },
    headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 8 }, 1: { cellWidth: 34 }, 2: { cellWidth: 32 }, 3: { cellWidth: 34 } },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;

  // Detailed Calculation Appendix
  if (calcs.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [['Calculation', 'Formula & Verification Notes']],
      body: calcs.map((c) => [
        sanitizeAscii(c.name),
        sanitizeAscii(
          `Formula: ${c.resultSnapshot.formulaUsed || 'N/A'}\nRecommendation: ${
            c.resultSnapshot.recommendationEn || ''
          }`
        ),
      ]),
      theme: 'grid',
      margin: { left: margin, right: margin },
      styles: { fontSize: 7.5, cellPadding: 2.2 },
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: { 0: { cellWidth: 42, fontStyle: 'bold' } },
    });
  }

  // Page Footer & Page Numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'ElectroCalc BD | Preliminary Engineering Design Report (BNBC 2020 / IEC Reference). Verify all ratings with a licensed engineer.',
      margin,
      pageHeight - 8
    );
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  }

  doc.save(`${safeSlug(projectTitle)}_Master_Report.pdf`);
}
