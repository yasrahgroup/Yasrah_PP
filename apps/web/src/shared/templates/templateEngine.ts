import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { resolveTemplate } from './templateStore';
import {
  TEMPLATE_CATEGORY_LABELS,
  TemplateUnavailableError,
  type DocumentTemplate,
  type TemplateColumnDef,
  type TemplatedDownloadRequest,
  type TemplatedDownloadResult,
  type TemplatePayload,
} from './types';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [15, 23, 42];
}

function formatCellValue(
  raw: unknown,
  col: TemplateColumnDef,
  currency: string
): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (col.format === 'currency') {
    const num = Number(raw);
    if (!Number.isNaN(num)) {
      return `${currency} ${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
  }
  if (col.format === 'number') {
    const num = Number(raw);
    if (!Number.isNaN(num)) {
      return num.toLocaleString();
    }
  }
  if (col.format === 'percent') {
    const num = Number(raw);
    if (!Number.isNaN(num)) {
      return `${num.toFixed(1)}%`;
    }
  }
  if (col.format === 'date') {
    const str = String(raw);
    if (str.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(str)) {
      return str.slice(0, 10);
    }
  }
  return String(raw);
}

function resolveEffectiveColumns(
  template: DocumentTemplate,
  payload: TemplatePayload
): TemplateColumnDef[] {
  // 1. If the template defines explicit columns AND payload rows share keys with those columns,
  //    preserve the template's exact column structure & ordering.
  if (template.columns.length > 0) {
    if (payload.rows.length === 0) return template.columns;
    const sampleKeys = new Set(Object.keys(payload.rows[0] ?? {}));
    const matched = template.columns.filter((c) => sampleKeys.has(c.key));
    if (matched.length > 0) {
      return template.columns;
    }
  }
  // 2. Otherwise use payload's explicit columns (while still applying the template's header/footer/styling/delimiter)
  if (payload.columns && payload.columns.length > 0) {
    return payload.columns;
  }
  // 3. Derive column definitions from first row keys
  if (payload.rows.length > 0) {
    return Object.keys(payload.rows[0]).map((key) => ({
      key,
      label: key
        .replace(/_/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/\b\w/g, (ch) => ch.toUpperCase()),
      align: typeof payload.rows[0][key] === 'number' ? 'right' : 'left',
      format: typeof payload.rows[0][key] === 'number' ? 'number' : 'text',
    }));
  }
  return template.columns;
}

function renderPdfFromTemplate(
  template: DocumentTemplate,
  payload: TemplatePayload
): Blob {
  const style = template.pdfStyle;
  if (!style) {
    throw new TemplateUnavailableError(
      template.category,
      'PDF',
      `Template "${template.name}" is missing required PDF layout configuration.`
    );
  }

  const doc = new jsPDF({
    orientation: style.pageOrientation,
    unit: 'mm',
    format: style.pageSize,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const currency = payload.currency || 'AED';
  const primaryRgb = hexToRgb(style.primaryColor);
  const accentRgb = hexToRgb(style.accentColor);
  const headerBgRgb = hexToRgb(style.headerBgColor);

  doc.setFont(style.fontFamily, 'normal');

  // --- Header Band ---
  doc.setFillColor(headerBgRgb[0], headerBgRgb[1], headerBgRgb[2]);
  doc.rect(0, 0, pageWidth, 32, 'F');

  // Accent stripe along bottom of header band
  doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.rect(0, 32, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont(style.fontFamily, 'bold');
  doc.setFontSize(15);
  doc.text(style.companyName, margin, 12);

  doc.setFont(style.fontFamily, 'normal');
  doc.setFontSize(8.5);
  doc.text(style.companyAddress, margin, 18);
  if (style.companyTrn && (template.billConfig?.showTrnNumber ?? true)) {
    doc.text(style.companyTrn, margin, 23.5);
  }

  // Right-aligned document title inside header band
  const docTitle = template.billConfig?.documentTitle || style.headerTitle || payload.title;
  doc.setFont(style.fontFamily, 'bold');
  doc.setFontSize(13);
  doc.text(docTitle, pageWidth - margin, 13, { align: 'right' });

  doc.setFont(style.fontFamily, 'normal');
  doc.setFontSize(8.5);
  doc.text(payload.subtitle || style.headerSubtitle, pageWidth - margin, 19, { align: 'right' });
  doc.setFontSize(7.5);
  doc.text(
    `Template: ${template.code} (${template.origin}) · v${template.version}`,
    pageWidth - margin,
    25.5,
    { align: 'right' }
  );

  // --- Document Title & Metadata Section ---
  let cursorY = 41;
  doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  doc.setFont(style.fontFamily, 'bold');
  doc.setFontSize(11);
  doc.text(payload.title, margin, cursorY);
  cursorY += 5;

  // Left: Party / Bill-To block | Right: Document metadata
  const leftStartY = cursorY;
  let leftY = leftStartY;
  if (payload.party) {
    doc.setFont(style.fontFamily, 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.text(payload.party.label, margin, leftY);
    leftY += 4.5;

    doc.setTextColor(30, 41, 59);
    doc.setFont(style.fontFamily, 'bold');
    doc.setFontSize(9.5);
    doc.text(payload.party.name, margin, leftY);
    leftY += 4.5;

    doc.setFont(style.fontFamily, 'normal');
    doc.setFontSize(8.5);
    if (payload.party.address) {
      doc.text(payload.party.address, margin, leftY);
      leftY += 4;
    }
    if (payload.party.trn) {
      doc.text(`TRN: ${payload.party.trn}`, margin, leftY);
      leftY += 4;
    }
    if (payload.party.email || payload.party.phone) {
      doc.text([payload.party.email, payload.party.phone].filter(Boolean).join(' · '), margin, leftY);
      leftY += 4;
    }
  }

  let rightY = leftStartY;
  const metaItems: Array<{ label: string; value: string }> = [];
  if (payload.documentNumber) metaItems.push({ label: 'Document #', value: payload.documentNumber });
  if (payload.issueDate) metaItems.push({ label: 'Issue Date', value: payload.issueDate });
  if (payload.dueDate) metaItems.push({ label: 'Due Date', value: payload.dueDate });
  if (payload.currency) metaItems.push({ label: 'Currency', value: payload.currency });
  if (payload.metadata) {
    for (const m of payload.metadata) {
      metaItems.push(m);
    }
  }

  if (metaItems.length > 0) {
    doc.setFontSize(8.5);
    for (const m of metaItems.slice(0, 6)) {
      doc.setFont(style.fontFamily, 'bold');
      doc.setTextColor(100, 116, 139);
      doc.text(`${m.label}:`, pageWidth - margin - 46, rightY);
      doc.setFont(style.fontFamily, 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(String(m.value), pageWidth - margin, rightY, { align: 'right' });
      rightY += 4.5;
    }
  }

  cursorY = Math.max(leftY, rightY, cursorY) + 4;

  // --- Data Table ---
  const columns = resolveEffectiveColumns(template, payload);
  const head = [columns.map((c) => c.label)];
  const body = payload.rows.map((row) =>
    columns.map((col) => formatCellValue(row[col.key], col, currency))
  );

  const columnStyles: Record<number, { halign?: 'left' | 'right' | 'center' }> = {};
  columns.forEach((col, index) => {
    if (col.align) {
      columnStyles[index] = { halign: col.align };
    }
  });

  autoTable(doc, {
    startY: cursorY,
    head,
    body: body.length > 0 ? body : [columns.map((_, i) => (i === 0 ? 'No records available' : ''))],
    margin: { left: margin, right: margin, bottom: 24 },
    styles: {
      font: style.fontFamily,
      fontSize: style.pageOrientation === 'landscape' ? 8 : 8.5,
      cellPadding: 2.8,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: primaryRgb,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
  });

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  let afterTableY = (lastTable?.finalY ?? cursorY + 20) + 7;

  // --- Bill / Financial Totals Block ---
  if (payload.totals && (template.billConfig?.showTaxBreakdown ?? true)) {
    const totalsRows: Array<[string, string]> = [];
    if (payload.totals.subtotal !== undefined) {
      totalsRows.push(['Net Subtotal', `${currency} ${payload.totals.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]);
    }
    if (payload.totals.discountAmount && payload.totals.discountAmount > 0) {
      totalsRows.push(['Discount', `- ${currency} ${payload.totals.discountAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]);
    }
    if (payload.totals.taxAmount !== undefined) {
      const taxLbl = template.billConfig
        ? `${template.billConfig.taxLabel} (${template.billConfig.taxRatePct}%)`
        : 'Tax / VAT';
      totalsRows.push([taxLbl, `${currency} ${payload.totals.taxAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]);
    }
    if (payload.totals.totalAmount !== undefined) {
      totalsRows.push([
        payload.totals.label || 'Grand Total',
        `${currency} ${payload.totals.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      ]);
    }
    if (payload.totals.paidAmount !== undefined) {
      totalsRows.push(['Amount Paid', `${currency} ${payload.totals.paidAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]);
    }
    if (payload.totals.balanceDue !== undefined) {
      totalsRows.push(['Balance Due', `${currency} ${payload.totals.balanceDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]);
    }

    if (afterTableY + totalsRows.length * 7 + 16 > pageHeight - 20) {
      doc.addPage();
      afterTableY = 20;
    }

    const boxWidth = 78;
    const boxX = pageWidth - margin - boxWidth;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(boxX, afterTableY - 3, boxWidth, totalsRows.length * 6.5 + 6, 1.5, 1.5, 'FD');

    let ty = afterTableY + 2;
    totalsRows.forEach(([lbl, val], idx) => {
      const isTotal = lbl.toLowerCase().includes('total') || lbl.toLowerCase().includes('balance');
      doc.setFont(style.fontFamily, isTotal ? 'bold' : 'normal');
      doc.setFontSize(isTotal ? 9.5 : 8.5);
      doc.setTextColor(isTotal ? accentRgb[0] : 71, isTotal ? accentRgb[1] : 85, isTotal ? accentRgb[2] : 105);
      doc.text(lbl, boxX + 3, ty);
      doc.setTextColor(15, 23, 42);
      doc.text(val, boxX + boxWidth - 3, ty, { align: 'right' });
      ty += idx === totalsRows.length - 1 ? 5 : 6.5;
    });
    afterTableY = ty + 6;
  }

  // --- Bill Payment Terms, Bank Details & Signatory ---
  if (template.billConfig) {
    if (afterTableY + 26 > pageHeight - 16) {
      doc.addPage();
      afterTableY = 20;
    }
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    if (template.billConfig.paymentTermsText) {
      doc.setFont(style.fontFamily, 'bold');
      doc.text('Terms & Conditions:', margin, afterTableY);
      doc.setFont(style.fontFamily, 'normal');
      doc.text(template.billConfig.paymentTermsText, margin, afterTableY + 4, {
        maxWidth: pageWidth - margin * 2,
      });
      afterTableY += 10;
    }
    if (template.billConfig.showBankDetails && template.billConfig.bankDetailsText) {
      doc.setFont(style.fontFamily, 'bold');
      doc.text('Bank Transfer Details:', margin, afterTableY);
      doc.setFont(style.fontFamily, 'normal');
      doc.text(template.billConfig.bankDetailsText, margin, afterTableY + 4, {
        maxWidth: pageWidth - margin * 2,
      });
      afterTableY += 10;
    }
    if (template.billConfig.showSignatureBlock) {
      doc.setDrawColor(148, 163, 184);
      doc.line(margin, afterTableY + 10, margin + 58, afterTableY + 10);
      doc.line(pageWidth - margin - 58, afterTableY + 10, pageWidth - margin, afterTableY + 10);
      doc.setFontSize(7.5);
      doc.text('Authorized Company Signatory', margin, afterTableY + 14);
      doc.text('Client Acceptance & Stamp', pageWidth - margin - 58, afterTableY + 14);
    }
  } else if (payload.notes) {
    doc.setFont(style.fontFamily, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Notes: ${payload.notes}`, margin, afterTableY, {
      maxWidth: pageWidth - margin * 2,
    });
  }

  // --- Page Footers ---
  const totalPages = doc.getNumberOfPages();
  const generatedStamp = new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFont(style.fontFamily, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(style.footerText, margin, pageHeight - 8);
    const rightFoot = [
      style.showGeneratedTimestamp ? `Generated: ${generatedStamp}` : '',
      style.showPageNumbers ? `Page ${p} of ${totalPages}` : '',
    ]
      .filter(Boolean)
      .join('  ·  ');
    if (rightFoot) {
      doc.text(rightFoot, pageWidth - margin, pageHeight - 8, { align: 'right' });
    }
  }

  return doc.output('blob');
}

function renderXlsxFromTemplate(
  template: DocumentTemplate,
  payload: TemplatePayload
): Blob {
  const style = template.xlsxStyle;
  if (!style) {
    throw new TemplateUnavailableError(
      template.category,
      'XLSX',
      `Template "${template.name}" is missing required Excel (XLSX) workbook configuration.`
    );
  }

  const columns = resolveEffectiveColumns(template, payload);
  const currency = payload.currency || style.currencyCode || 'AED';
  const aoa: Array<Array<string | number>> = [];

  let headerRowIndex = 0;

  if (style.includeCoverHeader) {
    aoa.push([style.companyName]);
    aoa.push([style.titleBanner || payload.title]);
    aoa.push([payload.subtitle || style.subtitleBanner]);
    const metaLine: string[] = [
      `Template: ${template.code} (${template.origin} v${template.version})`,
      `Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC`,
    ];
    if (payload.documentNumber) metaLine.push(`Doc #: ${payload.documentNumber}`);
    if (payload.party?.name) metaLine.push(`${payload.party.label}: ${payload.party.name}`);
    aoa.push([metaLine.join('   |   ')]);
    aoa.push([]);
    headerRowIndex = aoa.length;
  }

  // Table header row
  aoa.push(columns.map((c) => c.label));

  // Data rows
  const numericTotals: Record<string, number> = {};
  for (const row of payload.rows) {
    const outRow: Array<string | number> = columns.map((col) => {
      const raw = row[col.key];
      if (raw === null || raw === undefined) return '';
      if (col.format === 'currency' || col.format === 'number') {
        const num = Number(raw);
        if (!Number.isNaN(num)) {
          numericTotals[col.key] = (numericTotals[col.key] ?? 0) + num;
          return Math.round(num * 100) / 100;
        }
      }
      return formatCellValue(raw, col, currency);
    });
    aoa.push(outRow);
  }

  // Optional totals row
  if (style.includeTotalsRow && payload.rows.length > 0) {
    const hasNumeric = columns.some(
      (c) => (c.format === 'currency' || c.format === 'number') && numericTotals[c.key] !== undefined
    );
    if (hasNumeric) {
      const totalsRow: Array<string | number> = columns.map((col, idx) => {
        if (idx === 0) return 'TOTAL';
        if ((col.format === 'currency' || col.format === 'number') && numericTotals[col.key] !== undefined) {
          return Math.round(numericTotals[col.key] * 100) / 100;
        }
        return '';
      });
      aoa.push(totalsRow);
    }
  }

  // Optional explicit financial totals block
  if (payload.totals) {
    aoa.push([]);
    if (payload.totals.subtotal !== undefined) aoa.push(['Net Subtotal', payload.totals.subtotal, currency]);
    if (payload.totals.taxAmount !== undefined) aoa.push(['VAT / Tax Amount', payload.totals.taxAmount, currency]);
    if (payload.totals.totalAmount !== undefined) aoa.push(['Grand Total', payload.totals.totalAmount, currency]);
  }

  const wb = XLSX.utils.book_new();
  const sheetName = (style.sheetName || 'Export').slice(0, 31);
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Column widths from template
  ws['!cols'] = columns.map((c) => ({
    wch: Math.max(c.width ?? c.label.length + 6, 12),
  }));

  // Auto-filter on table header row
  if (style.autoFilter && columns.length > 0 && payload.rows.length > 0) {
    const startRef = XLSX.utils.encode_cell({ r: headerRowIndex, c: 0 });
    const endRef = XLSX.utils.encode_cell({
      r: headerRowIndex + payload.rows.length,
      c: columns.length - 1,
    });
    ws['!autofilter'] = { ref: `${startRef}:${endRef}` };
  }

  XLSX.utils.book_append_sheet(wb, ws, sheetName);

  // Metadata audit sheet
  if (style.includeMetadataSheet) {
    const metaAoa: Array<Array<string | number>> = [
      ['Yasrah Document Template Metadata', ''],
      ['Template Code', template.code],
      ['Template Name', template.name],
      ['Template Origin', template.origin],
      ['Template Version', template.version],
      ['Document Category', TEMPLATE_CATEGORY_LABELS[template.category]],
      ['Output Format', 'XLSX'],
      ['Document Title', payload.title],
      ['Record Count', payload.rows.length],
      ['Currency', currency],
      ['Generated At (UTC)', new Date().toISOString()],
    ];
    if (payload.metadata) {
      payload.metadata.forEach((m) => metaAoa.push([m.label, m.value]));
    }
    const metaWs = XLSX.utils.aoa_to_sheet(metaAoa);
    metaWs['!cols'] = [{ wch: 28 }, { wch: 48 }];
    XLSX.utils.book_append_sheet(wb, metaWs, 'Template Info');
  }

  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function escapeCsvCell(val: string, delimiter: string, quoteAll: boolean): string {
  const needsQuotes =
    quoteAll ||
    val.includes(delimiter) ||
    val.includes('"') ||
    val.includes('\n') ||
    val.includes('\r');
  if (!needsQuotes) return val;
  return `"${val.replace(/"/g, '""')}"`;
}

export function renderCsvStringFromTemplate(
  template: DocumentTemplate,
  payload: TemplatePayload
): string {
  const style = template.csvStyle;
  if (!style) {
    throw new TemplateUnavailableError(
      template.category,
      'CSV',
      `Template "${template.name}" is missing required CSV formatting configuration.`
    );
  }

  const delimiter = style.delimiter || ',';
  const currency = payload.currency || 'AED';
  const columns = resolveEffectiveColumns(template, payload);
  const lines: string[] = [];
  const pfx = style.headerPrefixComment || '#';

  if (style.includeMetadataHeader) {
    lines.push(`${pfx} Company: ${style.companyName}`);
    lines.push(`${pfx} Document: ${payload.title}`);
    lines.push(
      `${pfx} Template: ${template.code} (${template.name} · ${template.origin} v${template.version})`
    );
    lines.push(`${pfx} Generated: ${new Date().toISOString()}`);
    if (payload.documentNumber) lines.push(`${pfx} Reference: ${payload.documentNumber}`);
  }

  lines.push(columns.map((c) => escapeCsvCell(c.label, delimiter, style.quoteAllFields)).join(delimiter));

  for (const row of payload.rows) {
    lines.push(
      columns
        .map((col) => {
          const raw = row[col.key];
          const formatted =
            col.format === 'currency' && raw !== null && raw !== undefined && !Number.isNaN(Number(raw))
              ? Number(raw).toFixed(2)
              : formatCellValue(raw, col, currency);
          return escapeCsvCell(formatted, delimiter, style.quoteAllFields);
        })
        .join(delimiter)
    );
  }

  if (style.includeSummaryFooter) {
    const summaryParts = [`Total Rows: ${payload.rows.length}`];
    if (payload.totals?.totalAmount !== undefined) {
      summaryParts.push(`Grand Total: ${currency} ${payload.totals.totalAmount.toFixed(2)}`);
    }
    lines.push(`${pfx} Summary: ${summaryParts.join(' | ')}`);
  }

  const content = lines.join('\r\n') + '\r\n';
  return style.includeUtf8Bom ? `\uFEFF${content}` : content;
}

function renderCsvFromTemplate(
  template: DocumentTemplate,
  payload: TemplatePayload
): Blob {
  const content = renderCsvStringFromTemplate(template, payload);
  return new Blob([content], { type: 'text/csv;charset=utf-8;' });
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFilenameBase(base: string): string {
  return (
    base
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 80) || 'yasrah_export'
  );
}

/**
 * Unified Templated File Generator — strictly enforces the execution workflow:
 * 1. Identify requested format & document category.
 * 2. Resolve the matching active Custom or Predefined template (never substitutes types/formats).
 * 3. Throw TemplateUnavailableError if no active matching template exists.
 * 4. Populate and render the exact format preserving structure, layout & styling.
 * 5. Trigger browser file download attachment.
 */
export function generateTemplatedDownload(
  request: TemplatedDownloadRequest
): TemplatedDownloadResult {
  const { category, format, templateId, payload, triggerDownload = true } = request;

  // Step 1-3: Strict template resolution (throws TemplateUnavailableError when unavailable)
  const template = resolveTemplate(category, format, templateId);

  // Step 4: Populate & render strictly in requested format
  let blob: Blob;
  let ext: string;

  if (format === 'PDF') {
    blob = renderPdfFromTemplate(template, payload);
    ext = 'pdf';
  } else if (format === 'XLSX') {
    blob = renderXlsxFromTemplate(template, payload);
    ext = 'xlsx';
  } else if (format === 'CSV') {
    blob = renderCsvFromTemplate(template, payload);
    ext = 'csv';
  } else {
    throw new TemplateUnavailableError(category, format, `Unsupported export format: ${String(format)}`);
  }

  const filename = `${sanitizeFilenameBase(payload.filenameBase)}.${ext}`;

  // Step 5: Deliver downloadable attachment
  if (triggerDownload) {
    triggerFileDownload(blob, filename);
  }

  return {
    blob,
    filename,
    template,
    format,
    category,
    rowCount: payload.rows.length,
  };
}

/**
 * Helper to parse raw CSV strings returned from backend reports into structured rows & columns
 * so they can be rendered through the configured PDF, XLSX, or CSV template without bypassing templates.
 */
export function parseCsvToStructuredData(csvText: string): {
  columns: TemplateColumnDef[];
  rows: Array<Record<string, unknown>>;
} {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length === 0) {
    return { columns: [], rows: [] };
  }

  const parseLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = parseLine(lines[0]);
  const columns: TemplateColumnDef[] = headers.map((h, i) => {
    const key = h.toLowerCase().replace(/[^a-z0-9]+/g, '_') || `col_${i}`;
    return {
      key,
      label: h
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase()),
      align: 'left',
      format: 'text',
    };
  });

  const rows: Array<Record<string, unknown>> = [];
  for (let r = 1; r < lines.length; r++) {
    const values = parseLine(lines[r]);
    const rec: Record<string, unknown> = {};
    columns.forEach((col, idx) => {
      const raw = values[idx] ?? '';
      const num = Number(raw);
      if (raw !== '' && !Number.isNaN(num) && /^-?\d+(\.\d+)?$/.test(raw)) {
        rec[col.key] = num;
        col.align = 'right';
        col.format = 'number';
      } else {
        rec[col.key] = raw;
      }
    });
    rows.push(rec);
  }

  return { columns, rows };
}
