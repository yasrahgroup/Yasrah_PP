import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GoodsReceiptNotesPage } from '../modules/procurement/pages/GoodsReceiptNotesPage';
import { SupplierQuotationsPage } from '../modules/procurement/pages/SupplierQuotationsPage';
import { IncomingInspectionsPage } from '../modules/procurement/pages/IncomingInspectionsPage';
import { WarehousesPage } from '../modules/procurement/pages/WarehousesPage';
import { SupplierInvoicesPage } from '../modules/procurement/pages/SupplierInvoicesPage';

vi.mock('../App', () => ({
  useAppToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock('../platform/authentication/auth-context', () => ({
  useAuth: () => ({
    user: { id: 'user-procurement-1', email: 'buyer@yasrah.test', fullName: 'Buyer User', role: 'PROCUREMENT_MANAGER' },
  }),
}));

vi.mock('../modules/procurement/hooks/useProcurementPermissions', () => ({
  useProcurementPermissions: () => ({
    canView: true,
    canManage: true,
    canApprove: true,
  }),
}));

const mockGrns = [
  {
    id: 'grn-1',
    grn_number: 'GRN-2026-001',
    purchase_order_id: 'po-1',
    supplier_id: 'sup-float-1',
    warehouse_id: 'wh-main-1',
    received_by: 'user-procurement-1',
    received_date: '2026-12-10',
    status: 'PENDING_INSPECTION',
    delivery_note_ref: 'DN-8891',
    carrier: 'Emirates Glass Logistics',
    notes: 'Delivered in intact A-frames',
    items: [
      {
        id: 'item-1',
        purchase_order_item_id: 'poi-1',
        material_code: 'FLT-10MM-CLR',
        received_qty: 20,
        accepted_qty: 20,
        rejected_qty: 0,
        unit_of_measure: 'SQM',
        batch_no: 'BATCH-77',
      },
    ],
  },
];

const mockQuotations = [
  {
    id: 'sq-1',
    quotation_number: 'SQ-2026-009',
    requisition_id: 'pr-1',
    supplier_id: 'sup-low-e-99',
    status: 'RECEIVED',
    currency_code: 'AED',
    total_amount: 14500,
    valid_until: '2026-12-31',
    items: [
      {
        id: 'sqi-1',
        material_code: 'LOWE-6MM-CLR',
        description: '6mm Low-E Double Glazed Lite',
        unit_of_measure: 'SQM',
        quoted_qty: 120,
        unit_price: 120.83,
        lead_time_days: 7,
      },
    ],
  },
];

const mockInspections = [
  {
    id: 'insp-1',
    inspection_number: 'QC-IN-101',
    grn_id: 'grn-1',
    grn_item_id: 'item-1',
    inspected_by: 'user-qc-1',
    inspected_at: '2026-12-11T09:00:00Z',
    sampled_qty: 10,
    passed_qty: 9,
    failed_qty: 1,
    requires_rework: true,
    defect_codes: 'SCRATCH-EDGE',
    remarks: 'Minor corner chip on 1 lite',
    status: 'PENDING',
  },
];

const mockWarehouses = [
  {
    id: 'wh-1',
    code: 'WH-DXB-01',
    name: 'Dubai Jebel Ali Main Yard',
    address: 'Plot 42, Jebel Ali Industrial 2',
    contact_person: 'Tariq Al Mansoori',
    contact_phone: '+971 50 111 2233',
    is_default: true,
    active: true,
  },
];

const mockInvoices = [
  {
    id: 'inv-1',
    invoice_number: 'SINV-2026-501',
    supplier_id: 'sup-float-1',
    purchase_order_id: 'po-1',
    grn_id: 'grn-1',
    invoice_date: '2026-12-11',
    due_date: '2027-01-10',
    currency_code: 'AED',
    total_amount: 28500,
    tax_amount: 1425,
    status: 'MATCHED',
    match_status: 'THREE_WAY_MATCH',
    notes: 'Verified against GRN-2026-001',
  },
];

vi.mock('../modules/procurement/queries/useProcurementQueries', () => ({
  useGoodsReceiptNotes: () => ({ data: mockGrns, isLoading: false, error: null, refetch: vi.fn() }),
  useCreateGoodsReceiptNote: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateGrnStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSupplierQuotations: () => ({ data: mockQuotations, isLoading: false, error: null, refetch: vi.fn() }),
  useCreateSupplierQuotation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReviewSupplierQuotation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useIncomingInspections: () => ({ data: mockInspections, isLoading: false, error: null, refetch: vi.fn() }),
  useCreateIncomingInspection: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCompleteIncomingInspection: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useWarehouses: () => ({ data: mockWarehouses, isLoading: false, error: null, refetch: vi.fn() }),
  useCreateWarehouse: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSupplierInvoices: () => ({ data: mockInvoices, isLoading: false, error: null, refetch: vi.fn() }),
  useCreateSupplierInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateInvoiceStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

function renderWithClient(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('P1-08 Procurement Workflows & Detail Modals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('supports React-driven dynamic line items (no innerHTML) and populated GRN detail modal', () => {
    renderWithClient(<GoodsReceiptNotesPage />);

    // Open Create GRN modal and verify dynamic React row add/remove
    fireEvent.click(screen.getByRole('button', { name: /New GRN/i }));
    expect(screen.getAllByPlaceholderText('PO Item ID')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /Add Item/i }));
    expect(screen.getAllByPlaceholderText('PO Item ID')).toHaveLength(2);

    // Close create modal
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

    // Open GRN detail view and verify real data instead of placeholder
    const row = screen.getByText('GRN-2026-001').closest('tr')!;
    const buttons = row.querySelectorAll('button');
    fireEvent.click(buttons[0]);
    expect(screen.getByText(/Emirates Glass Logistics \(DN-8891\)/)).toBeTruthy();
    expect(screen.getByText('FLT-10MM-CLR')).toBeTruthy();
    expect(screen.getByText('BATCH-77')).toBeTruthy();
    expect(screen.queryByText(/to be implemented/i)).toBeNull();
  });

  it('displays supplier_id accurately and opens populated Supplier Quotation detail modal', () => {
    renderWithClient(<SupplierQuotationsPage />);
    expect(screen.getByText('sup-low-e-99')).toBeTruthy();

    const row = screen.getByText('SQ-2026-009').closest('tr')!;
    fireEvent.click(row.querySelectorAll('button')[0]);

    expect(screen.getByText('LOWE-6MM-CLR')).toBeTruthy();
    expect(screen.getByText('6mm Low-E Double Glazed Lite')).toBeTruthy();
    expect(screen.queryByText(/to be implemented/i)).toBeNull();
  });

  it('opens populated detail modals for Incoming Inspections, Warehouses, and Supplier Invoices', () => {
    const { unmount } = renderWithClient(<IncomingInspectionsPage />);
    fireEvent.click(screen.getByRole('button', { name: /View inspection QC-IN-101/i }));
    expect(screen.getByText('SCRATCH-EDGE')).toBeTruthy();
    expect(screen.getByText('Minor corner chip on 1 lite')).toBeTruthy();
    expect(screen.queryByText(/to be implemented/i)).toBeNull();
    unmount();

    const whView = renderWithClient(<WarehousesPage />);
    fireEvent.click(screen.getByRole('button', { name: /View warehouse WH-DXB-01/i }));
    expect(screen.getByText('Default Location')).toBeTruthy();
    expect(screen.getAllByText('Plot 42, Jebel Ali Industrial 2').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/to be implemented/i)).toBeNull();
    whView.unmount();

    renderWithClient(<SupplierInvoicesPage />);
    fireEvent.click(screen.getByRole('button', { name: /View invoice SINV-2026-501/i }));
    expect(screen.getByText('Verified against GRN-2026-001')).toBeTruthy();
    expect(screen.queryByText(/to be implemented/i)).toBeNull();
  });
});
