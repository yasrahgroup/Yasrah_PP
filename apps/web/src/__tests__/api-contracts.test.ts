import { describe, it, expect } from 'vitest';
import {
  loginSchema,
  productionOrderCreateSchema,
  scanRequestSchema,
  qcInspectionCreateSchema,
  reworkResolutionSchema,
  packingBatchCreateSchema,
} from '../../../../packages/validation/src';

describe('Shared validation contracts for Java REST API', () => {
  it('validates login credentials', () => {
    expect(loginSchema.safeParse({ username: 'ahmed.khan', password: 'password123' }).success).toBe(true);
    expect(loginSchema.safeParse({ username: '', password: '123' }).success).toBe(false);
  });

  it('validates production order payload matching backend constraints', () => {
    const valid = productionOrderCreateSchema.safeParse({
      customer_id: '11111111-1111-1111-1111-111111111111',
      product_id: '22222222-2222-2222-2222-222222222222',
      glass_spec: '6mm Clear + 12mm Air + 6mm Low-E',
      width_mm: 1200,
      height_mm: 2400,
      quantity: 10,
      delivery_date: '2026-12-31',
    });
    expect(valid.success).toBe(true);

    const invalidDate = productionOrderCreateSchema.safeParse({
      customer_id: '11111111-1111-1111-1111-111111111111',
      product_id: '22222222-2222-2222-2222-222222222222',
      glass_spec: '6mm Clear',
      width_mm: 1200,
      height_mm: 2400,
      quantity: 10,
      delivery_date: '31/12/2026',
    });
    expect(invalidDate.success).toBe(false);
  });

  it('requires completed_qty when scan action is CLOSE', () => {
    expect(
      scanRequestSchema.safeParse({
        qr_token: '33333333-3333-3333-3333-333333333333',
        station_code: 'CUT-01',
        action: 'START',
      }).success
    ).toBe(true);

    expect(
      scanRequestSchema.safeParse({
        qr_token: '33333333-3333-3333-3333-333333333333',
        station_code: 'CUT-01',
        action: 'CLOSE',
      }).success
    ).toBe(false);
  });

  it('enforces approved_qty + hold_qty <= checked_qty on QC inspections', () => {
    expect(
      qcInspectionCreateSchema.safeParse({
        job_card_id: '44444444-4444-4444-4444-444444444444',
        checked_qty: 10,
        approved_qty: 8,
        hold_qty: 2,
      }).success
    ).toBe(true);

    expect(
      qcInspectionCreateSchema.safeParse({
        job_card_id: '44444444-4444-4444-4444-444444444444',
        checked_qty: 10,
        approved_qty: 8,
        hold_qty: 3,
      }).success
    ).toBe(false);
  });

  it('validates rework resolution and packing batch schemas', () => {
    expect(
      reworkResolutionSchema.safeParse({
        corrective_action: 'Re-polished beveled edge',
        decision: 'RELEASED',
      }).success
    ).toBe(true);

    expect(
      packingBatchCreateSchema.safeParse({
        job_card_id: '55555555-5555-5555-5555-555555555555',
        station_code: 'PCK-01',
        rack_no: 'RACK-A12',
        packed_qty: 8,
      }).success
    ).toBe(true);
  });
});
