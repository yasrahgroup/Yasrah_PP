import { describe, it, expect } from 'vitest';
import { createMockApiHandler } from '../../vite.mock-api';
import { signWebhookPayload } from '../../vite.subscription-v2-api';

const SUPERADMIN_AUTH = { Authorization: 'Bearer mock-token-superadmin' };
const OWNER_T1_AUTH = { Authorization: 'Bearer mock-token-owner' };
const OWNER_T2_AUTH = { Authorization: 'Bearer mock-token-tenant2owner' };
const OPERATOR_T1_AUTH = { Authorization: 'Bearer mock-token-rashid' };

const STRIPE_SANDBOX_SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? 'whsec_sandbox_local_stripe_test';

type JsonRecord = Record<string, unknown>;

describe('Subscription Management V2 — End-to-End Commercial Lifecycle (Scenarios A–H)', () => {
  it('Scenario A: New Paid Subscription -> Invoice -> HMAC Webhook Verification -> Duplicate Suppression -> Immutable Plan Versioning', async () => {
    const { handleRequest } = createMockApiHandler();
    const tenantId = 'tenant-new-paid-a';

    // 1. Provision paid STANDARD subscription
    const prov = await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantId}/lifecycle`,
      headers: SUPERADMIN_AUTH,
      body: { action: 'PROVISION', plan_code: 'STANDARD', reason: 'New commercial customer' },
    });
    expect(prov.status).toBe(201);
    const provBody = prov.body as JsonRecord;
    expect(provBody.status).toBe('ACTIVE');
    const initialInvoice = provBody.initial_invoice as JsonRecord;
    expect(initialInvoice).toBeTruthy();
    expect(initialInvoice.status).toBe('ISSUED');
    const invoiceId = String(initialInvoice.id);
    const invoiceTotal = Number(initialInvoice.total_amount);
    expect(invoiceTotal).toBeGreaterThan(0);
    const originalPinnedPrice = Number(provBody.price_amount);
    const originalPinnedVersion = Number(provBody.plan_version_number);

    // 2. Initiate gateway checkout session
    const sessionRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/gateways/sessions',
      headers: SUPERADMIN_AUTH,
      body: { tenant_id: tenantId, invoice_id: invoiceId, provider: 'STRIPE' },
    });
    expect(sessionRes.status).toBe(201);
    expect((sessionRes.body as JsonRecord).session_id).toBeTruthy();

    // 3. Invalid HMAC webhook must be rejected with 401
    const webhookPayloadObj = {
      id: 'evt_scenario_a_paid_001',
      type: 'payment.succeeded',
      data: {
        tenant_id: tenantId,
        invoice_id: invoiceId,
        amount: invoiceTotal,
        currency: String(initialInvoice.currency),
        transaction_ref: 'pi_scenario_a_001',
      },
    };
    const rawPayload = JSON.stringify(webhookPayloadObj);

    const badSig = await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/webhooks/stripe',
      headers: { 'Stripe-Signature': 't=1700000000,v1=deadbeefinvalid' },
      body: webhookPayloadObj,
      rawBody: rawPayload,
    });
    expect(badSig.status).toBe(401);

    // 4. Valid HMAC-SHA256 signed webhook succeeds and marks invoice PAID
    const validSig = signWebhookPayload(rawPayload, STRIPE_SANDBOX_SECRET, 'stripe');
    const okWh = await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/webhooks/stripe',
      headers: { 'Stripe-Signature': validSig },
      body: webhookPayloadObj,
      rawBody: rawPayload,
    });
    expect(okWh.status).toBe(200);
    expect((okWh.body as JsonRecord).status).toBe('PROCESSED');
    expect((okWh.body as JsonRecord).signature_verified).toBe(true);

    // 5. Duplicate delivery of same external_event_id is idempotently suppressed
    const dupWh = await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/webhooks/stripe',
      headers: { 'Stripe-Signature': validSig },
      body: webhookPayloadObj,
      rawBody: rawPayload,
    });
    expect(dupWh.status).toBe(200);
    expect((dupWh.body as JsonRecord).status).toBe('IGNORED_DUPLICATE');

    // Verify invoice is PAID and only 1 captured payment was created
    const invList = await handleRequest({
      method: 'GET',
      url: `/api/v1/subscriptions/invoices?tenantId=${tenantId}`,
      headers: SUPERADMIN_AUTH,
    });
    const invAfter = (invList.body as JsonRecord[]).find((i) => i.id === invoiceId)!;
    expect(invAfter.status).toBe('PAID');
    expect(invAfter.amount_due).toBe(0);

    const payList = await handleRequest({
      method: 'GET',
      url: `/api/v1/subscriptions/${tenantId}/payments`,
      headers: SUPERADMIN_AUTH,
    });
    expect((payList.body as JsonRecord[]).length).toBe(1);

    // 6. Publishing a new version of STANDARD with higher price does NOT mutate existing tenant's pinned version/price
    const updPlan = await handleRequest({
      method: 'PUT',
      url: '/api/v1/subscriptions/admin/plans/STANDARD',
      headers: SUPERADMIN_AUTH,
      body: { price: originalPinnedPrice + 500 },
    });
    expect(updPlan.status).toBe(200);
    const pubPlan = await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/admin/plans/STANDARD/publish',
      headers: SUPERADMIN_AUTH,
      body: { change_summary: '2027 list price increase' },
    });
    expect(pubPlan.status).toBe(200);

    const subAfterPublish = await handleRequest({
      method: 'GET',
      url: `/api/v1/subscriptions/${tenantId}`,
      headers: SUPERADMIN_AUTH,
    });
    expect((subAfterPublish.body as JsonRecord).plan_version_number).toBe(originalPinnedVersion);
    expect((subAfterPublish.body as JsonRecord).price_amount).toBe(originalPinnedPrice);
  });

  it('Scenario B: Free Trial -> Extend -> Convert OR Expire via Clock + Repeat-Trial Anti-Abuse Guard', async () => {
    const { handleRequest } = createMockApiHandler();
    const tenantConvert = 'tenant-trial-convert-b1';
    const tenantExpire = 'tenant-trial-expire-b2';

    // 1. Provision trial for tenantConvert
    const prov1 = await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantConvert}/lifecycle`,
      headers: SUPERADMIN_AUTH,
      body: { action: 'PROVISION_TRIAL', plan_code: 'STANDARD' },
    });
    expect(prov1.status).toBe(201);
    expect((prov1.body as JsonRecord).status).toBe('TRIAL');
    const initialTrialEnd = String((prov1.body as JsonRecord).trial_end);

    // 2. Extend trial by 10 days
    const ext = await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantConvert}/lifecycle`,
      headers: SUPERADMIN_AUTH,
      body: { action: 'EXTEND_TRIAL', extra_days: 10, reason: 'Enterprise evaluation extension' },
    });
    expect(ext.status).toBe(200);
    expect(new Date(String((ext.body as JsonRecord).trial_end)).getTime()).toBeGreaterThan(new Date(initialTrialEnd).getTime());

    // 3. Convert trial to paid ENTERPRISE
    const conv = await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantConvert}/lifecycle`,
      headers: SUPERADMIN_AUTH,
      body: { action: 'CONVERT_TRIAL', plan_code: 'ENTERPRISE' },
    });
    expect(conv.status).toBe(200);
    expect((conv.body as JsonRecord).status).toBe('ACTIVE');
    expect((conv.body as JsonRecord).plan_code).toBe('ENTERPRISE');
    expect((conv.body as JsonRecord).conversion_invoice).toBeTruthy();

    // 4. Repeat trial attempt for tenantConvert is blocked by anti-abuse policy
    const repeat = await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantConvert}/lifecycle`,
      headers: SUPERADMIN_AUTH,
      body: { action: 'PROVISION_TRIAL', plan_code: 'STANDARD' },
    });
    expect(repeat.status).toBe(400);

    // 5. Trial expiry via clock-controlled recurring run
    const prov2 = await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantExpire}/lifecycle`,
      headers: SUPERADMIN_AUTH,
      body: { action: 'PROVISION_TRIAL', plan_code: 'STANDARD' },
    });
    expect(prov2.status).toBe(201);
    const futureAfterTrial = new Date(Date.now() + 60 * 86_400_000).toISOString();
    const runRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/recurring/run',
      headers: SUPERADMIN_AUTH,
      body: { evaluation_time: futureAfterTrial },
    });
    expect(runRes.status).toBe(200);
    const expSub = await handleRequest({
      method: 'GET',
      url: `/api/v1/subscriptions/${tenantExpire}`,
      headers: SUPERADMIN_AUTH,
    });
    expect((expSub.body as JsonRecord).status).toBe('EXPIRED');
    expect((expSub.body as JsonRecord).usable).toBe(false);
  });

  it('Scenario C: Immediate Upgrade with Proration Invoice + Scheduled Downgrade Applied at Period End', async () => {
    const { handleRequest } = createMockApiHandler();
    const tenantId = 'tenant-upgrade-c';

    // Provision on STANDARD
    await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantId}/lifecycle`,
      headers: SUPERADMIN_AUTH,
      body: { action: 'PROVISION', plan_code: 'STANDARD' },
    });

    // 1. Preview proration to ENTERPRISE
    const pror = await handleRequest({
      method: 'GET',
      url: `/api/v1/subscriptions/${tenantId}/proration?planCode=ENTERPRISE`,
      headers: SUPERADMIN_AUTH,
    });
    expect(pror.status).toBe(200);
    expect(Number((pror.body as JsonRecord).net_amount_due)).toBeGreaterThan(0);

    // 2. Immediate upgrade generates UPGRADE proration invoice & updates plan
    const upg = await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantId}/lifecycle`,
      headers: SUPERADMIN_AUTH,
      body: { action: 'CHANGE_PLAN', plan_code: 'ENTERPRISE', reason: 'Multi-plant expansion' },
    });
    expect(upg.status).toBe(200);
    expect((upg.body as JsonRecord).plan_code).toBe('ENTERPRISE');
    const prorInv = (upg.body as JsonRecord).proration_invoice as JsonRecord;
    expect(prorInv).toBeTruthy();
    expect(prorInv.invoice_type).toBe('UPGRADE');

    // 3. Schedule downgrade back to STANDARD at period end
    const sched = await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantId}/lifecycle`,
      headers: SUPERADMIN_AUTH,
      body: { action: 'SCHEDULE_PLAN_CHANGE', plan_code: 'STANDARD', reason: 'Seasonal scaling' },
    });
    expect(sched.status).toBe(200);
    expect((sched.body as JsonRecord).plan_code).toBe('ENTERPRISE');
    expect((sched.body as JsonRecord).scheduled_plan_code).toBe('STANDARD');

    // 4. Advance clock past billing period end -> recurring run applies scheduled downgrade
    const pastPeriodEnd = new Date(Date.now() + 45 * 86_400_000).toISOString();
    const run = await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/recurring/run',
      headers: SUPERADMIN_AUTH,
      body: { evaluation_time: pastPeriodEnd },
    });
    expect(run.status).toBe(200);

    const subAfter = await handleRequest({
      method: 'GET',
      url: `/api/v1/subscriptions/${tenantId}`,
      headers: SUPERADMIN_AUTH,
    });
    expect((subAfter.body as JsonRecord).plan_code).toBe('STANDARD');
    expect((subAfter.body as JsonRecord).scheduled_plan_code).toBeNull();
  });

  it('Scenario D: Failed Payment Webhook -> PAST_DUE + Dunning Scheduled -> Retry Recovery Restores ACTIVE', async () => {
    const { handleRequest } = createMockApiHandler();
    const tenantId = 'tenant-dunning-d';

    const prov = await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantId}/lifecycle`,
      headers: SUPERADMIN_AUTH,
      body: { action: 'PROVISION', plan_code: 'STANDARD' },
    });
    const inv = (prov.body as JsonRecord).initial_invoice as JsonRecord;
    const invoiceId = String(inv.id);

    // 1. Signed payment.failed webhook
    const failPayload = {
      id: 'evt_scenario_d_fail_001',
      type: 'payment.failed',
      data: {
        tenant_id: tenantId,
        invoice_id: invoiceId,
        amount: Number(inv.total_amount),
        currency: String(inv.currency),
        failure_category: 'INSUFFICIENT_FUNDS',
        failure_reason: 'Insufficient funds on corporate card',
      },
    };
    const rawFail = JSON.stringify(failPayload);
    const failSig = signWebhookPayload(rawFail, STRIPE_SANDBOX_SECRET, 'stripe');

    const failRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/webhooks/stripe',
      headers: { 'Stripe-Signature': failSig },
      body: failPayload,
      rawBody: rawFail,
    });
    expect(failRes.status).toBe(200);

    // Subscription moved to PAST_DUE
    const subPastDue = await handleRequest({
      method: 'GET',
      url: `/api/v1/subscriptions/${tenantId}`,
      headers: SUPERADMIN_AUTH,
    });
    expect((subPastDue.body as JsonRecord).status).toBe('PAST_DUE');

    // Dunning attempt scheduled
    const dunRes = await handleRequest({
      method: 'GET',
      url: '/api/v1/subscriptions/dunning/attempts',
      headers: SUPERADMIN_AUTH,
    });
    const attempt = (dunRes.body as JsonRecord[]).find((a) => a.tenant_id === tenantId && a.invoice_id === invoiceId);
    expect(attempt).toBeTruthy();
    expect(attempt!.status).toBe('SCHEDULED');

    // 2. Manual dunning retry succeeds -> invoice PAID and subscription restored to ACTIVE
    const retryRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/dunning/attempts/${attempt!.id}/retry`,
      headers: SUPERADMIN_AUTH,
      body: { succeed: true },
    });
    expect(retryRes.status).toBe(200);
    expect((retryRes.body as JsonRecord).status).toBe('RETRIED_SUCCESS');

    const subRecovered = await handleRequest({
      method: 'GET',
      url: `/api/v1/subscriptions/${tenantId}`,
      headers: SUPERADMIN_AUTH,
    });
    expect((subRecovered.body as JsonRecord).status).toBe('ACTIVE');
    expect((subRecovered.body as JsonRecord).usable).toBe(true);
  });

  it('Scenario E: End-of-Term Cancellation Retains Access Until Boundary, Then Cancels & Revokes Access', async () => {
    const { handleRequest } = createMockApiHandler();
    const tenantId = 'tenant-cancel-e';

    await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantId}/lifecycle`,
      headers: SUPERADMIN_AUTH,
      body: { action: 'PROVISION', plan_code: 'STANDARD' },
    });

    // 1. Schedule cancel at period end
    const cancelRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantId}/lifecycle`,
      headers: SUPERADMIN_AUTH,
      body: { action: 'CANCEL_AT_PERIOD_END', reason: 'Contract concluding' },
    });
    expect(cancelRes.status).toBe(200);
    expect((cancelRes.body as JsonRecord).status).toBe('ACTIVE');
    expect((cancelRes.body as JsonRecord).usable).toBe(true);
    expect((cancelRes.body as JsonRecord).cancel_at_period_end).toBe(true);

    // 2. Advance clock past period end -> transitions to CANCELLED and revokes usability
    const afterEnd = new Date(Date.now() + 45 * 86_400_000).toISOString();
    await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/recurring/run',
      headers: SUPERADMIN_AUTH,
      body: { evaluation_time: afterEnd },
    });

    const subAfter = await handleRequest({
      method: 'GET',
      url: `/api/v1/subscriptions/${tenantId}`,
      headers: SUPERADMIN_AUTH,
    });
    expect((subAfter.body as JsonRecord).status).toBe('CANCELLED');
    expect((subAfter.body as JsonRecord).usable).toBe(false);
  });

  it('Scenario F: Partial Refund -> Over-Refund Rejected (400) -> Full Refund Completes', async () => {
    const { handleRequest } = createMockApiHandler();
    const tenantId = 'tenant-refund-f';

    const payRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantId}/payments`,
      headers: SUPERADMIN_AUTH,
      body: { amount: 1000, currency: 'AED', gateway: 'BANK_TRANSFER' },
    });
    expect(payRes.status).toBe(201);
    const paymentId = String((payRes.body as JsonRecord).id);

    // 1. Partial refund of 400
    const partial = await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/refunds',
      headers: SUPERADMIN_AUTH,
      body: { tenant_id: tenantId, payment_id: paymentId, amount: 400, reason: 'SLA credit' },
    });
    expect(partial.status).toBe(201);

    // 2. Over-refund of 700 (only 600 remains) must be rejected 400
    const over = await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/refunds',
      headers: SUPERADMIN_AUTH,
      body: { tenant_id: tenantId, payment_id: paymentId, amount: 700, reason: 'Invalid excess' },
    });
    expect(over.status).toBe(400);

    // 3. Remaining 600 transitions payment to REFUNDED
    const remaining = await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/refunds',
      headers: SUPERADMIN_AUTH,
      body: { tenant_id: tenantId, payment_id: paymentId, amount: 600, reason: 'Remaining refund' },
    });
    expect(remaining.status).toBe(201);

    const payList = await handleRequest({
      method: 'GET',
      url: `/api/v1/subscriptions/${tenantId}/payments`,
      headers: SUPERADMIN_AUTH,
    });
    const updatedPay = (payList.body as JsonRecord[]).find((p) => p.id === paymentId)!;
    expect(updatedPay.status).toBe('REFUNDED');
    expect(updatedPay.refunded_amount).toBe(1000);
  });

  it('Scenario G: Strict Tenant Isolation & RBAC on Customer Billing Portal and Platform Admin Routes', async () => {
    const { handleRequest } = createMockApiHandler();

    // 1. Ordinary operator (CUTTING_OPERATOR) is denied billing portal access (403)
    const opPortal = await handleRequest({
      method: 'GET',
      url: '/api/v1/billing/portal/summary',
      headers: OPERATOR_T1_AUTH,
    });
    expect(opPortal.status).toBe(403);

    // 2. Tenant 1 Owner can access own portal summary & invoices
    const t1Summary = await handleRequest({
      method: 'GET',
      url: '/api/v1/billing/portal/summary',
      headers: OWNER_T1_AUTH,
    });
    expect(t1Summary.status).toBe(200);

    const t1Invoices = await handleRequest({
      method: 'GET',
      url: '/api/v1/billing/portal/invoices',
      headers: OWNER_T1_AUTH,
    });
    expect(t1Invoices.status).toBe(200);
    const t1InvoiceList = t1Invoices.body as JsonRecord[];
    expect(t1InvoiceList.length).toBeGreaterThan(0);
    const t1InvoiceId = String(t1InvoiceList[0].id);

    // 3. Tenant 2 Owner CANNOT download Tenant 1's invoice PDF (403/404 isolated)
    const crossTenantPdf = await handleRequest({
      method: 'GET',
      url: `/api/v1/billing/portal/invoices/${t1InvoiceId}/pdf`,
      headers: OWNER_T2_AUTH,
    });
    expect([403, 404]).toContain(crossTenantPdf.status);

    // 4. Tenant 1 Owner CANNOT spoof X-Tenant-Id header to view Tenant 2's billing portal
    const spoofed = await handleRequest({
      method: 'GET',
      url: '/api/v1/billing/portal/summary',
      headers: { ...OWNER_T1_AUTH, 'X-Tenant-Id': 'tenant-horizon-002' },
    });
    expect(spoofed.status).toBe(403);

    // 5. Tenant Owner CANNOT access platform admin plans endpoint (403)
    const adminAttempt = await handleRequest({
      method: 'GET',
      url: '/api/v1/subscriptions/admin/plans',
      headers: OWNER_T1_AUTH,
    });
    expect(adminAttempt.status).toBe(403);
  });

  it('Scenario H: Idempotent Recurring Billing Prevents Duplicate Renewal Invoices on Repeated Runs', async () => {
    const { handleRequest } = createMockApiHandler();
    const tenantId = 'tenant-idemp-h';

    const prov = await handleRequest({
      method: 'POST',
      url: `/api/v1/subscriptions/${tenantId}/lifecycle`,
      headers: SUPERADMIN_AUTH,
      body: { action: 'PROVISION', plan_code: 'STANDARD' },
    });
    expect(prov.status).toBe(201);
    const periodEndIso = String((prov.body as JsonRecord).billing_period_end);

    const invBeforeRes = await handleRequest({
      method: 'GET',
      url: `/api/v1/subscriptions/invoices?tenantId=${tenantId}`,
      headers: SUPERADMIN_AUTH,
    });
    const countBefore = (invBeforeRes.body as JsonRecord[]).length;

    // 1. First recurring run 1 day after billing_period_end generates exactly 1 renewal invoice
    const evalTime = new Date(new Date(periodEndIso).getTime() + 86_400_000).toISOString();
    const firstRun = await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/recurring/run',
      headers: SUPERADMIN_AUTH,
      body: { evaluation_time: evalTime },
    });
    expect(firstRun.status).toBe(200);

    const invAfterFirstRes = await handleRequest({
      method: 'GET',
      url: `/api/v1/subscriptions/invoices?tenantId=${tenantId}`,
      headers: SUPERADMIN_AUTH,
    });
    const countAfterFirst = (invAfterFirstRes.body as JsonRecord[]).length;
    expect(countAfterFirst).toBe(countBefore + 1);

    // 2. Immediate second run with the exact same evaluation_time produces ZERO duplicate invoices
    const secondRun = await handleRequest({
      method: 'POST',
      url: '/api/v1/subscriptions/recurring/run',
      headers: SUPERADMIN_AUTH,
      body: { evaluation_time: evalTime },
    });
    expect(secondRun.status).toBe(200);

    const invAfterSecondRes = await handleRequest({
      method: 'GET',
      url: `/api/v1/subscriptions/invoices?tenantId=${tenantId}`,
      headers: SUPERADMIN_AUTH,
    });
    expect((invAfterSecondRes.body as JsonRecord[]).length).toBe(countAfterFirst);
  });
});
