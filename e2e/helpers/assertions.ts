import { expect } from '@playwright/test';

/**
 * Independent glass area oracle (never calls production calculation code).
 * Computes chargeable area in m^2 and sq ft with minimum chargeable area enforcement.
 */
export function calculateExpectedGlassArea(params: {
  widthMm: number;
  heightMm: number;
  qty: number;
  minChargeableM2?: number;
}): {
  actualAreaM2: number;
  chargeableAreaM2: number;
  chargeableAreaSqFt: number;
} {
  const actualAreaM2 = Number((((params.widthMm / 1000) * (params.heightMm / 1000)) * params.qty).toFixed(4));
  const minArea = (params.minChargeableM2 ?? 0) * params.qty;
  const chargeableAreaM2 = Number(Math.max(actualAreaM2, minArea).toFixed(4));
  const chargeableAreaSqFt = Number((chargeableAreaM2 * 10.7639104).toFixed(4));
  return { actualAreaM2, chargeableAreaM2, chargeableAreaSqFt };
}

/**
 * Verifies double-entry accounting balance: sum(debit) === sum(credit) in integer cents.
 */
export function assertJournalEntryBalances(lines: Array<{ debit?: number | string; credit?: number | string }>) {
  let debitCents = 0;
  let creditCents = 0;
  for (const line of lines) {
    debitCents += Math.round(Number(line.debit ?? 0) * 100);
    creditCents += Math.round(Number(line.credit ?? 0) * 100);
  }
  expect(debitCents, `Journal debits (${debitCents}) must equal credits (${creditCents})`).toBe(creditCents);
  expect(debitCents, 'Journal entry must have non-zero amount').toBeGreaterThan(0);
}
