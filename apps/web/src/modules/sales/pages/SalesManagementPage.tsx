import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
} from 'lucide-react';
import { crmApi, salesApi } from '../../../shared/api/endpoints';
import { useAppToast } from '../../../App';
import { useFormPersistence } from '../../../shared/hooks/useUnsavedChanges';
import { FormGuard } from '../../../shared/components/FormGuard';
import { PermissionGate } from '../../../platform/authorization/PermissionGate';
import { Modal } from '../../../shared/components/ui/Modal';
import { Button } from '../../../shared/components/ui/Button';
import { getApiErrorMessage } from '../../../shared/utilities/errors';

type SalesTab = 'pipeline' | 'quotations' | 'sales-orders' | 'enquiries';

export function SalesManagementPage() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useAppToast();

  const initialTabParam = searchParams.get('tab');
  const initialTab: SalesTab =
    initialTabParam === 'sales-orders' || initialTabParam === 'enquiries' ? initialTabParam : 'quotations';
  const [tab, setTab] = useState<SalesTab>(initialTab);
  const [amendTarget, setAmendTarget] = useState<{ id: string; salesOrderNo?: string; totalAmount?: number; currencyCode?: string } | null>(null);
  const [amendReason, setAmendReason] = useState('');
  const [amendTotal, setAmendTotal] = useState('');

  const initialQuoteForm = {
    customerId: searchParams.get('customerId') || '',
    currencyCode: 'AED',
    taxPercent: '5',
    discountAmount: '0',
    description: '10mm Tempered Clear Glass Panel',
    glassType: 'TEMPERED_CLEAR',
    thicknessMm: '10',
    widthMm: '1200',
    heightMm: '2400',
    quantity: '4',
    unitPrice: '450',
  };

  const [quoteForm, setQuoteForm] = useState(initialQuoteForm);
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
  const { data: quotations = [] } = useQuery({ queryKey: ['sales-quotations'], queryFn: () => salesApi.listQuotations() });
  const { data: salesOrders = [] } = useQuery({ queryKey: ['sales-orders'], queryFn: () => salesApi.listSalesOrders() });
  const { data: enquiries = [] } = useQuery({ queryKey: ['sales-enquiries'], queryFn: () => salesApi.listEnquiries() });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['sales-pipeline'] });
    void queryClient.invalidateQueries({ queryKey: ['sales-quotations'] });
    void queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
    void queryClient.invalidateQueries({ queryKey: ['sales-enquiries'] });
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
  };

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
    mutationFn: ({ id, action, quotation }: { id: string; action: 'submit' | 'approve' | 'send' | 'accept' | 'convert' | 'revise'; quotation?: { customerId?: string; currencyCode?: string; discountAmount?: number; taxPercent?: number } }) => {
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
        toast.success('Converted to Sales Order', 'You can now release this order to Production.');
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
        <div>
          <h1 className="text-2xl font-bold page-title">Sales &amp; Quotation Management</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            End-to-end commercial pipeline: Enquiries → Quotations → Maker-Checker Approval → Customer PO → Sales Order → Production Release.
          </p>
          {hasUnsavedChanges && (
            <div className="mt-2 flex items-center gap-2 text-xs text-amber-800 bg-amber-50 px-3 py-2 rounded-lg border border-amber-200" role="alert">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>You have unsaved changes in the form. They will be preserved if you navigate away.</span>
            </div>
          )}
        </div>

        {pipeline && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="card-sm"><div className="text-xs text-[var(--color-text-muted)]">Enquiries</div><div className="text-xl font-bold mt-1">{pipeline.enquiryCount}</div></div>
            <div className="card-sm"><div className="text-xs text-[var(--color-text-muted)]">Open Pipeline</div><div className="text-xl font-bold mt-1">{Number(pipeline.pipelineValue || 0).toLocaleString()} AED</div></div>
            <div className="card-sm"><div className="text-xs text-[var(--color-text-muted)]">Sales Orders</div><div className="text-xl font-bold mt-1">{pipeline.salesOrderCount}</div></div>
            <div className="card-sm"><div className="text-xs text-[var(--color-text-muted)]">Won Value</div><div className="text-xl font-bold mt-1 text-emerald-600">{Number(pipeline.wonValue || 0).toLocaleString()} AED</div></div>
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-b border-[var(--color-border-subtle)] pb-2">
          {([
            ['quotations', 'Quotations', FileSpreadsheet],
            ['sales-orders', 'Sales Orders', CheckCircle],
            ['enquiries', 'Sales Enquiries', TrendingUp],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-sm font-medium transition-colors ${
                tab === key
                  ? 'bg-[var(--color-brand-primary)] text-white'
                  : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border-subtle)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {tab === 'quotations' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="card space-y-3">
              <h2 className="text-base font-semibold">Prepare Quotation</h2>
              <div>
                <label className="label">Customer</label>
                <select className="input" value={quoteForm.customerId} onChange={(e) => setQuoteForm({ ...quoteForm, customerId: e.target.value })}>
                  <option value="">-- Select Customer --</option>
                  {customers.map((c: { id: string; name?: string }) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div><label className="label">Item Description</label><input className="input" value={quoteForm.description} onChange={(e) => setQuoteForm({ ...quoteForm, description: e.target.value })} /></div>
              <div className="grid grid-cols-3 gap-2">
                <div><label className="label">W (mm)</label><input type="number" className="input" value={quoteForm.widthMm} onChange={(e) => setQuoteForm({ ...quoteForm, widthMm: e.target.value })} /></div>
                <div><label className="label">H (mm)</label><input type="number" className="input" value={quoteForm.heightMm} onChange={(e) => setQuoteForm({ ...quoteForm, heightMm: e.target.value })} /></div>
                <div><label className="label">Qty</label><input type="number" className="input" value={quoteForm.quantity} onChange={(e) => setQuoteForm({ ...quoteForm, quantity: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div><label className="label">Unit Price</label><input type="number" className="input" value={quoteForm.unitPrice} onChange={(e) => setQuoteForm({ ...quoteForm, unitPrice: e.target.value })} /></div>
                <div><label className="label">Discount</label><input type="number" className="input" value={quoteForm.discountAmount} onChange={(e) => setQuoteForm({ ...quoteForm, discountAmount: e.target.value })} /></div>
                <div><label className="label">VAT %</label><input type="number" className="input" value={quoteForm.taxPercent} onChange={(e) => setQuoteForm({ ...quoteForm, taxPercent: e.target.value })} /></div>
              </div>
              <button type="button" className="btn-primary w-full" disabled={!quoteForm.customerId || createQuoteMutation.isPending} onClick={() => createQuoteMutation.mutate()}>
                Create Quotation
              </button>
            </div>

            <div className="lg:col-span-2 card">
              <h2 className="text-base font-semibold mb-3">Quotations ({quotations.length})</h2>
              <div className="table-container">
                <table className="table">
                  <thead><tr><th>Quote #</th><th>Rev</th><th>Total</th><th>Status</th><th>Workflow Actions</th></tr></thead>
                  <tbody>
                    {quotations.map((q: { id: string; quotationNo?: string; quotation_no?: string; revisionNo?: number; revision_no?: number; totalAmount?: number; total_amount?: number; currencyCode?: string; currency_code?: string; status: string; createdBy?: string; created_by?: string; customerId?: string; discountAmount?: number; taxPercent?: number }) => (
                      <tr key={q.id}>
                        <td className="font-mono text-xs">{q.quotationNo ?? q.quotation_no}</td>
                        <td>v{q.revisionNo ?? q.revision_no ?? 1}</td>
                        <td className="font-semibold">{Number(q.totalAmount ?? q.total_amount ?? 0).toLocaleString()} {q.currencyCode ?? q.currency_code}</td>
                        <td><span className="badge-info">{q.status}</span></td>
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
                    ))}
                    {quotations.length === 0 && <tr><td colSpan={5} className="text-center text-[var(--color-text-muted)] py-6">No quotations yet.</td></tr>}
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
                    <th>Amendments</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {salesOrders.map((so: { id: string; salesOrderNo?: string; customerPoNumber?: string; subtotal?: number; taxAmount?: number; taxPercent?: number; totalAmount?: number; currencyCode?: string; amendmentCount?: number; status: string; productionOrderId?: string }) => (
                    <tr key={so.id}>
                      <td className="font-mono text-xs">{so.salesOrderNo}</td>
                      <td>{so.customerPoNumber || '—'}</td>
                      <td>{Number(so.subtotal || 0).toLocaleString()}</td>
                      <td>{Number(so.taxAmount || 0).toLocaleString()} ({so.taxPercent}%)</td>
                      <td className="font-semibold">{Number(so.totalAmount || 0).toLocaleString()} {so.currencyCode}</td>
                      <td>{so.amendmentCount}</td>
                      <td><span className="badge-success">{so.status}</span></td>
                      <td className="flex flex-wrap gap-1.5">
                        {!so.productionOrderId ? (
                          <button
                            type="button"
                            className="btn-primary text-xs py-1 px-2"
                            disabled={releaseToProductionMutation.isPending}
                            onClick={() => releaseToProductionMutation.mutate(so.id)}
                          >
                            <Factory className="w-3 h-3" /> Release to Production
                          </button>
                        ) : (
                          <Link to="/orders" className="btn-secondary text-xs py-1 px-2">
                            <Factory className="w-3 h-3" /> View Prod Order
                          </Link>
                        )}
                        <button
                          type="button"
                          className="btn-secondary text-xs py-1 px-2"
                          onClick={() => {
                            setAmendTarget(so);
                            setAmendTotal(String(so.totalAmount || 0));
                          }}
                        >
                          <FileEdit className="w-3 h-3" /> Amend
                        </button>
                      </td>
                    </tr>
                  ))}
                  {salesOrders.length === 0 && <tr><td colSpan={8} className="text-center text-[var(--color-text-muted)] py-6">No sales orders yet.</td></tr>}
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
                  {customers.map((c: { id: string; name?: string }) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div><label className="label">Product Requirements</label><textarea className="input" rows={3} value={enquiryForm.productRequirements} onChange={(e) => setEnquiryForm({ ...enquiryForm, productRequirements: e.target.value })} /></div>
              <button type="button" className="btn-primary w-full" disabled={!enquiryForm.customerId} onClick={() => createEnquiryMutation.mutate()}>Create Enquiry</button>
            </div>
            <div className="lg:col-span-2 card">
              <h2 className="text-base font-semibold mb-3">Sales Enquiries ({enquiries.length})</h2>
              <div className="table-container">
                <table className="table">
                  <thead><tr><th>Enquiry #</th><th>Requirements</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {enquiries.map((e: { id: string; enquiryNo?: string; productRequirements?: string; status: string; customerId?: string }) => (
                      <tr key={e.id}>
                        <td className="font-mono text-xs">{e.enquiryNo}</td>
                        <td className="text-xs">{e.productRequirements || '—'}</td>
                        <td><span className="badge-info">{e.status}</span></td>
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
                    {enquiries.length === 0 && <tr><td colSpan={4} className="text-center text-[var(--color-text-muted)] py-6">No sales enquiries yet.</td></tr>}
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
              <input type="number" className="input" value={amendTotal} onChange={(e) => setAmendTotal(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setAmendTarget(null)}>Cancel</Button>
              <Button
                disabled={!amendReason.trim() || !amendTotal}
                loading={amendSalesOrderMutation.isPending}
                onClick={() => amendSalesOrderMutation.mutate()}
              >
                Save Amendment
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </FormGuard>
  );
}
