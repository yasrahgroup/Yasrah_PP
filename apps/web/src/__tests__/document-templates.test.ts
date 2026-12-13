import { beforeEach, describe, expect, it } from 'vitest';
import {
  deleteCustomTemplate,
  generateTemplatedDownload,
  listAllTemplates,
  PREDEFINED_TEMPLATES,
  resetPredefinedTemplates,
  resolveTemplate,
  saveTemplate,
  TemplateUnavailableError,
  toggleTemplateActive,
  type ExportFormat,
  type TemplateCategory,
} from '../shared/templates';

const ALL_CATEGORIES: TemplateCategory[] = [
  'BILL',
  'SUBSCRIPTION_BILL',
  'QUOTATION',
  'PURCHASE_ORDER',
  'REPORT',
  'AUDIT_LOG',
  'GLASS_SPEC',
  'SUBSCRIPTION_REPORT',
];

const ALL_FORMATS: ExportFormat[] = ['PDF', 'XLSX', 'CSV'];

const SAMPLE_PAYLOAD = {
  filenameBase: 'test-export',
  title: 'Test Document',
  subtitle: 'Automated Verification',
  documentNumber: 'DOC-2026-001',
  issueDate: '2026-12-13',
  currency: 'AED',
  columns: [
    { key: 'code', label: 'Code' },
    { key: 'amount', label: 'Amount', align: 'right' as const },
  ],
  rows: [
    { code: 'ITEM-01', amount: 1250 },
    { code: 'ITEM-02', amount: 750 },
  ],
  totals: {
    subtotal: 2000,
    taxAmount: 100,
    totalAmount: 2100,
  },
};

describe('Document & Export Template Engine', () => {
  beforeEach(() => {
    window.localStorage.clear();
    for (const tpl of listAllTemplates()) {
      if (tpl.origin === 'CUSTOM') {
        deleteCustomTemplate(tpl.id);
      }
    }
    resetPredefinedTemplates();
  });

  it('ships active predefined templates for every category and format (BILL, PDF, XLSX, CSV)', () => {
    expect(PREDEFINED_TEMPLATES.length).toBe(ALL_CATEGORIES.length * ALL_FORMATS.length);
    for (const category of ALL_CATEGORIES) {
      for (const format of ALL_FORMATS) {
        const resolved = resolveTemplate(category, format);
        expect(resolved.category).toBe(category);
        expect(resolved.format).toBe(format);
        expect(resolved.isActive).toBe(true);
      }
    }
  });

  it('prefers an active CUSTOM template over PREDEFINED templates for the same category and format', () => {
    const base = resolveTemplate('BILL', 'PDF');
    expect(base.origin).toBe('PREDEFINED');

    const custom = saveTemplate({
      ...base,
      id: 'custom-bill-pdf-test',
      code: 'CUSTOM-BILL-PDF-01',
      name: 'Custom Executive Bill PDF',
      origin: 'CUSTOM',
      isActive: true,
      isDefault: true,
      version: 1,
    });

    const resolved = resolveTemplate('BILL', 'PDF');
    expect(resolved.id).toBe(custom.id);
    expect(resolved.origin).toBe('CUSTOM');
  });

  it('never substitutes one template category or format for another and throws TemplateUnavailableError when unavailable', () => {
    const billCsv = resolveTemplate('BILL', 'CSV');
    toggleTemplateActive(billCsv.id, false);

    // Must throw TemplateUnavailableError — never fall back to BILL PDF/XLSX or REPORT CSV
    expect(() => resolveTemplate('BILL', 'CSV')).toThrow(TemplateUnavailableError);
    expect(() =>
      generateTemplatedDownload({
        category: 'BILL',
        format: 'CSV',
        payload: SAMPLE_PAYLOAD,
        triggerDownload: false,
      })
    ).toThrow(TemplateUnavailableError);

    // Other formats and categories remain unaffected
    expect(resolveTemplate('BILL', 'PDF').format).toBe('PDF');
    expect(resolveTemplate('REPORT', 'CSV').category).toBe('REPORT');
  });

  it('generates formatted CSV, XLSX, and PDF blobs using their configured templates', () => {
    const csvRes = generateTemplatedDownload({
      category: 'BILL',
      format: 'CSV',
      payload: SAMPLE_PAYLOAD,
      triggerDownload: false,
    });
    expect(csvRes.filename).toMatch(/\.csv$/);
    expect(csvRes.blob.size).toBeGreaterThan(0);
    expect(csvRes.template.category).toBe('BILL');
    expect(csvRes.template.format).toBe('CSV');

    const xlsxRes = generateTemplatedDownload({
      category: 'REPORT',
      format: 'XLSX',
      payload: SAMPLE_PAYLOAD,
      triggerDownload: false,
    });
    expect(xlsxRes.filename).toMatch(/\.xlsx$/);
    expect(xlsxRes.blob.size).toBeGreaterThan(0);
    expect(xlsxRes.template.format).toBe('XLSX');

    const pdfRes = generateTemplatedDownload({
      category: 'BILL',
      format: 'PDF',
      payload: SAMPLE_PAYLOAD,
      triggerDownload: false,
    });
    expect(pdfRes.filename).toMatch(/\.pdf$/);
    expect(pdfRes.blob.size).toBeGreaterThan(0);
    expect(pdfRes.template.format).toBe('PDF');
    expect(listAllTemplates().length).toBe(24);
  });
});
