import { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  FileSpreadsheet,
  Table2,
  Plus,
  Copy,
  Trash2,
  Download,
  Check,
  RotateCcw,
  AlertTriangle,
  Search,
} from 'lucide-react';
import { useAppToast } from '../../../App';
import { documentTemplatesApi } from '../../../shared/api/endpoints';
import {
  EXPORT_FORMAT_LABELS,
  TEMPLATE_CATEGORY_LABELS,
  TemplateUnavailableError,
  deleteCustomTemplate,
  generateTemplatedDownload,
  hydrateTemplatesFromServer,
  listAllTemplates,
  renderCsvStringFromTemplate,
  resetPredefinedTemplates,
  saveTemplate,
  setTemplateAsDefault,
  subscribeTemplates,
  toggleTemplateActive,
  type DocumentTemplate,
  type ExportFormat,
  type TemplateCategory,
  type TemplatePayload,
} from '../../../shared/templates';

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

function buildSamplePayload(template: DocumentTemplate): TemplatePayload {
  const today = new Date().toISOString().slice(0, 10);
  if (template.category === 'BILL' || template.category === 'SUBSCRIPTION_BILL') {
    return {
      title: `${template.billConfig?.documentTitle || 'TAX INVOICE'} — Sample Preview`,
      subtitle: template.name,
      filenameBase: `sample_${template.code.toLowerCase()}`,
      documentNumber: 'INV-2026-0412',
      issueDate: today,
      dueDate: '2027-01-12',
      currency: 'AED',
      party: {
        label: 'Bill To',
        name: 'Al Noor Architectural Facades LLC',
        address: 'Office 1402, Business Bay, Dubai, UAE',
        trn: '100394812000003',
        email: 'accounts@alnoorfacades.ae',
      },
      metadata: [
        { label: 'Order Ref', value: 'SO-2026-0194' },
        { label: 'Payment Terms', value: 'Net 30 Days' },
      ],
      rows:
        template.category === 'SUBSCRIPTION_BILL'
          ? [
              {
                invoiceNumber: 'SUB-2026-0092',
                description: 'Yasrah Glass ERP — Enterprise Plan (25 Seats + 3D Studio)',
                period: 'Dec 2026 – Jan 2027',
                quantity: 1,
                unitPrice: 4800,
                amount: 4800,
                currency: 'AED',
                subtotal: 4800,
                taxAmount: 240,
                totalAmount: 5040,
                status: 'ISSUED',
              },
            ]
          : [
              {
                invoiceNumber: 'INV-2026-0412',
                customerName: 'Al Noor Architectural Facades LLC',
                description: '28mm Double Low-E Tempered IGU (6+16Ar+6) — 180 sqm',
                issueDate: today,
                dueDate: '2027-01-12',
                currency: 'AED',
                subtotal: 62640,
                taxAmount: 3132,
                totalAmount: 65772,
                status: 'ISSUED',
              },
              {
                invoiceNumber: 'INV-2026-0413',
                customerName: 'Al Noor Architectural Facades LLC',
                description: '13.52mm Acoustic Laminated Balustrade Glass — 74 sqm',
                issueDate: today,
                dueDate: '2027-01-12',
                currency: 'AED',
                subtotal: 28860,
                taxAmount: 1443,
                totalAmount: 30303,
                status: 'ISSUED',
              },
            ],
      totals: {
        subtotal: template.category === 'SUBSCRIPTION_BILL' ? 4800 : 91500,
        taxAmount: template.category === 'SUBSCRIPTION_BILL' ? 240 : 4575,
        totalAmount: template.category === 'SUBSCRIPTION_BILL' ? 5040 : 96075,
      },
    };
  }

  if (template.category === 'QUOTATION') {
    return {
      title: 'Architectural Glazing Quotation QT-2026-0088',
      subtitle: 'Marina Bay Tower — Curtain Wall Package',
      filenameBase: `sample_${template.code.toLowerCase()}`,
      documentNumber: 'QT-2026-0088',
      issueDate: today,
      dueDate: '2027-01-15',
      currency: 'AED',
      party: { label: 'Prepared For', name: 'Emirates Horizon Contracting', email: 'tenders@ehc.ae' },
      rows: [
        {
          reference: 'QT-2026-0088',
          customerName: 'Emirates Horizon Contracting',
          specification: 'Double Low-E Solar Control 6+16Ar+6mm Tempered (420 sqm)',
          validUntil: '2027-01-15',
          totalAmount: 146160,
          status: 'SENT',
        },
      ],
      totals: { subtotal: 146160, taxAmount: 7308, totalAmount: 153468 },
    };
  }

  if (template.category === 'PURCHASE_ORDER') {
    return {
      title: 'Purchase Order PO-2026-0309',
      subtitle: 'Raw Jumbo Glass & Consumables Supply',
      filenameBase: `sample_${template.code.toLowerCase()}`,
      documentNumber: 'PO-2026-0309',
      issueDate: today,
      dueDate: '2026-12-27',
      currency: 'AED',
      party: { label: 'Supplier', name: 'Gulf Float Glass Industries', email: 'orders@gulffloat.ae' },
      rows: [
        {
          poNumber: 'PO-2026-0309',
          supplierName: 'Gulf Float Glass Industries',
          orderDate: today,
          expectedDate: '2026-12-27',
          currency: 'AED',
          totalAmount: 46800,
          status: 'APPROVED',
        },
      ],
      totals: { subtotal: 46800, taxAmount: 2340, totalAmount: 49140 },
    };
  }

  return {
    title: `${TEMPLATE_CATEGORY_LABELS[template.category]} — Sample Export`,
    subtitle: template.name,
    filenameBase: `sample_${template.code.toLowerCase()}`,
    documentNumber: `DOC-${today.replace(/-/g, '')}`,
    issueDate: today,
    currency: 'AED',
    rows: [
      {
        order_no: 'MO-2026-0118',
        customer_name: 'Al Noor Facades LLC',
        product_name: '28mm Double Low-E Tempered IGU',
        quantity: 180,
        delivery_date: '2026-12-22',
        status: 'IN_PRODUCTION',
      },
      {
        order_no: 'MO-2026-0122',
        customer_name: 'Emirates Horizon Contracting',
        product_name: '13.52mm Acoustic Laminated Glass',
        quantity: 74,
        delivery_date: '2026-12-24',
        status: 'COMPLETED',
      },
    ],
  };
}

function buildBlankCustomTemplate(category: TemplateCategory, format: ExportFormat): DocumentTemplate {
  const now = new Date().toISOString();
  const baseCode = `CUST-${category.slice(0, 5)}-${format}-${String(Date.now()).slice(-3)}`;
  const isBillLike =
    category === 'BILL' ||
    category === 'SUBSCRIPTION_BILL' ||
    category === 'QUOTATION' ||
    category === 'PURCHASE_ORDER';

  return {
    id: `tpl-custom-${Date.now()}`,
    code: baseCode,
    name: `Custom ${TEMPLATE_CATEGORY_LABELS[category]} (${format})`,
    description: `Custom ${format} template configured for ${TEMPLATE_CATEGORY_LABELS[category]}.`,
    category,
    format,
    origin: 'CUSTOM',
    isActive: true,
    isDefault: true,
    version: 1,
    columns: [],
    billConfig: isBillLike
      ? {
          documentTitle: `${TEMPLATE_CATEGORY_LABELS[category].toUpperCase()}`,
          showCompanyLogoBlock: true,
          showTrnNumber: true,
          showTaxBreakdown: true,
          showBankDetails: category === 'BILL' || category === 'SUBSCRIPTION_BILL',
          showSignatureBlock: true,
          taxLabel: 'UAE Standard VAT',
          taxRatePct: 5,
          paymentTermsText: 'Net 30 Days from document issue date.',
          bankDetailsText: 'Emirates NBD · IBAN: AE420260001015482910401 · AED',
        }
      : undefined,
    pdfStyle:
      format === 'PDF'
        ? {
            pageOrientation: category === 'REPORT' || category === 'AUDIT_LOG' ? 'landscape' : 'portrait',
            pageSize: 'a4',
            primaryColor: '#0F172A',
            accentColor: '#1D4ED8',
            headerBgColor: '#0F172A',
            fontFamily: 'helvetica',
            showPageNumbers: true,
            showGeneratedTimestamp: true,
            headerTitle: TEMPLATE_CATEGORY_LABELS[category].toUpperCase(),
            headerSubtitle: 'Custom Configured Document Layout',
            companyName: 'Yasrah Architectural Glass Industries LLC',
            companyAddress: 'Plot 412, Dubai Industrial City, Dubai, UAE',
            companyTrn: 'TRN 100482917300003',
            footerText: 'Yasrah Architectural Glass ERP · Custom Template Output',
          }
        : undefined,
    xlsxStyle:
      format === 'XLSX'
        ? {
            sheetName: TEMPLATE_CATEGORY_LABELS[category].slice(0, 28),
            includeCoverHeader: true,
            includeMetadataSheet: true,
            includeTotalsRow: true,
            autoFilter: true,
            titleBanner: TEMPLATE_CATEGORY_LABELS[category].toUpperCase(),
            subtitleBanner: 'Custom Excel Workbook Template',
            companyName: 'Yasrah Architectural Glass Industries LLC',
            currencyCode: 'AED',
            dateFormat: 'YYYY-MM-DD',
          }
        : undefined,
    csvStyle:
      format === 'CSV'
        ? {
            delimiter: ',',
            includeUtf8Bom: true,
            includeMetadataHeader: true,
            includeSummaryFooter: true,
            quoteAllFields: false,
            headerPrefixComment: '#',
            companyName: 'Yasrah Architectural Glass Industries LLC',
            dateFormat: 'YYYY-MM-DD',
          }
        : undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export function DocumentTemplatesPage() {
  const toast = useAppToast();
  const [templates, setTemplates] = useState<DocumentTemplate[]>(() => listAllTemplates());
  const [formatFilter, setFormatFilter] = useState<'ALL' | ExportFormat>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | TemplateCategory>('ALL');
  const [originFilter, setOriginFilter] = useState<'ALL' | 'PREDEFINED' | 'CUSTOM'>('ALL');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(() => listAllTemplates()[0]?.id ?? '');
  const [draft, setDraft] = useState<DocumentTemplate | null>(null);
  const [creatingModalOpen, setCreatingModalOpen] = useState(false);
  const [newCategory, setNewCategory] = useState<TemplateCategory>('BILL');
  const [newFormat, setNewFormat] = useState<ExportFormat>('PDF');

  useEffect(() => {
    const unsub = subscribeTemplates(() => setTemplates(listAllTemplates()));
    documentTemplatesApi
      .list()
      .then((serverList) => {
        if (Array.isArray(serverList) && serverList.length > 0) {
          hydrateTemplatesFromServer(serverList);
          setTemplates(listAllTemplates());
        }
      })
      .catch(() => {
        // Local registry remains authoritative when offline
      });
    return unsub;
  }, []);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (formatFilter !== 'ALL' && t.format !== formatFilter) return false;
      if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
      if (originFilter !== 'ALL' && t.origin !== originFilter) return false;
      if (q && !`${t.name} ${t.code} ${t.description} ${TEMPLATE_CATEGORY_LABELS[t.category]}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [templates, formatFilter, categoryFilter, originFilter, search]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedId) ?? filteredTemplates[0] ?? null,
    [templates, selectedId, filteredTemplates]
  );

  useEffect(() => {
    if (selectedTemplate) {
      setDraft(JSON.parse(JSON.stringify(selectedTemplate)) as DocumentTemplate);
    } else {
      setDraft(null);
    }
  }, [selectedTemplate]);

  // Coverage audit: check if any (category, format) pair has zero active templates
  const unavailableSlots = useMemo(() => {
    const gaps: Array<{ category: TemplateCategory; format: ExportFormat }> = [];
    for (const cat of ALL_CATEGORIES) {
      for (const fmt of ALL_FORMATS) {
        const hasActive = templates.some((t) => t.category === cat && t.format === fmt && t.isActive);
        if (!hasActive) gaps.push({ category: cat, format: fmt });
      }
    }
    return gaps;
  }, [templates]);

  const stats = useMemo(() => {
    const total = templates.length;
    const active = templates.filter((t) => t.isActive).length;
    const custom = templates.filter((t) => t.origin === 'CUSTOM').length;
    const billCount = templates.filter((t) => t.category === 'BILL' || t.category === 'SUBSCRIPTION_BILL').length;
    return { total, active, custom, billCount };
  }, [templates]);

  const handleSaveDraft = () => {
    if (!draft) return;
    const saved = saveTemplate(draft);
    setSelectedId(saved.id);
    documentTemplatesApi.update(saved.id, saved).catch(() => {
      documentTemplatesApi.create(saved).catch(() => {});
    });
    toast.success('Template Saved', `"${saved.name}" (${saved.code} v${saved.version}) is now active for exports.`);
  };

  const handleCloneAsCustom = (source: DocumentTemplate) => {
    const now = new Date().toISOString();
    const cloned: DocumentTemplate = {
      ...(JSON.parse(JSON.stringify(source)) as DocumentTemplate),
      id: `tpl-custom-${Date.now()}`,
      code: `CUST-${source.code.replace(/^TPL-/, '')}`,
      name: `${source.name} (Custom)`,
      origin: 'CUSTOM',
      isActive: true,
      isDefault: true,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    const saved = saveTemplate(cloned);
    setSelectedId(saved.id);
    documentTemplatesApi.create(saved).catch(() => {});
    toast.success('Custom Template Created', `Cloned "${source.name}" and set as active custom template.`);
  };

  const handleCreateCustom = () => {
    const created = buildBlankCustomTemplate(newCategory, newFormat);
    const saved = saveTemplate(created);
    setSelectedId(saved.id);
    setCreatingModalOpen(false);
    documentTemplatesApi.create(saved).catch(() => {});
    toast.success('Custom Template Created', `"${saved.name}" will now be applied to ${newFormat} downloads.`);
  };

  const handleToggleActive = (tpl: DocumentTemplate) => {
    const updated = toggleTemplateActive(tpl.id, !tpl.isActive);
    if (updated) {
      documentTemplatesApi.update(updated.id, { isActive: updated.isActive }).catch(() => {});
      toast.info(
        updated.isActive ? 'Template Activated' : 'Template Deactivated',
        updated.isActive
          ? `"${updated.name}" is enabled for file downloads.`
          : `"${updated.name}" is disabled. If no other active template covers ${TEMPLATE_CATEGORY_LABELS[updated.category]} (${updated.format}), downloads will inform the user.`
      );
    }
  };

  const handleSetDefault = (tpl: DocumentTemplate) => {
    const updated = setTemplateAsDefault(tpl.id);
    if (updated) {
      documentTemplatesApi.update(updated.id, { isDefault: true, isActive: true }).catch(() => {});
      toast.success('Default Updated', `"${updated.name}" is now the default ${updated.format} template.`);
    }
  };

  const handleDeleteCustom = (tpl: DocumentTemplate) => {
    if (tpl.origin !== 'CUSTOM') return;
    if (deleteCustomTemplate(tpl.id)) {
      documentTemplatesApi.remove(tpl.id).catch(() => {});
      toast.success('Custom Template Deleted', `Removed "${tpl.name}".`);
    }
  };

  const handleTestDownload = (tpl: DocumentTemplate) => {
    try {
      const sample = buildSamplePayload(tpl);
      const res = generateTemplatedDownload({
        category: tpl.category,
        format: tpl.format,
        templateId: tpl.id,
        payload: sample,
      });
      toast.success(`Downloaded ${res.filename}`, `Rendered with ${res.template.name} (${res.template.code}).`);
    } catch (err) {
      if (err instanceof TemplateUnavailableError) {
        toast.error('Template Enforcement Blocked Download', err.reason);
      } else {
        toast.error('Preview Download Failed', err instanceof Error ? err.message : 'Unable to generate file.');
      }
    }
  };

  const handleResetPredefined = () => {
    resetPredefinedTemplates();
    toast.info('Predefined Templates Restored', 'All predefined Bill, PDF, XLSX, and CSV templates have been restored.');
  };

  const csvPreviewText = useMemo(() => {
    if (!draft || draft.format !== 'CSV') return '';
    try {
      return renderCsvStringFromTemplate(draft, buildSamplePayload(draft)).replace(/^\uFEFF/, '');
    } catch {
      return '';
    }
  }, [draft]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">
            Document &amp; Export Templates
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
            Configure predefined and custom Bill, PDF, Excel (XLSX), and CSV templates enforced across all ERP downloads.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetPredefined}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restore Predefined
          </button>
          <button
            type="button"
            onClick={() => setCreatingModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-brand-primary)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Custom Template
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
          <div className="text-xs text-[var(--color-text-muted)]">Configured Templates</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[var(--color-text-primary)] mt-1">
            {stats.total}
          </div>
          <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            {stats.active} active · {stats.custom} custom
          </div>
        </div>
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
          <div className="text-xs text-[var(--color-text-muted)]">Bill &amp; Tax Templates</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[var(--color-text-primary)] mt-1">
            {stats.billCount}
          </div>
          <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            VAT invoices &amp; SaaS bills
          </div>
        </div>
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
          <div className="text-xs text-[var(--color-text-muted)]">Format Coverage</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[var(--color-text-primary)] mt-1">
            {ALL_CATEGORIES.length * ALL_FORMATS.length - unavailableSlots.length} / {ALL_CATEGORIES.length * ALL_FORMATS.length}
          </div>
          <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            PDF · XLSX · CSV slots covered
          </div>
        </div>
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
          <div className="text-xs text-[var(--color-text-muted)]">Enforcement Policy</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            Strict
          </div>
          <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            No plain-data fallback or substitution
          </div>
        </div>
      </div>

      {/* Coverage Guardrail Banner (only shown if any slot has no active template) */}
      {unavailableSlots.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-amber-950"
        >
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-semibold">
              {unavailableSlots.length} export slot(s) currently have no active template
            </div>
            <p className="text-amber-900">
              Users requesting downloads for{' '}
              {unavailableSlots
                .slice(0, 4)
                .map((s) => `${TEMPLATE_CATEGORY_LABELS[s.category]} (${s.format})`)
                .join(', ')}
              {unavailableSlots.length > 4 ? ` and ${unavailableSlots.length - 4} more` : ''} will be
              notified that the required template is unavailable instead of receiving an unformatted export.
            </p>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--color-bg-primary)]">
            {(['ALL', 'PDF', 'XLSX', 'CSV'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  formatFilter === fmt
                    ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-xs'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {fmt === 'ALL' ? 'All Formats' : fmt}
              </button>
            ))}
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | TemplateCategory)}
            aria-label="Filter by document category"
            className="text-xs rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] px-2.5 py-1.5"
          >
            <option value="ALL">All Document Types</option>
            {ALL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {TEMPLATE_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>

          <select
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value as 'ALL' | 'PREDEFINED' | 'CUSTOM')}
            aria-label="Filter by template origin"
            className="text-xs rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] px-2.5 py-1.5"
          >
            <option value="ALL">Predefined &amp; Custom</option>
            <option value="CUSTOM">Custom Templates Only</option>
            <option value="PREDEFINED">Predefined Templates Only</option>
          </select>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates or codes..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)]"
          />
        </div>
      </div>

      {/* Main Two-Column Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Template Catalog List */}
        <div className="xl:col-span-5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] divide-y divide-[var(--color-border-subtle)] overflow-hidden">
          <div className="px-4 py-3 flex items-center justify-between text-xs text-[var(--color-text-muted)]">
            <span className="font-semibold text-[var(--color-text-primary)]">
              Template Registry ({filteredTemplates.length})
            </span>
            <span>Custom templates take precedence automatically</span>
          </div>

          <div className="max-h-[680px] overflow-y-auto divide-y divide-[var(--color-border-subtle)]">
            {filteredTemplates.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                No templates match the active filter criteria.
              </div>
            ) : (
              filteredTemplates.map((tpl) => {
                const isSelected = selectedTemplate?.id === tpl.id;
                const FormatIcon =
                  tpl.format === 'PDF'
                    ? FileText
                    : tpl.format === 'XLSX'
                      ? FileSpreadsheet
                      : Table2;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedId(tpl.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors flex items-start gap-3 ${
                      isSelected
                        ? 'bg-[var(--color-bg-primary)]'
                        : 'hover:bg-[var(--color-bg-primary)]/60'
                    }`}
                  >
                    <FormatIcon
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        tpl.isActive
                          ? 'text-[var(--color-brand-primary-text)]'
                          : 'text-[var(--color-text-muted)]'
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
                          {tpl.name}
                        </span>
                        <span className="text-[11px] font-mono text-[var(--color-text-muted)] shrink-0">
                          {tpl.format}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                        <span className="font-mono">{tpl.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{TEMPLATE_CATEGORY_LABELS[tpl.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span className={tpl.origin === 'CUSTOM' ? 'text-[var(--color-brand-primary-text)] font-medium' : ''}>
                          {tpl.origin === 'CUSTOM' ? 'Custom' : 'Predefined'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={tpl.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                          {tpl.isActive ? (tpl.isDefault ? 'Default' : 'Active') : 'Disabled'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Editor & Live Preview */}
        <div className="xl:col-span-7 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5 space-y-5">
          {!draft ? (
            <div className="py-12 text-center text-sm text-[var(--color-text-muted)]">
              Select a template from the registry to inspect, customize, or test download.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--color-border-subtle)]">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
                    {draft.name}
                  </h2>
                  <div className="text-xs text-[var(--color-text-muted)] mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono">{draft.code}</span>
                    <span>·</span>
                    <span>{TEMPLATE_CATEGORY_LABELS[draft.category]}</span>
                    <span>·</span>
                    <span>{EXPORT_FORMAT_LABELS[draft.format]}</span>
                    <span>·</span>
                    <span className="font-mono">v{draft.version}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleTestDownload(draft)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-brand-primary)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Test Download ({draft.format})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCloneAsCustom(draft)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--color-border-default)] text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-primary)] whitespace-nowrap shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Clone as Custom
                  </button>
                  {!draft.isDefault && draft.isActive && (
                    <button
                      type="button"
                      onClick={() => handleSetDefault(draft)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--color-border-default)] text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-primary)] whitespace-nowrap shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Set Default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleToggleActive(draft)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--color-border-default)] text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-primary)] whitespace-nowrap shrink-0"
                  >
                    {draft.isActive ? 'Disable' : 'Enable'}
                  </button>
                  {draft.origin === 'CUSTOM' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustom(draft)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>

              {/* General Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                    Template Name
                  </label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-3 py-1.5 text-sm text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                    Template Code
                  </label>
                  <input
                    type="text"
                    value={draft.code}
                    onChange={(e) => setDraft({ ...draft, code: e.target.value })}
                    className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-3 py-1.5 text-sm font-mono text-[var(--color-text-primary)]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-3 py-1.5 text-sm text-[var(--color-text-primary)]"
                  />
                </div>
              </div>

              {/* Bill-Specific Configuration */}
              {draft.billConfig && (
                <div className="pt-4 border-t border-[var(--color-border-subtle)] space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                    Bill &amp; Commercial Document Configuration
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">
                        Bill Header Title
                      </label>
                      <input
                        type="text"
                        value={draft.billConfig.documentTitle}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            billConfig: { ...draft.billConfig!, documentTitle: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-3 py-1.5 text-xs text-[var(--color-text-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">
                        Tax Rate (%)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={draft.billConfig.taxRatePct}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            billConfig: { ...draft.billConfig!, taxRatePct: Number(e.target.value) },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-3 py-1.5 text-xs font-mono text-[var(--color-text-primary)]"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">
                        Payment Terms
                      </label>
                      <input
                        type="text"
                        value={draft.billConfig.paymentTermsText}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            billConfig: { ...draft.billConfig!, paymentTermsText: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-3 py-1.5 text-xs text-[var(--color-text-primary)]"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">
                        Bank Transfer Instructions
                      </label>
                      <input
                        type="text"
                        value={draft.billConfig.bankDetailsText}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            billConfig: { ...draft.billConfig!, bankDetailsText: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-3 py-1.5 text-xs text-[var(--color-text-primary)]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-[var(--color-text-secondary)]">
                    {(
                      [
                        ['showTrnNumber', 'Show TRN / Tax ID'],
                        ['showTaxBreakdown', 'Show Tax Breakdown'],
                        ['showBankDetails', 'Show Bank Details'],
                        ['showSignatureBlock', 'Show Signatory Block'],
                      ] as const
                    ).map(([field, lbl]) => (
                      <label key={field} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.billConfig![field]}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              billConfig: { ...draft.billConfig!, [field]: e.target.checked },
                            })
                          }
                        />
                        <span>{lbl}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* PDF Format Style Controls */}
              {draft.format === 'PDF' && draft.pdfStyle && (
                <div className="pt-4 border-t border-[var(--color-border-subtle)] space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                    PDF Layout, Letterhead &amp; Styling
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Orientation</label>
                      <select
                        value={draft.pdfStyle.pageOrientation}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            pdfStyle: {
                              ...draft.pdfStyle!,
                              pageOrientation: e.target.value as 'portrait' | 'landscape',
                            },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                      >
                        <option value="portrait">Portrait</option>
                        <option value="landscape">Landscape</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Paper Size</label>
                      <select
                        value={draft.pdfStyle.pageSize}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            pdfStyle: { ...draft.pdfStyle!, pageSize: e.target.value as 'a4' | 'letter' },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                      >
                        <option value="a4">A4 (International)</option>
                        <option value="letter">US Letter</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Font Family</label>
                      <select
                        value={draft.pdfStyle.fontFamily}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            pdfStyle: {
                              ...draft.pdfStyle!,
                              fontFamily: e.target.value as 'helvetica' | 'times' | 'courier',
                            },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                      >
                        <option value="helvetica">Helvetica (Sans)</option>
                        <option value="times">Times (Serif)</option>
                        <option value="courier">Courier (Monospace)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Header Band Color</label>
                      <input
                        type="color"
                        value={draft.pdfStyle.headerBgColor}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            pdfStyle: {
                              ...draft.pdfStyle!,
                              headerBgColor: e.target.value,
                              primaryColor: e.target.value,
                            },
                          })
                        }
                        className="w-full h-8 rounded border border-[var(--color-border-default)] cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Accent Color</label>
                      <input
                        type="color"
                        value={draft.pdfStyle.accentColor}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            pdfStyle: { ...draft.pdfStyle!, accentColor: e.target.value },
                          })
                        }
                        className="w-full h-8 rounded border border-[var(--color-border-default)] cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Company TRN</label>
                      <input
                        type="text"
                        value={draft.pdfStyle.companyTrn}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            pdfStyle: { ...draft.pdfStyle!, companyTrn: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-2.5 py-1.5 text-xs font-mono text-[var(--color-text-primary)]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Company Letterhead Name</label>
                      <input
                        type="text"
                        value={draft.pdfStyle.companyName}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            pdfStyle: { ...draft.pdfStyle!, companyName: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Footer Text</label>
                      <input
                        type="text"
                        value={draft.pdfStyle.footerText}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            pdfStyle: { ...draft.pdfStyle!, footerText: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                      />
                    </div>
                  </div>

                  {/* Miniature Visual Letterhead Preview */}
                  <div className="rounded-lg border border-[var(--color-border-default)] overflow-hidden">
                    <div
                      className="px-4 py-3 text-white flex items-center justify-between"
                      style={{
                        backgroundColor: draft.pdfStyle.headerBgColor,
                        borderBottom: `3px solid ${draft.pdfStyle.accentColor}`,
                      }}
                    >
                      <div>
                        <div className="text-sm font-bold">{draft.pdfStyle.companyName}</div>
                        <div className="text-[11px] opacity-80">
                          {draft.pdfStyle.companyAddress} · {draft.pdfStyle.companyTrn}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-bold tracking-wide">
                          {draft.billConfig?.documentTitle || draft.pdfStyle.headerTitle}
                        </div>
                        <div className="text-[10px] opacity-80 font-mono">
                          {draft.code} · {draft.origin}
                        </div>
                      </div>
                    </div>
                    <div className="px-4 py-2.5 bg-white text-slate-700 text-[11px] flex items-center justify-between">
                      <span>{draft.pdfStyle.footerText}</span>
                      <span className="font-mono text-slate-400">
                        {draft.pdfStyle.pageSize.toUpperCase()} · {draft.pdfStyle.pageOrientation}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* XLSX Format Style Controls */}
              {draft.format === 'XLSX' && draft.xlsxStyle && (
                <div className="pt-4 border-t border-[var(--color-border-subtle)] space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                    Excel (XLSX) Workbook Structure
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Worksheet Name</label>
                      <input
                        type="text"
                        maxLength={31}
                        value={draft.xlsxStyle.sheetName}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            xlsxStyle: { ...draft.xlsxStyle!, sheetName: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Currency Code</label>
                      <input
                        type="text"
                        value={draft.xlsxStyle.currencyCode}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            xlsxStyle: { ...draft.xlsxStyle!, currencyCode: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-2.5 py-1.5 text-xs font-mono text-[var(--color-text-primary)]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Workbook Title Banner</label>
                      <input
                        type="text"
                        value={draft.xlsxStyle.titleBanner}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            xlsxStyle: { ...draft.xlsxStyle!, titleBanner: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-[var(--color-text-secondary)]">
                    {(
                      [
                        ['includeCoverHeader', 'Include Cover Header Banner'],
                        ['includeTotalsRow', 'Include Automatic Totals Row'],
                        ['autoFilter', 'Enable Excel Auto-Filter'],
                        ['includeMetadataSheet', 'Attach Template Info Sheet'],
                      ] as const
                    ).map(([field, lbl]) => (
                      <label key={field} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.xlsxStyle![field]}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              xlsxStyle: { ...draft.xlsxStyle!, [field]: e.target.checked },
                            })
                          }
                        />
                        <span>{lbl}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* CSV Format Style Controls */}
              {draft.format === 'CSV' && draft.csvStyle && (
                <div className="pt-4 border-t border-[var(--color-border-subtle)] space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                    Structured CSV Template Rules
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Delimiter</label>
                      <select
                        value={draft.csvStyle.delimiter}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            csvStyle: {
                              ...draft.csvStyle!,
                              delimiter: e.target.value as ',' | ';' | '\t',
                            },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                      >
                        <option value=",">Comma (,)</option>
                        <option value=";">Semicolon (;)</option>
                        <option value={'\t'}>Tab (TSV)</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Company Header Label</label>
                      <input
                        type="text"
                        value={draft.csvStyle.companyName}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            csvStyle: { ...draft.csvStyle!, companyName: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-[var(--color-text-secondary)]">
                    {(
                      [
                        ['includeUtf8Bom', 'Include UTF-8 BOM (Excel Safe)'],
                        ['includeMetadataHeader', 'Include Template Metadata Header'],
                        ['includeSummaryFooter', 'Include Summary Footer'],
                        ['quoteAllFields', 'Quote All Fields'],
                      ] as const
                    ).map(([field, lbl]) => (
                      <label key={field} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.csvStyle![field]}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              csvStyle: { ...draft.csvStyle!, [field]: e.target.checked },
                            })
                          }
                        />
                        <span>{lbl}</span>
                      </label>
                    ))}
                  </div>
                  {csvPreviewText && (
                    <pre className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] p-3 text-[11px] font-mono text-[var(--color-text-secondary)] overflow-x-auto max-h-44">
                      {csvPreviewText}
                    </pre>
                  )}
                </div>
              )}

              {/* Save Action */}
              <div className="pt-4 border-t border-[var(--color-border-subtle)] flex items-center justify-between">
                <span className="text-xs text-[var(--color-text-muted)]">
                  Changes apply immediately across all ERP export buttons for this category and format.
                </span>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="px-4 py-2 rounded-lg bg-[var(--color-brand-primary)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
                >
                  Save Template Configuration
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create Custom Template Modal */}
      {creatingModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create Custom Document Template"
        >
          <div className="w-full max-w-md rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4 shadow-xl">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Create Custom Export Template
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Select the exact document type and output format. Custom templates automatically take precedence over predefined templates for matching downloads.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                  Document Type
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as TemplateCategory)}
                  className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
                >
                  {ALL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {TEMPLATE_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                  Output Format
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {ALL_FORMATS.map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setNewFormat(fmt)}
                      className={`py-2 rounded-lg border text-xs font-semibold transition-colors ${
                        newFormat === fmt
                          ? 'border-[var(--color-brand-primary)] bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary-text)]'
                          : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)]'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreatingModalOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-[var(--color-border-default)] text-xs font-medium text-[var(--color-text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateCustom}
                className="px-4 py-2 rounded-lg bg-[var(--color-brand-primary)] text-white text-xs font-semibold"
              >
                Create Custom Template
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
