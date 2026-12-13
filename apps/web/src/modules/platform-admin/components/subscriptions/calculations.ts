/**
 * Deterministic financial calculation library for Subscription Management V2.
 * Uses integer-cent / half-up rounding helpers so floating-point precision drift
 * never corrupts invoices, proration, tax, coupons, refunds, or MRR/ARR.
 */

import type { BillingCycle, CouponV2, TaxConfigV2 } from './types';

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(value) * 100 + Number.EPSILON)) / 100;
}

export function formatMoney(amount: number, currency = 'AED'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${currency.toUpperCase()} ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function normalizeToMonthlyMrr(price: number, cycle: BillingCycle | string): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  switch (String(cycle || 'MONTHLY').toUpperCase()) {
    case 'ANNUAL':
      return roundMoney(price / 12);
    case 'HALF_YEARLY':
      return roundMoney(price / 6);
    case 'QUARTERLY':
      return roundMoney(price / 3);
    default:
      return roundMoney(price);
  }
}

export function calculateArr(mrr: number): number {
  return roundMoney(mrr * 12);
}

export function calculateProration(params: {
  currentPrice: number;
  targetPrice: number;
  periodStartIso: string;
  periodEndIso: string;
  asOfIso?: string;
}): {
  totalDays: number;
  remainingDays: number;
  unusedCredit: number;
  proratedCharge: number;
  netAmountDue: number;
} {
  const start = new Date(params.periodStartIso).getTime();
  const end = new Date(params.periodEndIso).getTime();
  const now = params.asOfIso ? new Date(params.asOfIso).getTime() : Date.now();
  const msPerDay = 86_400_000;
  const totalDays = Math.max(1, Math.round((end - start) / msPerDay));
  const remainingDays = end > now ? Math.min(totalDays, Math.max(0, Math.round((end - now) / msPerDay))) : 0;
  const ratio = remainingDays / totalDays;
  const unusedCredit = roundMoney(params.currentPrice * ratio);
  const proratedCharge = roundMoney(params.targetPrice * ratio);
  const netAmountDue = roundMoney(proratedCharge - unusedCredit);
  return { totalDays, remainingDays, unusedCredit, proratedCharge, netAmountDue };
}

export interface TaxCalculationOutput {
  tax_code: string;
  jurisdiction_country: string;
  tax_exempt: boolean;
  inclusive: boolean;
  rate_pct: number;
  taxable_subtotal: number;
  tax_amount: number;
  gross_total: number;
  breakdown: Array<{ name: string; rate_pct: number; amount: number }>;
}

export function calculateTaxAmount(params: {
  amount: number;
  taxConfig: Pick<TaxConfigV2, 'tax_code' | 'name' | 'jurisdiction_country' | 'rate_pct' | 'inclusive' | 'components_json' | 'active'> | null;
  taxExempt?: boolean;
  overrideInclusive?: boolean;
}): TaxCalculationOutput {
  const safeAmount = roundMoney(Math.max(0, params.amount));
  if (params.taxExempt || !params.taxConfig || !params.taxConfig.active || params.taxConfig.rate_pct <= 0 || safeAmount === 0) {
    return {
      tax_code: 'ZERO-EXEMPT',
      jurisdiction_country: params.taxConfig?.jurisdiction_country ?? 'GLOBAL',
      tax_exempt: Boolean(params.taxExempt),
      inclusive: false,
      rate_pct: 0,
      taxable_subtotal: safeAmount,
      tax_amount: 0,
      gross_total: safeAmount,
      breakdown: [],
    };
  }

  const inclusive = params.overrideInclusive !== undefined ? params.overrideInclusive : params.taxConfig.inclusive;
  const ratePct = params.taxConfig.rate_pct;
  const rateFrac = ratePct / 100;

  let taxableSubtotal: number;
  let taxAmount: number;
  let grossTotal: number;
  if (inclusive) {
    taxableSubtotal = roundMoney(safeAmount / (1 + rateFrac));
    taxAmount = roundMoney(safeAmount - taxableSubtotal);
    grossTotal = safeAmount;
  } else {
    taxableSubtotal = safeAmount;
    taxAmount = roundMoney(safeAmount * rateFrac);
    grossTotal = roundMoney(safeAmount + taxAmount);
  }

  let rawComponents: Array<{ name: string; rate_pct: number }> = [];
  try {
    rawComponents = JSON.parse(params.taxConfig.components_json || '[]');
  } catch {
    rawComponents = [];
  }
  if (!Array.isArray(rawComponents) || rawComponents.length === 0) {
    rawComponents = [{ name: params.taxConfig.name, rate_pct: ratePct }];
  }

  let allocated = 0;
  const breakdown = rawComponents.map((comp, idx) => {
    const compAmt =
      idx === rawComponents.length - 1
        ? roundMoney(taxAmount - allocated)
        : roundMoney(taxableSubtotal * (comp.rate_pct / 100));
    allocated = roundMoney(allocated + compAmt);
    return { name: comp.name, rate_pct: comp.rate_pct, amount: compAmt };
  });

  return {
    tax_code: params.taxConfig.tax_code,
    jurisdiction_country: params.taxConfig.jurisdiction_country,
    tax_exempt: false,
    inclusive,
    rate_pct: ratePct,
    taxable_subtotal: taxableSubtotal,
    tax_amount: taxAmount,
    gross_total: grossTotal,
    breakdown,
  };
}

export function evaluateCoupon(params: {
  coupon: CouponV2 | null;
  subtotal: number;
  currency: string;
  planCode?: string | null;
  tenantId?: string | null;
  alreadyHasDiscount?: boolean;
  asOfIso?: string;
}): {
  valid: boolean;
  reason: string;
  discount_amount: number;
  net_subtotal_after_discount: number;
} {
  const safeSub = roundMoney(Math.max(0, params.subtotal));
  const c = params.coupon;
  if (!c) return { valid: false, reason: 'Coupon code not found', discount_amount: 0, net_subtotal_after_discount: safeSub };
  if (c.status !== 'ACTIVE') return { valid: false, reason: 'Coupon is not active', discount_amount: 0, net_subtotal_after_discount: safeSub };

  const now = params.asOfIso ? new Date(params.asOfIso).getTime() : Date.now();
  if (c.valid_from && now < new Date(c.valid_from).getTime()) {
    return { valid: false, reason: 'Coupon is not valid yet', discount_amount: 0, net_subtotal_after_discount: safeSub };
  }
  if (c.valid_until && now > new Date(c.valid_until).getTime()) {
    return { valid: false, reason: 'Coupon has expired', discount_amount: 0, net_subtotal_after_discount: safeSub };
  }
  if (c.max_redemptions !== null && c.current_redemptions >= c.max_redemptions) {
    return { valid: false, reason: 'Coupon redemption cap reached', discount_amount: 0, net_subtotal_after_discount: safeSub };
  }
  if (c.restricted_tenant_id && params.tenantId && c.restricted_tenant_id !== params.tenantId) {
    return { valid: false, reason: 'Coupon is restricted to another tenant', discount_amount: 0, net_subtotal_after_discount: safeSub };
  }
  if (params.alreadyHasDiscount && !c.stackable) {
    return { valid: false, reason: 'Coupon cannot be stacked with another discount', discount_amount: 0, net_subtotal_after_discount: safeSub };
  }
  if (c.discount_type === 'FIXED_AMOUNT' && c.currency && c.currency.toUpperCase() !== params.currency.toUpperCase()) {
    return { valid: false, reason: `Coupon applies only to ${c.currency}`, discount_amount: 0, net_subtotal_after_discount: safeSub };
  }
  if (safeSub < c.min_purchase_amount) {
    return { valid: false, reason: `Minimum purchase ${c.min_purchase_amount} required`, discount_amount: 0, net_subtotal_after_discount: safeSub };
  }
  let eligiblePlans: string[] = [];
  try {
    eligiblePlans = JSON.parse(c.applicable_plan_codes_json || '[]');
  } catch {
    eligiblePlans = [];
  }
  if (eligiblePlans.length > 0 && params.planCode && !eligiblePlans.map((p) => p.toUpperCase()).includes(params.planCode.toUpperCase())) {
    return { valid: false, reason: `Coupon not valid for plan ${params.planCode}`, discount_amount: 0, net_subtotal_after_discount: safeSub };
  }

  let discount =
    c.discount_type === 'PERCENTAGE'
      ? roundMoney((safeSub * c.discount_value) / 100)
      : roundMoney(c.discount_value);
  if (discount > safeSub) discount = safeSub;
  return {
    valid: true,
    reason: 'Valid',
    discount_amount: discount,
    net_subtotal_after_discount: roundMoney(safeSub - discount),
  };
}

export function advanceBillingPeriod(fromIso: string, cycle: BillingCycle | string): string {
  const d = new Date(fromIso);
  switch (String(cycle || 'MONTHLY').toUpperCase()) {
    case 'ANNUAL':
      d.setUTCFullYear(d.getUTCFullYear() + 1);
      break;
    case 'HALF_YEARLY':
      d.setUTCMonth(d.getUTCMonth() + 6);
      break;
    case 'QUARTERLY':
      d.setUTCMonth(d.getUTCMonth() + 3);
      break;
    default:
      d.setUTCMonth(d.getUTCMonth() + 1);
      break;
  }
  return d.toISOString();
}

export function calculateOverage(params: {
  used: number;
  limit: number | null;
  enforcementPolicy: string;
  overageUnitPrice: number;
}): { overageUnits: number; estimatedCharge: number; blocked: boolean } {
  if (params.limit === null || params.used <= params.limit) {
    return { overageUnits: 0, estimatedCharge: 0, blocked: false };
  }
  const overageUnits = params.used - params.limit;
  if (params.enforcementPolicy === 'OVERAGE_BILL') {
    return {
      overageUnits,
      estimatedCharge: roundMoney(overageUnits * params.overageUnitPrice),
      blocked: false,
    };
  }
  return {
    overageUnits,
    estimatedCharge: 0,
    blocked: params.enforcementPolicy === 'HARD_BLOCK',
  };
}

export function calculateChurnRate(cancelledOrExpired: number, startingActiveBase: number): number {
  if (startingActiveBase <= 0) return 0;
  return Math.round((cancelledOrExpired / startingActiveBase) * 1000) / 10;
}

export function calculateTrialConversionRate(convertedTrials: number, totalConcludedOrActiveTrials: number): number {
  if (totalConcludedOrActiveTrials <= 0) return 0;
  return Math.round((convertedTrials / totalConcludedOrActiveTrials) * 1000) / 10;
}

export function validateRefundAmount(paymentAmount: number, alreadyRefunded: number, requestedRefund: number): {
  valid: boolean;
  remainingRefundable: number;
  newTotalRefunded: number;
  nextStatus: 'CAPTURED' | 'PARTIALLY_REFUNDED' | 'REFUNDED';
  error?: string;
} {
  const remaining = roundMoney(paymentAmount - alreadyRefunded);
  const req = roundMoney(requestedRefund);
  if (req <= 0) {
    return { valid: false, remainingRefundable: remaining, newTotalRefunded: alreadyRefunded, nextStatus: alreadyRefunded > 0 ? 'PARTIALLY_REFUNDED' : 'CAPTURED', error: 'Refund amount must be positive' };
  }
  if (req > remaining) {
    return { valid: false, remainingRefundable: remaining, newTotalRefunded: alreadyRefunded, nextStatus: alreadyRefunded > 0 ? 'PARTIALLY_REFUNDED' : 'CAPTURED', error: `Refund ${req} exceeds refundable balance ${remaining}` };
  }
  const nextTotal = roundMoney(alreadyRefunded + req);
  const nextStatus = nextTotal >= roundMoney(paymentAmount) ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
  return { valid: true, remainingRefundable: roundMoney(paymentAmount - nextTotal), newTotalRefunded: nextTotal, nextStatus };
}
