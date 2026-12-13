import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { PlatformAdminPage } from '../modules/platform-admin/pages/PlatformAdminPage';
import { SubscriptionsPanel } from '../modules/platform-admin/components/SubscriptionsPanel';
import { platformApi, subscriptionsApi } from '../shared/api/endpoints';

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

function renderWithProviders(ui: React.ReactNode, initialRoute = '/platform-admin') {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

const sampleCompanies = [
  {
    id: 'tenant-1',
    slug: 'yasrah-main',
    name: 'Yasrah Glass Industries',
    status: 'ACTIVE',
    subscription_tier: 'ENTERPRISE',
    is_demo: false,
    config_version: 3,
    contact_email: 'ops@yasrah.ae',
    custom_domain: 'erp.yasrah.ae',
    deployment_url: 'https://erp.yasrah.ae',
    active_users: 24,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-06-01T00:00:00Z',
  },
];

describe('P1-01/P1-02/P1-03 Platform Administration, Feature Registry & Subscriptions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
    mockToast.info.mockReset();
    mockToast.warning.mockReset();
  });

  it('loads live feature registry from backend and triggers global kill-switch toggle', async () => {
    vi.spyOn(platformApi, 'getDashboard').mockResolvedValue({
      total_companies: 1,
      active_companies: 1,
      suspended_companies: 0,
      deactivated_companies: 0,
      demo_companies: 0,
      total_users: 24,
      registered_features: 2,
      recent_audit_count: 5,
    } as never);
    vi.spyOn(platformApi, 'listCompanies').mockResolvedValue(sampleCompanies as never);
    vi.spyOn(platformApi, 'getCompanyFeatures').mockResolvedValue({
      tenant_id: 'tenant-1',
      config_version: 3,
      features: {},
      details: [],
    } as never);
    vi.spyOn(platformApi, 'listFeatureRegistry').mockResolvedValue([
      {
        feature_key: 'DISPATCH.DELIVERY',
        name: 'Dispatch & Delivery Notes',
        description: 'Manage glass stillage deliveries',
        is_module: false,
        parent_module: 'DISPATCH',
        globally_enabled: true,
        dependencies: ['PRODUCTION'],
        display_order: 10,
      },
    ] as never);
    const toggleSpy = vi.spyOn(platformApi, 'toggleGlobalFeature').mockResolvedValue({
      'DISPATCH.DELIVERY': false,
    } as never);

    renderWithProviders(<PlatformAdminPage />, '/platform-admin?tab=registry');

    expect(await screen.findByText('DISPATCH.DELIVERY')).toBeTruthy();
    expect(screen.getByText('Dispatch & Delivery Notes')).toBeTruthy();
    expect(screen.queryByText('PRODUCTION.QR_SCAN')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Disable Globally/i }));
    await waitFor(() => {
      expect(toggleSpy).toHaveBeenCalledWith(
        'DISPATCH.DELIVERY',
        false,
        'Disabled globally from Feature Registry'
      );
    });
  });

  it('renders live system health probe data instead of hardcoded telemetry', async () => {
    vi.spyOn(platformApi, 'getDashboard').mockResolvedValue({
      total_companies: 1,
      active_companies: 1,
      suspended_companies: 0,
      deactivated_companies: 0,
      demo_companies: 0,
      total_users: 24,
      registered_features: 12,
      recent_audit_count: 8,
    } as never);
    vi.spyOn(platformApi, 'listCompanies').mockResolvedValue(sampleCompanies as never);
    vi.spyOn(platformApi, 'getCompanyFeatures').mockResolvedValue({
      tenant_id: 'tenant-1',
      config_version: 3,
      features: {},
      details: [],
    } as never);
    vi.spyOn(platformApi, 'getSystemHealth').mockResolvedValue({
      status: 'UP',
      checked_at: '2026-12-12T10:00:00Z',
      database: { status: 'UP', latency_ms: 4, active_connections: 3, max_connections: 50 },
      redis: { status: 'UP', latency_ms: 2, connected: true },
      jvm: {
        heap_used_mb: 256,
        heap_max_mb: 1024,
        heap_usage_pct: 25,
        active_threads: 31,
        available_processors: 4,
      },
    } as never);
    vi.spyOn(platformApi, 'getCompanyHealth').mockResolvedValue({
      company_id: 'tenant-1',
      company_name: 'Yasrah Glass Industries',
      status: 'ACTIVE',
      config_version: 3,
      active_users: 24,
      enabled_feature_count: 15,
      healthy: true,
      checked_at: '2026-12-12T10:00:00Z',
    } as never);

    renderWithProviders(<PlatformAdminPage />, '/platform-admin?tab=health');

    expect(await screen.findByText(/Pool 3\/50 · Latency 4ms/i)).toBeTruthy();
    expect(screen.getByText(/PING latency 2ms/i)).toBeTruthy();
    expect(screen.getByText(/25% Heap/i)).toBeTruthy();
    expect(screen.queryByText(/Hit ratio 99.2%/i)).toBeNull();
    expect(screen.queryByText(/Node\.js 20 LTS/i)).toBeNull();
  });

  it('supports revoking active cross-company grants and exporting filtered audit logs CSV', async () => {
    vi.spyOn(platformApi, 'getDashboard').mockResolvedValue({ total_companies: 1 } as never);
    vi.spyOn(platformApi, 'listCompanies').mockResolvedValue(sampleCompanies as never);
    vi.spyOn(platformApi, 'getCompanyFeatures').mockResolvedValue({
      tenant_id: 'tenant-1',
      config_version: 3,
      features: {},
      details: [],
    } as never);
    vi.spyOn(platformApi, 'listAuditLogs').mockResolvedValue([
      {
        id: 1,
        created_at: '2026-12-12T09:00:00Z',
        username: 'superadmin',
        module_name: 'PLATFORM_ADMIN',
        company_id: 'tenant-1',
        action_source: 'PLATFORM_ADMIN',
        reason: 'Audited check',
      },
    ] as never);
    vi.spyOn(platformApi, 'listCrossCompanyGrants').mockResolvedValue([
      {
        id: 'grant-99',
        admin_username: 'superadmin',
        target_tenant_id: 'tenant-1',
        reason: 'Ticket #401',
        granted_at: '2026-12-12T09:00:00Z',
        expires_at: '2026-12-12T10:00:00Z',
      },
    ] as never);
    const revokeSpy = vi.spyOn(platformApi, 'revokeCrossCompanyGrant').mockResolvedValue(undefined as never);
    const exportSpy = vi.spyOn(platformApi, 'exportAuditLogsCsv').mockResolvedValue(
      'id,event_type\n1,CONFIG_CHANGE' as never
    );

    const createObjUrl = vi.fn(() => 'blob:audit-csv');
    const revokeObjUrl = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: createObjUrl, revokeObjectURL: revokeObjUrl });

    renderWithProviders(<PlatformAdminPage />, '/platform-admin?tab=audit');

    expect(await screen.findByText(/Ticket #401/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Revoke/i }));
    await waitFor(() => expect(revokeSpy).toHaveBeenCalledWith('grant-99'));

    fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));
    await waitFor(() => expect(exportSpy).toHaveBeenCalled());
  });

  it('allows reactivating PAST_DUE subscriptions and capturing/refunding subscription payments', async () => {
    vi.spyOn(subscriptionsApi, 'listAll').mockResolvedValue([
      {
        tenant_id: 'tenant-1',
        plan_code: 'ENTERPRISE',
        status: 'PAST_DUE',
        max_users: 100,
        valid_until: '2026-12-31T00:00:00Z',
        billing_cycle: 'MONTHLY',
        monthly_price: 2500,
        currency: 'AED',
        auto_renew: true,
      },
    ] as never);
    vi.spyOn(subscriptionsApi, 'listPlans').mockResolvedValue([
      {
        id: 'plan-1',
        plan_code: 'ENTERPRISE',
        name: 'Enterprise',
        billing_cycle: 'MONTHLY',
        currency: 'AED',
        price: 2500,
        trial_eligible: false,
        trial_days: 0,
        status: 'ACTIVE',
        version: 1,
      },
    ] as never);
    vi.spyOn(subscriptionsApi, 'getEntitlementsForTenant').mockResolvedValue({
      tenant_id: 'tenant-1',
      plan_code: 'ENTERPRISE',
      subscription_status: 'PAST_DUE',
      entitled_features: ['SALES', 'PRODUCTION'],
      quotas: [],
    } as never);
    vi.spyOn(subscriptionsApi, 'getUsageForTenant').mockResolvedValue({
      tenant_id: 'tenant-1',
      plan_code: 'ENTERPRISE',
      quotas: [],
    } as never);
    vi.spyOn(subscriptionsApi, 'getBillingHistoryForTenant').mockResolvedValue([] as never);
    vi.spyOn(subscriptionsApi, 'listPaymentsForTenant').mockResolvedValue([
      {
        id: 'pay-1',
        tenant_id: 'tenant-1',
        payment_ref: 'PAY-ABC12345',
        amount: 2500,
        refunded_amount: 0,
        currency: 'AED',
        gateway: 'BANK_TRANSFER',
        status: 'CAPTURED',
        created_at: '2026-12-10T10:00:00Z',
      },
    ] as never);

    const lifecycleSpy = vi.spyOn(subscriptionsApi, 'lifecycle').mockResolvedValue({} as never);
    const captureSpy = vi.spyOn(subscriptionsApi, 'capturePaymentForTenant').mockResolvedValue({
      id: 'pay-2',
      payment_ref: 'PAY-NEW99999',
      amount: 1200,
      refunded_amount: 0,
      currency: 'AED',
      gateway: 'BANK_TRANSFER',
      status: 'CAPTURED',
      tenant_id: 'tenant-1',
      created_at: '2026-12-12T10:00:00Z',
    } as never);
    const refundSpy = vi.spyOn(subscriptionsApi, 'refundPaymentForTenant').mockResolvedValue({
      id: 'pay-1',
      payment_ref: 'PAY-ABC12345',
      amount: 2500,
      refunded_amount: 2500,
      currency: 'AED',
      gateway: 'BANK_TRANSFER',
      status: 'REFUNDED',
      tenant_id: 'tenant-1',
      created_at: '2026-12-10T10:00:00Z',
    } as never);

    renderWithProviders(<SubscriptionsPanel companies={sampleCompanies} />);

    const reactivateBtn = await screen.findByRole('button', { name: /Reactivate/i });
    fireEvent.click(reactivateBtn);
    await waitFor(() => {
      expect(lifecycleSpy).toHaveBeenCalledWith('tenant-1', {
        action: 'REACTIVATE',
        plan_code: undefined,
        reason: undefined,
      });
    });

    fireEvent.change(screen.getByLabelText(/Payment amount/i), { target: { value: '1200' } });
    fireEvent.click(screen.getByRole('button', { name: /Record Payment/i }));
    await waitFor(() => {
      expect(captureSpy).toHaveBeenCalledWith('tenant-1', {
        amount: 1200,
        currency: 'AED',
        gateway: 'BANK_TRANSFER',
      });
    });

    expect(await screen.findByText('PAY-ABC12345')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Refund/i }));
    await waitFor(() => {
      expect(refundSpy).toHaveBeenCalledWith('tenant-1', 'pay-1', {
        refund_amount: 2500,
        reason: 'Admin refund',
      });
    });
  });
});
