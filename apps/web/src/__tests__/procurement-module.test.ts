import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  canManageProcurement,
  canViewProcurement,
} from '../modules/procurement/permissions/procurementPermissions';
import { PurchaseOrderTable } from '../modules/procurement/components/PurchaseOrderTable';
import { procurementKeys } from '../modules/procurement/queries/useProcurementQueries';
import type { PurchaseOrder, Supplier } from '../modules/procurement/types/procurement.types';

describe('Procurement Frontend Module', () => {
  it('enforces role-based view and manage permissions', () => {
    expect(canViewProcurement('ADMIN')).toBe(true);
    expect(canViewProcurement('MANAGER')).toBe(true);
    expect(canViewProcurement('AUDITOR')).toBe(true);
    expect(canViewProcurement('OPERATOR')).toBe(false);
    expect(canViewProcurement(undefined)).toBe(false);

    expect(canManageProcurement('ADMIN')).toBe(true);
    expect(canManageProcurement('MANAGER')).toBe(true);
    expect(canManageProcurement('AUDITOR')).toBe(false);
    expect(canManageProcurement('OPERATOR')).toBe(false);
  });

  it('defines deterministic TanStack Query keys', () => {
    expect(procurementKeys.all).toEqual(['procurement']);
    expect(procurementKeys.summary()).toEqual(['procurement', 'summary']);
    expect(procurementKeys.suppliers()).toEqual(['procurement', 'suppliers']);
    expect(procurementKeys.purchaseOrders()).toEqual(['procurement', 'purchase-orders']);
  });

  it('renders empty state when no purchase orders exist', () => {
    const html = renderToStaticMarkup(
      createElement(PurchaseOrderTable, {
        orders: [],
        suppliersById: new Map<string, Supplier>(),
        canManage: true,
        onTransition: vi.fn(),
      })
    );
    expect(html).toContain('No purchase orders yet');
  });

  it('renders purchase orders and lifecycle action buttons for managers', () => {
    const supplierId = '11111111-1111-1111-1111-111111111111';
    const suppliersById = new Map<string, Supplier>([
      [
        supplierId,
        {
          id: supplierId,
          tenant_id: '00000000-0000-0000-0000-000000000001',
          code: 'SUP-01',
          name: 'Emirates Float Glass',
          active: true,
          version: 1,
          created_at: '2026-11-27T00:00:00Z',
        },
      ],
    ]);

    const orders: PurchaseOrder[] = [
      {
        id: '22222222-2222-2222-2222-222222222222',
        tenant_id: '00000000-0000-0000-0000-000000000001',
        po_number: 'PO-PROC-20261127-ABC123',
        supplier_id: supplierId,
        branch_code: 'MAIN',
        status: 'DRAFT',
        currency_code: 'USD',
        total_amount: 1850,
        version: 1,
        created_at: '2026-11-27T00:00:00Z',
        items: [],
      },
    ];

    const managerHtml = renderToStaticMarkup(
      createElement(PurchaseOrderTable, {
        orders,
        suppliersById,
        canManage: true,
        onTransition: vi.fn(),
      })
    );
    expect(managerHtml).toContain('PO-PROC-20261127-ABC123');
    expect(managerHtml).toContain('SUP-01 · Emirates Float Glass');
    expect(managerHtml).toContain('Submit');
    expect(managerHtml).toContain('Cancel');

    const auditorHtml = renderToStaticMarkup(
      createElement(PurchaseOrderTable, {
        orders,
        suppliersById,
        canManage: false,
        onTransition: vi.fn(),
      })
    );
    expect(auditorHtml).toContain('PO-PROC-20261127-ABC123');
    expect(auditorHtml).not.toContain('>Submit<');
  });
});
