package com.project.modules.subscriptionmanagement.application.service;

import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.subscriptionmanagement.domain.model.*;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Subscription lifecycle engine: plan assignment, upgrades/downgrades,
 * renewal, suspension, cancellation and expiry, with a validated central
 * transition table and an immutable history trail.
 *
 * Billing is provider-neutral: payment state changes arrive through the admin
 * endpoints below (manual billing workflow) and are never inferred from API
 * traffic. No payment gateway is assumed.
 */
@Service
public class SubscriptionLifecycleService {

    /** Allowed lifecycle transitions. Anything not listed is rejected. */
    private static final Map<String, Set<String>> TRANSITIONS = Map.of(
            "TRIAL", Set.of("ACTIVE", "EXPIRED", "CANCELLED", "SUSPENDED"),
            "ACTIVE", Set.of("PAST_DUE", "SUSPENDED", "EXPIRED", "CANCELLED", "TRIAL"),
            "PAST_DUE", Set.of("ACTIVE", "SUSPENDED", "EXPIRED", "CANCELLED"),
            "SUSPENDED", Set.of("ACTIVE", "CANCELLED", "EXPIRED"),
            "EXPIRED", Set.of("ACTIVE", "CANCELLED"),
            "CANCELLED", Set.of("ACTIVE")
    );

    private final TenantSubscriptionRepository subscriptionRepository;
    private final SubscriptionPlanRepository planRepository;
    private final SubscriptionPlanQuotaRepository planQuotaRepository;
    private final TenantSubscriptionHistoryRepository historyRepository;
    private final FeatureAccessService featureAccessService;
    private final SubscriptionPlanFeatureRepository planFeatureRepository;
    private final TenantFeatureRepository tenantFeatureRepository;
    private final SubscriptionPaymentRepository paymentRepository;

    public SubscriptionLifecycleService(
            TenantSubscriptionRepository subscriptionRepository,
            SubscriptionPlanRepository planRepository,
            SubscriptionPlanQuotaRepository planQuotaRepository,
            TenantSubscriptionHistoryRepository historyRepository,
            FeatureAccessService featureAccessService
    ) {
        this(subscriptionRepository, planRepository, planQuotaRepository, historyRepository, featureAccessService,
                (SubscriptionPlanFeatureRepository) null, (TenantFeatureRepository) null, (SubscriptionPaymentRepository) null);
    }

    public SubscriptionLifecycleService(
            TenantSubscriptionRepository subscriptionRepository,
            SubscriptionPlanRepository planRepository,
            SubscriptionPlanQuotaRepository planQuotaRepository,
            TenantSubscriptionHistoryRepository historyRepository,
            FeatureAccessService featureAccessService,
            SubscriptionPaymentRepository paymentRepository
    ) {
        this(subscriptionRepository, planRepository, planQuotaRepository, historyRepository, featureAccessService,
                (SubscriptionPlanFeatureRepository) null, (TenantFeatureRepository) null, paymentRepository);
    }

    public SubscriptionLifecycleService(
            TenantSubscriptionRepository subscriptionRepository,
            SubscriptionPlanRepository planRepository,
            SubscriptionPlanQuotaRepository planQuotaRepository,
            TenantSubscriptionHistoryRepository historyRepository,
            FeatureAccessService featureAccessService,
            SubscriptionPlanFeatureRepository planFeatureRepository,
            TenantFeatureRepository tenantFeatureRepository
    ) {
        this(subscriptionRepository, planRepository, planQuotaRepository, historyRepository, featureAccessService,
                planFeatureRepository, tenantFeatureRepository, (SubscriptionPaymentRepository) null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public SubscriptionLifecycleService(
            TenantSubscriptionRepository subscriptionRepository,
            SubscriptionPlanRepository planRepository,
            SubscriptionPlanQuotaRepository planQuotaRepository,
            TenantSubscriptionHistoryRepository historyRepository,
            FeatureAccessService featureAccessService,
            org.springframework.beans.factory.ObjectProvider<SubscriptionPlanFeatureRepository> planFeatureProvider,
            org.springframework.beans.factory.ObjectProvider<TenantFeatureRepository> tenantFeatureProvider,
            org.springframework.beans.factory.ObjectProvider<SubscriptionPaymentRepository> paymentRepositoryProvider
    ) {
        this(subscriptionRepository, planRepository, planQuotaRepository, historyRepository, featureAccessService,
                planFeatureProvider != null ? planFeatureProvider.getIfAvailable() : null,
                tenantFeatureProvider != null ? tenantFeatureProvider.getIfAvailable() : null,
                paymentRepositoryProvider != null ? paymentRepositoryProvider.getIfAvailable() : null);
    }

    public SubscriptionLifecycleService(
            TenantSubscriptionRepository subscriptionRepository,
            SubscriptionPlanRepository planRepository,
            SubscriptionPlanQuotaRepository planQuotaRepository,
            TenantSubscriptionHistoryRepository historyRepository,
            FeatureAccessService featureAccessService,
            SubscriptionPlanFeatureRepository planFeatureRepository,
            TenantFeatureRepository tenantFeatureRepository,
            SubscriptionPaymentRepository paymentRepository
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.planRepository = planRepository;
        this.planQuotaRepository = planQuotaRepository;
        this.historyRepository = historyRepository;
        this.featureAccessService = featureAccessService;
        this.planFeatureRepository = planFeatureRepository;
        this.tenantFeatureRepository = tenantFeatureRepository;
        this.paymentRepository = paymentRepository;
    }

    public record CreateSubscriptionRequest(
            String planCode,
            String status,
            boolean startTrial,
            Boolean autoRenew,
            BigDecimal priceOverride,
            String reason
    ) {}

    /**
     * Creates the initial subscription for a tenant. The plan must exist and be
     * ACTIVE; there is no implicit free plan. Used by tenant onboarding.
     */
    @Transactional
    public TenantSubscriptionEntity createSubscription(
            UUID tenantId, CreateSubscriptionRequest req, UUID actorId, String actorUsername
    ) {
        SubscriptionPlanEntity plan = resolveActivePlan(req.planCode());
        if (subscriptionRepository.existsById(tenantId)) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID,
                    "Tenant already has a subscription: " + tenantId);
        }

        Instant now = Instant.now();
        TenantSubscriptionEntity sub = new TenantSubscriptionEntity();
        sub.setTenantId(tenantId);
        sub.setPlanId(plan.getId());
        sub.setPlanCode(plan.getPlanCode());

        boolean trial = req.startTrial() && plan.isTrialEligible();
        String status = trial ? "TRIAL" : normalizeInitialStatus(req.status());
        sub.setStatus(status);
        sub.setStartDate(now);
        if (trial) {
            sub.setTrialEnd(now.plus(plan.getTrialDays(), ChronoUnit.DAYS));
        }
        applyBillingPeriod(sub, plan, now);
        if (trial && sub.getTrialEnd() != null) {
            sub.setValidUntil(sub.getTrialEnd());
        }
        sub.setAutoRenew(req.autoRenew() != null ? req.autoRenew() : false);
        sub.setCurrency(plan.getCurrency());
        sub.setMonthlyPrice(req.priceOverride() != null ? req.priceOverride() : plan.getPrice());
        sub.setPriceAmount(sub.getMonthlyPrice());
        sub.setBillingCycle(plan.getBillingCycle());
        sub.setMaxUsers(maxUsersForPlan(plan));
        sub.setChangedBy(actorId);
        sub.setChangeReason(req.reason());

        // Initialize tenant feature overrides from plan features
        initializeTenantFeatureOverrides(sub);

        TenantSubscriptionEntity saved = subscriptionRepository.saveAndFlush(sub);
        recordHistory(saved, null, null, actorId, actorUsername, req.reason());
        featureAccessService.invalidateCache(tenantId);
        return saved;
    }

    /**
     * Initialize tenant feature overrides from the plan's feature mappings.
     * Each feature explicitly mapped to the plan becomes USABLE for this tenant,
     * while features not in the plan mapping are restricted.
     */
    private void initializeTenantFeatureOverrides(TenantSubscriptionEntity sub) {
        if (planFeatureRepository == null || tenantFeatureRepository == null) return;
        List<String> featureKeys = planFeatureRepository.findFeatureKeysByPlanId(sub.getPlanId());
        Instant now = Instant.now();
        for (String key : featureKeys) {
            TenantFeatureEntity override = tenantFeatureRepository.findByTenantIdAndFeatureKey(sub.getTenantId(), key)
                    .orElseGet(TenantFeatureEntity::new);
            override.setTenantId(sub.getTenantId());
            override.setFeatureKey(key);
            override.setEnabled(true);
            override.setAvailabilityStatus("ACTIVE");
            override.setEffectiveFrom(now);
            override.setEffectiveUntil(null);
            override.setUpdatedBy(sub.getChangedBy());
            tenantFeatureRepository.save(override);
        }
    }

    public record ProrationPreview(
            UUID tenantId,
            String currentPlanCode,
            String targetPlanCode,
            String currency,
            BigDecimal currentPlanPrice,
            BigDecimal targetPlanPrice,
            long totalPeriodDays,
            long remainingDays,
            BigDecimal unusedCredit,
            BigDecimal proratedCharge,
            BigDecimal netAmountDue
    ) {}

    public record BillingHistoryEntry(
            UUID id,
            UUID tenantId,
            String eventType,
            String planCode,
            String status,
            BigDecimal amount,
            String currency,
            String billingCycle,
            String reason,
            Instant recordedAt
    ) {}

    /** SUB-010/012: Authorize, capture, refund, and list subscription payments */
    @Transactional(readOnly = true)
    public List<SubscriptionPaymentEntity> listPayments(UUID tenantId) {
        if (paymentRepository == null) return List.of();
        return paymentRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
    }

    @Transactional
    public SubscriptionPaymentEntity capturePayment(
            UUID tenantId, BigDecimal amount, String currency, String gateway
    ) {
        if (paymentRepository == null) throw new IllegalStateException("SubscriptionPaymentRepository is not available");
        if (amount == null || amount.signum() <= 0) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Payment amount must be positive");
        }
        SubscriptionPaymentEntity p = new SubscriptionPaymentEntity();
        p.setTenantId(tenantId);
        p.setPaymentRef("PAY-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        p.setAmount(amount.setScale(2, RoundingMode.HALF_UP));
        p.setCurrency(currency != null && !currency.isBlank() ? currency.trim().toUpperCase() : "AED");
        p.setGateway(gateway != null && !gateway.isBlank() ? gateway.trim().toUpperCase() : "STRIPE");
        p.setStatus("CAPTURED");
        return paymentRepository.save(p);
    }

    @Transactional
    public SubscriptionPaymentEntity refundPayment(
            UUID tenantId, UUID paymentId, BigDecimal refundAmount, String reason
    ) {
        if (paymentRepository == null) throw new IllegalStateException("SubscriptionPaymentRepository is not available");
        SubscriptionPaymentEntity p = paymentRepository.findByIdAndTenantId(paymentId, tenantId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Payment not found"));
        BigDecimal amt = refundAmount != null ? refundAmount.setScale(2, RoundingMode.HALF_UP) : p.getAmount();
        if (amt.signum() <= 0 || p.getRefundedAmount().add(amt).compareTo(p.getAmount()) > 0) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Invalid refund amount");
        }
        p.setRefundedAmount(p.getRefundedAmount().add(amt));
        p.setStatus(p.getRefundedAmount().compareTo(p.getAmount()) == 0 ? "REFUNDED" : "PARTIALLY_REFUNDED");
        p.setFailureReason(reason);
        return paymentRepository.save(p);
    }

    /**
     * Calculates a proration preview for upgrading or downgrading a tenant's plan
     * within the current billing period.
     */
    @Transactional(readOnly = true)
    public ProrationPreview previewPlanChange(UUID tenantId, String targetPlanCode) {
        TenantSubscriptionEntity sub = subscriptionRepository.findById(tenantId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND,
                        "No subscription is assigned to this company"));
        SubscriptionPlanEntity targetPlan = resolveActivePlan(targetPlanCode);

        Instant now = Instant.now();
        Instant start = sub.getBillingPeriodStart() != null ? sub.getBillingPeriodStart() : now;
        Instant end = sub.getBillingPeriodEnd() != null ? sub.getBillingPeriodEnd()
                : advanceByCycle(start, sub.getBillingCycle());
        long totalDays = Math.max(1L, ChronoUnit.DAYS.between(start, end));
        long remainingDays = end.isAfter(now) ? Math.min(totalDays, Math.max(0L, ChronoUnit.DAYS.between(now, end))) : 0L;

        BigDecimal currentPrice = sub.getMonthlyPrice() != null ? sub.getMonthlyPrice() : BigDecimal.ZERO;
        BigDecimal targetPrice = targetPlan.getPrice() != null ? targetPlan.getPrice() : BigDecimal.ZERO;
        BigDecimal ratio = BigDecimal.valueOf(remainingDays)
                .divide(BigDecimal.valueOf(totalDays), 6, RoundingMode.HALF_UP);

        BigDecimal unusedCredit = currentPrice.multiply(ratio).setScale(2, RoundingMode.HALF_UP);
        BigDecimal proratedCharge = targetPrice.multiply(ratio).setScale(2, RoundingMode.HALF_UP);
        BigDecimal netAmountDue = proratedCharge.subtract(unusedCredit).setScale(2, RoundingMode.HALF_UP);

        return new ProrationPreview(
                tenantId,
                sub.getPlanCode(),
                targetPlan.getPlanCode(),
                targetPlan.getCurrency(),
                currentPrice,
                targetPrice,
                totalDays,
                remainingDays,
                unusedCredit,
                proratedCharge,
                netAmountDue
        );
    }

    /**
     * Returns provider-neutral billing history entries derived from the tenant's
     * subscription lifecycle audit trail and plan pricing.
     */
    @Transactional(readOnly = true)
    public List<BillingHistoryEntry> getBillingHistory(UUID tenantId) {
        TenantSubscriptionEntity current = subscriptionRepository.findById(tenantId).orElse(null);
        String defaultCurrency = current != null && current.getCurrency() != null ? current.getCurrency() : "AED";
        String defaultCycle = current != null && current.getBillingCycle() != null ? current.getBillingCycle() : "MONTHLY";
        Map<String, SubscriptionPlanEntity> plansByCode = planRepository.findAll().stream()
                .collect(java.util.stream.Collectors.toMap(
                        p -> p.getPlanCode().toUpperCase(),
                        p -> p,
                        (a, b) -> a
                ));

        return getHistory(tenantId).stream().map(h -> {
            String code = h.getToPlanCode() != null ? h.getToPlanCode() : h.getFromPlanCode();
            SubscriptionPlanEntity plan = code != null ? plansByCode.get(code.toUpperCase()) : null;
            BigDecimal amount = plan != null && plan.getPrice() != null ? plan.getPrice() : BigDecimal.ZERO;
            if ("SUSPENDED".equals(h.getToStatus()) || "CANCELLED".equals(h.getToStatus()) || "EXPIRED".equals(h.getToStatus())) {
                amount = BigDecimal.ZERO;
            }
            String eventType = h.getFromPlanCode() != null && h.getToPlanCode() != null
                    && !h.getFromPlanCode().equals(h.getToPlanCode())
                    ? "PLAN_CHANGE"
                    : (h.getFromStatus() == null ? "PROVISION" : h.getToStatus());
            return new BillingHistoryEntry(
                    h.getId(),
                    h.getTenantId(),
                    eventType,
                    code,
                    h.getToStatus(),
                    amount,
                    plan != null && plan.getCurrency() != null ? plan.getCurrency() : defaultCurrency,
                    plan != null && plan.getBillingCycle() != null ? plan.getBillingCycle() : defaultCycle,
                    h.getReason(),
                    h.getCreatedAt()
            );
        }).toList();
    }

    /**
     * Changes the tenant's plan (upgrade or downgrade). Keeps the billing period
     * and applies the new plan's quotas/features from the next entitlement
     * resolution. Historical pricing is preserved on the subscription snapshot.
     */
    @Transactional
    public TenantSubscriptionEntity changePlan(
            UUID tenantId, String newPlanCode, UUID actorId, String actorUsername, String reason
    ) {
        TenantSubscriptionEntity sub = subscriptionRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND,
                        "No subscription is assigned to this company"));
        SubscriptionPlanEntity plan = resolveActivePlan(newPlanCode);
        if (plan.getId().equals(sub.getPlanId())) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID,
                    "Tenant is already on plan " + plan.getPlanCode());
        }
        String prevStatus = sub.getStatus();
        String prevPlan = sub.getPlanCode();
        UUID prevPlanId = sub.getPlanId();

        // Update core subscription fields
        sub.setPlanId(plan.getId());
        sub.setPlanCode(plan.getPlanCode());
        sub.setBillingCycle(plan.getBillingCycle());
        sub.setCurrency(plan.getCurrency());
        sub.setMonthlyPrice(plan.getPrice());
        sub.setPriceAmount(plan.getPrice());
        sub.setMaxUsers(maxUsersForPlan(plan));
        sub.setChangedBy(actorId);
        sub.setChangeReason(reason);

        // Update feature mappings: remove features from old plan, add features from new plan
        updatePlanFeatures(sub, prevPlanId, plan.getId());

        TenantSubscriptionEntity saved = subscriptionRepository.saveAndFlush(sub);
        recordHistory(saved, prevStatus, prevPlan, actorId, actorUsername,
                reason != null ? reason : "Plan changed to " + plan.getPlanCode());
        featureAccessService.invalidateCache(tenantId);
        return saved;
    }

    /**
     * Updates tenant feature overrides when plan changes.
     * Removes features from the old plan and adds features from the new plan.
     */
    private void updatePlanFeatures(TenantSubscriptionEntity sub, UUID oldPlanId, UUID newPlanId) {
        if (planFeatureRepository == null || tenantFeatureRepository == null) return;
        List<String> newFeatures = planFeatureRepository.findFeatureKeysByPlanId(newPlanId);
        Set<String> newFeatureSet = Set.copyOf(newFeatures);
        Instant now = Instant.now();

        // Disable features that were on the old plan but not on the new plan
        List<String> oldFeatures = oldPlanId != null ? planFeatureRepository.findFeatureKeysByPlanId(oldPlanId) : List.of();
        for (String key : oldFeatures) {
            if (!newFeatureSet.contains(key)) {
                tenantFeatureRepository.findByTenantIdAndFeatureKey(sub.getTenantId(), key).ifPresent(override -> {
                    override.setEnabled(false);
                    override.setAvailabilityStatus("EXPIRED");
                    override.setEffectiveUntil(now);
                    override.setUpdatedBy(sub.getChangedBy());
                    tenantFeatureRepository.save(override);
                });
            }
        }

        // Enable features that are on the new plan
        for (String key : newFeatures) {
            TenantFeatureEntity override = tenantFeatureRepository.findByTenantIdAndFeatureKey(sub.getTenantId(), key)
                    .orElseGet(TenantFeatureEntity::new);
            override.setTenantId(sub.getTenantId());
            override.setFeatureKey(key);
            override.setEnabled(true);
            override.setAvailabilityStatus("ACTIVE");
            override.setEffectiveFrom(now);
            override.setEffectiveUntil(null);
            override.setUpdatedBy(sub.getChangedBy());
            tenantFeatureRepository.save(override);
        }
    }

    /** Validated lifecycle transition (suspend, reactivate, past-due, expire, cancel). */
    @Transactional
    public TenantSubscriptionEntity transition(
            UUID tenantId, String targetStatus, UUID actorId, String actorUsername, String reason
    ) {
        TenantSubscriptionEntity sub = subscriptionRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND,
                        "No subscription is assigned to this company"));
        String target = targetStatus == null ? "" : targetStatus.trim().toUpperCase();
        Set<String> allowed = TRANSITIONS.getOrDefault(sub.getStatus(), Set.of());
        if (!allowed.contains(target)) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID,
                    "Invalid subscription transition: " + sub.getStatus() + " -> " + target);
        }
        String prev = sub.getStatus();
        Instant now = Instant.now();
        sub.setStatus(target);
        switch (target) {
            case "ACTIVE" -> {
                // Reactivation/renewal: start a fresh billing period and restore plan features
                // (critical when reactivating from CANCELLED where tenant features were disabled).
                SubscriptionPlanEntity plan = sub.getPlanId() != null
                        ? planRepository.findById(sub.getPlanId()).orElse(null) : null;
                if (plan != null) {
                    applyBillingPeriod(sub, plan, now);
                }
                sub.setCancelledAt(null);
                if ("CANCELLED".equals(prev) || "EXPIRED".equals(prev) || "SUSPENDED".equals(prev)) {
                    initializeTenantFeatureOverrides(sub);
                }
            }
            case "CANCELLED" -> {
                sub.setCancelledAt(now);
                // Data preservation: Disable all features but keep the records for audit/legal compliance
                disableAllTenantFeatures(sub.getTenantId());
            }
            case "EXPIRED" -> { /* terminal until manually reactivated */ }
            default -> { }
        }
        sub.setChangedBy(actorId);
        sub.setChangeReason(reason);
        TenantSubscriptionEntity saved = subscriptionRepository.saveAndFlush(sub);
        recordHistory(saved, prev, null, actorId, actorUsername, reason);
        featureAccessService.invalidateCache(tenantId);
        return saved;
    }

    /**
     * Renews the subscription: extends the billing period by the plan's cycle
     * and returns the subscription to ACTIVE. This is the manual/admin billing
     * workflow until a payment provider is integrated.
     */
    @Transactional
    public TenantSubscriptionEntity renew(
            UUID tenantId, UUID actorId, String actorUsername, String reason
    ) {
        TenantSubscriptionEntity sub = subscriptionRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND,
                        "No subscription is assigned to this company"));
        if (!Set.of("ACTIVE", "PAST_DUE", "EXPIRED", "TRIAL").contains(sub.getStatus())) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID,
                    "Cannot renew a " + sub.getStatus() + " subscription");
        }
        SubscriptionPlanEntity plan = sub.getPlanId() != null
                ? planRepository.findById(sub.getPlanId()).orElse(null) : null;
        if (plan == null) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID,
                    "Subscription plan is missing");
        }
        String prev = sub.getStatus();
        Instant now = Instant.now();
        Instant periodStart = sub.getBillingPeriodEnd() != null && sub.getBillingPeriodEnd().isAfter(now)
                ? sub.getBillingPeriodEnd() : now;
        sub.setBillingPeriodStart(periodStart);
        sub.setBillingPeriodEnd(advanceByCycle(periodStart, plan.getBillingCycle()));
        sub.setRenewalDate(sub.getBillingPeriodEnd());
        sub.setValidUntil(sub.getBillingPeriodEnd());
        sub.setStatus("ACTIVE");
        sub.setCancelledAt(null);
        sub.setChangedBy(actorId);
        sub.setChangeReason(reason != null ? reason : "Renewed");
        if ("EXPIRED".equals(prev) || "PAST_DUE".equals(prev)) {
            initializeTenantFeatureOverrides(sub);
        }
        TenantSubscriptionEntity saved = subscriptionRepository.saveAndFlush(sub);
        recordHistory(saved, prev, null, actorId, actorUsername, sub.getChangeReason());
        featureAccessService.invalidateCache(tenantId);
        return saved;
    }

    @Transactional(readOnly = true)
    public List<TenantSubscriptionHistoryEntity> getHistory(UUID tenantId) {
        return historyRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
    }

    @Transactional
    public TenantSubscriptionEntity extendTrial(UUID tenantId, int extraDays, UUID actorId, String actorUsername, String reason) {
        if (extraDays <= 0 || extraDays > 90) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Trial extension must be between 1 and 90 days");
        }
        TenantSubscriptionEntity sub = subscriptionRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Subscription not found"));
        if (!"TRIAL".equals(sub.getStatus())) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Only TRIAL subscriptions can be extended");
        }
        Instant base = sub.getTrialEnd() != null && sub.getTrialEnd().isAfter(Instant.now()) ? sub.getTrialEnd() : Instant.now();
        Instant nextEnd = base.plus(extraDays, ChronoUnit.DAYS);
        sub.setTrialEnd(nextEnd);
        sub.setValidUntil(nextEnd);
        sub.setChangedBy(actorId);
        sub.setChangeReason(reason != null ? reason : "Trial extended by " + extraDays + " days");
        TenantSubscriptionEntity saved = subscriptionRepository.saveAndFlush(sub);
        recordHistory(saved, "TRIAL", sub.getPlanCode(), actorId, actorUsername, sub.getChangeReason());
        featureAccessService.invalidateCache(tenantId);
        return saved;
    }

    @Transactional
    public TenantSubscriptionEntity convertTrial(UUID tenantId, String targetPlanCode, UUID actorId, String actorUsername, String reason) {
        TenantSubscriptionEntity sub = subscriptionRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Subscription not found"));
        if (!"TRIAL".equals(sub.getStatus())) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Subscription is not in TRIAL status");
        }
        if (targetPlanCode != null && !targetPlanCode.isBlank() && !targetPlanCode.equalsIgnoreCase(sub.getPlanCode())) {
            changePlan(tenantId, targetPlanCode, actorId, actorUsername, "Plan selected during trial conversion");
        }
        return renew(tenantId, actorId, actorUsername, reason != null ? reason : "Converted trial to paid subscription");
    }

    @Transactional
    public TenantSubscriptionEntity schedulePlanChange(UUID tenantId, String targetPlanCode, UUID actorId, String actorUsername, String reason) {
        TenantSubscriptionEntity sub = subscriptionRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Subscription not found"));
        SubscriptionPlanEntity target = resolveActivePlan(targetPlanCode);
        sub.setScheduledPlanCode(target.getPlanCode());
        sub.setScheduledChangeAt(sub.getBillingPeriodEnd() != null ? sub.getBillingPeriodEnd() : Instant.now().plus(30, ChronoUnit.DAYS));
        sub.setChangedBy(actorId);
        sub.setChangeReason(reason != null ? reason : "Scheduled plan change to " + target.getPlanCode() + " at period end");
        TenantSubscriptionEntity saved = subscriptionRepository.saveAndFlush(sub);
        recordHistory(saved, sub.getStatus(), sub.getPlanCode(), actorId, actorUsername, saved.getChangeReason());
        return saved;
    }

    @Transactional
    public TenantSubscriptionEntity scheduleCancelAtPeriodEnd(UUID tenantId, UUID actorId, String actorUsername, String reason) {
        TenantSubscriptionEntity sub = subscriptionRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Subscription not found"));
        sub.setCancelAtPeriodEnd(true);
        sub.setAutoRenew(false);
        sub.setChangedBy(actorId);
        sub.setChangeReason(reason != null ? reason : "Scheduled cancellation at end of current billing period");
        TenantSubscriptionEntity saved = subscriptionRepository.saveAndFlush(sub);
        recordHistory(saved, sub.getStatus(), sub.getPlanCode(), actorId, actorUsername, saved.getChangeReason());
        return saved;
    }

    // ------------------------------------------------------------------

    private SubscriptionPlanEntity resolveActivePlan(String planCode) {
        if (planCode == null || planCode.isBlank()) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID,
                    "A subscription plan is required");
        }
        return planRepository.findByPlanCodeIgnoreCase(planCode.trim())
                .filter(p -> "ACTIVE".equalsIgnoreCase(p.getStatus()))
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID,
                        "Unknown or inactive subscription plan: " + planCode));
    }

    private String normalizeInitialStatus(String status) {
        if (status == null || status.isBlank()) return "ACTIVE";
        String s = status.trim().toUpperCase();
        if (!Set.of("TRIAL", "ACTIVE").contains(s)) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID,
                    "Initial subscription status must be TRIAL or ACTIVE");
        }
        return s;
    }

    private void applyBillingPeriod(TenantSubscriptionEntity sub, SubscriptionPlanEntity plan, Instant now) {
        sub.setBillingPeriodStart(now);
        sub.setBillingPeriodEnd(advanceByCycle(now, plan.getBillingCycle()));
        sub.setRenewalDate(sub.getBillingPeriodEnd());
        sub.setValidUntil(sub.getBillingPeriodEnd());
    }

    private Instant advanceByCycle(Instant from, String cycle) {
        return switch (cycle == null ? "MONTHLY" : cycle.toUpperCase()) {
            case "ANNUAL" -> from.atZone(java.time.ZoneOffset.UTC).plusYears(1).toInstant();
            case "QUARTERLY" -> from.atZone(java.time.ZoneOffset.UTC).plusMonths(3).toInstant();
            default -> from.atZone(java.time.ZoneOffset.UTC).plusMonths(1).toInstant();
        };
    }

    private void disableAllTenantFeatures(UUID tenantId) {
        if (tenantFeatureRepository == null) return;
        tenantFeatureRepository.findByTenantId(tenantId).forEach(f -> {
            f.setEnabled(false);
            f.setAvailabilityStatus("CANCELLED");
            f.setEffectiveUntil(Instant.now());
            tenantFeatureRepository.save(f);
        });
    }

    private int maxUsersForPlan(SubscriptionPlanEntity plan) {
        return planQuotaRepository.findByPlanId(plan.getId()).stream()
                .filter(q -> "USERS".equals(q.getQuotaCode()))
                .findFirst()
                .map(q -> q.getQuotaLimit() != null ? q.getQuotaLimit().intValue() : 0)
                .orElse(0);
    }

    private void recordHistory(
            TenantSubscriptionEntity sub, String fromStatus, String fromPlanCode,
            UUID actorId, String actorUsername, String reason
    ) {
        TenantSubscriptionHistoryEntity h = new TenantSubscriptionHistoryEntity();
        h.setTenantId(sub.getTenantId());
        h.setPlanId(sub.getPlanId());
        h.setFromStatus(fromStatus);
        h.setToStatus(sub.getStatus());
        h.setFromPlanCode(fromPlanCode);
        h.setToPlanCode(sub.getPlanCode());
        h.setChangedBy(actorId);
        h.setChangedByUsername(actorUsername);
        h.setReason(reason);
        historyRepository.save(h);
    }
}
