import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { ElectricityBillReport } from './electricityBillEngine';

function fmtBdt(amount: number): string {
  return `BDT ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtTaka(amount: number): string {
  return `৳ ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function buildBillPlainTextSummary(report: ElectricityBillReport): string {
  const lines: string[] = [
    `ElectroCalc BD — Electricity Bill Calculation Report`,
    `Consumer / Project: ${report.projectOrConsumerName}`,
    `Utility: ${report.utilityFullName}`,
    `Category: ${report.categoryDisplayName}`,
    `Billing Type: ${report.billingType === 'prepaid' ? 'Prepaid Meter' : 'Postpaid Monthly Bill'} (${report.billingPeriodDays} days)`,
    `Tariff Status: ${report.tariffMetadata.isDemoTariff ? 'DEMO TARIFF (Verify official schedule)' : 'User-Verified Tariff'}`,
    `Effective Date: ${report.tariffMetadata.effectiveDate} | Source: ${report.tariffMetadata.sourceReference}`,
    ``,
    `KEY BILL SUMMARY:`,
    `• Total Monthly Units: ${report.totalMonthlyUnits} kWh`,
    `• Energy Charge (Progressive Slabs): ${fmtTaka(report.energyChargeBdt)}`,
    `• Demand Charge (${report.sanctionedLoadKW} kW × ৳${report.demandChargePerKw}): ${fmtTaka(report.demandChargeBdt)}`,
    `• VAT (${report.vatPercent}%): ${fmtTaka(report.vatBdt)}`,
    `• Meter Rent & Other Charges: ${fmtTaka(report.meterRentAndOtherChargesBdt)}`,
    `• Estimated Monthly Bill: ${fmtTaka(report.estimatedMonthlyBillBdt)}`,
    `• Average Cost Per Unit: ৳ ${report.averageCostPerUnitBdt.toFixed(2)} / kWh`,
  ];

  if (report.prepaidResult) {
    lines.push(
      ``,
      `PREPAID METER SUMMARY:`,
      `• Recharge Amount: ${fmtTaka(report.prepaidResult.rechargeAmountBdt)}`,
      `• Total Deductions: ${fmtTaka(report.prepaidResult.totalDeductionsBdt)}`,
      `• Net Recharge Credit: ${fmtTaka(report.prepaidResult.netRechargeCreditBdt)}`,
      `• Estimated Usable Balance (incl. Prev ৳${report.prepaidResult.previousBalanceBdt.toFixed(2)}): ${fmtTaka(report.prepaidResult.estimatedUsableBalanceBdt)}`,
      `• Estimated Units Covered: ${report.prepaidResult.estimatedUnitsCoveredByBalance} kWh`
    );
  }

  lines.push(``, `SLAB-WISE BREAKDOWN:`);
  report.slabBreakdown.forEach((s) => {
    lines.push(`• ${s.rangeText}: ${s.unitsInSlab} kWh × ৳${s.rateBdt.toFixed(2)} = ${fmtTaka(s.amountBdt)}`);
  });

  if (report.comparisonResult?.enabled) {
    const c = report.comparisonResult;
    lines.push(
      ``,
      `MONTHLY COMPARISON:`,
      `• Units: ${c.previousUnits} → ${c.currentUnits} kWh (${c.unitDiff >= 0 ? '+' : ''}${c.unitDiff} kWh)`,
      `• Bill: ${fmtTaka(c.previousBillBdt)} → ${fmtTaka(c.currentBillBdt)} (${c.billDiffBdt >= 0 ? '+' : ''}${fmtTaka(c.billDiffBdt)})`
    );
  }

  lines.push(``, `Recommendation: ${report.recommendationEn}`);
  return lines.join('\n');
}

export function exportBillToPdf(report: ElectricityBillReport): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner (Deep Navy)
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('Bangladesh Electricity Bill Calculation Report', 14, 12);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${report.utilityFullName}  |  ${report.categoryDisplayName}`,
    14,
    18.5
  );
  doc.text(
    `Consumer / Project: ${report.projectOrConsumerName}   |   Billing: ${report.billingType.toUpperCase()} (${report.billingPeriodDays} days)`,
    14,
    24
  );

  let y = 34;

  // DEMO / Tariff Metadata Notice Box
  doc.setFillColor(report.tariffMetadata.isDemoTariff ? 254 : 236, report.tariffMetadata.isDemoTariff ? 243 : 253, report.tariffMetadata.isDemoTariff ? 199 : 245);
  doc.setDrawColor(report.tariffMetadata.isDemoTariff ? 217 : 16, report.tariffMetadata.isDemoTariff ? 119 : 185, report.tariffMetadata.isDemoTariff ? 6 : 129);
  doc.roundedRect(14, y, pageWidth - 28, 13, 2, 2, 'FD');
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text(
    report.tariffMetadata.isDemoTariff
      ? 'TARIFF STATUS: DEMO RATES — Verify against latest official BERC / utility tariff schedule'
      : 'TARIFF STATUS: User-Verified Tariff Schedule',
    17,
    y + 5
  );
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Effective Date: ${report.tariffMetadata.effectiveDate}   |   Updated: ${report.tariffMetadata.lastUpdatedDate}   |   Source: ${report.tariffMetadata.sourceReference}`,
    17,
    y + 10,
    { maxWidth: pageWidth - 34 }
  );

  y += 18;

  // 1. Primary Bill Summary Table
  doc.setTextColor(11, 31, 58);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Bill Summary', 14, y);
  y += 3;

  const summaryRows: string[][] = [
    ['Total Monthly Units', `${report.totalMonthlyUnits.toFixed(2)} kWh`],
    ['Energy Charge (Progressive Slabs)', fmtBdt(report.energyChargeBdt)],
    [
      `Demand Charge (${report.sanctionedLoadKW} kW x BDT ${report.demandChargePerKw}/kW)`,
      fmtBdt(report.demandChargeBdt),
    ],
    [`VAT (${report.vatPercent}% — Base: ${fmtBdt(report.vatBaseAmountBdt)})`, fmtBdt(report.vatBdt)],
    ['Meter Rent', fmtBdt(report.meterRentBdt)],
    ['Fixed Charge + Service Charge', fmtBdt(report.fixedChargeBdt + report.serviceChargeBdt)],
    ['Late Payment Fee + Other Adjustments', fmtBdt(report.latePaymentFeeBdt + report.otherChargesBdt)],
    ['Estimated Monthly Bill (Grand Total)', fmtBdt(report.estimatedMonthlyBillBdt)],
    ['Average Cost Per Unit', `BDT ${report.averageCostPerUnitBdt.toFixed(2)} / kWh`],
  ];

  autoTable(doc, {
    startY: y,
    head: [['Bill Component', 'Amount / Value']],
    body: summaryRows,
    theme: 'grid',
    headStyles: { fillColor: [11, 31, 58], textColor: 255, fontSize: 9 },
    styles: { fontSize: 8.8, cellPadding: 2.5 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === 7) {
        data.cell.styles.fillColor = [236, 253, 245];
        data.cell.styles.textColor = [6, 95, 70];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // 2. Progressive Slab-Wise Breakdown
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 31, 58);
  doc.text('2. Progressive Slab-Wise Breakdown', 14, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    head: [['Tariff Slab', 'Units (kWh)', 'Rate (BDT/kWh)', 'Amount (BDT)']],
    body: [
      ...report.slabBreakdown.map((s) => [
        s.rangeText,
        s.unitsInSlab.toFixed(2),
        s.rateBdt.toFixed(2),
        s.amountBdt.toFixed(2),
      ]),
      ['Energy Charge Subtotal', report.totalMonthlyUnits.toFixed(2), '—', report.energyChargeBdt.toFixed(2)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 9 },
    styles: { fontSize: 8.8, cellPadding: 2.5 },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // 3. Appliance Schedule (if appliance mode) OR Meter Reading Details
  if (report.calcMode === 'appliances' && report.appliances.length > 0) {
    if (y > 235) {
      doc.addPage();
      y = 18;
    }
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(11, 31, 58);
    doc.text('3. Appliance Consumption Schedule', 14, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      head: [['Appliance', 'Watt', 'Qty', 'Hrs/Day', 'Days', 'Duty %', 'kWh/Month']],
      body: [
        ...report.appliances.map((a) => [
          a.name,
          String(a.watts),
          String(a.qty),
          String(a.hoursPerDay),
          String(a.daysPerMonth),
          `${a.dutyCyclePercent}%`,
          a.monthlyUnits.toFixed(2),
        ]),
        ['Total Monthly Consumption', '', '', '', '', '', report.totalMonthlyUnits.toFixed(2)],
      ],
      theme: 'grid',
      headStyles: { fillColor: [11, 31, 58], textColor: 255, fontSize: 8.5 },
      styles: { fontSize: 8.3, cellPadding: 2.2 },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right', fontStyle: 'bold' },
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  // 4. Prepaid Summary (if applicable)
  if (report.prepaidResult) {
    if (y > 235) {
      doc.addPage();
      y = 18;
    }
    const p = report.prepaidResult;
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(11, 31, 58);
    doc.text('Prepaid Recharge & Balance Analysis', 14, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      head: [['Prepaid Parameter', 'Value']],
      body: [
        ['Recharge Amount', fmtBdt(p.rechargeAmountBdt)],
        ['Previous Balance', fmtBdt(p.previousBalanceBdt)],
        ['Demand Charge Deduction', fmtBdt(p.demandDeductionBdt)],
        ['Meter Rent + Fixed/Service Deduction', fmtBdt(p.meterRentDeductionBdt + p.fixedServiceDeductionBdt)],
        [`VAT Deduction (${p.vatMethodLabel})`, fmtBdt(p.vatDeductionBdt)],
        ['Total Deductions', fmtBdt(p.totalDeductionsBdt)],
        ['Net Recharge Credit', fmtBdt(p.netRechargeCreditBdt)],
        ['Estimated Usable Balance', fmtBdt(p.estimatedUsableBalanceBdt)],
        ['Estimated Units Covered', `${p.estimatedUnitsCoveredByBalance.toFixed(2)} kWh`],
        [
          'Estimated Days Covered',
          p.estimatedDaysCoveredByBalance !== null ? `${p.estimatedDaysCoveredByBalance.toFixed(1)} days` : 'N/A',
        ],
      ],
      theme: 'grid',
      headStyles: { fillColor: [30, 64, 175], textColor: 255, fontSize: 8.8 },
      styles: { fontSize: 8.5, cellPadding: 2.2 },
      columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  // Footer note on VAT formula
  if (y > 265) {
    doc.addPage();
    y = 18;
  }
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`VAT Formula Applied: ${report.vatFormulaText.replace(/৳/g, 'BDT ')}`, 14, y, {
    maxWidth: pageWidth - 28,
  });

  const safeFile = report.projectOrConsumerName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40) || 'electricity_bill';
  doc.save(`${report.utility.toLowerCase()}_${safeFile}_report.pdf`);
}

export function exportBillToExcel(report: ElectricityBillReport): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Bill Summary
  const summaryRows: (string | number)[][] = [
    ['ElectroCalc BD — Electricity Bill Calculation Report', ''],
    ['Consumer / Project Name', report.projectOrConsumerName],
    ['Distribution Utility', report.utilityFullName],
    ['Consumer Category', report.categoryDisplayName],
    ['Billing Type', report.billingType === 'prepaid' ? 'Prepaid' : 'Postpaid'],
    ['Billing Period (Days)', report.billingPeriodDays],
    ['Calculation Mode', report.calcMode === 'appliances' ? 'Appliance-Based' : 'Direct Meter / Units'],
    ['Tariff Status', report.tariffMetadata.isDemoTariff ? 'DEMO TARIFF (Unverified)' : 'User-Verified Tariff'],
    ['Tariff Effective Date', report.tariffMetadata.effectiveDate],
    ['Tariff Last Updated', report.tariffMetadata.lastUpdatedDate],
    ['Tariff Source / Reference', report.tariffMetadata.sourceReference],
    ['', ''],
    ['Bill Summary', 'Amount / Value'],
    ['Total Monthly Units (kWh)', report.totalMonthlyUnits],
    ['Energy Charge (BDT)', report.energyChargeBdt],
    ['Sanctioned Load (kW)', report.sanctionedLoadKW],
    ['Demand Charge Rate (BDT/kW)', report.demandChargePerKw],
    ['Demand Charge (BDT)', report.demandChargeBdt],
    ['VAT Rate (%)', report.vatPercent],
    ['VAT Taxable Base (BDT)', report.vatBaseAmountBdt],
    ['VAT Formula', report.vatFormulaText],
    ['VAT Amount (BDT)', report.vatBdt],
    ['Meter Rent (BDT)', report.meterRentBdt],
    ['Fixed Charge (BDT)', report.fixedChargeBdt],
    ['Service Charge (BDT)', report.serviceChargeBdt],
    ['Late Payment Fee (BDT)', report.latePaymentFeeBdt],
    ['Other Charges / Adjustments (BDT)', report.otherChargesBdt],
    ['Meter Rent & Other Charges Total (BDT)', report.meterRentAndOtherChargesBdt],
    ['Estimated Monthly Bill / Grand Total (BDT)', report.estimatedMonthlyBillBdt],
    ['Average Cost Per Unit (BDT/kWh)', report.averageCostPerUnitBdt],
  ];

  if (report.prepaidResult) {
    const p = report.prepaidResult;
    summaryRows.push(
      ['', ''],
      ['Prepaid Recharge Summary', 'Amount / Value'],
      ['Recharge Amount (BDT)', p.rechargeAmountBdt],
      ['Previous Balance (BDT)', p.previousBalanceBdt],
      ['Total Deductions (BDT)', p.totalDeductionsBdt],
      ['Net Recharge Credit (BDT)', p.netRechargeCreditBdt],
      ['Estimated Usable Balance (BDT)', p.estimatedUsableBalanceBdt],
      ['Estimated Units Covered (kWh)', p.estimatedUnitsCoveredByBalance],
      ['Estimated Days Covered', p.estimatedDaysCoveredByBalance ?? 'N/A']
    );
  }

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 42 }, { wch: 38 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Bill Summary');

  // Sheet 2: Slab Breakdown
  const slabSheetRows: (string | number)[][] = [
    ['Tariff Slab', 'Units Consumed (kWh)', 'Rate (BDT/kWh)', 'Amount (BDT)'],
    ...report.slabBreakdown.map((s) => [s.rangeText, s.unitsInSlab, s.rateBdt, s.amountBdt]),
    ['Energy Charge Subtotal', report.totalMonthlyUnits, '', report.energyChargeBdt],
  ];
  const wsSlabs = XLSX.utils.aoa_to_sheet(slabSheetRows);
  wsSlabs['!cols'] = [{ wch: 28 }, { wch: 22 }, { wch: 18 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, wsSlabs, 'Slab Breakdown');

  // Sheet 3: Appliance Schedule
  if (report.calcMode === 'appliances' && report.appliances.length > 0) {
    const appRows: (string | number)[][] = [
      ['Appliance Name', 'Watt (W)', 'Qty', 'Hours/Day', 'Days/Month', 'Duty Cycle (%)', 'Monthly Units (kWh)', 'Share (%)'],
      ...report.appliances.map((a) => [
        a.name,
        a.watts,
        a.qty,
        a.hoursPerDay,
        a.daysPerMonth,
        a.dutyCyclePercent,
        a.monthlyUnits,
        a.sharePercent,
      ]),
      ['Total', '', '', '', '', '', report.totalMonthlyUnits, 100],
    ];
    const wsApps = XLSX.utils.aoa_to_sheet(appRows);
    wsApps['!cols'] = [
      { wch: 34 },
      { wch: 12 },
      { wch: 8 },
      { wch: 12 },
      { wch: 12 },
      { wch: 14 },
      { wch: 20 },
      { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, wsApps, 'Appliance Schedule');
  }

  // Sheet 4: Monthly Comparison (if enabled)
  if (report.comparisonResult?.enabled) {
    const c = report.comparisonResult;
    const compRows: (string | number)[][] = [
      ['Metric', 'Previous Month', 'Current Month', 'Difference', 'Change (%)'],
      [
        'Consumption (kWh)',
        c.previousUnits,
        c.currentUnits,
        c.unitDiff,
        c.unitDiffPercent !== null ? `${c.unitDiffPercent}%` : 'N/A',
      ],
      [
        'Monthly Bill (BDT)',
        c.previousBillBdt,
        c.currentBillBdt,
        c.billDiffBdt,
        c.billDiffPercent !== null ? `${c.billDiffPercent}%` : 'N/A',
      ],
    ];
    const wsComp = XLSX.utils.aoa_to_sheet(compRows);
    wsComp['!cols'] = [{ wch: 22 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, wsComp, 'Monthly Comparison');
  }

  const safeFile = report.projectOrConsumerName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40) || 'electricity_bill';
  XLSX.writeFile(wb, `${report.utility.toLowerCase()}_${safeFile}_bill.xlsx`);
}
