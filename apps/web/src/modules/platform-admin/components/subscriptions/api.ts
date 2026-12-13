import api from '../../../../shared/api/client';
import type {
  AuditEventV2,
  BillingProfileV2,
  BillingSettingsV2,
  CouponRedemptionV2,
  CouponV2,
  DunningAttemptV2,
  DunningPolicyV2,
  GatewayTransactionV2,
  NotificationConfigV2,
  NotificationLogV2,
  OverviewKpiSnapshotV2,
  PaymentGatewayConfigV2,
  PlanDetailV2,
  PlanPublishImpact,
  PlanVersionComparison,
  SubscriptionCreditNoteV2,
  SubscriptionInvoiceV2,
  SubscriptionPaymentV2,
  SubscriptionRefundV2,
  TaxConfigV2,
  UsageMeterRowV2,
  WebhookEventV2,
} from './types';

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const subscriptionV2Api = {
  // Overview & Analytics
  getOverview: (params?: { currency?: string; planCode?: string; status?: string }) =>
    api.get<OverviewKpiSnapshotV2>('/api/v1/subscriptions/analytics/overview', { params }),

  // Plans & Pricing (Immutable Versioned)
  listAdminPlans: (includeArchived = true) =>
    api.get<PlanDetailV2[]>('/api/v1/subscriptions/admin/plans', { params: { includeArchived } }),
  createPlan: (payload: Record<string, unknown>) =>
    api.post<PlanDetailV2>('/api/v1/subscriptions/admin/plans', payload),
  updatePlan: (planCode: string, payload: Record<string, unknown>) =>
    api.put<PlanDetailV2>(`/api/v1/subscriptions/admin/plans/${encodeURIComponent(planCode)}`, payload),
  publishPlan: (planCode: string, change_summary?: string) =>
    api.post<PlanDetailV2>(`/api/v1/subscriptions/admin/plans/${encodeURIComponent(planCode)}/publish`, { change_summary }),
  duplicatePlan: (planCode: string, new_plan_code: string, new_name: string) =>
    api.post<PlanDetailV2>(`/api/v1/subscriptions/admin/plans/${encodeURIComponent(planCode)}/duplicate`, { new_plan_code, new_name }),
  changePlanStatus: (planCode: string, status: string, reason?: string) =>
    api.post<PlanDetailV2>(`/api/v1/subscriptions/admin/plans/${encodeURIComponent(planCode)}/status`, { status, reason }),
  previewPublishImpact: (planCode: string) =>
    api.get<PlanPublishImpact>(`/api/v1/subscriptions/admin/plans/${encodeURIComponent(planCode)}/publish-impact`),
  comparePlanVersions: (planCode: string, fromVersion: number, toVersion: number) =>
    api.get<PlanVersionComparison>(`/api/v1/subscriptions/admin/plans/${encodeURIComponent(planCode)}/versions/compare`, {
      params: { fromVersion, toVersion },
    }),

  // Lifecycle V2
  lifecycleV2: (tenantId: string, payload: Record<string, unknown>) =>
    api.post<Record<string, unknown>>(`/api/v1/subscriptions/${tenantId}/lifecycle`, payload),

  // Invoices & Credit Notes
  listInvoices: (tenantId?: string) =>
    api.get<SubscriptionInvoiceV2[]>('/api/v1/subscriptions/invoices', tenantId ? { params: { tenantId } } : undefined),
  generateInvoice: (payload: Record<string, unknown>) =>
    api.post<{ invoice: SubscriptionInvoiceV2 }>('/api/v1/subscriptions/invoices', payload),
  finalizeInvoice: (invoiceId: string) =>
    api.post<SubscriptionInvoiceV2>(`/api/v1/subscriptions/invoices/${invoiceId}/finalize`, {}),
  voidInvoice: (invoiceId: string, reason: string) =>
    api.post<SubscriptionInvoiceV2>(`/api/v1/subscriptions/invoices/${invoiceId}/void`, { reason }),
  issueCreditNote: (invoiceId: string, amount: number, reason: string) =>
    api.post<SubscriptionCreditNoteV2>(`/api/v1/subscriptions/invoices/${invoiceId}/credit-notes`, { amount, reason }),
  listCreditNotes: () =>
    api.get<SubscriptionCreditNoteV2[]>('/api/v1/subscriptions/credit-notes'),
  downloadInvoicePdf: async (invoiceId: string, invoiceNumber: string) => {
    const blob = await api.get<Blob>(`/api/v1/subscriptions/invoices/${invoiceId}/pdf`, { responseType: 'blob' });
    triggerBlobDownload(blob, `${invoiceNumber}.pdf`);
  },

  // Payments & Refunds
  listAllPayments: (tenantId?: string) =>
    api.get<SubscriptionPaymentV2[]>('/api/v1/subscriptions/payments', tenantId ? { params: { tenantId } } : undefined),
  listRefunds: (tenantId?: string) =>
    api.get<SubscriptionRefundV2[]>('/api/v1/subscriptions/refunds', tenantId ? { params: { tenantId } } : undefined),
  executeRefund: (payload: { tenant_id: string; payment_id: string; amount?: number; reason: string }) =>
    api.post<SubscriptionRefundV2>('/api/v1/subscriptions/refunds', payload),

  // Payment Gateways & Webhooks
  listGateways: () => api.get<PaymentGatewayConfigV2[]>('/api/v1/subscriptions/gateways'),
  updateGateway: (provider: string, payload: { mode: string; enabled: boolean; public_key_hint?: string }) =>
    api.put<PaymentGatewayConfigV2>(`/api/v1/subscriptions/gateways/${provider}`, payload),
  testGateway: (provider: string) =>
    api.post<{ provider: string; mode: string; reachable: boolean; message: string }>(`/api/v1/subscriptions/gateways/${provider}/test`, {}),
  createGatewaySession: (payload: { tenant_id: string; invoice_id: string; provider: string }) =>
    api.post<{ session_id: string; checkout_url: string; status: string; external_reference: string }>('/api/v1/subscriptions/gateways/sessions', payload),
  simulateSignedWebhook: (payload: Record<string, unknown>) =>
    api.post<{ provider: string; external_event_id: string; status: string; signature_verified: boolean; message: string }>(
      '/api/v1/subscriptions/gateways/sandbox-simulate-webhook',
      payload
    ),
  listGatewayTransactions: () => api.get<GatewayTransactionV2[]>('/api/v1/subscriptions/gateways/transactions'),
  listWebhookEvents: () => api.get<WebhookEventV2[]>('/api/v1/subscriptions/webhooks/events'),

  // Entitlements & Usage
  setFeatureOverride: (tenantId: string, payload: { feature_key: string; enabled: boolean; expires_at?: string | null }) =>
    api.put<Record<string, unknown>>(`/api/v1/subscriptions/${tenantId}/entitlements/override`, payload),
  getUsageBreakdown: (tenantId: string, periodKey?: string) =>
    api.get<UsageMeterRowV2[]>(`/api/v1/subscriptions/usage/${tenantId}/breakdown`, periodKey ? { params: { periodKey } } : undefined),
  recordUsageEvent: (tenantId: string, payload: { quota_code: string; quantity: number; period_key?: string; idempotency_key?: string; source_module?: string }) =>
    api.post<Record<string, unknown>>(`/api/v1/subscriptions/usage/${tenantId}/events`, payload),

  // Coupons
  listCoupons: () => api.get<CouponV2[]>('/api/v1/subscriptions/coupons'),
  saveCoupon: (payload: Record<string, unknown>) => api.post<CouponV2>('/api/v1/subscriptions/coupons', payload),
  validateCoupon: (payload: { code: string; subtotal: number; currency: string; plan_code?: string; tenant_id?: string }) =>
    api.post<{ valid: boolean; coupon_code: string; reason: string; discount_amount: number; net_subtotal_after_discount: number }>(
      '/api/v1/subscriptions/coupons/validate',
      payload
    ),
  listCouponRedemptions: () => api.get<CouponRedemptionV2[]>('/api/v1/subscriptions/coupons/redemptions'),

  // Dunning & Recurring Billing
  getDunningPolicy: () => api.get<DunningPolicyV2>('/api/v1/subscriptions/dunning/policy'),
  updateDunningPolicy: (payload: Partial<DunningPolicyV2>) => api.put<DunningPolicyV2>('/api/v1/subscriptions/dunning/policy', payload),
  listDunningAttempts: () => api.get<DunningAttemptV2[]>('/api/v1/subscriptions/dunning/attempts'),
  retryDunningAttempt: (attemptId: string, succeed = true) =>
    api.post<DunningAttemptV2>(`/api/v1/subscriptions/dunning/attempts/${attemptId}/retry`, { succeed }),
  cancelDunningAttempt: (attemptId: string) =>
    api.post<DunningAttemptV2>(`/api/v1/subscriptions/dunning/attempts/${attemptId}/cancel`, {}),
  runRecurringBilling: (evaluation_time?: string) =>
    api.post<Record<string, unknown>>('/api/v1/subscriptions/recurring/run', evaluation_time ? { evaluation_time } : {}),

  // Billing Profiles
  listBillingProfiles: () => api.get<BillingProfileV2[]>('/api/v1/subscriptions/billing-profiles'),
  upsertBillingProfile: (tenantId: string, payload: Partial<BillingProfileV2>) =>
    api.put<BillingProfileV2>(`/api/v1/subscriptions/billing-profiles/${tenantId}`, payload),

  // Tax
  listTaxConfigs: () => api.get<TaxConfigV2[]>('/api/v1/subscriptions/tax/configs'),
  saveTaxConfig: (payload: Partial<TaxConfigV2>) => api.post<TaxConfigV2>('/api/v1/subscriptions/tax/configs', payload),
  calculateTax: (payload: { amount: number; tax_code?: string; tenant_id?: string; inclusive?: boolean }) =>
    api.post<{
      tax_code: string;
      rate_pct: number;
      taxable_subtotal: number;
      tax_amount: number;
      gross_total: number;
      breakdown: Array<{ name: string; rate_pct: number; amount: number }>;
    }>('/api/v1/subscriptions/tax/calculate', payload),

  // Reports
  exportReport: async (reportCode: string, format: 'csv' | 'pdf' = 'csv') => {
    const blob = await api.get<Blob>(`/api/v1/subscriptions/reports/${reportCode}/export`, {
      params: { format },
      responseType: 'blob',
    });
    triggerBlobDownload(blob, `${reportCode.toLowerCase()}.${format}`);
  },
  previewReportCsv: (reportCode: string) =>
    api.get<string>(`/api/v1/subscriptions/reports/${reportCode}/export`, { params: { format: 'csv' } }),

  // Notifications
  listNotificationConfigs: () => api.get<NotificationConfigV2[]>('/api/v1/subscriptions/notifications/configs'),
  updateNotificationConfig: (eventCode: string, payload: Partial<NotificationConfigV2>) =>
    api.put<NotificationConfigV2>(`/api/v1/subscriptions/notifications/configs/${eventCode}`, payload),
  listNotificationLogs: () => api.get<NotificationLogV2[]>('/api/v1/subscriptions/notifications/logs'),
  retryNotificationLog: (logId: string) => api.post<NotificationLogV2>(`/api/v1/subscriptions/notifications/logs/${logId}/retry`, {}),

  // Settings & Audit
  getSettings: () => api.get<BillingSettingsV2>('/api/v1/subscriptions/settings'),
  updateSettings: (payload: Partial<BillingSettingsV2>) => api.put<BillingSettingsV2>('/api/v1/subscriptions/settings', payload),
  listAuditEvents: (params?: { tenantId?: string; operation?: string }) =>
    api.get<AuditEventV2[]>('/api/v1/subscriptions/audit', { params }),

  // Customer Self-Service Billing Portal (/api/v1/billing/portal/**)
  portalSummary: () =>
    api.get<{
      subscription: Record<string, unknown> | null;
      entitlements: Record<string, unknown>;
      usage: UsageMeterRowV2[];
      billing_profile: BillingProfileV2 | null;
      public_plans: PlanDetailV2[];
      settings?: {
        allow_tenant_self_upgrade: boolean;
        allow_tenant_self_downgrade: boolean;
        allow_tenant_self_cancel: boolean;
      };
    }>('/api/v1/billing/portal/summary'),
  portalInvoices: () => api.get<SubscriptionInvoiceV2[]>('/api/v1/billing/portal/invoices'),
  portalPayments: () => api.get<SubscriptionPaymentV2[]>('/api/v1/billing/portal/payments'),
  portalDownloadInvoicePdf: async (invoiceId: string, invoiceNumber: string) => {
    const blob = await api.get<Blob>(`/api/v1/billing/portal/invoices/${invoiceId}/pdf`, { responseType: 'blob' });
    triggerBlobDownload(blob, `${invoiceNumber}.pdf`);
  },
  portalInitiatePayment: (invoiceId: string, provider = 'STRIPE') =>
    api.post<{ session_id: string; checkout_url: string; status: string }>(`/api/v1/billing/portal/invoices/${invoiceId}/pay`, { provider }),
  portalProration: (planCode: string) =>
    api.get<{
      current_plan_code: string;
      target_plan_code: string;
      currency: string;
      unused_credit: number;
      prorated_charge: number;
      net_amount_due: number;
      remaining_days: number;
      total_period_days: number;
    }>('/api/v1/billing/portal/proration', { params: { planCode } }),
  portalChangePlan: (plan_code: string, schedule_at_period_end: boolean) =>
    api.post<Record<string, unknown>>('/api/v1/billing/portal/plan-change', { plan_code, schedule_at_period_end }),
  portalCancel: (immediate: boolean, reason: string) =>
    api.post<Record<string, unknown>>('/api/v1/billing/portal/cancel', { immediate, reason }),
  portalUpdateProfile: (payload: Partial<BillingProfileV2>) =>
    api.put<BillingProfileV2>('/api/v1/billing/portal/billing-profile', payload),
};
