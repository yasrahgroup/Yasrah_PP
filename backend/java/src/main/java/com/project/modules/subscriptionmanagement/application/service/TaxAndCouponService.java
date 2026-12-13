package com.project.modules.subscriptionmanagement.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.subscriptionmanagement.domain.model.*;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;

/**
 * Deterministic BigDecimal financial engine for multi-jurisdiction tax calculations
 * (inclusive/exclusive, multi-component VAT/GST, tax exemption) and promotional coupon
 * validation & redemption with anti-stacking and redemption cap enforcement.
 */
@Service
public class TaxAndCouponService {

    private final SubscriptionTaxConfigRepository taxConfigRepository;
    private final SubscriptionCouponRepository couponRepository;
    private final SubscriptionCouponRedemptionRepository redemptionRepository;
    private final SubscriptionBillingProfileRepository billingProfileRepository;
    private final SubscriptionAuditService auditService;
    private final ObjectMapper objectMapper;

    public TaxAndCouponService(
            SubscriptionTaxConfigRepository taxConfigRepository,
            SubscriptionCouponRepository couponRepository,
            SubscriptionCouponRedemptionRepository redemptionRepository,
            SubscriptionBillingProfileRepository billingProfileRepository,
            SubscriptionAuditService auditService,
            ObjectMapper objectMapper
    ) {
        this.taxConfigRepository = taxConfigRepository;
        this.couponRepository = couponRepository;
        this.redemptionRepository = redemptionRepository;
        this.billingProfileRepository = billingProfileRepository;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    public record TaxLineComponent(String name, BigDecimal ratePct, BigDecimal amount) {}

    public record TaxCalculationResult(
            String taxCode,
            String jurisdictionCountry,
            boolean taxExempt,
            boolean inclusive,
            BigDecimal ratePct,
            BigDecimal taxableSubtotal,
            BigDecimal taxAmount,
            BigDecimal grossTotal,
            List<TaxLineComponent> breakdown
    ) {}

    public record CouponValidationResult(
            boolean valid,
            String couponCode,
            String reason,
            BigDecimal discountAmount,
            BigDecimal netSubtotalAfterDiscount
    ) {}

    @Transactional(readOnly = true)
    public TaxCalculationResult calculateTax(
            BigDecimal amount,
            String explicitTaxCode,
            UUID tenantId,
            Boolean overrideInclusive
    ) {
        BigDecimal safeAmount = amount != null ? amount.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        if (safeAmount.signum() <= 0) {
            return new TaxCalculationResult("ZERO-EXEMPT", "GLOBAL", false, false,
                    BigDecimal.ZERO, safeAmount, BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), safeAmount, List.of());
        }

        SubscriptionBillingProfileEntity profile = tenantId != null
                ? billingProfileRepository.findByTenantId(tenantId).orElse(null) : null;
        if (profile != null && profile.isTaxExempt()) {
            return new TaxCalculationResult("ZERO-EXEMPT", profile.getCountryCode(), true, false,
                    BigDecimal.ZERO, safeAmount, BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), safeAmount, List.of());
        }

        SubscriptionTaxConfigEntity config = null;
        if (explicitTaxCode != null && !explicitTaxCode.isBlank()) {
            config = taxConfigRepository.findByTaxCode(explicitTaxCode.trim().toUpperCase(Locale.ROOT)).orElse(null);
        }
        if (config == null && profile != null && profile.getCountryCode() != null) {
            List<SubscriptionTaxConfigEntity> byCountry = taxConfigRepository.findByJurisdictionCountryAndActiveTrue(profile.getCountryCode());
            if (!byCountry.isEmpty()) config = byCountry.get(0);
        }
        if (config == null) {
            config = taxConfigRepository.findByTaxCode("AE-VAT-5").orElse(null);
        }
        if (config == null || !config.isActive() || config.getRatePct().signum() == 0) {
            return new TaxCalculationResult("ZERO-EXEMPT", "GLOBAL", false, false,
                    BigDecimal.ZERO, safeAmount, BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), safeAmount, List.of());
        }

        boolean inclusive = overrideInclusive != null ? overrideInclusive : config.isInclusive();
        BigDecimal ratePct = config.getRatePct();
        BigDecimal rateFraction = ratePct.divide(BigDecimal.valueOf(100), 8, RoundingMode.HALF_UP);

        BigDecimal taxableSubtotal;
        BigDecimal taxAmount;
        BigDecimal grossTotal;
        if (inclusive) {
            BigDecimal divisor = BigDecimal.ONE.add(rateFraction);
            taxableSubtotal = safeAmount.divide(divisor, 2, RoundingMode.HALF_UP);
            taxAmount = safeAmount.subtract(taxableSubtotal).setScale(2, RoundingMode.HALF_UP);
            grossTotal = safeAmount;
        } else {
            taxableSubtotal = safeAmount;
            taxAmount = safeAmount.multiply(rateFraction).setScale(2, RoundingMode.HALF_UP);
            grossTotal = safeAmount.add(taxAmount).setScale(2, RoundingMode.HALF_UP);
        }

        List<TaxLineComponent> breakdown = computeBreakdown(config, taxableSubtotal, taxAmount, ratePct);
        return new TaxCalculationResult(
                config.getTaxCode(), config.getJurisdictionCountry(), false, inclusive,
                ratePct, taxableSubtotal, taxAmount, grossTotal, breakdown
        );
    }

    @Transactional(readOnly = true)
    public CouponValidationResult validateCoupon(
            String code,
            UUID tenantId,
            String planCode,
            String currency,
            BigDecimal subtotal,
            boolean alreadyHasDiscount
    ) {
        if (code == null || code.isBlank()) {
            return new CouponValidationResult(false, "", "Coupon code is required", BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), subtotal);
        }
        SubscriptionCouponEntity coupon = couponRepository.findByCodeIgnoreCase(code.trim()).orElse(null);
        if (coupon == null) {
            return new CouponValidationResult(false, code, "Coupon code does not exist", BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), subtotal);
        }
        if (!"ACTIVE".equalsIgnoreCase(coupon.getStatus())) {
            return new CouponValidationResult(false, coupon.getCode(), "Coupon is not active", BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), subtotal);
        }
        Instant now = Instant.now();
        if (coupon.getValidFrom() != null && now.isBefore(coupon.getValidFrom())) {
            return new CouponValidationResult(false, coupon.getCode(), "Coupon is not valid yet", BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), subtotal);
        }
        if (coupon.getValidUntil() != null && now.isAfter(coupon.getValidUntil())) {
            return new CouponValidationResult(false, coupon.getCode(), "Coupon has expired", BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), subtotal);
        }
        if (coupon.getMaxRedemptions() != null && coupon.getCurrentRedemptions() >= coupon.getMaxRedemptions()) {
            return new CouponValidationResult(false, coupon.getCode(), "Coupon redemption limit reached", BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), subtotal);
        }
        if (coupon.getRestrictedTenantId() != null && !coupon.getRestrictedTenantId().equals(tenantId)) {
            return new CouponValidationResult(false, coupon.getCode(), "Coupon is restricted to another customer", BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), subtotal);
        }
        if (alreadyHasDiscount && !coupon.isStackable()) {
            return new CouponValidationResult(false, coupon.getCode(), "Coupon cannot be stacked with another discount", BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), subtotal);
        }
        if ("FIXED_AMOUNT".equalsIgnoreCase(coupon.getDiscountType()) && coupon.getCurrency() != null
                && currency != null && !coupon.getCurrency().equalsIgnoreCase(currency)) {
            return new CouponValidationResult(false, coupon.getCode(), "Coupon currency mismatch (" + coupon.getCurrency() + ")", BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), subtotal);
        }
        if (subtotal.compareTo(coupon.getMinPurchaseAmount()) < 0) {
            return new CouponValidationResult(false, coupon.getCode(), "Minimum purchase amount not met", BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), subtotal);
        }
        List<String> eligiblePlans = readPlansSafe(coupon.getApplicablePlanCodesJson());
        if (!eligiblePlans.isEmpty() && planCode != null && eligiblePlans.stream().noneMatch(p -> p.equalsIgnoreCase(planCode))) {
            return new CouponValidationResult(false, coupon.getCode(), "Coupon is not eligible for plan " + planCode, BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), subtotal);
        }

        BigDecimal discount;
        if ("PERCENTAGE".equalsIgnoreCase(coupon.getDiscountType())) {
            discount = subtotal.multiply(coupon.getDiscountValue())
                    .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        } else {
            discount = coupon.getDiscountValue().setScale(2, RoundingMode.HALF_UP);
        }
        if (discount.compareTo(subtotal) > 0) {
            discount = subtotal.setScale(2, RoundingMode.HALF_UP);
        }
        BigDecimal net = subtotal.subtract(discount).setScale(2, RoundingMode.HALF_UP);
        return new CouponValidationResult(true, coupon.getCode(), "Valid", discount, net);
    }

    @Transactional
    public SubscriptionCouponRedemptionEntity recordRedemption(
            UUID tenantId, String couponCode, UUID invoiceId, BigDecimal discountAmount, String currency, UUID actorId
    ) {
        SubscriptionCouponEntity coupon = couponRepository.findByCodeIgnoreCase(couponCode.trim())
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Coupon not found"));
        if (invoiceId != null && redemptionRepository.existsByTenantIdAndCouponIdAndInvoiceId(tenantId, coupon.getId(), invoiceId)) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Coupon already redeemed on this invoice");
        }
        coupon.setCurrentRedemptions(coupon.getCurrentRedemptions() + 1);
        couponRepository.save(coupon);

        SubscriptionCouponRedemptionEntity r = new SubscriptionCouponRedemptionEntity();
        r.setTenantId(tenantId);
        r.setCouponId(coupon.getId());
        r.setCouponCode(coupon.getCode());
        r.setInvoiceId(invoiceId);
        r.setDiscountAmount(discountAmount.setScale(2, RoundingMode.HALF_UP));
        r.setCurrency(currency != null ? currency.toUpperCase(Locale.ROOT) : "AED");
        r.setRedeemedBy(actorId);
        return redemptionRepository.save(r);
    }

    @Transactional
    public SubscriptionTaxConfigEntity saveTaxConfig(SubscriptionTaxConfigEntity config, UUID actorId, String actorUsername) {
        SubscriptionTaxConfigEntity saved = taxConfigRepository.save(config);
        auditService.record(null, actorId, actorUsername, "PLATFORM_ADMIN",
                "TAX_CONFIG_SAVED", "SUBSCRIPTION_TAX_CONFIG", saved.getTaxCode(),
                null, Map.of("tax_code", saved.getTaxCode(), "rate_pct", saved.getRatePct(), "inclusive", saved.isInclusive()),
                "Saved tax configuration");
        return saved;
    }

    @Transactional
    public SubscriptionCouponEntity saveCoupon(SubscriptionCouponEntity coupon, UUID actorId, String actorUsername) {
        coupon.setCode(coupon.getCode().trim().toUpperCase(Locale.ROOT));
        SubscriptionCouponEntity saved = couponRepository.save(coupon);
        auditService.record(null, actorId, actorUsername, "PLATFORM_ADMIN",
                "COUPON_SAVED", "SUBSCRIPTION_COUPON", saved.getCode(),
                null, Map.of("code", saved.getCode(), "type", saved.getDiscountType(), "value", saved.getDiscountValue()),
                "Saved promotional coupon");
        return saved;
    }

    private List<TaxLineComponent> computeBreakdown(
            SubscriptionTaxConfigEntity config, BigDecimal taxableSubtotal, BigDecimal totalTax, BigDecimal totalRate
    ) {
        try {
            List<Map<String, Object>> comps = objectMapper.readValue(config.getComponentsJson(), new TypeReference<>() {});
            if (comps == null || comps.isEmpty()) {
                return List.of(new TaxLineComponent(config.getName(), totalRate, totalTax));
            }
            List<TaxLineComponent> result = new ArrayList<>();
            BigDecimal allocated = BigDecimal.ZERO;
            for (int i = 0; i < comps.size(); i++) {
                Map<String, Object> c = comps.get(i);
                String name = String.valueOf(c.getOrDefault("name", config.getName()));
                BigDecimal compRate = new BigDecimal(String.valueOf(c.getOrDefault("rate_pct", totalRate)));
                BigDecimal compAmt;
                if (i == comps.size() - 1) {
                    compAmt = totalTax.subtract(allocated).setScale(2, RoundingMode.HALF_UP);
                } else {
                    compAmt = taxableSubtotal.multiply(compRate).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                    allocated = allocated.add(compAmt);
                }
                result.add(new TaxLineComponent(name, compRate, compAmt));
            }
            return result;
        } catch (Exception ex) {
            return List.of(new TaxLineComponent(config.getName(), totalRate, totalTax));
        }
    }

    private List<String> readPlansSafe(String json) {
        try { return objectMapper.readValue(json, new TypeReference<List<String>>() {}); }
        catch (Exception ex) { return List.of(); }
    }
}
