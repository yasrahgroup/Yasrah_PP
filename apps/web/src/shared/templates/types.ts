export type ExportFormat = 'PDF' | 'XLSX' | 'CSV';

export type TemplateCategory =
  | 'BILL'
  | 'SUBSCRIPTION_BILL'
  | 'QUOTATION'
  | 'PURCHASE_ORDER'
  | 'REPORT'
  | 'AUDIT_LOG'
  | 'GLASS_SPEC'
  | 'SUBSCRIPTION_REPORT';

export type TemplateOrigin = 'PREDEFINED' | 'CUSTOM';

export interface TemplateColumnDef {
  key: string;
  label: string;
  width?: number;
  align?: 'left' | 'right' | 'center';
  format?: 'text' | 'currency' | 'number' | 'date' | 'percent';
}

export interface BillTemplateConfig {
  documentTitle: string;
  showCompanyLogoBlock: boolean;
  showTrnNumber: boolean;
  showTaxBreakdown: boolean;
  showBankDetails: boolean;
  showSignatureBlock: boolean;
  taxLabel: string;
  taxRatePct: number;
  paymentTermsText: string;
  bankDetailsText: string;
}

export interface PdfTemplateStyle {
  pageOrientation: 'portrait' | 'landscape';
  pageSize: 'a4' | 'letter';
  primaryColor: string;
  accentColor: string;
  headerBgColor: string;
  fontFamily: 'helvetica' | 'times' | 'courier';
  showPageNumbers: boolean;
  showGeneratedTimestamp: boolean;
  headerTitle: string;
  headerSubtitle: string;
  companyName: string;
  companyAddress: string;
  companyTrn: string;
  footerText: string;
}

export interface XlsxTemplateStyle {
  sheetName: string;
  includeCoverHeader: boolean;
  includeMetadataSheet: boolean;
  includeTotalsRow: boolean;
  autoFilter: boolean;
  titleBanner: string;
  subtitleBanner: string;
  companyName: string;
  currencyCode: string;
  dateFormat: string;
}

export interface CsvTemplateStyle {
  delimiter: ',' | ';' | '\t';
  includeUtf8Bom: boolean;
  includeMetadataHeader: boolean;
  includeSummaryFooter: boolean;
  quoteAllFields: boolean;
  headerPrefixComment: string;
  companyName: string;
  dateFormat: string;
}

export interface DocumentTemplate {
  id: string;
  code: string;
  name: string;
  description: string;
  category: TemplateCategory;
  format: ExportFormat;
  origin: TemplateOrigin;
  isActive: boolean;
  isDefault: boolean;
  version: number;
  columns: TemplateColumnDef[];
  billConfig?: BillTemplateConfig;
  pdfStyle?: PdfTemplateStyle;
  xlsxStyle?: XlsxTemplateStyle;
  csvStyle?: CsvTemplateStyle;
  createdAt: string;
  updatedAt: string;
}

export interface TemplatePartyInfo {
  label: string;
  name: string;
  address?: string;
  trn?: string;
  email?: string;
  phone?: string;
}

export interface TemplateTotalsInfo {
  subtotal?: number;
  discountAmount?: number;
  taxAmount?: number;
  totalAmount?: number;
  paidAmount?: number;
  balanceDue?: number;
  label?: string;
}

export interface TemplatePayload {
  title: string;
  subtitle?: string;
  filenameBase: string;
  documentNumber?: string;
  issueDate?: string;
  dueDate?: string;
  currency?: string;
  party?: TemplatePartyInfo;
  metadata?: Array<{ label: string; value: string }>;
  columns?: TemplateColumnDef[];
  rows: Array<Record<string, unknown>>;
  totals?: TemplateTotalsInfo;
  notes?: string;
}

export interface TemplatedDownloadRequest {
  category: TemplateCategory;
  format: ExportFormat;
  templateId?: string;
  payload: TemplatePayload;
  triggerDownload?: boolean;
}

export interface TemplatedDownloadResult {
  blob: Blob;
  filename: string;
  template: DocumentTemplate;
  format: ExportFormat;
  category: TemplateCategory;
  rowCount: number;
}

export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, string> = {
  BILL: 'Bill & Tax Invoice',
  SUBSCRIPTION_BILL: 'Subscription Tax Bill',
  QUOTATION: 'Sales Quotation & Order',
  PURCHASE_ORDER: 'Purchase Order & Supplier Bill',
  REPORT: 'Operations & Analytics Report',
  AUDIT_LOG: 'Audit & Compliance Trail',
  GLASS_SPEC: 'Glass Engineering Specification',
  SUBSCRIPTION_REPORT: 'Subscription Commercial Report',
};

export const EXPORT_FORMAT_LABELS: Record<ExportFormat, string> = {
  PDF: 'PDF Document',
  XLSX: 'Excel Workbook (XLSX)',
  CSV: 'Structured CSV',
};

export class TemplateUnavailableError extends Error {
  public readonly category: TemplateCategory;
  public readonly format: ExportFormat;
  public readonly reason: string;

  constructor(category: TemplateCategory, format: ExportFormat, reason?: string) {
    const catLabel = TEMPLATE_CATEGORY_LABELS[category] ?? category;
    const fmtLabel = EXPORT_FORMAT_LABELS[format] ?? format;
    const detail =
      reason ||
      `No active ${fmtLabel} template is configured for "${catLabel}". Configure or activate a matching template in Document Templates before downloading.`;
    super(detail);
    this.name = 'TemplateUnavailableError';
    this.category = category;
    this.format = format;
    this.reason = detail;
  }
}
