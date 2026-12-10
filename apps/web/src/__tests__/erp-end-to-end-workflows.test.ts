import { describe, it, expect } from 'vitest';
import { createMockApiHandler } from '../../vite.mock-api';
import { optimizeCutting } from '../modules/glass-engineering/utilities/cuttingOptimizer';

type JsonRecord = Record<string, unknown>;

describe('Yasrah Glass ERP/MES — End-to-End Business Workflows', () => {
  it('Workflow A: Glass Cutting → Remnant Creation → QR Identification → Stock Registration → Best-Fit Match → Reservation → Reuse → Yield Report', async () => {
    const { handleRequest } = createMockApiHandler();

    // 1. Run cutting optimization on a 3210x2250 sheet and confirm usable offcuts (>= 300x300mm) are extracted
    const plan = optimizeCutting(
      [
        { id: 'p1', name: 'Facade Panel A', width: 1200, height: 1000, quantity: 2 },
        { id: 'p2', name: 'Balustrade B', width: 900, height: 800, quantity: 1 },
      ],
      { name: 'Jumbo Split', width: 3210, height: 2250, kerf: 5, trimMargin: 15, allowRotation: true }
    );

    expect(plan.sheets.length).toBeGreaterThanOrEqual(1);
    expect(plan.usableRemnants && plan.usableRemnants.length).toBeGreaterThanOrEqual(1);

    const firstCandidate = plan.usableRemnants![0];
    expect(firstCandidate.width).toBeGreaterThanOrEqual(300);
    expect(firstCandidate.height).toBeGreaterThanOrEqual(300);

    // 2. Unauthorized commercial role (Sales Exec) cannot register remnants
    const deniedRemnantCreate = await handleRequest({
      method: 'POST',
      url: '/api/v1/inventory/remnants/from-cutting',
      headers: { Authorization: 'Bearer mock-token-salesexec' },
      body: {
        glassType: '10mm Clear Tempered',
        thicknessMm: 10,
        rackCode: 'REM-R1',
        autoRegister: true,
        offcuts: [{ widthMm: firstCandidate.width, heightMm: firstCandidate.height, sourceSheetIndex: 1 }],
      },
    });
    expect(deniedRemnantCreate.status).toBe(403);

    // 3. Warehouse Manager batch-registers cutting offcuts to rack REM-R1
    const batchRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/inventory/remnants/from-cutting',
      headers: { Authorization: 'Bearer mock-token-warehouse' },
      body: {
        glassType: '10mm Clear Tempered',
        thicknessMm: 10,
        unitCostPerM2: 120,
        rackCode: 'REM-R1',
        autoRegister: true,
        sourcePatternId: 'PAT-2026-009',
        offcuts: plan.usableRemnants!.slice(0, 2).map((r) => ({
          widthMm: r.width,
          heightMm: r.height,
          sourceSheetIndex: r.sheetIndex,
        })),
      },
    });
    expect(batchRes.status).toBe(201);
    const createdBatch = batchRes.body as JsonRecord[];
    expect(createdBatch.length).toBeGreaterThanOrEqual(1);
    expect(createdBatch[0].status).toBe('REGISTERED');
    expect(String(createdBatch[0].qrPayload)).toContain('YASRAH:REMNANT:');
    expect(createdBatch[0].rackCode).toBe('REM-R1');

    // 4. Create an un-racked identified remnant -> register to rack -> verify QR lookup
    const singleCreate = await handleRequest({
      method: 'POST',
      url: '/api/v1/inventory/remnants',
      headers: { Authorization: 'Bearer mock-token-warehouseop' },
      body: {
        glassType: '12mm Low-E Clear',
        thicknessMm: 12,
        widthMm: 1100,
        heightMm: 650,
        unitCostPerM2: 150,
      },
    });
    expect(singleCreate.status).toBe(201);
    const identified = singleCreate.body as JsonRecord;
    expect(identified.status).toBe('IDENTIFIED');

    const regRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/inventory/remnants/${identified.id}/register`,
      headers: { Authorization: 'Bearer mock-token-warehouseop' },
      body: { rackCode: 'REM-R1', location: 'REMNANT-ZONE', notes: 'Tagged with QR barcode' },
    });
    expect(regRes.status).toBe(200);
    expect((regRes.body as JsonRecord).status).toBe('REGISTERED');

    // 5. Best-fit dimension matching with 90° rotation (required 600x1050 fits 1100x650 rotated!)
    const matchRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/inventory/remnants/match',
      headers: { Authorization: 'Bearer mock-token-warehouse' },
      body: {
        glassType: '12mm Low-E',
        thicknessMm: 12,
        requiredWidthMm: 600,
        requiredHeightMm: 1050,
        allowRotation: true,
      },
    });
    expect(matchRes.status).toBe(200);
    const matches = matchRes.body as Array<{ remnant: JsonRecord; rotated: boolean; fitUtilizationPct: number }>;
    expect(matches.length).toBeGreaterThanOrEqual(1);
    const matchedTarget = matches.find((m) => m.remnant.id === identified.id);
    expect(matchedTarget).toBeDefined();
    expect(matchedTarget!.rotated).toBe(true);
    expect(matchedTarget!.fitUtilizationPct).toBeGreaterThan(80);

    // 6. Reserve remnant for a production order -> then Reuse -> verify event history & yield report
    const reserveRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/inventory/remnants/${identified.id}/reserve`,
      headers: { Authorization: 'Bearer mock-token-warehouse' },
      body: { orderId: 'ord-1', jobId: 'job-101' },
    });
    expect(reserveRes.status).toBe(200);
    expect((reserveRes.body as JsonRecord).status).toBe('RESERVED');

    const reuseRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/inventory/remnants/${identified.id}/reuse`,
      headers: { Authorization: 'Bearer mock-token-warehouse' },
      body: { orderId: 'ord-1', jobId: 'job-101', reusedAreaM2: 0.63 },
    });
    expect(reuseRes.status).toBe(200);
    expect((reuseRes.body as JsonRecord).status).toBe('REUSED');

    const eventsRes = await handleRequest({
      method: 'GET',
      url: `/api/v1/inventory/remnants/${identified.id}/events`,
      headers: { Authorization: 'Bearer mock-token-warehouse' },
    });
    expect(eventsRes.status).toBe(200);
    const eventTypes = (eventsRes.body as JsonRecord[]).map((e) => e.eventType);
    expect(eventTypes).toEqual(expect.arrayContaining(['CREATED', 'REGISTERED', 'RESERVED', 'REUSED']));

    const yieldRes = await handleRequest({
      method: 'GET',
      url: '/api/v1/inventory/remnants/yield-report',
      headers: { Authorization: 'Bearer mock-token-warehouse' },
    });
    expect(yieldRes.status).toBe(200);
    const yieldBody = yieldRes.body as JsonRecord;
    expect(Number(yieldBody.reusedCount)).toBeGreaterThanOrEqual(1);
    expect(Number(yieldBody.reusedAreaM2)).toBeGreaterThan(0);
    expect(Number(yieldBody.recoveredValue)).toBeGreaterThan(0);

    // 7. Cross-tenant isolation: Tenant 2 owner cannot read Tenant 1's remnant
    const crossTenantRes = await handleRequest({
      method: 'GET',
      url: `/api/v1/inventory/remnants/${identified.id}/events`,
      headers: { Authorization: 'Bearer mock-token-tenant2owner' },
    });
    expect(crossTenantRes.status).toBe(404);
  });

  it('Workflow B: Inventory Ledger Reconciliation & Maker-Checker Stock Adjustment Approval preserves zero variance', async () => {
    const { handleRequest } = createMockApiHandler();

    // 1. Initial stock ledger reconciliation check
    const initialRecon = await handleRequest({
      method: 'GET',
      url: '/api/v1/inventory/reconciliation',
      headers: { Authorization: 'Bearer mock-token-warehouse' },
    });
    expect(initialRecon.status).toBe(200);
    const reconBefore = initialRecon.body as {
      totalSkus: number;
      varianceSkus: number;
      lines: Array<{ materialId: string; stockOnHand: number; ledgerNetQty: number; varianceQty: number }>;
    };
    expect(reconBefore.totalSkus).toBeGreaterThan(0);
    const targetSku = reconBefore.lines[0];
    const originalVarianceCount = reconBefore.varianceSkus;

    // 2. Warehouse Operator raises a stock adjustment request (+15 units)
    const reqRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/inventory/adjustments/requests',
      headers: { Authorization: 'Bearer mock-token-warehouseop' },
      body: {
        materialId: targetSku.materialId,
        location: 'MAIN',
        targetQty: targetSku.stockOnHand + 15,
        reason: 'Physical cycle count recount confirmed +15 sheets',
      },
    });
    expect(reqRes.status).toBe(201);
    const adjReq = reqRes.body as JsonRecord;
    expect(adjReq.status).toBe('PENDING_APPROVAL');
    expect(adjReq.deltaQty).toBe(15);

    // 3. Operator cannot approve their own adjustment request (403)
    const selfApprove = await handleRequest({
      method: 'POST',
      url: `/api/v1/inventory/adjustments/requests/${adjReq.id}/approve`,
      headers: { Authorization: 'Bearer mock-token-warehouseop' },
    });
    expect(selfApprove.status).toBe(403);

    // 4. Even a manager who creates a request cannot self-approve (403 SOD_VIOLATION)
    const mgrReq = await handleRequest({
      method: 'POST',
      url: '/api/v1/inventory/adjustments/requests',
      headers: { Authorization: 'Bearer mock-token-warehouse' },
      body: {
        materialId: targetSku.materialId,
        targetQty: targetSku.stockOnHand + 5,
        reason: 'Self-initiated manager request',
      },
    });
    expect(mgrReq.status).toBe(201);
    const mgrSelfApprove = await handleRequest({
      method: 'POST',
      url: `/api/v1/inventory/adjustments/requests/${(mgrReq.body as JsonRecord).id}/approve`,
      headers: { Authorization: 'Bearer mock-token-warehouse' },
    });
    expect(mgrSelfApprove.status).toBe(403);
    expect((mgrSelfApprove.body as JsonRecord).code).toBe('SOD_VIOLATION');

    // 5. Independent Warehouse Manager approves operator's request -> updates stock AND appends ADJUSTMENT movement
    const peerApprove = await handleRequest({
      method: 'POST',
      url: `/api/v1/inventory/adjustments/requests/${adjReq.id}/approve`,
      headers: { Authorization: 'Bearer mock-token-warehouse' },
    });
    expect(peerApprove.status).toBe(200);
    expect((peerApprove.body as JsonRecord).status).toBe('APPROVED');

    // 6. Re-run reconciliation: target SKU stockOnHand increased by +15 AND ledgerNetQty increased by +15 (variance unchanged!)
    const afterRecon = await handleRequest({
      method: 'GET',
      url: '/api/v1/inventory/reconciliation',
      headers: { Authorization: 'Bearer mock-token-warehouse' },
    });
    expect(afterRecon.status).toBe(200);
    const reconAfter = afterRecon.body as typeof reconBefore;
    expect(reconAfter.varianceSkus).toBe(originalVarianceCount);
    const updatedLine = reconAfter.lines.find((l) => l.materialId === targetSku.materialId)!;
    expect(updatedLine.stockOnHand).toBe(targetSku.stockOnHand + 15);
    expect(updatedLine.ledgerNetQty).toBe(targetSku.ledgerNetQty + 15);
  });

  it('Workflow C: Lead → Customer → Enquiry → Quotation → Revision → SoD Approval → Send → Accept PO → Sales Order → Amendment → Release to Production', async () => {
    const { handleRequest } = createMockApiHandler();

    // 1. Sales Executive creates Lead
    const leadRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/crm/leads',
      headers: { Authorization: 'Bearer mock-token-salesexec' },
      body: {
        companyName: 'Emaar Glass Towers LLC',
        contactName: 'Saeed Al-Harbi',
        email: 'saeed@emaarglass.example',
        phone: '+971-50-555-0199',
        classification: 'COMMERCIAL',
      },
    });
    expect(leadRes.status).toBe(201);
    const lead = leadRes.body as JsonRecord;

    // 2. Convert Lead -> Customer
    const convRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/crm/leads/${lead.id}/convert`,
      headers: { Authorization: 'Bearer mock-token-salesexec' },
    });
    expect(convRes.status).toBe(201);
    const customer = convRes.body as JsonRecord;
    expect(customer.name).toBe('Emaar Glass Towers LLC');

    // 3. Create Sales Enquiry
    const enqRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/sales/enquiries',
      headers: { Authorization: 'Bearer mock-token-salesexec' },
      body: {
        customerId: customer.id,
        productRequirements: '24mm DGU Low-E Curtain Wall Panels',
      },
    });
    expect(enqRes.status).toBe(201);

    // 4. Create Quotation (v1) -> Revise (v2) -> Submit for approval
    const qtRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/sales/quotations',
      headers: { Authorization: 'Bearer mock-token-salesexec' },
      body: {
        customerId: customer.id,
        currencyCode: 'AED',
        discountAmount: 500,
        taxPercent: 5,
        items: [{ description: '10mm Tempered Low-E', glassType: 'Tempered Low-E', thicknessMm: 10, widthMm: 1400, heightMm: 2600, quantity: 10, unitPrice: 1200 }],
      },
    });
    expect(qtRes.status).toBe(201);
    const qt = qtRes.body as JsonRecord;
    expect(qt.status).toBe('DRAFT');
    expect(qt.revisionNo).toBe(1);

    const revRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/sales/quotations/${qt.id}/revise`,
      headers: { Authorization: 'Bearer mock-token-salesexec' },
    });
    expect(revRes.status).toBe(200);
    expect((revRes.body as JsonRecord).revisionNo).toBe(2);

    const subRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/sales/quotations/${qt.id}/submit`,
      headers: { Authorization: 'Bearer mock-token-salesexec' },
    });
    expect(subRes.status).toBe(200);
    expect((subRes.body as JsonRecord).status).toBe('PENDING_APPROVAL');

    // 5. Creator cannot approve their own quotation -> Sales Manager approves (Maker-Checker)
    const selfQtApprove = await handleRequest({
      method: 'POST',
      url: `/api/v1/sales/quotations/${qt.id}/approve`,
      headers: { Authorization: 'Bearer mock-token-salesexec' },
    });
    expect(selfQtApprove.status).toBe(403);

    const mgrQtApprove = await handleRequest({
      method: 'POST',
      url: `/api/v1/sales/quotations/${qt.id}/approve`,
      headers: { Authorization: 'Bearer mock-token-sales' },
    });
    expect(mgrQtApprove.status).toBe(200);
    expect((mgrQtApprove.body as JsonRecord).status).toBe('APPROVED');

    // 6. Send -> Customer PO Acceptance -> Convert to Sales Order -> Amend -> Release to Production
    const sendRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/sales/quotations/${qt.id}/send`,
      headers: { Authorization: 'Bearer mock-token-salesexec' },
    });
    expect(sendRes.status).toBe(200);
    expect((sendRes.body as JsonRecord).status).toBe('SENT');

    const acceptRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/sales/quotations/${qt.id}/accept`,
      headers: { Authorization: 'Bearer mock-token-salesexec' },
      body: { customerPoNumber: 'EMAAR-PO-2026-8841' },
    });
    expect(acceptRes.status).toBe(200);
    expect((acceptRes.body as JsonRecord).status).toBe('ACCEPTED');

    const soRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/sales/quotations/${qt.id}/convert-to-order`,
      headers: { Authorization: 'Bearer mock-token-salesexec' },
    });
    expect(soRes.status).toBe(201);
    const so = soRes.body as JsonRecord;
    expect(so.status).toBe('CONFIRMED');
    expect(so.customerPoNumber).toBe('EMAAR-PO-2026-8841');

    const amendRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/sales/sales-orders/${so.id}/amend`,
      headers: { Authorization: 'Bearer mock-token-sales' },
      body: { reason: 'Added heat soak testing surcharge', newTotal: 13200 },
    });
    expect(amendRes.status).toBe(200);
    expect((amendRes.body as JsonRecord).amendmentCount).toBe(1);
    expect((amendRes.body as JsonRecord).totalAmount).toBe(13200);

    const releaseRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/sales/sales-orders/${so.id}/release-to-production`,
      headers: { Authorization: 'Bearer mock-token-sales' },
    });
    expect(releaseRes.status).toBe(201);
    const released = releaseRes.body as { salesOrder: JsonRecord; productionOrder: JsonRecord };
    expect(released.salesOrder.status).toBe('IN_PRODUCTION');
    expect(released.salesOrder.productionOrderId).toBe(released.productionOrder.id);

    // Duplicate release is blocked with 409 CONFLICT
    const dupRelease = await handleRequest({
      method: 'POST',
      url: `/api/v1/sales/sales-orders/${so.id}/release-to-production`,
      headers: { Authorization: 'Bearer mock-token-sales' },
    });
    expect(dupRelease.status).toBe(409);

    // Verify linked Production Order is visible on Production schedule
    const prodOrders = await handleRequest({
      method: 'GET',
      url: '/api/v1/orders',
      headers: { Authorization: 'Bearer mock-token-ahmed' },
    });
    expect(prodOrders.status).toBe(200);
    const orderItems = (prodOrders.body as { items: JsonRecord[] }).items;
    const foundOrder = orderItems.find((o) => o.id === released.productionOrder.id);
    expect(foundOrder).toBeDefined();
  });

  it('Workflow D: Procurement 3-Way Match (PR → SoD → RFQ Compare → Award PO → GRN → QC Inspection → Invoice Match) & Balanced Double-Entry GL Posting', async () => {
    const { handleRequest } = createMockApiHandler();

    // 1. Procurement Exec raises PR
    const prRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/procurement/requisitions',
      headers: { Authorization: 'Bearer mock-token-procexec' },
      body: { department: 'PRODUCTION', priority: 'HIGH', items: [{ material_id: 'rm-2', quantity: 60 }] },
    });
    expect(prRes.status).toBe(201);
    const pr = prRes.body as JsonRecord;

    // Self-approval denied -> Procurement Manager approves PR
    const prSelf = await handleRequest({
      method: 'POST',
      url: `/api/v1/procurement/requisitions/${pr.id}/approve`,
      headers: { Authorization: 'Bearer mock-token-procexec' },
    });
    expect(prSelf.status).toBe(403);

    const prApprove = await handleRequest({
      method: 'POST',
      url: `/api/v1/procurement/requisitions/${pr.id}/approve`,
      headers: { Authorization: 'Bearer mock-token-procurement' },
    });
    expect(prApprove.status).toBe(200);
    expect((prApprove.body as JsonRecord).status).toBe('APPROVED');

    // 2. Submit two competing supplier RFQs -> compare -> lowest total recommended -> award creates PO
    const rfqExpensive = await handleRequest({
      method: 'POST',
      url: '/api/v1/procurement/quotations',
      headers: { Authorization: 'Bearer mock-token-procexec' },
      body: { requisition_id: pr.id, supplier_id: 'sup-2', quoted_total: 24500, lead_time_days: 9 },
    });
    expect(rfqExpensive.status).toBe(201);

    const rfqBest = await handleRequest({
      method: 'POST',
      url: '/api/v1/procurement/quotations',
      headers: { Authorization: 'Bearer mock-token-procexec' },
      body: { requisition_id: pr.id, supplier_id: 'sup-1', quoted_total: 21000, lead_time_days: 5 },
    });
    expect(rfqBest.status).toBe(201);

    const compareRes = await handleRequest({
      method: 'GET',
      url: `/api/v1/procurement/requisitions/${pr.id}/comparison`,
      headers: { Authorization: 'Bearer mock-token-procurement' },
    });
    expect(compareRes.status).toBe(200);
    const comp = compareRes.body as { recommended_quotation_id: string; quotes: JsonRecord[] };
    expect(comp.recommended_quotation_id).toBe((rfqBest.body as JsonRecord).id);

    const awardRes = await handleRequest({
      method: 'POST',
      url: `/api/v1/procurement/quotations/${(rfqBest.body as JsonRecord).id}/award`,
      headers: { Authorization: 'Bearer mock-token-procexec' },
    });
    expect(awardRes.status).toBe(201);
    const po = (awardRes.body as { purchaseOrder: JsonRecord }).purchaseOrder;
    expect(po.total_amount).toBe(21000);

    // 3. Independent Finance Manager approves PO -> Warehouse creates GRN -> QC inspects & posts stock receipt
    const poApprove = await handleRequest({
      method: 'POST',
      url: `/api/v1/procurement/purchase-orders/${po.id}/approve`,
      headers: { Authorization: 'Bearer mock-token-finance' },
    });
    expect(poApprove.status).toBe(200);
    expect((poApprove.body as JsonRecord).status).toBe('APPROVED');

    const grnRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/procurement/grns',
      headers: { Authorization: 'Bearer mock-token-warehouse' },
      body: { purchase_order_id: po.id, material_id: 'rm-2', received_qty: 60 },
    });
    expect(grnRes.status).toBe(201);
    const grn = grnRes.body as JsonRecord;

    const inspRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/procurement/inspections',
      headers: { Authorization: 'Bearer mock-token-mohammed' },
      body: { grn_id: grn.id, accepted_qty: 60, rejected_qty: 0 },
    });
    expect(inspRes.status).toBe(201);
    expect((inspRes.body as JsonRecord).status).toBe('PASSED');

    // 4. 3-Way Match Supplier Invoice: exact match vs variance + Maker-Checker approval
    const matchedInvRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/procurement/invoices',
      headers: { Authorization: 'Bearer mock-token-accountant' },
      body: { purchase_order_id: po.id, grn_id: grn.id, invoice_amount: 21000, invoice_number: 'SINV-MATCH-01' },
    });
    expect(matchedInvRes.status).toBe(201);
    const matchedInv = matchedInvRes.body as JsonRecord;
    expect(matchedInv.three_way_match_status).toBe('MATCHED');

    const varianceInvRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/procurement/invoices',
      headers: { Authorization: 'Bearer mock-token-accountant' },
      body: { purchase_order_id: po.id, grn_id: grn.id, invoice_amount: 22500, invoice_number: 'SINV-VAR-01' },
    });
    expect(varianceInvRes.status).toBe(201);
    expect((varianceInvRes.body as JsonRecord).three_way_match_status).toBe('VARIANCE');

    // Accountant cannot approve invoice -> Finance Manager approves (Maker-Checker)
    const accInvApprove = await handleRequest({
      method: 'POST',
      url: `/api/v1/procurement/invoices/${matchedInv.id}/approve`,
      headers: { Authorization: 'Bearer mock-token-accountant' },
    });
    expect(accInvApprove.status).toBe(403);

    const finInvApprove = await handleRequest({
      method: 'POST',
      url: `/api/v1/procurement/invoices/${matchedInv.id}/approve`,
      headers: { Authorization: 'Bearer mock-token-finance' },
    });
    expect(finInvApprove.status).toBe(200);
    expect((finInvApprove.body as JsonRecord).status).toBe('APPROVED');

    // 5. Finance Double-Entry GL Safeguard: unbalanced journal rejected (400), balanced journal posted via SoD
    const unbalancedRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/finance/journals',
      headers: { Authorization: 'Bearer mock-token-accountant' },
      body: {
        reference: 'JRN-BAD-01',
        lines: [
          { account_code: '1200-INV', debit: 21000, credit: 0 },
          { account_code: '2100-AP', debit: 0, credit: 19500 },
        ],
      },
    });
    expect(unbalancedRes.status).toBe(400);
    expect((unbalancedRes.body as JsonRecord).error).toBe('UNBALANCED_JOURNAL');

    const balancedRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/finance/journals',
      headers: { Authorization: 'Bearer mock-token-accountant' },
      body: {
        reference: 'JRN-AP-2026-01',
        lines: [
          { account_code: '1200-INV', debit: 21000, credit: 0 },
          { account_code: '2100-AP', debit: 0, credit: 21000 },
        ],
      },
    });
    expect(balancedRes.status).toBe(201);
    const journal = balancedRes.body as JsonRecord;
    expect(journal.status).toBe('DRAFT');

    // Accountant cannot post journal -> Finance Manager posts journal
    const accPost = await handleRequest({
      method: 'POST',
      url: `/api/v1/finance/journals/${journal.id}/post`,
      headers: { Authorization: 'Bearer mock-token-accountant' },
    });
    expect(accPost.status).toBe(403);

    const finPost = await handleRequest({
      method: 'POST',
      url: `/api/v1/finance/journals/${journal.id}/post`,
      headers: { Authorization: 'Bearer mock-token-finance' },
    });
    expect(finPost.status).toBe(200);
    expect((finPost.body as JsonRecord).status).toBe('POSTED');
  });
});
