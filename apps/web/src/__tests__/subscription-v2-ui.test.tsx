import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { SubscriptionsPanel } from '../modules/platform-admin/components/SubscriptionsPanel';
import { BillingPortalPage } from '../modules/billing/pages/BillingPortalPage';
import { subscriptionV2Api } from '../modules/platform-admin/components/subscriptions/api';
import { subscriptionsApi } from '../shared/api/endpoints';
import { canAccessPath } from '../platform/authorization/path-permissions';

vi.unmock('@tanstack/react-query');
vi.unmock('react-router-dom');

const mockToast = {
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
};

vi.mock('../App', () => ({
  useAppToast: () => mockToast,
}));

function renderWithProviders(ui: React.ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Subscription Management V2 — Admin Workspace, Customer Portal & RBAC UI Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    class ResizeObserverMock {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', ResizeObserverMock);
  });

  it('enforces strict RBAC on /billing route: allows owner/admin/finance and blocks ordinary operators', () => {
    expect(canAccessPath('/billing', 'COMPANY_OWNER', 'owner')).toBe(true);
    expect(canAccessPath('/billing', 'COMPANY_ADMIN', 'companyadmin')).toBe(true);
    expect(canAccessPath('/billing', 'FINANCE_MANAGER', 'finance')).toBe(true);
    expect(canAccessPath('/billing', 'CUTTING_OPERATOR', 'rashid')).toBe(false);
    expect(canAccessPath('/billing', 'QC_INSPECTOR', 'mohammed')).toBe(false);
    expect(canAccessPath('/billing', 'PACKING_OPERATOR', 'suresh')).toBe(false);
    expect(canAccessPath('/billing', 'WAREHOUSE_OPERATOR', 'warehouseop')).toBe(false);
  });

  it('renders 18-module SubscriptionsPanel workspace and switches to Overview KPIs module', async () => {
    vi.spyOn(subscriptionsApi, 'listAll').mockResolvedValue([] as never);
    vi.spyOn(subscriptionsApi, 'listPlans').mockResolvedValue([] as never);
    vi.spyOn(subscriptionV2Api, 'getOverview').mockResolvedValue({
      active_subscriptions: 9,
      active_trials: 2,
      past_due_subscriptions: 1,
      suspended_subscriptions: 0,
      cancelled_subscriptions: 0,
      expired_subscriptions: 0,
      upcoming_renewals_7d: 2,
      upcoming_renewals_30d: 5,
      failed_payments_count: 1,
      open_invoices_count: 2,
      overdue_invoices_count: 1,
      trial_conversion_rate_pct: 66.7,
      churn_rate_pct: 4.2,
      plan_distribution: { ENTERPRISE: 5, STANDARD: 4 },
      metrics_by_currency: [
        {
          currency: 'AED',
          mrr: 18500,
          arr: 222000,
          new_mrr: 3500,
          expansion_mrr: 1200,
          contraction_mrr: 0,
          churned_mrr: 500,
          collected_revenue: 16000,
          outstanding_receivables: 2500,
          overdue_receivables: 1200,
          refunded_amount: 0,
          arpu: 2055.56,
        },
      ],
      monthly_trend: [
        { month: '2026-12', currency: 'AED', mrr: 18500, collected: 16000, churned: 500, new_subs: 2 },
      ],
    });

    renderWithProviders(<SubscriptionsPanel companies={[]} />);

    const overviewBtn = await screen.findByRole('button', { name: /Overview/i });
    fireEvent.click(overviewBtn);

    expect(await screen.findByText(/AED 18,500\.00/)).toBeTruthy();
    expect(screen.getByText(/AED 222,000\.00/)).toBeTruthy();
  });

  it('renders Customer Self-Service BillingPortalPage with live usage, proration preview, and profile save', async () => {
    vi.spyOn(subscriptionV2Api, 'portalSummary').mockResolvedValue({
      subscription: {
        tenant_id: 'tenant-yasrah-001',
        plan_code: 'STANDARD',
        plan_name: 'Standard Manufacturing',
        plan_version_number: 1,
        status: 'ACTIVE',
        billing_cycle: 'MONTHLY',
        currency: 'AED',
        price_amount: 1200,
        auto_renew: true,
        renewal_date: '2027-01-13T00:00:00Z',
        billing_period_end: '2027-01-13T00:00:00Z',
      },
      entitlements: {
        features: { PRODUCTION: true, INVENTORY: true, SALES: true },
      },
      usage: [
        {
          quota_code: 'USERS',
          live_usage: 12,
          metered_events_usage: 0,
          total_usage: 12,
          quota_limit: 25,
          utilization_pct: 48,
          soft_warning_pct: 80,
          enforcement_policy: 'HARD_BLOCK',
          overage_units: 0,
          overage_unit_price: 0,
          estimated_overage_charge: 0,
          alert_state: 'OK',
        },
      ],
      billing_profile: {
        id: 'bp-1',
        tenant_id: 'tenant-yasrah-001',
        legal_name: 'Yasrah Glass Industries LLC',
        billing_email: 'finance@yasrah.ae',
        billing_contact_name: 'Fatima Al-Marzooqi',
        billing_phone: '+971-4-555-0100',
        address_line1: 'Al Quoz Industrial 3',
        address_line2: null,
        city: 'Dubai',
        state_region: 'Dubai',
        postal_code: '00000',
        country_code: 'AE',
        tax_id: '100234567800003',
        tax_exempt: false,
        tax_exemption_reason: null,
        preferred_currency: 'AED',
        invoice_delivery_pref: 'EMAIL',
        payment_terms_days: 15,
        gateway_customer_ref: null,
        payment_method_brand: null,
        payment_method_last4: null,
        payment_method_exp: null,
      },
      public_plans: [
        {
          id: 'p-std',
          plan_code: 'STANDARD',
          name: 'Standard Manufacturing',
          description: 'Core glass plant ERP',
          tier: 'STANDARD',
          pricing_model: 'FLAT',
          billing_cycle: 'MONTHLY',
          currency: 'AED',
          price: 1200,
          setup_fee: 0,
          intro_price: null,
          intro_cycles: null,
          overage_rate: 0,
          tax_inclusive: false,
          default_tax_code: 'AE-VAT-5',
          trial_eligible: true,
          trial_days: 14,
          publicly_visible: true,
          sort_order: 1,
          status: 'ACTIVE',
          version: 1,
          scheduled_price: null,
          scheduled_price_effective_at: null,
          feature_keys: ['PRODUCTION', 'INVENTORY', 'SALES'],
          quotas: [{ quota_code: 'USERS', quota_limit: 25, reset_period: 'NONE', soft_warning_pct: 80, enforcement_policy: 'HARD_BLOCK', overage_unit_price: 0 }],
          active_subscriber_count: 4,
          versions: [],
        },
        {
          id: 'p-ent',
          plan_code: 'ENTERPRISE',
          name: 'Enterprise Glass Suite',
          description: 'Multi-plant glass ERP + 3D Studio',
          tier: 'ENTERPRISE',
          pricing_model: 'FLAT',
          billing_cycle: 'MONTHLY',
          currency: 'AED',
          price: 2500,
          setup_fee: 0,
          intro_price: null,
          intro_cycles: null,
          overage_rate: 0,
          tax_inclusive: false,
          default_tax_code: 'AE-VAT-5',
          trial_eligible: false,
          trial_days: 0,
          publicly_visible: true,
          sort_order: 2,
          status: 'ACTIVE',
          version: 1,
          scheduled_price: null,
          scheduled_price_effective_at: null,
          feature_keys: ['PRODUCTION', 'INVENTORY', 'SALES', 'GLASS_3D_STUDIO'],
          quotas: [{ quota_code: 'USERS', quota_limit: 200, reset_period: 'NONE', soft_warning_pct: 80, enforcement_policy: 'HARD_BLOCK', overage_unit_price: 0 }],
          active_subscriber_count: 5,
          versions: [],
        },
      ],
      settings: {
        allow_tenant_self_upgrade: true,
        allow_tenant_self_downgrade: true,
        allow_tenant_self_cancel: true,
      },
    });
    vi.spyOn(subscriptionV2Api, 'portalInvoices').mockResolvedValue([
      {
        id: 'inv-101',
        invoice_number: 'SUB-2026-000101',
        tenant_id: 'tenant-yasrah-001',
        invoice_type: 'RENEWAL',
        status: 'ISSUED',
        plan_code: 'STANDARD',
        plan_version_number: 1,
        billing_period_start: '2026-12-01T00:00:00Z',
        billing_period_end: '2027-01-01T00:00:00Z',
        issue_date: '2026-12-01T00:00:00Z',
        due_date: '2026-12-16T00:00:00Z',
        finalized_at: '2026-12-01T00:00:00Z',
        paid_at: null,
        voided_at: null,
        currency: 'AED',
        subtotal: 1200,
        discount_total: 0,
        tax_total: 60,
        total_amount: 1260,
        amount_paid: 0,
        amount_due: 1260,
        coupon_code: null,
        tax_code: 'AE-VAT-5',
        tax_breakdown_json: '[]',
        billing_snapshot_json: '{}',
        idempotency_key: null,
        notes: null,
        lines: [],
      },
    ]);
    vi.spyOn(subscriptionV2Api, 'portalPayments').mockResolvedValue([]);
    const prorationSpy = vi.spyOn(subscriptionV2Api, 'portalProration').mockResolvedValue({
      current_plan_code: 'STANDARD',
      target_plan_code: 'ENTERPRISE',
      currency: 'AED',
      unused_credit: 600,
      prorated_charge: 1250,
      net_amount_due: 650,
      remaining_days: 15,
      total_period_days: 30,
    });
    const updateProfileSpy = vi.spyOn(subscriptionV2Api, 'portalUpdateProfile').mockResolvedValue({
      id: 'bp-1',
      tenant_id: 'tenant-yasrah-001',
      legal_name: 'Yasrah Glass Industries LLC',
      billing_email: 'billing@yasrah.ae',
      billing_contact_name: 'Fatima Al-Marzooqi',
      billing_phone: '+971-4-555-0100',
      address_line1: 'Al Quoz Industrial 3',
      address_line2: null,
      city: 'Dubai',
      state_region: 'Dubai',
      postal_code: '00000',
      country_code: 'AE',
      tax_id: '100234567800003',
      tax_exempt: false,
      tax_exemption_reason: null,
      preferred_currency: 'AED',
      invoice_delivery_pref: 'EMAIL',
      payment_terms_days: 15,
      gateway_customer_ref: null,
      payment_method_brand: null,
      payment_method_last4: null,
      payment_method_exp: null,
    });

    renderWithProviders(<BillingPortalPage />);

    expect(await screen.findByText('Standard Manufacturing')).toBeTruthy();
    expect(screen.getByText('USERS')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Plans & Upgrades/i }));
    const previewBtn = await screen.findByRole('button', { name: /Preview Switch & Proration/i });
    fireEvent.click(previewBtn);
    await waitFor(() => expect(prorationSpy).toHaveBeenCalledWith('ENTERPRISE'));
    expect(await screen.findByText(/Proration Preview: STANDARD → ENTERPRISE/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Invoices \(1\)/i }));
    expect(await screen.findByText('SUB-2026-000101')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Billing Profile/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Save Billing Profile/i }));
    await waitFor(() => expect(updateProfileSpy).toHaveBeenCalled());
  });
});
