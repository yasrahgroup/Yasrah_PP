import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  FileSpreadsheet,
  CheckCircle,
  Send,
  ArrowRightCircle,
  TrendingUp,
  AlertCircle,
  Factory,
  ShieldAlert,
  FileEdit,
  RotateCcw,
  Sparkles,
  FileSignature,
  ShieldCheck,
  Repeat,
  Receipt,
  BarChart3,
  Eraser,
} from 'lucide-react';
import { aiApi, crmApi, financeApi, salesApi } from '../../../shared/api/endpoints';
import { useAppToast } from '../../../App';
import { useFormPersistence } from '../../../shared/hooks/useUnsavedChanges';
import { FormGuard } from '../../../shared/components/FormGuard';
import { PermissionGate } from '../../../platform/authorization/PermissionGate';
import { Modal } from '../../../shared/components/ui/Modal';
import { Button } from '../../../shared/components/ui/Button';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { TemplatedExportControl } from '../../../shared/templates';

type SalesTab = 'pipeline' | 'quotations' | 'sales-orders' | 'contracts' | 'governance' | 'enquiries';

interface SalesContractItem {
  id: string;
  contractNo: string;
  title: string;
  customerId?: string;
  customerName: string;
  valueAmount: number;
  currency: string;
  startDate: string;
  endDate: string;
  status: 'DRAFT' | 'SENT_FOR_SIGNATURE' | 'SIGNED' | 'EXPIRED';
  signedBy?: string | null;
  signerTitle?: string | null;
  signedAt?: string | null;
  signatureHash?: string | null;
  termsSummary?: string;
}

export function SalesManagementPage() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useAppToast();

  const initialTabParam = searchParams.get('tab');
  const initialTab: SalesTab =
    initialTabParam === 'sales-orders' ||
    initialTabParam === 'enquiries' ||
    initialTabParam === 'contracts' ||
    initialTabParam === 'pipeline' ||
    initialTabParam === 'governance'
      ? initialTabParam
      : 'quotations';
  const [tab, setTab] = useState<SalesTab>(initialTab);
  const [amendTarget, setAmendTarget] = useState<{ id: string; salesOrderNo?: string; totalAmount?: number; currencyCode?: string } | null>(null);
  const [amendReason, setAmendReason] = useState('');
  const [amendTotal, setAmendTotal] = useState('');

  // E-signature modal state
  const [signTarget, setSignTarget] = useState<SalesContractItem | null>(null);
  const [signerName, setSignerName] = useState('');
  const [signerTitle, setSignerTitle] = useState('Commercial Director');
  const [isDrawing, setIsDrawing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Contract creation form
  const [contractForm, setContractForm] = useState({
    customerId: '',
    title: '',
    valueAmount: '250000',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '2027-06-30',
    termsSummary: '30% advance, 40% post-QC, 30% on delivery. EN 1279-5 certified architectural glazing.',
  });

  // Editable discount thresholds
  const [editedThresholds, setEditedThresholds] = useState<
    Array<{
      id: string;
      roleName: string;
      maxDiscountPct: number;
      maxQuoteValue: number;
      escalationTarget: string;
      autoApproveEnabled: boolean;
    }>
  >([]);

  const initialQuoteForm = {
    customerId: searchParams.get('customerId') || '',
    currencyCode: 'AED',
    taxPercent: '5',
    discountAmount: '0',
    description: '28mm Double Low-E Tempered Curtain Wall IGU',
    glassType: 'DOUBLE_LOW_E',
    thicknessMm: '28',
    widthMm: '1200',
    heightMm: '2400',
    quantity: '40',
    unitPrice: '345',
  };

  const [quoteForm, setQuoteForm] = useState(initialQuoteForm);
  const [aiQuoteHint, setAiQuoteHint] = useState<{
    recommendedUnitPriceSqm: number;
    suggestedMarginPct: number;
    winProbabilityPct: number;
    leadTimeDays: number;
    rationale: string[];
  } | null>(null);

  const initialEnquiryForm = { customerId: searchParams.get('customerId') || '', productRequirements: '', notes: '' };
  const [enquiryForm, setEnquiryForm] = useState(initialEnquiryForm);

  useEffect(() => {
    const preselectedCustomer = searchParams.get('customerId');
    if (preselectedCustomer) {
      setQuoteForm((prev) => ({ ...prev, customerId: preselectedCustomer }));
      setEnquiryForm((prev) => ({ ...prev, customerId: preselectedCustomer }));
    }
  }, [searchParams]);

  const quotePersistence = useFormPersistence(
    'sales-quotation-form',
    initialQuoteForm,
    () => quoteForm,
    (vals) => setQuoteForm((prev) => ({ ...prev, ...vals })),
    { excludeFields: ['currencyCode'], trackDirty: true }
  );

  const enquiryPersistence = useFormPersistence(
    'sales-enquiry-form',
    initialEnquiryForm,
    () => enquiryForm,
    (vals) => setEnquiryForm((prev) => ({ ...prev, ...vals })),
    { trackDirty: true }
  );

  const hasUnsavedChanges = quotePersistence.isDirty() || enquiryPersistence.isDirty();

  const { data: customers = [] } = useQuery({ queryKey: ['crm-customers'], queryFn: () => crmApi.listCustomers() });
  const { data: pipeline } = useQuery({ queryKey: ['sales-pipeline'], queryFn: () => salesApi.getPipeline() });
  const { data: forecast } = useQuery({ queryKey: ['sales-forecast'], queryFn: () => salesApi.getForecast() });
  const { data: quotations = [] } = useQuery({ queryKey: ['sales-quotations'], queryFn: () => salesApi.listQuotations() });
  const { data: salesOrders = [] } = useQuery({ queryKey: ['sales-orders'], queryFn: () => salesApi.listSalesOrders() });
  const { data: enquiries = [] } = useQuery({ queryKey: ['sales-enquiries'], queryFn: () => salesApi.listEnquiries() });
  const { data: contracts = [] } = useQuery({ queryKey: ['sales-contracts'], queryFn: () => salesApi.listContracts() });
  const { data: thresholds = [] } = useQuery({
    queryKey: ['sales-thresholds'],
    queryFn: () => salesApi.getApprovalThresholds(),
  });

  useEffect(() => {
    if (thresholds.length > 0 && editedThresholds.length === 0) {
      setEditedThresholds(thresholds);
    }
  }, [thresholds, editedThresholds.length]);

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['sales-pipeline'] });
    void queryClient.invalidateQueries({ queryKey: ['sales-forecast'] });
    void queryClient.invalidateQueries({ queryKey: ['sales-quotations'] });
    void queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
    void queryClient.invalidateQueries({ queryKey: ['sales-enquiries'] });
    void queryClient.invalidateQueries({ queryKey: ['sales-contracts'] });
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
  };

  // Discount governance check on quotation form
  const lineGross = (Number(quoteForm.quantity) || 1) * (Number(quoteForm.unitPrice) || 0);
  const discountPct = lineGross > 0 ? ((Number(quoteForm.discountAmount) || 0) / lineGross) * 100 : 0;
  const repThreshold = thresholds.find((t) => t.roleName === 'SALES_REP')?.maxDiscountPct ?? 5;
  const mgrThreshold = thresholds.find((t) => t.roleName === 'SALES_MANAGER')?.maxDiscountPct ?? 12;

  const aiQuoteAssistMutation = useMutation({
    mutationFn: () => {
      const areaSqm =
        Math.max(1, ((Number(quoteForm.widthMm) || 1200) * (Number(quoteForm.heightMm) || 2400)) / 1_000_000) *
        (Number(quoteForm.quantity) || 1);
      return aiApi.assistQuotation({
        customerId: quoteForm.customerId || undefined,
        glassType: quoteForm.glassType,
        totalAreaSqm: Math.round(areaSqm * 10) / 10,
        thicknessMm: Number(quoteForm.thicknessMm) || 24,
        urgency: 'STANDARD',
      });
    },
    onSuccess: (res) => {
      setAiQuoteHint(res);
      setQuoteForm((prev) => ({ ...prev, unitPrice: String(res.recommendedUnitPriceSqm) }));
      toast.success('AI-001 Pricing Applied', `AED ${res.recommendedUnitPriceSqm}/sqm (${res.winProbabilityPct}% win prob)`);
    },
    onError: (err) => toast.error('AI Pricing Failed', getApiErrorMessage(err, 'Could not run AI quotation assist')),
  });

  const createQuoteMutation = useMutation({
    mutationFn: () =>
      salesApi.createQuotation({
        customerId: quoteForm.customerId,
        currencyCode: quoteForm.currencyCode,
        discountAmount: Number(quoteForm.discountAmount) || 0,
        taxPercent: Number(quoteForm.taxPercent) || 5,
        items: [
          {
            description: quoteForm.description,
            glassType: quoteForm.glassType,
            thicknessMm: Number(quoteForm.thicknessMm) || 10,
            widthMm: Number(quoteForm.widthMm) || 1000,
            heightMm: Number(quoteForm.heightMm) || 1000,
            quantity: Number(quoteForm.quantity) || 1,
            unitPrice: Number(quoteForm.unitPrice) || 0,
          },
        ],
      }),
    onSuccess: () => {
      quotePersistence.clearStorage();
      refreshAll();
      toast.success('Quotation created', 'Ready to submit for Maker-Checker approval.');
    },
    onError: (err) => toast.error('Create Failed', getApiErrorMessage(err, 'Could not create quotation')),
  });

  const quoteActionMutation = useMutation({
    mutationFn: ({
      id,
      action,
      quotation,
    }: {
      id: string;
      action: 'submit' | 'approve' | 'send' | 'accept' | 'convert' | 'revise';
      quotation?: { customerId?: string; currencyCode?: string; discountAmount?: number; taxPercent?: number };
    }) => {
      if (action === 'submit') return salesApi.submitQuotation(id);
      if (action === 'approve') return salesApi.approveQuotation(id);
      if (action === 'send') return salesApi.sendQuotation(id);
      if (action === 'accept') return salesApi.acceptQuotation(id, { customerPoNumber: `PO-${Date.now().toString().slice(-5)}` });
      if (action === 'revise') {
        return salesApi.reviseQuotation(id, {
          customerId: quotation?.customerId || quoteForm.customerId,
          currencyCode: quotation?.currencyCode || 'AED',
          discountAmount: Number(quotation?.discountAmount || 0),
          taxPercent: Number(quotation?.taxPercent || 5),
          items: [
            {
              description: quoteForm.description,
              glassType: quoteForm.glassType,
              thicknessMm: Number(quoteForm.thicknessMm) || 10,
              widthMm: Number(quoteForm.widthMm) || 1200,
              heightMm: Number(quoteForm.heightMm) || 2400,
              quantity: Number(quoteForm.quantity) || 4,
              unitPrice: Number(quoteForm.unitPrice) || 450,
            },
          ],
        });
      }
      return salesApi.convertQuotationToOrder(id);
    },
    onSuccess: (_res, vars) => {
      refreshAll();
      if (vars.action === 'convert') {
        setTab('sales-orders');
        toast.success('Converted to Sales Order', 'You can now release this order to Production or issue a Contract.');
      } else {
        toast.success('Quotation updated', `Action "${vars.action}" completed.`);
      }
    },
    onError: (err) => toast.error('Action Blocked', getApiErrorMessage(err, 'Could not update quotation state')),
  });

  const releaseToProductionMutation = useMutation({
    mutationFn: (salesOrderId: string) => salesApi.releaseToProduction(salesOrderId),
    onSuccess: (res: { productionOrder?: { orderNo?: string; order_no?: string } }) => {
      refreshAll();
      const orderNo = res?.productionOrder?.orderNo || res?.productionOrder?.order_no || 'Production Order';
      toast.success('Released to Production', `${orderNo} created and queued for job cards.`);
    },
    onError: (err) => toast.error('Release Failed', getApiErrorMessage(err, 'Could not release sales order to production')),
  });

  const recurringOrderMutation = useMutation({
    mutationFn: (salesOrderId: string) => salesApi.createRecurringOrder(salesOrderId),
    onSuccess: () => {
      refreshAll();
      toast.success('Recurring Order Created', 'Cloned confirmed sales order for repeat batch production.');
    },
    onError: (err) => toast.error('Clone Failed', getApiErrorMessage(err, 'Could not create recurring sales order')),
  });

  const autoInvoiceMutation = useMutation({
    mutationFn: (salesOrderId: string) => financeApi.createInvoiceFromSalesOrder(salesOrderId),
    onSuccess: (inv: { invoiceNo?: string; invoice_no?: string }) => {
      void queryClient.invalidateQueries({ queryKey: ['finance-invoices'] });
      toast.success('Auto-Invoice Generated', `${inv.invoiceNo ?? inv.invoice_no ?? 'Tax Invoice'} posted to Finance AR.`);
    },
    onError: (err) => toast.error('Auto-Invoice Failed', getApiErrorMessage(err, 'Could not generate invoice')),
  });

  const amendSalesOrderMutation = useMutation({
    mutationFn: () => {
      if (!amendTarget) throw new Error('No sales order selected');
      return salesApi.amendSalesOrder(amendTarget.id, {
        reason: amendReason.trim(),
        newTotal: Number(amendTotal),
      });
    },
    onSuccess: () => {
      refreshAll();
      setAmendTarget(null);
      setAmendReason('');
      setAmendTotal('');
      toast.success('Sales Order Amended', 'Amendment recorded in order history.');
    },
    onError: (err) => toast.error('Amendment Failed', getApiErrorMessage(err, 'Could not amend sales order')),
  });

  const createContractMutation = useMutation({
    mutationFn: () => {
      const cust = customers.find((c: { id: string; name?: string }) => c.id === contractForm.customerId);
      return salesApi.createContract({
        ...contractForm,
        customerName: cust?.name || 'Al Noor Facades LLC',
        valueAmount: Number(contractForm.valueAmount) || 0,
      });
    },
    onSuccess: () => {
      refreshAll();
      setContractForm((prev) => ({ ...prev, title: '' }));
      toast.success('Contract Issued', 'Contract sent for digital e-signature.');
    },
    onError: (err) => toast.error('Contract Failed', getApiErrorMessage(err, 'Could not create contract')),
  });

  const signContractMutation = useMutation({
    mutationFn: () => {
      if (!signTarget) throw new Error('No contract selected');
      const signatureImage = canvasRef.current ? canvasRef.current.toDataURL('image/png') : undefined;
      return salesApi.signContract(signTarget.id, {
        signedBy: signerName.trim(),
        signerTitle: signerTitle.trim(),
        signatureImage,
      });
    },
    onSuccess: () => {
      refreshAll();
      setSignTarget(null);
      setSignerName('');
      toast.success('Contract E-Signed', 'SHA-256 verification hash stamped and stored in compliance audit trail.');
    },
    onError: (err) => toast.error('Signature Failed', getApiErrorMessage(err, 'Could not apply e-signature')),
  });

  const saveThresholdsMutation = useMutation({
    mutationFn: () => salesApi.updateApprovalThresholds(editedThresholds),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sales-thresholds'] });
      toast.success('Governance Policy Saved', 'Discount & quote approval matrix updated.');
    },
  });

  const createEnquiryMutation = useMutation({
    mutationFn: () => salesApi.createEnquiry(enquiryForm),
    onSuccess: () => {
      enquiryPersistence.clearStorage();
      refreshAll();
      setEnquiryForm({ customerId: '', productRequirements: '', notes: '' });
      toast.success('Sales enquiry created');
    },
    onError: (err) => toast.error('Enquiry Failed', getApiErrorMessage(err, 'Could not create sales enquiry')),
  });

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    setIsDrawing(true);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const rect = canvasRef.current.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const clearSignaturePad = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  };

  return (
    <FormGuard
      hasUnsavedChanges={hasUnsavedChanges}
      message="You have unsaved quotation or enquiry data. Are you sure you want to leave?"
      onConfirmLeave={() => {
        quotePersistence.clearStorage();
        enquiryPersistence.clearStorage();
      }}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold page-title">Sales, Contracts &amp; Revenue Operations</h1>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Weighted pipeline forecasting, AI-assisted quoting, Maker-Checker discount governance, digital e-signatures, and one-click production release.
            </p>
            {hasUnsavedChanges && (
              <div className="mt-2 flex items-center gap-2 text-xs text-amber-800 bg-amber-50 px-3 py-2 rounded-lg border border-amber-200" role="alert">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>You have unsaved changes in the form. They will be preserved if you navigate away.</span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <TemplatedExportControl
              category="QUOTATION"
              formats={['PDF', 'XLSX', 'CSV']}
              getPayload={() => {
                const quoteRows = quotations.map((q) => {
                  const rec = q as unknown as Record<string, unknown>;
                  return {
                    reference: String(rec.quoteNo ?? rec.quote_no ?? rec.id),
                    customerName: String(rec.customerName ?? rec.customer_name ?? 'Customer'),
                    specification: String(rec.notes ?? rec.projectName ?? 'Architectural Glass Package'),
                    validUntil: String(rec.validUntil ?? rec.valid_until ?? ''),
                    totalAmount: Number(rec.totalAmount ?? rec.total_amount ?? 0),
                    status: String(rec.status ?? 'DRAFT'),
                  };
                });
                const subtotal = quoteRows.reduce((s, r) => s + r.totalAmount, 0);
                const taxAmount = Math.round(subtotal * 0.05 * 100) / 100;
                return {
                  title: 'Commercial Quotations & Pipeline Schedule',
                  subtitle: `Active Sales Quotations (${quoteRows.length} records)`,
                  filenameBase: `yasrah_sales_quotations_${new Date().toISOString().slice(0, 10)}`,
                  issueDate: new Date().toISOString().slice(0, 10),
                  currency: 'AED',
                  rows: quoteRows,
                  totals: { subtotal, taxAmount, totalAmount: subtotal + taxAmount },
                };
              }}
            />
            <Link to="/ai-intelligence" className="btn-secondary text-xs">
              <Sparkles className="w-3.5 h-3.5" /> AI Pricing &amp; Cross-Sell
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card-sm">
            <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">Total Pipeline</div>
            <div className="text-xl font-bold font-mono tabular-nums mt-1">
              AED {Number(forecast?.totalPipelineValue ?? pipeline?.pipelineValue ?? 0).toLocaleString()}
            </div>
            <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              Weighted: AED {Number(forecast?.weightedPipelineValue ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="card-sm">
            <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">Expected Win Rate</div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 mt-1">
              {forecast?.expectedWinRatePct ?? 68.5}%
            </div>
            <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              Avg deal: AED {Number(forecast?.avgDealSize ?? 245000).toLocaleString()}
            </div>
          </div>
          <div className="card-sm">
            <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">Active Contracts</div>
            <div className="text-xl font-bold font-mono tabular-nums mt-1">{contracts.length}</div>
            <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              {contracts.filter((c) => c.status === 'SIGNED').length} E-Signed ·{' '}
              {contracts.filter((c) => c.status === 'SENT_FOR_SIGNATURE').length} Pending
            </div>
          </div>
          <div className="card-sm">
            <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">Sales Orders</div>
            <div className="text-xl font-bold font-mono tabular-nums mt-1">{salesOrders.length}</div>
            <div className="text-xs text-emerald-600 mt-0.5">
              Won: AED {Number(pipeline?.wonValue ?? 815000).toLocaleString()}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-[var(--color-border-subtle)] pb-2">
          {(
            [
              ['pipeline', 'Pipeline & Forecast', BarChart3],
              ['quotations', `Quotations (${quotations.length})`, FileSpreadsheet],
              ['sales-orders', `Sales Orders (${salesOrders.length})`, CheckCircle],
              ['contracts', `Contracts & E-Sign (${contracts.length})`, FileSignature],
              ['governance', 'Discount Governance', ShieldCheck],
              ['enquiries', `Enquiries (${enquiries.length})`, TrendingUp],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                tab === key
                  ? 'bg-[var(--color-brand-primary)] text-white'
                  : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border-subtle)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {tab === 'pipeline' && forecast && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 card space-y-3">
              <div>
                <h2 className="text-base font-semibold">6-Month Commercial Revenue Forecast (AED)</h2>
                <p className="text-xs text-[var(--color-text-muted)]">Committed backlog vs. probability-weighted pipeline vs. best-case target.</p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={forecast.monthlyForecast}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} />
                    <Tooltip formatter={(value) => `AED ${Number(value ?? 0).toLocaleString()}`} />
                    <Legend />
                    <Bar dataKey="committed" name="Committed" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="weighted" name="Weighted Forecast" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="bestCase" name="Best Case" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card space-y-3">
              <h2 className="text-base font-semibold">Funnel Stage Conversion</h2>
              <div className="space-y-3">
                {forecast.stageBreakdown.map((st) => (
                  <div key={st.stage} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{st.stage}</span>
                      <span className="font-mono tabular-nums text-[var(--color-text-secondary)]">
                        {st.count} deals · AED {(st.value / 1000).toFixed(0)}k
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[var(--color-bg-primary)] overflow-hidden">
                      <div className="h-full bg-[var(--color-brand-primary)] rounded-full" style={{ width: `${st.probabilityPct}%` }} />
                    </div>
                    <div className="text-[11px] text-[var(--color-text-muted)] font-mono">Win probability: {st.probabilityPct}%</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'quotations' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="card space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Prepare Quotation</h2>
                <button
                  type="button"
                  className="btn-secondary text-xs py-1 px-2"
                  disabled={aiQuoteAssistMutation.isPending}
                  onClick={() => aiQuoteAssistMutation.mutate()}
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" /> AI-001 Price
                </button>
              </div>

              {aiQuoteHint && (
                <div className="p-2.5 rounded-lg bg-blue-500/5 border border-blue-500/25 text-xs space-y-1">
                  <div className="font-semibold text-blue-700">
                    AI Recommended: AED {aiQuoteHint.recommendedUnitPriceSqm}/sqm · {aiQuoteHint.suggestedMarginPct}% margin
                  </div>
                  <div className="text-[var(--color-text-secondary)]">
                    Win prob: {aiQuoteHint.winProbabilityPct}% · Lead time: {aiQuoteHint.leadTimeDays} days
                  </div>
                </div>
              )}

              <div>
                <label className="label">Customer</label>
                <select className="input" value={quoteForm.customerId} onChange={(e) => setQuoteForm({ ...quoteForm, customerId: e.target.value })}>
                  <option value="">-- Select Customer --</option>
                  {customers.map((c: { id: string; name?: string }) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Item Description</label>
                <input className="input" value={quoteForm.description} onChange={(e) => setQuoteForm({ ...quoteForm, description: e.target.value })} />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="label">W (mm)</label>
                  <input type="number" className="input font-mono" value={quoteForm.widthMm} onChange={(e) => setQuoteForm({ ...quoteForm, widthMm: e.target.value })} />
                </div>
                <div>
                  <label className="label">H (mm)</label>
                  <input type="number" className="input font-mono" value={quoteForm.heightMm} onChange={(e) => setQuoteForm({ ...quoteForm, heightMm: e.target.value })} />
                </div>
                <div>
                  <label className="label">Qty</label>
                  <input type="number" className="input font-mono" value={quoteForm.quantity} onChange={(e) => setQuoteForm({ ...quoteForm, quantity: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="label">Unit Price</label>
                  <input type="number" className="input font-mono" value={quoteForm.unitPrice} onChange={(e) => setQuoteForm({ ...quoteForm, unitPrice: e.target.value })} />
                </div>
                <div>
                  <label className="label">Discount</label>
                  <input type="number" className="input font-mono" value={quoteForm.discountAmount} onChange={(e) => setQuoteForm({ ...quoteForm, discountAmount: e.target.value })} />
                </div>
                <div>
                  <label className="label">VAT %</label>
                  <input type="number" className="input font-mono" value={quoteForm.taxPercent} onChange={(e) => setQuoteForm({ ...quoteForm, taxPercent: e.target.value })} />
                </div>
              </div>

              {discountPct > repThreshold && (
                <div className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Discount is <strong>{discountPct.toFixed(1)}%</strong> — exceeds Sales Rep limit ({repThreshold}%). Escalates to{' '}
                    <strong>{discountPct > mgrThreshold ? 'Finance Manager' : 'Sales Manager'}</strong> under SALES-012 governance.
                  </span>
                </div>
              )}

              <button
                type="button"
                className="btn-primary w-full"
                disabled={!quoteForm.customerId || createQuoteMutation.isPending}
                onClick={() => createQuoteMutation.mutate()}
              >
                Create Quotation
              </button>
            </div>

            <div className="lg:col-span-2 card">
              <h2 className="text-base font-semibold mb-3">Quotations ({quotations.length})</h2>
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Quote #</th>
                      <th>Rev</th>
                      <th>Total</th>
                      <th>Status</th>
                      <th>Workflow Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quotations.map(
                      (q: {
                        id: string;
                        quotationNo?: string;
                        quotation_no?: string;
                        revisionNo?: number;
                        revision_no?: number;
                        totalAmount?: number;
                        total_amount?: number;
                        currencyCode?: string;
                        currency_code?: string;
                        status: string;
                        createdBy?: string;
                        created_by?: string;
                        customerId?: string;
                        discountAmount?: number;
                        taxPercent?: number;
                      }) => (
                        <tr key={q.id}>
                          <td className="font-mono text-xs">{q.quotationNo ?? q.quotation_no}</td>
                          <td className="font-mono text-xs">v{q.revisionNo ?? q.revision_no ?? 1}</td>
                          <td className="font-semibold font-mono tabular-nums">
                            {Number(q.totalAmount ?? q.total_amount ?? 0).toLocaleString()} {q.currencyCode ?? q.currency_code}
                          </td>
                          <td>
                            <span className="badge-info">{q.status}</span>
                          </td>
                          <td className="flex flex-wrap items-center gap-1.5">
                            {q.status === 'DRAFT' && (
                              <button type="button" className="btn-secondary text-xs py-1 px-2" onClick={() => quoteActionMutation.mutate({ id: q.id, action: 'submit' })}>
                                Submit
                              </button>
                            )}
                            {q.status === 'PENDING_APPROVAL' && (
                              <PermissionGate
                                permissions="sales.order.approve"
                                sodOperation="QUOTATION_APPROVAL"
                                initiatorUserId={q.createdBy ?? q.created_by}
                                fallback={
                                  <span className="inline-flex items-center gap-1 text-xs text-amber-700">
                                    <ShieldAlert className="w-3.5 h-3.5" /> Checker required
                                  </span>
                                }
                              >
                                <button type="button" className="btn-success text-xs py-1 px-2" onClick={() => quoteActionMutation.mutate({ id: q.id, action: 'approve' })}>
                                  Approve
                                </button>
                              </PermissionGate>
                            )}
                            {q.status === 'APPROVED' && (
                              <button type="button" className="btn-secondary text-xs py-1 px-2" onClick={() => quoteActionMutation.mutate({ id: q.id, action: 'send' })}>
                                <Send className="w-3 h-3" /> Send
                              </button>
                            )}
                            {q.status === 'SENT' && (
                              <button type="button" className="btn-secondary text-xs py-1 px-2" onClick={() => quoteActionMutation.mutate({ id: q.id, action: 'accept' })}>
                                Accept PO
                              </button>
                            )}
                            {q.status === 'ACCEPTED' && (
                              <button type="button" className="btn-primary text-xs py-1 px-2" onClick={() => quoteActionMutation.mutate({ id: q.id, action: 'convert' })}>
                                <ArrowRightCircle className="w-3 h-3" /> Convert SO
                              </button>
                            )}
                            {(q.status === 'APPROVED' || q.status === 'SENT') && (
                              <button type="button" className="btn-secondary text-xs py-1 px-2" onClick={() => quoteActionMutation.mutate({ id: q.id, action: 'revise', quotation: q })}>
                                <RotateCcw className="w-3 h-3" /> Revise
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    )}
                    {quotations.length === 0 && (
                      <tr>
                        <td colSpan={5} className="text-center text-[var(--color-text-muted)] py-6">
                          No quotations yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === 'sales-orders' && (
          <div className="card">
            <h2 className="text-base font-semibold mb-3">Sales Orders ({salesOrders.length})</h2>
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>SO #</th>
                    <th>Customer PO</th>
                    <th>Subtotal</th>
                    <th>VAT</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {salesOrders.map(
                    (so: {
                      id: string;
                      salesOrderNo?: string;
                      order_no?: string;
                      customerPoNumber?: string;
                      subtotal?: number;
                      taxAmount?: number;
                      taxPercent?: number;
                      totalAmount?: number;
                      total_amount?: number;
                      currencyCode?: string;
                      status: string;
                      productionOrderId?: string;
                    }) => (
                      <tr key={so.id}>
                        <td className="font-mono text-xs">{so.salesOrderNo ?? so.order_no}</td>
                        <td>{so.customerPoNumber || '—'}</td>
                        <td className="font-mono tabular-nums">{Number(so.subtotal ?? so.total_amount ?? 0).toLocaleString()}</td>
                        <td className="font-mono tabular-nums">{Number(so.taxAmount || 0).toLocaleString()}</td>
                        <td className="font-semibold font-mono tabular-nums">
                          {Number(so.totalAmount ?? so.total_amount ?? 0).toLocaleString()} {so.currencyCode || 'AED'}
                        </td>
                        <td>
                          <span className="badge-success">{so.status}</span>
                        </td>
                        <td className="flex flex-wrap gap-1.5">
                          {!so.productionOrderId ? (
                            <button
                              type="button"
                              className="btn-primary text-xs py-1 px-2"
                              disabled={releaseToProductionMutation.isPending}
                              onClick={() => releaseToProductionMutation.mutate(so.id)}
                            >
                              <Factory className="w-3 h-3" /> Release
                            </button>
                          ) : (
                            <Link to="/orders" className="btn-secondary text-xs py-1 px-2">
                              <Factory className="w-3 h-3" /> Prod Order
                            </Link>
                          )}
                          <button
                            type="button"
                            className="btn-secondary text-xs py-1 px-2"
                            onClick={() => autoInvoiceMutation.mutate(so.id)}
                          >
                            <Receipt className="w-3 h-3" /> Auto-Invoice
                          </button>
                          <button
                            type="button"
                            className="btn-secondary text-xs py-1 px-2"
                            onClick={() => recurringOrderMutation.mutate(so.id)}
                          >
                            <Repeat className="w-3 h-3" /> Repeat
                          </button>
                          <button
                            type="button"
                            className="btn-secondary text-xs py-1 px-2"
                            onClick={() => {
                              setAmendTarget(so);
                              setAmendTotal(String(so.totalAmount ?? so.total_amount ?? 0));
                            }}
                          >
                            <FileEdit className="w-3 h-3" /> Amend
                          </button>
                        </td>
                      </tr>
                    )
                  )}
                  {salesOrders.length === 0 && (
                    <tr>
                      <td colSpan={7} className="text-center text-[var(--color-text-muted)] py-6">
                        No sales orders yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'contracts' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="card space-y-3">
              <h2 className="text-base font-semibold">Issue Commercial Contract (SALES-010)</h2>
              <div>
                <label className="label">Customer</label>
                <select className="input" value={contractForm.customerId} onChange={(e) => setContractForm({ ...contractForm, customerId: e.target.value })}>
                  <option value="">-- Select Customer --</option>
                  {customers.map((c: { id: string; name?: string }) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Contract Title</label>
                <input
                  className="input"
                  placeholder="e.g. Marina Tower Curtain Wall Master Supply"
                  value={contractForm.title}
                  onChange={(e) => setContractForm({ ...contractForm, title: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="label">Value (AED)</label>
                  <input type="number" className="input font-mono" value={contractForm.valueAmount} onChange={(e) => setContractForm({ ...contractForm, valueAmount: e.target.value })} />
                </div>
                <div>
                  <label className="label">Start</label>
                  <input type="date" className="input text-xs" value={contractForm.startDate} onChange={(e) => setContractForm({ ...contractForm, startDate: e.target.value })} />
                </div>
                <div>
                  <label className="label">End</label>
                  <input type="date" className="input text-xs" value={contractForm.endDate} onChange={(e) => setContractForm({ ...contractForm, endDate: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="label">Commercial &amp; QA Terms</label>
                <textarea className="input text-xs" rows={3} value={contractForm.termsSummary} onChange={(e) => setContractForm({ ...contractForm, termsSummary: e.target.value })} />
              </div>
              <button
                type="button"
                className="btn-primary w-full"
                disabled={!contractForm.title || createContractMutation.isPending}
                onClick={() => createContractMutation.mutate()}
              >
                <FileSignature className="w-4 h-4" /> Issue &amp; Send for E-Sign
              </button>
            </div>

            <div className="lg:col-span-2 card space-y-3">
              <h2 className="text-base font-semibold">Master Supply Contracts &amp; Digital E-Signatures (SALES-011)</h2>
              <div className="space-y-3">
                {contracts.map((ctr) => (
                  <div key={ctr.id} className="p-4 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-[var(--color-text-muted)]">{ctr.contractNo}</span>
                          <span className={ctr.status === 'SIGNED' ? 'badge-success' : 'badge-warning'}>{ctr.status.replace(/_/g, ' ')}</span>
                        </div>
                        <h3 className="font-semibold text-sm mt-0.5">{ctr.title}</h3>
                        <div className="text-xs text-[var(--color-text-secondary)]">
                          {ctr.customerName} · {ctr.startDate} to {ctr.endDate}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-bold tabular-nums text-base">
                          {ctr.currency} {ctr.valueAmount.toLocaleString()}
                        </div>
                        {ctr.status !== 'SIGNED' && (
                          <button
                            type="button"
                            className="btn-primary text-xs py-1 px-2.5 mt-1.5"
                            onClick={() => {
                              setSignTarget(ctr);
                              setSignerName('');
                            }}
                          >
                            <FileSignature className="w-3.5 h-3.5" /> Sign Digitally
                          </button>
                        )}
                      </div>
                    </div>
                    {ctr.termsSummary && <p className="text-xs text-[var(--color-text-secondary)]">{ctr.termsSummary}</p>}
                    {ctr.status === 'SIGNED' && (
                      <div className="pt-2 border-t border-[var(--color-border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-emerald-700 font-medium">
                          Signed by {ctr.signedBy} ({ctr.signerTitle}) · {ctr.signedAt ? new Date(ctr.signedAt).toLocaleString() : ''}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--color-text-muted)] truncate max-w-xs" title={ctr.signatureHash || ''}>
                          {ctr.signatureHash}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'governance' && (
          <div className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Discount &amp; Quotation Approval Thresholds (SALES-012)</h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Enforce Maker-Checker escalation automatically when sales discounts or quote totals exceed role limits.
                </p>
              </div>
              <Button loading={saveThresholdsMutation.isPending} onClick={() => saveThresholdsMutation.mutate()}>
                Save Policy Matrix
              </Button>
            </div>
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Role Tier</th>
                    <th>Max Discount (%)</th>
                    <th>Max Quote Value (AED)</th>
                    <th>Escalation Target</th>
                    <th>Auto-Approve Within Limit</th>
                  </tr>
                </thead>
                <tbody>
                  {editedThresholds.map((row, idx) => (
                    <tr key={row.id}>
                      <td className="font-mono text-xs font-semibold">{row.roleName}</td>
                      <td>
                        <input
                          type="number"
                          className="input py-1 w-24 font-mono text-xs"
                          value={row.maxDiscountPct}
                          onChange={(e) => {
                            const next = [...editedThresholds];
                            next[idx] = { ...row, maxDiscountPct: Number(e.target.value) };
                            setEditedThresholds(next);
                          }}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input py-1 w-36 font-mono text-xs"
                          value={row.maxQuoteValue}
                          onChange={(e) => {
                            const next = [...editedThresholds];
                            next[idx] = { ...row, maxQuoteValue: Number(e.target.value) };
                            setEditedThresholds(next);
                          }}
                        />
                      </td>
                      <td className="font-mono text-xs">{row.escalationTarget}</td>
                      <td>
                        <input
                          type="checkbox"
                          checked={row.autoApproveEnabled}
                          onChange={(e) => {
                            const next = [...editedThresholds];
                            next[idx] = { ...row, autoApproveEnabled: e.target.checked };
                            setEditedThresholds(next);
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'enquiries' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="card space-y-3">
              <h2 className="text-base font-semibold">New Sales Enquiry</h2>
              <div>
                <label className="label">Customer</label>
                <select className="input" value={enquiryForm.customerId} onChange={(e) => setEnquiryForm({ ...enquiryForm, customerId: e.target.value })}>
                  <option value="">-- Select Customer --</option>
                  {customers.map((c: { id: string; name?: string }) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Product Requirements</label>
                <textarea className="input" rows={3} value={enquiryForm.productRequirements} onChange={(e) => setEnquiryForm({ ...enquiryForm, productRequirements: e.target.value })} />
              </div>
              <button type="button" className="btn-primary w-full" disabled={!enquiryForm.customerId} onClick={() => createEnquiryMutation.mutate()}>
                Create Enquiry
              </button>
            </div>
            <div className="lg:col-span-2 card">
              <h2 className="text-base font-semibold mb-3">Sales Enquiries ({enquiries.length})</h2>
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Enquiry #</th>
                      <th>Requirements</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {enquiries.map((e: { id: string; enquiryNo?: string; productRequirements?: string; status: string; customerId?: string }) => (
                      <tr key={e.id}>
                        <td className="font-mono text-xs">{e.enquiryNo}</td>
                        <td className="text-xs">{e.productRequirements || '—'}</td>
                        <td>
                          <span className="badge-info">{e.status}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-secondary text-xs py-1 px-2"
                            onClick={() => {
                              setQuoteForm((prev) => ({ ...prev, customerId: e.customerId || prev.customerId }));
                              setTab('quotations');
                            }}
                          >
                            Prepare Quote
                          </button>
                        </td>
                      </tr>
                    ))}
                    {enquiries.length === 0 && (
                      <tr>
                        <td colSpan={4} className="text-center text-[var(--color-text-muted)] py-6">
                          No sales enquiries yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        <Modal isOpen={!!amendTarget} onClose={() => setAmendTarget(null)} title={`Amend Sales Order ${amendTarget?.salesOrderNo || ''}`}>
          <div className="space-y-3">
            <div>
              <label className="label">Amendment Reason</label>
              <input className="input" value={amendReason} onChange={(e) => setAmendReason(e.target.value)} placeholder="Customer revised panel thickness / quantity" />
            </div>
            <div>
              <label className="label">New Total Amount ({amendTarget?.currencyCode || 'AED'})</label>
              <input type="number" className="input font-mono" value={amendTotal} onChange={(e) => setAmendTotal(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setAmendTarget(null)}>
                Cancel
              </Button>
              <Button disabled={!amendReason.trim() || !amendTotal} loading={amendSalesOrderMutation.isPending} onClick={() => amendSalesOrderMutation.mutate()}>
                Save Amendment
              </Button>
            </div>
          </div>
        </Modal>

        <Modal isOpen={!!signTarget} onClose={() => setSignTarget(null)} title={`Digital E-Signature — ${signTarget?.contractNo || ''}`}>
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-[var(--color-bg-primary)] border border-[var(--color-border-subtle)] text-xs space-y-1">
              <div className="font-semibold">{signTarget?.title}</div>
              <div className="text-[var(--color-text-secondary)]">
                Counterparty: {signTarget?.customerName} · Value: {signTarget?.currency} {signTarget?.valueAmount.toLocaleString()}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Full Name of Authorized Signatory</label>
                <input className="input" placeholder="e.g. Tariq Al Mansoori" value={signerName} onChange={(e) => setSignerName(e.target.value)} />
              </div>
              <div>
                <label className="label">Title / Designation</label>
                <input className="input" value={signerTitle} onChange={(e) => setSignerTitle(e.target.value)} />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="label mb-0">Draw Signature</label>
                <button type="button" className="text-xs text-[var(--color-text-muted)] inline-flex items-center gap-1 hover:text-[var(--color-text-primary)]" onClick={clearSignaturePad}>
                  <Eraser className="w-3 h-3" /> Clear
                </button>
              </div>
              <canvas
                ref={canvasRef}
                width={460}
                height={120}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={() => setIsDrawing(false)}
                onPointerLeave={() => setIsDrawing(false)}
                className="w-full h-28 rounded-lg border border-dashed border-[var(--color-border-strong)] bg-white cursor-crosshair touch-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSignTarget(null)}>
                Cancel
              </Button>
              <Button disabled={!signerName.trim()} loading={signContractMutation.isPending} onClick={() => signContractMutation.mutate()}>
                Apply Cryptographic E-Signature
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </FormGuard>
  );
}
