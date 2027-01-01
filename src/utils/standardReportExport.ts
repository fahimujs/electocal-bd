import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { VerificationSummary } from './electricalCore';

export interface StandardReportPayload {
  calculatorTitle: string;
  projectName: string;
  primaryLabel: string;
  primaryAnswer: string;
  statusText?: string;
  metrics: { label: string; value: string }[];
  inputsRecord: Record<string, unknown>;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn?: string;
  verification?: VerificationSummary;
  extraSections?: {
    title: string;
    headers: string[];
    rows: (string | number)[][];
  }[];
}

function sanitizeAscii(text: string): string {
  return String(text ?? '')
    .replace(/Ω/g, 'Ohm')
    .replace(/√/g, 'sqrt')
    .replace(/×/g, 'x')
    .replace(/÷/g, '/')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/±/g, '+/-')
    .replace(/≈/g, '~=')
    .replace(/Φ/g, 'Ph')
    .replace(/η/g, 'eff')
    .replace(/ρ/g, 'rho')
    .replace(/°/g, ' deg ')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/→/g, '->')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/·/g, '|')
    .replace(/[^\x20-\x7E\n]/g, '');
}

function safeFileSlug(name: string): string {
  return (
    name
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'ElectroCalc_Report'
  );
}

function formatInputRows(inputs: Record<string, unknown>): [string, string][] {
  return Object.entries(inputs)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => {
      const label = k
        .replace(/([A-Z])/g, ' $1')
        .replace(/_/g, ' ')
        .replace(/^\w/, (c) => c.toUpperCase())
        .trim();
      const val =
        typeof v === 'object' ? JSON.stringify(v).slice(0, 140) : String(v);
      return [sanitizeAscii(label), sanitizeAscii(val)];
    });
}

/**
 * Generates a clean A4 Engineering Calculation PDF Report with Navy header,
 * clear margins, inputs, results, verification status, assumptions, formulas,
 * step-by-step calculation, disclaimer footer, and Page X of Y numbering.
 */
export function exportStandardCalculationPdf(payload: StandardReportPayload): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const generatedOn = new Date().toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // Top Navy Header Banner
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('ElectroCalc BD — Engineering Calculation Report', margin, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(251, 191, 36);
  doc.text(sanitizeAscii(payload.calculatorTitle), margin, 17.5);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8);
  doc.text(
    `Project: ${sanitizeAscii(payload.projectName)}  |  Generated: ${generatedOn}`,
    margin,
    23
  );

  let y = 33;

  // Primary Result Callout Box
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 18, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  const statusSuffix = payload.verification
    ? `  [${payload.verification.overallStatus}]`
    : payload.statusText
    ? `  [${sanitizeAscii(payload.statusText)}]`
    : '';
  doc.text(
    `${sanitizeAscii(payload.primaryLabel)}${statusSuffix}`,
    margin + 4,
    y + 6
  );
  doc.setFontSize(13);
  doc.setTextColor(11, 31, 58);
  doc.text(sanitizeAscii(payload.primaryAnswer), margin + 4, y + 13.5);
  y += 23;

  // Key Ratings & Results Table
  if (payload.metrics.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [['Key Engineering Parameter', 'Calculated Value / Rating']],
      body: payload.metrics.map((m) => [
        sanitizeAscii(m.label),
        sanitizeAscii(m.value),
      ]),
      theme: 'grid',
      margin: { left: margin, right: margin },
      styles: { fontSize: 8.5, cellPadding: 2.4, textColor: [15, 23, 42] },
      headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  }

  // Inputs Table
  const inputRows = formatInputRows(payload.inputsRecord);
  if (inputRows.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [['Design Input Parameter', 'Entered Value']],
      body: inputRows,
      theme: 'striped',
      margin: { left: margin, right: margin },
      styles: { fontSize: 8, cellPadding: 2.1, textColor: [30, 41, 59] },
      headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold' },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  }

  // Extra structured tables (e.g., ceiling fan or fixture layout summary)
  if (payload.extraSections && payload.extraSections.length > 0) {
    for (const sec of payload.extraSections) {
      autoTable(doc, {
        startY: y,
        head: [sec.headers.map((h) => sanitizeAscii(h))],
        body: sec.rows.map((r) => r.map((c) => sanitizeAscii(String(c)))),
        theme: 'grid',
        margin: { left: margin, right: margin },
        styles: { fontSize: 8, cellPadding: 2.1 },
        headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255], fontStyle: 'bold' },
      });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
    }
  }

  // Engineering Verification Checks
  if (payload.verification) {
    autoTable(doc, {
      startY: y,
      head: [['Verification Check', 'Status', 'Basis', 'Detail']],
      body: payload.verification.checks.map((c) => [
        sanitizeAscii(c.label),
        c.status,
        c.layer,
        sanitizeAscii(c.detail),
      ]),
      theme: 'grid',
      margin: { left: margin, right: margin },
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 38 },
        1: { cellWidth: 30, fontStyle: 'bold' },
        2: { cellWidth: 34 },
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  }

  // Formula & Step-by-Step Calculation
  const formulaClean = sanitizeAscii(payload.formulaUsed);
  const stepsRows = payload.steps.map((s, idx) => [`Step ${idx + 1}`, sanitizeAscii(s)]);
  autoTable(doc, {
    startY: y,
    head: [['Detailed Engineering Calculation', 'Expression / Substitution']],
    body: [['Formula Used', formulaClean || 'Standard electrical formula'], ...stepsRows],
    theme: 'grid',
    margin: { left: margin, right: margin },
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 30, fontStyle: 'bold' } },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;

  // Practical Recommendation, Assumptions & References
  const noteRows: [string, string][] = [];
  if (payload.recommendationEn) {
    noteRows.push(['Practical Recommendation', sanitizeAscii(payload.recommendationEn)]);
  }
  if (payload.verification?.assumptions.length) {
    noteRows.push([
      'Engineering Assumptions',
      payload.verification.assumptions.map((a) => `- ${sanitizeAscii(a)}`).join('\n'),
    ]);
  }
  if (payload.verification?.references.length) {
    noteRows.push([
      'Standard References',
      payload.verification.references.map((r) => `- ${sanitizeAscii(r)}`).join('\n'),
    ]);
  }
  if (noteRows.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [['Notes & Engineering Basis', 'Details']],
      body: noteRows,
      theme: 'grid',
      margin: { left: margin, right: margin },
      styles: { fontSize: 8, cellPadding: 2.4 },
      headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: { 0: { cellWidth: 42, fontStyle: 'bold' } },
    });
  }

  // Consistent Footer & Page X of Y on every page
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'ElectroCalc BD | Preliminary Engineering Tool (BNBC 2020 / IEC Reference). Final design must be verified by a licensed electrical engineer.',
      margin,
      pageHeight - 8
    );
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  }

  doc.save(`${safeFileSlug(payload.projectName)}_Report.pdf`);
}

/**
 * Generates a structured multi-sheet Excel (.xlsx) report for a single calculation.
 */
export function exportStandardCalculationExcel(payload: StandardReportPayload): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Summary & Key Results
  const summaryRows: (string | number)[][] = [
    ['ElectroCalc BD — Engineering Calculation Report'],
    ['Calculator', payload.calculatorTitle],
    ['Project / Title', payload.projectName],
    ['Generated At', new Date().toLocaleString('en-GB')],
    ['Primary Output', `${payload.primaryLabel}: ${payload.primaryAnswer}`],
    [
      'Verification Status',
      payload.verification?.overallStatus ?? payload.statusText ?? 'PRELIMINARY',
    ],
    [],
    ['Key Parameter', 'Calculated Value / Rating'],
    ...payload.metrics.map((m) => [m.label, m.value]),
    [],
    ['Practical Recommendation (EN)', payload.recommendationEn],
  ];
  if (payload.recommendationBn) {
    summaryRows.push(['Practical Recommendation (BN)', payload.recommendationBn]);
  }
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 32 }, { wch: 56 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // Sheet 2: Inputs & Detailed Calculation
  const calcRows: (string | number)[][] = [
    ['Design Inputs'],
    ['Parameter', 'Value'],
    ...formatInputRows(payload.inputsRecord),
    [],
    ['Formula Used', payload.formulaUsed],
    [],
    ['Step', 'Detailed Calculation'],
    ...payload.steps.map((s, idx) => [`Step ${idx + 1}`, s]),
  ];
  const wsCalc = XLSX.utils.aoa_to_sheet(calcRows);
  wsCalc['!cols'] = [{ wch: 28 }, { wch: 72 }];
  XLSX.utils.book_append_sheet(wb, wsCalc, 'Detailed Calculation');

  // Sheet 3: Verification & Assumptions (if present)
  if (payload.verification) {
    const verRows: (string | number)[][] = [
      ['Overall Verification Status', payload.verification.overallStatus],
      [],
      ['Check', 'Status', 'Basis Layer', 'Engineering Detail'],
      ...payload.verification.checks.map((c) => [c.label, c.status, c.layer, c.detail]),
      [],
      ['Engineering Assumptions'],
      ...payload.verification.assumptions.map((a) => [a]),
      [],
      ['Limitations & Engineer Verification Notes'],
      ...payload.verification.limitations.map((l) => [l]),
      [],
      ['Standard References'],
      ...payload.verification.references.map((r) => [r]),
    ];
    const wsVer = XLSX.utils.aoa_to_sheet(verRows);
    wsVer['!cols'] = [{ wch: 30 }, { wch: 26 }, { wch: 24 }, { wch: 62 }];
    XLSX.utils.book_append_sheet(wb, wsVer, 'Verification');
  }

  // Optional extra tables
  if (payload.extraSections) {
    payload.extraSections.forEach((sec, idx) => {
      const wsExtra = XLSX.utils.aoa_to_sheet([sec.headers, ...sec.rows]);
      wsExtra['!cols'] = sec.headers.map(() => ({ wch: 24 }));
      const tabName = sec.title.replace(/[\\/?*[\]:]/g, '').slice(0, 28) || `Schedule_${idx + 1}`;
      XLSX.utils.book_append_sheet(wb, wsExtra, tabName);
    });
  }

  XLSX.writeFile(wb, `${safeFileSlug(payload.projectName)}_Report.xlsx`);
}
