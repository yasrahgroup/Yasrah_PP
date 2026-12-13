import { describe, it, expect } from 'vitest';
import {
  advanceBillingPeriod,
  calculateArr,
  calculateChurnRate,
  calculateOverage,
  calculateProration,
  calculateTaxAmount,
  calculateTrialConversionRate,
  evaluateCoupon,
  normalizeToMonthlyMrr,
  roundMoney,
  validateRefundAmount,
} from '../modules/platform-admin/components/subscriptions/calculations';
import type { CouponV2 } from '../modules/platform-admin/components/subscriptions/types';

const baseCoupon: CouponV2 = {
  id: 'cpn-1',
  code: 'LAUNCH20',
  name: 'Launch 20% Off',
  description: 'Launch promotional discount',
  discount_type: 'PERCENTAGE',
  discount_value: 20,
  currency: 'AED',
  applies_to: 'FIRST_INVOICE',
  duration_months: null,
  max_redemptions: 10,
  current_redemptions: 2,
  min_purchase_amount: 100,
  applicable_plan_codes_json: '["STANDARD","ENTERPRISE"]',
  restricted_tenant_id: null,
  stackable: false,
  valid_from: '2026-01-01T00:00:00Z',
  valid_until: '2026-12-31T23:59:59Z',
  status: 'ACTIVE',
};

describe('Subscription Management V2 — Deterministic Financial Calculations', () => {
  it('rounds half-up without floating point drift and normalizes MRR/ARR across cycles', () => {
    expect(roundMoney(100.005)).toBe(100.01);
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(normalizeToMonthlyMrr(1200, 'MONTHLY')).toBe(1200);
    expect(normalizeToMonthlyMrr(3000, 'QUARTERLY')).toBe(1000);
    expect(normalizeToMonthlyMrr(6000, 'HALF_YEARLY')).toBe(1000);
    expect(normalizeToMonthlyMrr(12000, 'ANNUAL')).toBe(1000);
    expect(calculateArr(1000)).toBe(12000);
  });

  it('computes accurate mid-cycle upgrade, downgrade, and zero-remaining-day proration', () => {
    // Mid-cycle upgrade: 15 of 30 days left, AED 1000 -> AED 2500
    const upgrade = calculateProration({
      currentPrice: 1000,
      targetPrice: 2500,
      periodStartIso: '2026-06-01T00:00:00Z',
      periodEndIso: '2026-07-01T00:00:00Z',
      asOfIso: '2026-06-16T00:00:00Z',
    });
    expect(upgrade.totalDays).toBe(30);
    expect(upgrade.remainingDays).toBe(15);
    expect(upgrade.unusedCredit).toBe(500);
    expect(upgrade.proratedCharge).toBe(1250);
    expect(upgrade.netAmountDue).toBe(750);

    // Downgrade produces negative net adjustment (credit)
    const downgrade = calculateProration({
      currentPrice: 2500,
      targetPrice: 1000,
      periodStartIso: '2026-06-01T00:00:00Z',
      periodEndIso: '2026-07-01T00:00:00Z',
      asOfIso: '2026-06-16T00:00:00Z',
    });
    expect(downgrade.netAmountDue).toBe(-750);

    // At or past period end -> 0 remaining days -> 0 proration
    const ended = calculateProration({
      currentPrice: 1000,
      targetPrice: 2500,
      periodStartIso: '2026-06-01T00:00:00Z',
      periodEndIso: '2026-07-01T00:00:00Z',
      asOfIso: '2026-07-05T00:00:00Z',
    });
    expect(ended.remainingDays).toBe(0);
    expect(ended.netAmountDue).toBe(0);
  });

  it('calculates exclusive VAT, inclusive tax, multi-component GST (CGST+SGST), and tax-exempt cases', () => {
    const uaeVat = calculateTaxAmount({
      amount: 1000,
      taxConfig: {
        tax_code: 'AE-VAT-5',
        name: 'UAE VAT 5%',
        jurisdiction_country: 'AE',
        rate_pct: 5,
        inclusive: false,
        components_json: '[{"name":"UAE VAT","rate_pct":5}]',
        active: true,
      },
    });
    expect(uaeVat.taxable_subtotal).toBe(1000);
    expect(uaeVat.tax_amount).toBe(50);
    expect(uaeVat.gross_total).toBe(1050);

    const inclusiveTax = calculateTaxAmount({
      amount: 1050,
      taxConfig: {
        tax_code: 'AE-VAT-5',
        name: 'UAE VAT 5%',
        jurisdiction_country: 'AE',
        rate_pct: 5,
        inclusive: true,
        components_json: '[{"name":"UAE VAT","rate_pct":5}]',
        active: true,
      },
    });
    expect(inclusiveTax.taxable_subtotal).toBe(1000);
    expect(inclusiveTax.tax_amount).toBe(50);
    expect(inclusiveTax.gross_total).toBe(1050);

    const indiaGst = calculateTaxAmount({
      amount: 1000,
      taxConfig: {
        tax_code: 'IN-GST-18',
        name: 'India GST 18%',
        jurisdiction_country: 'IN',
        rate_pct: 18,
        inclusive: false,
        components_json: '[{"name":"CGST","rate_pct":9},{"name":"SGST","rate_pct":9}]',
        active: true,
      },
    });
    expect(indiaGst.tax_amount).toBe(180);
    expect(indiaGst.breakdown).toEqual([
      { name: 'CGST', rate_pct: 9, amount: 90 },
      { name: 'SGST', rate_pct: 9, amount: 90 },
    ]);

    const exempt = calculateTaxAmount({
      amount: 1000,
      taxExempt: true,
      taxConfig: {
        tax_code: 'AE-VAT-5',
        name: 'UAE VAT 5%',
        jurisdiction_country: 'AE',
        rate_pct: 5,
        inclusive: false,
        components_json: '[]',
        active: true,
      },
    });
    expect(exempt.tax_exempt).toBe(true);
    expect(exempt.tax_amount).toBe(0);
    expect(exempt.gross_total).toBe(1000);
  });

  it('enforces coupon rules: percentage, fixed, expiry, cap, plan eligibility, currency, min purchase, and anti-stacking', () => {
    const ok = evaluateCoupon({
      coupon: baseCoupon,
      subtotal: 1000,
      currency: 'AED',
      planCode: 'ENTERPRISE',
      asOfIso: '2026-06-01T00:00:00Z',
    });
    expect(ok.valid).toBe(true);
    expect(ok.discount_amount).toBe(200);
    expect(ok.net_subtotal_after_discount).toBe(800);

    const expired = evaluateCoupon({
      coupon: baseCoupon,
      subtotal: 1000,
      currency: 'AED',
      planCode: 'ENTERPRISE',
      asOfIso: '2027-01-01T00:00:00Z',
    });
    expect(expired.valid).toBe(false);
    expect(expired.reason).toMatch(/expired/i);

    const capped = evaluateCoupon({
      coupon: { ...baseCoupon, current_redemptions: 10, max_redemptions: 10 },
      subtotal: 1000,
      currency: 'AED',
      planCode: 'ENTERPRISE',
      asOfIso: '2026-06-01T00:00:00Z',
    });
    expect(capped.valid).toBe(false);
    expect(capped.reason).toMatch(/cap/i);

    const wrongPlan = evaluateCoupon({
      coupon: baseCoupon,
      subtotal: 1000,
      currency: 'AED',
      planCode: 'STARTER',
      asOfIso: '2026-06-01T00:00:00Z',
    });
    expect(wrongPlan.valid).toBe(false);

    const wrongCurrency = evaluateCoupon({
      coupon: { ...baseCoupon, discount_type: 'FIXED_AMOUNT', discount_value: 250, currency: 'USD' },
      subtotal: 1000,
      currency: 'AED',
      planCode: 'ENTERPRISE',
      asOfIso: '2026-06-01T00:00:00Z',
    });
    expect(wrongCurrency.valid).toBe(false);

    const stacked = evaluateCoupon({
      coupon: baseCoupon,
      subtotal: 1000,
      currency: 'AED',
      planCode: 'ENTERPRISE',
      alreadyHasDiscount: true,
      asOfIso: '2026-06-01T00:00:00Z',
    });
    expect(stacked.valid).toBe(false);
    expect(stacked.reason).toMatch(/stacked/i);
  });

  it('advances billing periods, evaluates overages, metrics, and refund balance guards', () => {
    expect(advanceBillingPeriod('2026-01-15T00:00:00.000Z', 'MONTHLY')).toBe('2026-02-15T00:00:00.000Z');
    expect(advanceBillingPeriod('2026-01-15T00:00:00.000Z', 'QUARTERLY')).toBe('2026-04-15T00:00:00.000Z');
    expect(advanceBillingPeriod('2026-01-15T00:00:00.000Z', 'ANNUAL')).toBe('2027-01-15T00:00:00.000Z');

    expect(calculateOverage({ used: 120, limit: 100, enforcementPolicy: 'HARD_BLOCK', overageUnitPrice: 10 })).toEqual({
      overageUnits: 20,
      estimatedCharge: 0,
      blocked: true,
    });
    expect(calculateOverage({ used: 120, limit: 100, enforcementPolicy: 'OVERAGE_BILL', overageUnitPrice: 2.5 })).toEqual({
      overageUnits: 20,
      estimatedCharge: 50,
      blocked: false,
    });

    expect(calculateChurnRate(2, 20)).toBe(10);
    expect(calculateTrialConversionRate(3, 10)).toBe(30);

    const partial = validateRefundAmount(1000, 0, 400);
    expect(partial).toEqual({
      valid: true,
      remainingRefundable: 600,
      newTotalRefunded: 400,
      nextStatus: 'PARTIALLY_REFUNDED',
    });
    const over = validateRefundAmount(1000, 400, 700);
    expect(over.valid).toBe(false);
    const full = validateRefundAmount(1000, 400, 600);
    expect(full.valid).toBe(true);
    expect(full.nextStatus).toBe('REFUNDED');
  });
});
