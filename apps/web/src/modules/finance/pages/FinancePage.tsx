import { useEffect, useState } from 'react';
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
  BookOpen,
  Building2,
  Calculator,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Landmark,
  Plus,
  Receipt,
  Settings,
  Clock,
  Globe2,
  PieChart,
  BellRing,
  Zap,
} from 'lucide-react';
import { customersApi, estimationApi, financeApi, salesApi } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import {
  TemplatedExportControl,
  TemplateUnavailableError,
  generateTemplatedDownload,
} from '../../../shared/templates';

type FinanceTab =
  | 'overview'
  | 'invoices'
  | 'aging'
  | 'ap'
  | 'expenses'
  | 'coa'
  | 'journals'
  | 'bank'
  | 'notes'
  | 'fx'
  | 'budgets'
  | 'statements'
  | 'vat';

export function FinancePage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<FinanceTab>('overview');
  const [selectedSoForInvoice, setSelectedSoForInvoice] = useState('');
  const [fxDrafts, setFxDrafts] = useState<Record<string, string>>({});
  const [fxConvertAmount, setFxConvertAmount] = useState('100000');
  const [fxConvertCurrency, setFxConvertCurrency] = useState('USD');

  const [invoiceForm, setInvoiceForm] = useState({
    customerId: '',
    customerName: '',
    customerTrn: '',
    taxTreatment: 'STANDARD',
    taxCode: '',
    description: 'Tempered & Double Glazed Glass Supply',
    quantity: 1,
    unitPrice: 1000,
  });

  const [expenseForm, setExpenseForm] = useState({
    category: 'RAW_MATERIAL',
    vendorName: '',
    vendorTrn: '',
    amountExclVat: 500,
    vatRate: 5,
    notes: '',
  });

  const [coaForm, setCoaForm] = useState({
    accountCode: '',
    name: '',
    accountType: 'EXPENSE',
  });

  const [bankForm, setBankForm] = useState({
    accountName: '',
    bankName: '',
    accountNumber: '',
    openingBalance: 0,
  });

  const [noteForm, setNoteForm] = useState({
    noteType: 'CREDIT_NOTE',
    partyType: 'CUSTOMER',
    partyId: '',
    partyName: '',
    subtotal: 100,
    reason: '',
  });

  const { data: summary } = useQuery({ queryKey: ['finance-summary'], queryFn: () => financeApi.getSummary() });
  const { data: settings } = useQuery({ queryKey: ['finance-settings'], queryFn: () => financeApi.getSettings() });
  const { data: taxConfigs = [] } = useQuery({ queryKey: ['tax-configs'], queryFn: () => estimationApi.listTaxConfigs() });
  const { data: invoices = [] } = useQuery({ queryKey: ['finance-invoices'], queryFn: () => financeApi.listInvoices() });
  const { data: apInvoices = [] } = useQuery({ queryKey: ['finance-ap-invoices'], queryFn: () => financeApi.listApInvoices(), enabled: tab === 'ap' || tab === 'overview' });
  const { data: expenses = [] } = useQuery({ queryKey: ['finance-expenses'], queryFn: () => financeApi.listExpenses() });
  const { data: coa = [] } = useQuery({ queryKey: ['finance-coa'], queryFn: () => financeApi.listCoa(), enabled: tab === 'coa' || tab === 'journals' });
  const { data: journals = [] } = useQuery({ queryKey: ['finance-journals'], queryFn: () => financeApi.listJournalEntries(), enabled: tab === 'journals' });
  const { data: bankAccounts = [] } = useQuery({ queryKey: ['finance-bank-accounts'], queryFn: () => financeApi.listBankAccounts(), enabled: tab === 'bank' });
  const { data: creditDebitNotes = [] } = useQuery({ queryKey: ['finance-notes'], queryFn: () => financeApi.listCreditDebitNotes(), enabled: tab === 'notes' });
  const { data: vatReturn } = useQuery({ queryKey: ['finance-vat-return'], queryFn: () => financeApi.getVatReturn(), enabled: tab === 'vat' || tab === 'overview' });
  const { data: vatHistory = [] } = useQuery({ queryKey: ['finance-vat-history'], queryFn: () => financeApi.listVatReturns(), enabled: tab === 'vat' });
  const { data: trialBalance } = useQuery({ queryKey: ['finance-tb'], queryFn: () => financeApi.getTrialBalance(), enabled: tab === 'statements' });
  const { data: pnl } = useQuery({ queryKey: ['finance-pnl'], queryFn: () => financeApi.getProfitAndLoss(), enabled: tab === 'statements' });
  const { data: balanceSheet } = useQuery({ queryKey: ['finance-bs'], queryFn: () => financeApi.getBalanceSheet(), enabled: tab === 'statements' });
  const { data: cashFlow } = useQuery({ queryKey: ['finance-cf'], queryFn: () => financeApi.getCashFlow(), enabled: tab === 'statements' });
  const { data: customers = [] } = useQuery({ queryKey: ['customers'], queryFn: () => customersApi.list() });
  const { data: salesOrders = [] } = useQuery({ queryKey: ['sales-orders-finance'], queryFn: () => salesApi.listSalesOrders(), enabled: tab === 'invoices' });
  const { data: arAging = [] } = useQuery({ queryKey: ['finance-ar-aging'], queryFn: () => financeApi.getArAging(), enabled: tab === 'aging' || tab === 'overview' });
  const { data: exchangeRates = [] } = useQuery({ queryKey: ['finance-fx-rates'], queryFn: () => financeApi.getExchangeRates(), enabled: tab === 'fx' });
  const { data: budgetReport } = useQuery({ queryKey: ['finance-budgets'], queryFn: () => financeApi.getBudgetVsActual(), enabled: tab === 'budgets' });

  useEffect(() => {
    if (exchangeRates.length > 0 && Object.keys(fxDrafts).length === 0) {
      const next: Record<string, string> = {};
      for (const r of exchangeRates) next[r.currency] = String(r.rateToBase);
      setFxDrafts(next);
    }
  }, [exchangeRates, fxDrafts]);

  const invalidateFinance = () => {
    void queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-invoices'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-ar-aging'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-ap-invoices'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-expenses'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-journals'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-vat-return'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-tb'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-pnl'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-bs'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-cf'] });
  };

  const createInvoiceMutation = useMutation({
    mutationFn: () =>
      financeApi.createInvoice({
        customerId: invoiceForm.customerId,
        customerName: invoiceForm.customerName,
        customerTrn: invoiceForm.customerTrn,
        taxTreatment: invoiceForm.taxTreatment,
        taxCode: invoiceForm.taxCode || settings?.taxCode,
        items: [{ description: invoiceForm.description, quantity: Number(invoiceForm.quantity), unitPrice: Number(invoiceForm.unitPrice) }],
      }),
    onSuccess: (inv) => {
      toast.success('Tax Invoice Issued', `${inv.invoiceNo} (${inv.currency} ${inv.totalAmount})`);
      invalidateFinance();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to create invoice')),
  });

  const recordPaymentMutation = useMutation({
    mutationFn: ({ invoiceId, amount }: { invoiceId: string; amount: number }) =>
      financeApi.recordPayment(invoiceId, { amount, paymentMethod: 'BANK_TRANSFER' }),
    onSuccess: () => {
      toast.success('Payment Recorded', 'Invoice balance & GL updated');
      invalidateFinance();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to record payment')),
  });

  const recordApPaymentMutation = useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: number }) =>
      financeApi.recordApPayment(id, { amount, paymentMethod: 'BANK_TRANSFER' }),
    onSuccess: () => {
      toast.success('AP Payment Recorded', 'Supplier balance & GL updated');
      invalidateFinance();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to record AP payment')),
  });

  const createExpenseMutation = useMutation({
    mutationFn: () => financeApi.createExpense(expenseForm),
    onSuccess: (exp) => {
      toast.success('Expense Recorded', `${exp.expenseNo} (${exp.currency} ${exp.totalAmount})`);
      setExpenseForm({ category: 'RAW_MATERIAL', vendorName: '', vendorTrn: '', amountExclVat: 500, vatRate: Number(summary?.vat_rate ?? 5), notes: '' });
      invalidateFinance();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to create expense')),
  });

  const createCoaMutation = useMutation({
    mutationFn: () => financeApi.createCoa(coaForm),
    onSuccess: () => {
      toast.success('Account Created', 'Chart of Accounts updated');
      setCoaForm({ accountCode: '', name: '', accountType: 'EXPENSE' });
      void queryClient.invalidateQueries({ queryKey: ['finance-coa'] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to create account')),
  });

  const createBankMutation = useMutation({
    mutationFn: () => financeApi.createBankAccount(bankForm),
    onSuccess: () => {
      toast.success('Bank Account Added', 'Ready for statement reconciliation');
      setBankForm({ accountName: '', bankName: '', accountNumber: '', openingBalance: 0 });
      void queryClient.invalidateQueries({ queryKey: ['finance-bank-accounts'] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to add bank account')),
  });

  const createNoteMutation = useMutation({
    mutationFn: () => financeApi.createCreditDebitNote(noteForm),
    onSuccess: (n) => {
      toast.success('Note Issued', `${n.noteNo} posted to GL`);
      void queryClient.invalidateQueries({ queryKey: ['finance-notes'] });
      invalidateFinance();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to create note')),
  });

  const fileVatMutation = useMutation({
    mutationFn: () => financeApi.fileVatReturn(),
    onSuccess: (vr) => {
      toast.success('VAT Return Filed', vr.returnNo);
      void queryClient.invalidateQueries({ queryKey: ['finance-vat-history'] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to file VAT return')),
  });

  const updateTaxConfigMutation = useMutation({
    mutationFn: (taxCode: string) => {
      const cfg = taxConfigs.find((t: { taxCode: string; countryCode?: string; ratePercent?: number }) => t.taxCode === taxCode);
      return financeApi.updateSettings({
        taxCode,
        countryCode: cfg?.countryCode || 'AE',
        vatRate: cfg?.ratePercent ?? 5,
      });
    },
    onSuccess: () => {
      toast.success('Tax Rule Updated', 'Country tax configuration applied');
      void queryClient.invalidateQueries({ queryKey: ['finance-settings'] });
      invalidateFinance();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to update tax rule')),
  });

  const autoInvoiceMutation = useMutation({
    mutationFn: (soId: string) => financeApi.createInvoiceFromSalesOrder(soId),
    onSuccess: (inv: Record<string, unknown>) => {
      toast.success('Auto-Invoice Generated', `${String(inv.invoiceNo ?? inv.invoice_no ?? 'Invoice')} posted to AR`);
      setSelectedSoForInvoice('');
      invalidateFinance();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to auto-invoice sales order')),
  });

  const remindMutation = useMutation({
    mutationFn: (invoiceId: string) => financeApi.sendPaymentReminder(invoiceId),
    onSuccess: (res) => toast.success('Reminder Dispatched', res.message),
    onError: (err) => toast.error('Reminder Failed', getApiErrorMessage(err, 'Could not send reminder')),
  });

  const updateFxMutation = useMutation({
    mutationFn: () =>
      financeApi.updateExchangeRates(
        Object.entries(fxDrafts).map(([currencyCode, val]) => ({
          currency: currencyCode,
          rateToBase: Number(val) || 1,
        }))
      ),
    onSuccess: () => {
      toast.success('FX Rates Updated', 'Multi-currency conversion desk refreshed.');
      void queryClient.invalidateQueries({ queryKey: ['finance-fx-rates'] });
    },
  });

  const currency = summary?.currency || 'AED';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Calculator className="w-6 h-6 text-emerald-600" />
            Finance & Accounting
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            General Ledger, Chart of Accounts, AR/AP, Bank Reconciliation, Credit/Debit Notes, Financial Statements & Configurable Tax ({summary?.country_code || 'AE'} - {summary?.vat_rate ?? 5}%).
          </p>
        </div>
        {taxConfigs.length > 0 && (
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-slate-500" />
            <select
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
              value={settings?.taxCode || summary?.tax_code || 'VAT_5'}
              onChange={(e) => updateTaxConfigMutation.mutate(e.target.value)}
            >
              {taxConfigs.map((t: { taxCode: string; countryCode?: string; taxName?: string; ratePercent?: number }) => (
                <option key={t.taxCode} value={t.taxCode}>
                  {t.countryCode} — {t.taxName} ({t.ratePercent}%)
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b pb-2">
        {[
          { id: 'overview', label: 'Overview', icon: Calculator },
          { id: 'invoices', label: `AR Invoices (${invoices.length})`, icon: FileText },
          { id: 'aging', label: 'AR Aging & Reminders', icon: Clock },
          { id: 'ap', label: `Accounts Payable (${apInvoices.length})`, icon: Building2 },
          { id: 'expenses', label: `Expenses (${expenses.length})`, icon: Receipt },
          { id: 'coa', label: 'Chart of Accounts', icon: BookOpen },
          { id: 'journals', label: 'General Ledger & JEs', icon: FileSpreadsheet },
          { id: 'bank', label: 'Bank Reconciliation', icon: Landmark },
          { id: 'notes', label: 'Credit / Debit Notes', icon: FileText },
          { id: 'fx', label: 'Multi-Currency FX', icon: Globe2 },
          { id: 'budgets', label: 'Budget vs Actual', icon: PieChart },
          { id: 'statements', label: 'Financial Statements', icon: FileSpreadsheet },
          { id: 'vat', label: 'Tax & VAT Returns', icon: CreditCard },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as FinanceTab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 ${tab === item.id ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              <Icon className="w-3.5 h-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Total Invoiced (AR)</div>
            <div className="text-xl font-bold text-slate-900 mt-1">{currency} {Number(summary?.total_invoiced || 0).toFixed(2)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Total Collected</div>
            <div className="text-xl font-bold text-emerald-600 mt-1">{currency} {Number(summary?.total_collected || 0).toFixed(2)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Receivables Due</div>
            <div className="text-xl font-bold text-amber-600 mt-1">{currency} {Number(summary?.total_outstanding || 0).toFixed(2)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Payables Due (AP)</div>
            <div className="text-xl font-bold text-rose-600 mt-1">{currency} {Number(summary?.total_payable || 0).toFixed(2)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Net VAT ({summary?.vat_rate ?? 5}%)</div>
            <div className="text-xl font-bold text-blue-600 mt-1">{currency} {Number(summary?.net_vat_payable || 0).toFixed(2)}</div>
          </div>
        </div>
      )}

      {tab === 'invoices' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="font-semibold text-slate-900">Issue Customer Tax Invoice</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                value={invoiceForm.customerId}
                onChange={(e) => {
                  const c = customers.find((x) => x.id === e.target.value);
                  setInvoiceForm({ ...invoiceForm, customerId: e.target.value, customerName: c?.name || '' });
                }}
              >
                <option value="">Select Customer...</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Customer Tax/TRN ID" value={invoiceForm.customerTrn} onChange={(e) => setInvoiceForm({ ...invoiceForm, customerTrn: e.target.value })} />
              <select className="border border-slate-300 rounded-lg px-3 py-2 text-sm" value={invoiceForm.taxTreatment} onChange={(e) => setInvoiceForm({ ...invoiceForm, taxTreatment: e.target.value })}>
                <option value="STANDARD">Standard Rated ({summary?.vat_rate ?? 5}%)</option>
                <option value="ZERO_RATED">Zero-Rated (0%)</option>
                <option value="EXEMPT">Exempt (0%)</option>
              </select>
              <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2" placeholder="Description" value={invoiceForm.description} onChange={(e) => setInvoiceForm({ ...invoiceForm, description: e.target.value })} />
              <input type="number" className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Unit Price" value={invoiceForm.unitPrice} onChange={(e) => setInvoiceForm({ ...invoiceForm, unitPrice: Number(e.target.value) })} />
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button onClick={() => createInvoiceMutation.mutate()} disabled={!invoiceForm.customerId} loading={createInvoiceMutation.isPending} leftIcon={<Plus className="w-4 h-4" />}>
                Issue Tax Invoice
              </Button>
              {salesOrders.length > 0 && (
                <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
                  <select
                    className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                    value={selectedSoForInvoice}
                    onChange={(e) => setSelectedSoForInvoice(e.target.value)}
                  >
                    <option value="">Auto-Invoice from Sales Order...</option>
                    {salesOrders.map((so: Record<string, unknown>) => (
                      <option key={String(so.id)} value={String(so.id)}>
                        {String(so.salesOrderNo ?? so.order_no ?? so.id)} — AED {Number(so.totalAmount ?? so.total_amount ?? 0).toLocaleString()}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!selectedSoForInvoice}
                    loading={autoInvoiceMutation.isPending}
                    leftIcon={<Zap className="w-3.5 h-3.5" />}
                    onClick={() => autoInvoiceMutation.mutate(selectedSoForInvoice)}
                  >
                    Auto-Invoice
                  </Button>
                </div>
              )}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900">
                Tax Invoices &amp; Commercial Bills ({invoices.length})
              </span>
              <TemplatedExportControl
                category="BILL"
                formats={['PDF', 'XLSX', 'CSV']}
                getPayload={() => {
                  const rows = invoices.map((rawInv) => {
                    const inv = rawInv as Record<string, unknown>;
                    return {
                      invoiceNumber: String(inv.invoiceNo ?? inv.invoice_no ?? inv.id),
                      customerName: String(inv.customerName ?? inv.customer_name ?? 'Customer'),
                      description: String(inv.customerName ?? inv.customer_name ?? 'Architectural Glass Supply'),
                      issueDate: String(inv.issueDate ?? inv.issue_date ?? new Date().toISOString().slice(0, 10)),
                      dueDate: String(inv.dueDate ?? inv.due_date ?? ''),
                      currency: String(inv.currency ?? currency),
                      subtotal: Number(inv.subtotal ?? 0),
                      taxAmount: Number(inv.vatAmount ?? inv.vat_amount ?? 0),
                      totalAmount: Number(inv.totalAmount ?? inv.total_amount ?? 0),
                      status: String(inv.status ?? 'ISSUED'),
                    };
                  });
                  const subtotalSum = rows.reduce((s, r) => s + r.subtotal, 0);
                  const taxSum = rows.reduce((s, r) => s + r.taxAmount, 0);
                  const totalSum = rows.reduce((s, r) => s + r.totalAmount, 0);
                  return {
                    title: 'Tax Invoices & Commercial Billing Register',
                    subtitle: `Active Accounts Receivable & VAT Register (${rows.length} bills)`,
                    filenameBase: `yasrah_bills_register_${new Date().toISOString().slice(0, 10)}`,
                    issueDate: new Date().toISOString().slice(0, 10),
                    currency,
                    rows,
                    totals: { subtotal: subtotalSum, taxAmount: taxSum, totalAmount: totalSum },
                  };
                }}
              />
            </div>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b text-slate-600 text-left">
                <tr>
                  <th className="px-4 py-3">Invoice No</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Subtotal</th>
                  <th className="px-4 py-3">Tax</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {invoices.map((rawInv) => {
                  const inv = rawInv as Record<string, unknown>;
                  const invNo = String(inv.invoiceNo ?? inv.invoice_no ?? inv.id);
                  const custName = String(inv.customerName ?? inv.customer_name ?? 'Customer');
                  const curr = String(inv.currency ?? currency);
                  const sub = Number(inv.subtotal ?? 0);
                  const vat = Number(inv.vatAmount ?? inv.vat_amount ?? 0);
                  const tot = Number(inv.totalAmount ?? inv.total_amount ?? 0);
                  const bal = Number(inv.balanceDue ?? inv.balance_due ?? 0);
                  const st = String(inv.status ?? 'ISSUED');
                  const issueDate = String(inv.issueDate ?? inv.issue_date ?? new Date().toISOString().slice(0, 10));
                  const dueDate = String(inv.dueDate ?? inv.due_date ?? '');
                  const handleDownloadSingleBill = () => {
                    try {
                      const res = generateTemplatedDownload({
                        category: 'BILL',
                        format: 'PDF',
                        payload: {
                          title: `Tax Invoice ${invNo}`,
                          subtitle: `Commercial Bill — ${custName}`,
                          filenameBase: invNo,
                          documentNumber: invNo,
                          issueDate,
                          dueDate,
                          currency: curr,
                          party: {
                            label: 'Bill To',
                            name: custName,
                            trn: inv.customerTrn ? String(inv.customerTrn) : undefined,
                          },
                          rows: [
                            {
                              invoiceNumber: invNo,
                              description: String(inv.description ?? `Architectural Glass Fabrication & Supply (${invNo})`),
                              issueDate,
                              dueDate,
                              subtotal: sub,
                              taxAmount: vat,
                              totalAmount: tot,
                              status: st,
                            },
                          ],
                          totals: {
                            subtotal: sub,
                            taxAmount: vat,
                            totalAmount: tot,
                            paidAmount: Math.max(0, tot - bal),
                            balanceDue: bal,
                          },
                        },
                      });
                      toast.success(
                        `Downloaded ${res.filename}`,
                        `Applied ${res.template.origin === 'CUSTOM' ? 'Custom' : 'Predefined'} Bill Template: ${res.template.name}`
                      );
                    } catch (err) {
                      if (err instanceof TemplateUnavailableError) {
                        toast.error('Bill Template Unavailable', err.reason);
                      } else {
                        toast.error('Bill Download Failed', getApiErrorMessage(err));
                      }
                    }
                  };
                  return (
                    <tr key={String(inv.id)}>
                      <td className="px-4 py-3 font-mono font-medium">{invNo}</td>
                      <td className="px-4 py-3">{custName}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{curr} {sub.toFixed(2)}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{curr} {vat.toFixed(2)}</td>
                      <td className="px-4 py-3 font-semibold font-mono tabular-nums">{curr} {tot.toFixed(2)}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{curr} {bal.toFixed(2)}</td>
                      <td className="px-4 py-3"><StatusBadge status={st} /></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Button size="sm" variant="secondary" leftIcon={<FileText className="w-3.5 h-3.5" />} onClick={handleDownloadSingleBill}>
                            Bill PDF
                          </Button>
                          {bal > 0 && (
                            <Button size="sm" variant="secondary" onClick={() => recordPaymentMutation.mutate({ invoiceId: String(inv.id), amount: bal })}>
                              Record Full Receipt
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'aging' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">Accounts Receivable Aging &amp; Automated Payment Reminders</h2>
              <span className="text-xs text-slate-500">{arAging.length} tracked receivables</span>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b text-slate-600 text-left">
                <tr>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Balance Due</th>
                  <th className="px-4 py-3">Aging Bucket</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {arAging.map((row) => {
                  const r = row as Record<string, unknown>;
                  const bal = Number(r.balanceDue ?? 0);
                  const bucket = String(r.bucket ?? 'CURRENT');
                  return (
                    <tr key={String(r.invoiceId)}>
                      <td className="px-4 py-3 font-mono font-medium">{String(r.invoiceNo)}</td>
                      <td className="px-4 py-3">{String(r.customerName)}</td>
                      <td className="px-4 py-3 font-mono text-xs">{String(r.dueDate)}</td>
                      <td className="px-4 py-3 font-mono font-semibold tabular-nums">
                        {String(r.currency ?? currency)} {bal.toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={bucket === 'CURRENT' ? 'ACTIVE' : bucket === '1-30 DAYS' ? 'PENDING' : 'OVERDUE'} />
                        <span className="ml-2 text-xs font-mono text-slate-500">{bucket}</span>
                      </td>
                      <td className="px-4 py-3">
                        {bal > 0 && (
                          <Button
                            size="sm"
                            variant="secondary"
                            leftIcon={<BellRing className="w-3.5 h-3.5" />}
                            loading={remindMutation.isPending}
                            onClick={() => remindMutation.mutate(String(r.invoiceId))}
                          >
                            Send Reminder
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'ap' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b text-slate-600 text-left">
              <tr>
                <th className="px-4 py-3">Supplier Invoice</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Paid</th>
                <th className="px-4 py-3">Balance Due</th>
                <th className="px-4 py-3">Match</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {apInvoices.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-400">No supplier invoices pending.</td></tr>
              ) : apInvoices.map((ap: { id: string; invoiceNumber?: string; supplierName?: string; currency?: string; totalAmount?: number; paidAmount?: number; balanceDue?: number; matchStatus?: string; status: string }) => (
                <tr key={ap.id}>
                  <td className="px-4 py-3 font-medium">{ap.invoiceNumber}</td>
                  <td className="px-4 py-3">{ap.supplierName}</td>
                  <td className="px-4 py-3">{ap.currency} {Number(ap.totalAmount).toFixed(2)}</td>
                  <td className="px-4 py-3">{ap.currency} {Number(ap.paidAmount).toFixed(2)}</td>
                  <td className="px-4 py-3 font-semibold">{ap.currency} {Number(ap.balanceDue).toFixed(2)}</td>
                  <td className="px-4 py-3 text-xs">{ap.matchStatus}</td>
                  <td className="px-4 py-3"><StatusBadge status={ap.status} /></td>
                  <td className="px-4 py-3">
                    {Number(ap.balanceDue) > 0 && (
                      <Button size="sm" variant="secondary" onClick={() => recordApPaymentMutation.mutate({ id: ap.id, amount: Number(ap.balanceDue) })}>
                        Pay Supplier
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="font-semibold text-slate-900">Record Expense</h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Vendor Name" value={expenseForm.vendorName} onChange={(e) => setExpenseForm({ ...expenseForm, vendorName: e.target.value })} />
              <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Vendor Tax ID" value={expenseForm.vendorTrn} onChange={(e) => setExpenseForm({ ...expenseForm, vendorTrn: e.target.value })} />
              <input type="number" className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Amount Excl. Tax" value={expenseForm.amountExclVat} onChange={(e) => setExpenseForm({ ...expenseForm, amountExclVat: Number(e.target.value) })} />
              <input type="number" className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Tax %" value={expenseForm.vatRate} onChange={(e) => setExpenseForm({ ...expenseForm, vatRate: Number(e.target.value) })} />
            </div>
            <Button onClick={() => createExpenseMutation.mutate()} loading={createExpenseMutation.isPending} leftIcon={<Plus className="w-4 h-4" />}>
              Record Expense
            </Button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b text-slate-600 text-left">
                <tr>
                  <th className="px-4 py-3">Expense No</th>
                  <th className="px-4 py-3">Vendor</th>
                  <th className="px-4 py-3">Net</th>
                  <th className="px-4 py-3">Tax</th>
                  <th className="px-4 py-3">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {expenses.map((exp: { id: string; expenseNo?: string; vendorName?: string; currency?: string; amountExclVat?: number; vatAmount?: number; totalAmount?: number }) => (
                  <tr key={exp.id}>
                    <td className="px-4 py-3 font-medium">{exp.expenseNo}</td>
                    <td className="px-4 py-3">{exp.vendorName}</td>
                    <td className="px-4 py-3">{exp.currency} {Number(exp.amountExclVat).toFixed(2)}</td>
                    <td className="px-4 py-3">{exp.currency} {Number(exp.vatAmount).toFixed(2)}</td>
                    <td className="px-4 py-3 font-semibold">{exp.currency} {Number(exp.totalAmount).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'coa' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="font-semibold text-slate-900">Add Ledger Account</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Account Code (e.g. 6100)" value={coaForm.accountCode} onChange={(e) => setCoaForm({ ...coaForm, accountCode: e.target.value })} />
              <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Account Name" value={coaForm.name} onChange={(e) => setCoaForm({ ...coaForm, name: e.target.value })} />
              <select className="border border-slate-300 rounded-lg px-3 py-2 text-sm" value={coaForm.accountType} onChange={(e) => setCoaForm({ ...coaForm, accountType: e.target.value })}>
                <option value="ASSET">ASSET</option>
                <option value="LIABILITY">LIABILITY</option>
                <option value="EQUITY">EQUITY</option>
                <option value="REVENUE">REVENUE</option>
                <option value="EXPENSE">EXPENSE</option>
              </select>
            </div>
            <Button onClick={() => createCoaMutation.mutate()} loading={createCoaMutation.isPending} leftIcon={<Plus className="w-4 h-4" />}>
              Add Account
            </Button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b text-slate-600 text-left">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Account Name</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Sub-Type</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {coa.map((a: { id: string; accountCode?: string; name?: string; accountType: string; subType?: string }) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-mono font-medium">{a.accountCode}</td>
                    <td className="px-4 py-3">{a.name}</td>
                    <td className="px-4 py-3"><StatusBadge status={a.accountType} /></td>
                    <td className="px-4 py-3 text-xs text-slate-500">{a.subType || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'journals' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b text-slate-600 text-left">
              <tr>
                <th className="px-4 py-3">Entry No</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Debit</th>
                <th className="px-4 py-3">Credit</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {journals.map((je: { id: string; entryNo?: string; entryDate?: string; referenceType?: string; description?: string; totalDebit?: number; totalCredit?: number; status: string }) => (
                <tr key={je.id}>
                  <td className="px-4 py-3 font-mono font-medium">{je.entryNo}</td>
                  <td className="px-4 py-3">{je.entryDate}</td>
                  <td className="px-4 py-3 text-xs">{je.referenceType}</td>
                  <td className="px-4 py-3">{je.description}</td>
                  <td className="px-4 py-3">{Number(je.totalDebit).toFixed(2)}</td>
                  <td className="px-4 py-3">{Number(je.totalCredit).toFixed(2)}</td>
                  <td className="px-4 py-3"><StatusBadge status={je.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'bank' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="font-semibold text-slate-900">Add Bank Account</h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Account Name" value={bankForm.accountName} onChange={(e) => setBankForm({ ...bankForm, accountName: e.target.value })} />
              <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Bank Name" value={bankForm.bankName} onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })} />
              <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Account / IBAN" value={bankForm.accountNumber} onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })} />
              <input type="number" className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Opening Balance" value={bankForm.openingBalance} onChange={(e) => setBankForm({ ...bankForm, openingBalance: Number(e.target.value) })} />
            </div>
            <Button onClick={() => createBankMutation.mutate()} loading={createBankMutation.isPending} leftIcon={<Plus className="w-4 h-4" />}>
              Add Bank Account
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {bankAccounts.map((ba: { id: string; accountName?: string; bankName?: string; accountNumber?: string; currency?: string; currentBalance?: number }) => (
              <div key={ba.id} className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="font-semibold text-slate-900">{ba.accountName}</div>
                <div className="text-xs text-slate-500">{ba.bankName} • {ba.accountNumber}</div>
                <div className="text-lg font-bold text-emerald-600 mt-2">{ba.currency} {Number(ba.currentBalance).toFixed(2)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'notes' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="font-semibold text-slate-900">Issue Credit / Debit Note</h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select className="border border-slate-300 rounded-lg px-3 py-2 text-sm" value={noteForm.noteType} onChange={(e) => setNoteForm({ ...noteForm, noteType: e.target.value, partyType: e.target.value === 'CREDIT_NOTE' ? 'CUSTOMER' : 'SUPPLIER' })}>
                <option value="CREDIT_NOTE">Customer Credit Note</option>
                <option value="DEBIT_NOTE">Supplier Debit Note</option>
              </select>
              <select className="border border-slate-300 rounded-lg px-3 py-2 text-sm" value={noteForm.partyId} onChange={(e) => {
                const c = customers.find((x) => x.id === e.target.value);
                setNoteForm({ ...noteForm, partyId: e.target.value, partyName: c?.name || '' });
              }}>
                <option value="">Select Party...</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input type="number" className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Subtotal" value={noteForm.subtotal} onChange={(e) => setNoteForm({ ...noteForm, subtotal: Number(e.target.value) })} />
              <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Reason" value={noteForm.reason} onChange={(e) => setNoteForm({ ...noteForm, reason: e.target.value })} />
            </div>
            <Button onClick={() => createNoteMutation.mutate()} disabled={!noteForm.partyId} loading={createNoteMutation.isPending} leftIcon={<Plus className="w-4 h-4" />}>
              Issue Note
            </Button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b text-slate-600 text-left">
                <tr>
                  <th className="px-4 py-3">Note No</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Party</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {creditDebitNotes.map((n: { id: string; noteNo?: string; noteType?: string; partyName?: string; currency?: string; totalAmount?: number; status: string }) => (
                  <tr key={n.id}>
                    <td className="px-4 py-3 font-medium">{n.noteNo}</td>
                    <td className="px-4 py-3">{n.noteType}</td>
                    <td className="px-4 py-3">{n.partyName}</td>
                    <td className="px-4 py-3 font-semibold">{n.currency} {Number(n.totalAmount).toFixed(2)}</td>
                    <td className="px-4 py-3"><StatusBadge status={n.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'fx' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-slate-900">Multi-Currency Exchange Rate Desk</h2>
                <p className="text-xs text-slate-500">Base functional currency: {currency}. Rates apply to cross-border export quotes and supplier AP invoices.</p>
              </div>
              <Button size="sm" loading={updateFxMutation.isPending} onClick={() => updateFxMutation.mutate()}>
                Save FX Rates
              </Button>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b text-left text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Currency</th>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">1 Unit = {currency}</th>
                  <th className="px-4 py-2.5">Last Synced</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {exchangeRates.map((rate) => (
                  <tr key={rate.currency}>
                    <td className="px-4 py-2.5 font-mono font-bold">{rate.currency}</td>
                    <td className="px-4 py-2.5">{rate.name}</td>
                    <td className="px-4 py-2.5">
                      <input
                        type="number"
                        step="0.0001"
                        disabled={rate.currency === currency}
                        className="border border-slate-300 rounded px-2 py-1 text-xs font-mono w-28"
                        value={fxDrafts[rate.currency] ?? String(rate.rateToBase)}
                        onChange={(e) => setFxDrafts({ ...fxDrafts, [rate.currency]: e.target.value })}
                      />
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">{new Date(rate.updatedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="font-semibold text-slate-900">Instant FX Converter</h2>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Foreign Amount</label>
              <input type="number" className="border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono w-full" value={fxConvertAmount} onChange={(e) => setFxConvertAmount(e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Currency</label>
              <select className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full" value={fxConvertCurrency} onChange={(e) => setFxConvertCurrency(e.target.value)}>
                {exchangeRates.map((r) => (
                  <option key={r.currency} value={r.currency}>
                    {r.currency} — {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Equivalent in {currency}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {currency}{' '}
                {(
                  (Number(fxConvertAmount) || 0) *
                  (Number(fxDrafts[fxConvertCurrency]) ||
                    exchangeRates.find((r) => r.currency === fxConvertCurrency)?.rateToBase ||
                    1)
                ).toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'budgets' && budgetReport && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="font-semibold text-slate-900">{budgetReport.fiscalYear} Budget vs. Actual ({budgetReport.currency})</h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={budgetReport.rows}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="department" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} />
                  <Tooltip formatter={(val) => `${budgetReport.currency} ${Number(val ?? 0).toLocaleString()}`} />
                  <Legend />
                  <Bar dataKey="budgetAmount" name="Budget" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="actualAmount" name="Actual Spend" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b text-left text-slate-600">
                <tr>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Budget</th>
                  <th className="px-4 py-3">Actual</th>
                  <th className="px-4 py-3">Util %</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {budgetReport.rows.map((row) => (
                  <tr key={row.department}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{row.department}</div>
                      <div className="text-xs text-slate-500">{row.category}</div>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{row.budgetAmount.toLocaleString()}</td>
                    <td className="px-4 py-3 font-mono tabular-nums font-semibold">{row.actualAmount.toLocaleString()}</td>
                    <td className="px-4 py-3 font-mono tabular-nums">{row.utilizationPct}%</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={row.status === 'OVER_BUDGET' ? 'REJECTED' : row.status === 'WARNING' ? 'PENDING' : 'ACTIVE'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'statements' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <h3 className="font-semibold text-slate-900">Trial Balance</h3>
            <div className="text-xs text-slate-500">
              Total Debits: {currency} {Number(trialBalance?.totalDebit || 0).toFixed(2)} | Total Credits: {currency} {Number(trialBalance?.totalCredit || 0).toFixed(2)}
            </div>
            <table className="w-full text-xs mt-2">
              <thead className="bg-slate-50 text-left"><tr><th className="p-2">Code</th><th className="p-2">Account</th><th className="p-2">Debit</th><th className="p-2">Credit</th></tr></thead>
              <tbody className="divide-y">
                {(trialBalance?.rows || []).map((r: { accountId: string; accountCode?: string; accountName?: string; debit?: number; credit?: number }) => (
                  <tr key={r.accountId}><td className="p-2 font-mono">{r.accountCode}</td><td className="p-2">{r.accountName}</td><td className="p-2">{Number(r.debit).toFixed(2)}</td><td className="p-2">{Number(r.credit).toFixed(2)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <h3 className="font-semibold text-slate-900">Profit & Loss</h3>
              <div className="flex justify-between text-sm"><span>Total Revenue</span><span className="font-semibold text-emerald-600">{currency} {Number(pnl?.totalRevenue || 0).toFixed(2)}</span></div>
              <div className="flex justify-between text-sm"><span>Total Expenses</span><span className="font-semibold text-rose-600">{currency} {Number(pnl?.totalExpense || 0).toFixed(2)}</span></div>
              <div className="flex justify-between text-sm font-bold border-t pt-2"><span>Net Profit</span><span>{currency} {Number(pnl?.netProfit || 0).toFixed(2)}</span></div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <h3 className="font-semibold text-slate-900">Balance Sheet</h3>
              <div className="flex justify-between text-sm"><span>Total Assets</span><span className="font-semibold">{currency} {Number(balanceSheet?.totalAssets || 0).toFixed(2)}</span></div>
              <div className="flex justify-between text-sm"><span>Total Liabilities</span><span className="font-semibold">{currency} {Number(balanceSheet?.totalLiabilities || 0).toFixed(2)}</span></div>
              <div className="flex justify-between text-sm"><span>Total Equity</span><span className="font-semibold">{currency} {Number(balanceSheet?.totalEquity || 0).toFixed(2)}</span></div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <h3 className="font-semibold text-slate-900">Cash Flow Statement</h3>
              <div className="flex justify-between text-sm"><span>Operating Inflows</span><span className="font-semibold text-emerald-600">{currency} {Number(cashFlow?.operatingInflows || 0).toFixed(2)}</span></div>
              <div className="flex justify-between text-sm"><span>Operating Outflows</span><span className="font-semibold text-rose-600">{currency} {Number(cashFlow?.operatingOutflows || 0).toFixed(2)}</span></div>
              <div className="flex justify-between text-sm font-bold border-t pt-2"><span>Net Cash Flow</span><span>{currency} {Number(cashFlow?.netOperatingCashFlow || 0).toFixed(2)}</span></div>
            </div>
          </div>
        </div>
      )}

      {tab === 'vat' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 max-w-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-slate-900">Tax / VAT Return Summary ({vatReturn?.countryCode || 'AE'} - {vatReturn?.taxCode || 'VAT_5'})</h2>
                <p className="text-xs text-slate-500">TRN: {vatReturn?.trnNumber || 'Not configured'}</p>
              </div>
              <Button size="sm" onClick={() => fileVatMutation.mutate()} loading={fileVatMutation.isPending}>
                File VAT Return
              </Button>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between py-2 border-b"><span>Standard Rated Supplies</span><span className="font-medium">{currency} {Number(vatReturn?.standardRatedSupplies || 0).toFixed(2)}</span></div>
              <div className="flex justify-between py-2 border-b"><span>Zero-Rated / Exempt Supplies</span><span className="font-medium">{currency} {Number(vatReturn?.zeroRatedOrExemptSupplies || 0).toFixed(2)}</span></div>
              <div className="flex justify-between py-2 border-b"><span>Output Tax Collected</span><span className="font-semibold text-blue-600">{currency} {Number(vatReturn?.outputVat || 0).toFixed(2)}</span></div>
              <div className="flex justify-between py-2 border-b"><span>Recoverable Input Tax</span><span className="font-semibold text-emerald-600">{currency} {Number(vatReturn?.recoverableInputVat || 0).toFixed(2)}</span></div>
              <div className="flex justify-between py-2 text-base font-bold"><span>Net Tax Payable</span><span>{currency} {Number(vatReturn?.netVatPayable || 0).toFixed(2)}</span></div>
            </div>
          </div>
          {vatHistory.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden max-w-2xl">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b text-left text-slate-600">
                  <tr><th className="p-3">Return No</th><th className="p-3">Period</th><th className="p-3">Country / Tax</th><th className="p-3">Net Payable</th><th className="p-3">Status</th></tr>
                </thead>
                <tbody className="divide-y">
                  {vatHistory.map((v: { id: string; returnNo?: string; periodFrom?: string; periodTo?: string; countryCode?: string; taxCode?: string; netVatPayable?: number; status: string }) => (
                    <tr key={v.id}><td className="p-3 font-mono">{v.returnNo}</td><td className="p-3 text-xs">{v.periodFrom} → {v.periodTo}</td><td className="p-3 text-xs">{v.countryCode} / {v.taxCode}</td><td className="p-3 font-semibold">{Number(v.netVatPayable).toFixed(2)}</td><td className="p-3"><StatusBadge status={v.status} /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
