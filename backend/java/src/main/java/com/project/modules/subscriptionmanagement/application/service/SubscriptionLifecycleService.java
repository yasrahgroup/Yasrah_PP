package com.project.modules.subscriptionmanagement.application.service;

import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.subscriptionmanagement.domain.model.*;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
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

    public SubscriptionLifecycleService(
            TenantSubscriptionRepository subscriptionRepository,
            SubscriptionPlanRepository planRepository,
            SubscriptionPlanQuotaRepository planQuotaRepository,
            TenantSubscriptionHistoryRepository historyRepository,
            FeatureAccessService featureAccessService
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.planRepository = planRepository;
        this.planQuotaRepository = planQuotaRepository;
        this.historyRepository = historyRepository;
        this.featureAccessService = featureAccessService;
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
        sub.setAutoRenew(req.autoRenew() != null ? req.autoRenew() : false);
        sub.setCurrency(plan.getCurrency());
        sub.setMonthlyPrice(req.priceOverride() != null ? req.priceOverride() : plan.getPrice());
        sub.setPriceAmount(sub.getMonthlyPrice());
        sub.setBillingCycle(plan.getBillingCycle());
        sub.setMaxUsers(maxUsersForPlan(plan));
        sub.setChangedBy(actorId);
        sub.setChangeReason(req.reason());

        TenantSubscriptionEntity saved = subscriptionRepository.saveAndFlush(sub);
        recordHistory(saved, null, null, actorId, actorUsername, req.reason());
        featureAccessService.invalidateCache(tenantId);
        return saved;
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
        sub.setPlanId(plan.getId());
        sub.setPlanCode(plan.getPlanCode());
        sub.setBillingCycle(plan.getBillingCycle());
        sub.setCurrency(plan.getCurrency());
        sub.setMonthlyPrice(plan.getPrice());
        sub.setPriceAmount(plan.getPrice());
        sub.setMaxUsers(maxUsersForPlan(plan));
        sub.setChangedBy(actorId);
        sub.setChangeReason(reason);
        TenantSubscriptionEntity saved = subscriptionRepository.saveAndFlush(sub);
        recordHistory(saved, prevStatus, prevPlan, actorId, actorUsername,
                reason != null ? reason : "Plan changed to " + plan.getPlanCode());
        featureAccessService.invalidateCache(tenantId);
        return saved;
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
                // Reactivation/renewal: start a fresh billing period.
                SubscriptionPlanEntity plan = sub.getPlanId() != null
                        ? planRepository.findById(sub.getPlanId()).orElse(null) : null;
                if (plan != null) applyBillingPeriod(sub, plan, now);
                sub.setCancelledAt(null);
            }
            case "CANCELLED" -> sub.setCancelledAt(now);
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
        sub.setStatus("ACTIVE");
        sub.setCancelledAt(null);
        sub.setChangedBy(actorId);
        sub.setChangeReason(reason != null ? reason : "Renewed");
        TenantSubscriptionEntity saved = subscriptionRepository.saveAndFlush(sub);
        recordHistory(saved, prev, null, actorId, actorUsername, sub.getChangeReason());
        featureAccessService.invalidateCache(tenantId);
        return saved;
    }

    @Transactional(readOnly = true)
    public List<TenantSubscriptionHistoryEntity> getHistory(UUID tenantId) {
        return historyRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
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
    }

    private Instant advanceByCycle(Instant from, String cycle) {
        return switch (cycle == null ? "MONTHLY" : cycle.toUpperCase()) {
            case "ANNUAL" -> from.plus(java.time.Period.ofYears(1));
            case "QUARTERLY" -> from.plus(java.time.Period.ofMonths(3));
            default -> from.plus(java.time.Period.ofMonths(1));
        };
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
