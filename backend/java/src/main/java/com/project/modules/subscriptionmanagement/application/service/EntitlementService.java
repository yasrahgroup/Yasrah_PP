package com.project.modules.subscriptionmanagement.application.service;

import com.project.modules.featuremanagement.domain.model.PlatformFeatureEntity;
import com.project.modules.featuremanagement.domain.model.TenantFeatureEntity;
import com.project.modules.featuremanagement.infrastructure.repository.PlatformFeatureRepository;
import com.project.modules.featuremanagement.infrastructure.repository.TenantFeatureRepository;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.subscriptionmanagement.api.QuotaUsageProvider;
import com.project.modules.subscriptionmanagement.domain.model.*;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Central server-side subscription entitlement engine.
 *
 * Concurrency model: every quota-consuming operation first takes a pessimistic
 * row lock on the tenant's subscription record ({@code findByIdForUpdate}),
 * which serializes all entitlement writes for that tenant. Authoritative usage
 * is then counted from the owning module's live records, so failed business
 * operations never consume quota and deletions release capacity automatically.
 * Reservation rows provide idempotency and an audit trail.
 */
@Service
public class EntitlementService implements EntitlementPort {

    /** Days of grace after a billing period ends before access is revoked. */
    static final int BILLING_GRACE_DAYS = 7;

    private final TenantSubscriptionRepository subscriptionRepository;
    private final SubscriptionPlanRepository planRepository;
    private final SubscriptionPlanFeatureRepository planFeatureRepository;
    private final SubscriptionPlanQuotaRepository planQuotaRepository;
    private final QuotaReservationRepository reservationRepository;
    private final PlatformFeatureRepository platformFeatureRepository;
    private final TenantFeatureRepository tenantFeatureRepository;
    private final List<QuotaUsageProvider> usageProviders;

    public EntitlementService(
            TenantSubscriptionRepository subscriptionRepository,
            SubscriptionPlanRepository planRepository,
            SubscriptionPlanFeatureRepository planFeatureRepository,
            SubscriptionPlanQuotaRepository planQuotaRepository,
            QuotaReservationRepository reservationRepository,
            PlatformFeatureRepository platformFeatureRepository,
            TenantFeatureRepository tenantFeatureRepository,
            List<QuotaUsageProvider> usageProviders
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.planRepository = planRepository;
        this.planFeatureRepository = planFeatureRepository;
        this.planQuotaRepository = planQuotaRepository;
        this.reservationRepository = reservationRepository;
        this.platformFeatureRepository = platformFeatureRepository;
        this.tenantFeatureRepository = tenantFeatureRepository;
        this.usageProviders = usageProviders;
    }

    // ------------------------------------------------------------------
    // Lifecycle validation
    // ------------------------------------------------------------------

    public enum Usability { USABLE, NOT_FOUND, INACTIVE, EXPIRED, SUSPENDED, BILLING_RESTRICTED, PLAN_INVALID }

    /**
     * Resolves the effective usability of a tenant's subscription without
     * throwing. Returns {@link Usability#USABLE} for TRIAL (before trial end),
     * ACTIVE (within billing period + grace) and PAST_DUE within grace.
     */
    public Usability evaluateUsability(TenantSubscriptionEntity subscription, Instant now) {
        if (subscription == null) return Usability.NOT_FOUND;
        return switch (subscription.getStatus()) {
            case "TRIAL" -> subscription.getTrialEnd() == null || subscription.getTrialEnd().isAfter(now)
                    ? Usability.USABLE : Usability.EXPIRED;
            case "ACTIVE" -> withinBillingWindow(subscription, now) ? Usability.USABLE : Usability.EXPIRED;
            case "PAST_DUE" -> withinGraceWindow(subscription, now) ? Usability.BILLING_RESTRICTED : Usability.EXPIRED;
            case "SUSPENDED" -> Usability.SUSPENDED;
            case "EXPIRED" -> Usability.EXPIRED;
            case "CANCELLED" -> Usability.INACTIVE;
            default -> Usability.PLAN_INVALID;
        };
    }

    private boolean withinBillingWindow(TenantSubscriptionEntity s, Instant now) {
        return s.getBillingPeriodEnd() == null
                || !now.isAfter(s.getBillingPeriodEnd().plus(BILLING_GRACE_DAYS, ChronoUnit.DAYS));
    }

    private boolean withinGraceWindow(TenantSubscriptionEntity s, Instant now) {
        Instant anchor = s.getBillingPeriodEnd() != null ? s.getBillingPeriodEnd() : s.getUpdatedAt();
        return anchor == null || !now.isAfter(anchor.plus(BILLING_GRACE_DAYS, ChronoUnit.DAYS));
    }

    @Transactional(readOnly = true)
    public TenantSubscriptionEntity requireSubscription(UUID tenantId) {
        return subscriptionRepository.findById(tenantId)
                .orElseThrow(() -> new BusinessRuleException(ERR_SUBSCRIPTION_NOT_FOUND,
                        "No subscription is assigned to this company"));
    }

    @Override
    @Transactional(readOnly = true)
    public void assertSubscriptionActive(UUID tenantId) {
        TenantSubscriptionEntity sub = subscriptionRepository.findById(tenantId).orElse(null);
        throwIfNotUsable(sub, Instant.now());
    }

    private void throwIfNotUsable(TenantSubscriptionEntity sub, Instant now) {
        Usability u = evaluateUsability(sub, now);
        switch (u) {
            case NOT_FOUND -> throw new BusinessRuleException(ERR_SUBSCRIPTION_NOT_FOUND,
                    "No subscription is assigned to this company");
            case SUSPENDED -> throw new BusinessRuleException(ERR_SUBSCRIPTION_SUSPENDED,
                    "Subscription is suspended. Contact platform support to restore access.");
            case EXPIRED -> throw new BusinessRuleException(ERR_SUBSCRIPTION_EXPIRED,
                    "Subscription has expired. Renew to continue creating records.");
            case INACTIVE -> throw new BusinessRuleException(ERR_SUBSCRIPTION_INACTIVE,
                    "Subscription is cancelled. Reactivate to continue.");
            case BILLING_RESTRICTED -> throw new BusinessRuleException(ERR_SUBSCRIPTION_BILLING_RESTRICTED,
                    "Payment is past due. Update billing details to restore full access.");
            case PLAN_INVALID -> throw new BusinessRuleException(ERR_SUBSCRIPTION_PLAN_INVALID,
                    "Subscription plan configuration is invalid.");
            default -> { }
        }
    }

    // ------------------------------------------------------------------
    // Feature entitlements
    // ------------------------------------------------------------------

    @Override
    @Transactional(readOnly = true)
    public void assertFeatureEnabled(UUID tenantId, String featureKey) {
        if (!isFeatureEntitled(tenantId, featureKey)) {
            throw new BusinessRuleException(ERR_SUBSCRIPTION_FEATURE_NOT_INCLUDED,
                    "Feature '" + featureKey + "' is not included in the current subscription plan");
        }
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isFeatureEntitled(UUID tenantId, String featureKey) {
        if (featureKey == null || featureKey.isBlank()) return false;
        String key = featureKey.trim().toUpperCase();
        TenantSubscriptionEntity sub = subscriptionRepository.findById(tenantId).orElse(null);
        if (evaluateUsability(sub, Instant.now()) != Usability.USABLE) return false;
        if (sub.getPlanId() == null) return false;

        // Plan entitlement gate: the feature must be explicitly mapped to the plan.
        if (!planFeatureRepository.existsByPlanIdAndFeatureKey(sub.getPlanId(), key)) return false;

        // Platform policy gate: globally disabled or retired features stay off.
        PlatformFeatureEntity platform = platformFeatureRepository.findById(key).orElse(null);
        if (platform == null || !platform.isGloballyEnabled()
                || "DISABLED".equalsIgnoreCase(platform.getStatus())) return false;

        // Tenant override: may restrict but can never grant beyond the plan.
        TenantFeatureEntity override = tenantFeatureRepository.findByTenantId(tenantId).stream()
                .filter(tf -> key.equals(tf.getFeatureKey()))
                .findFirst().orElse(null);
        if (override != null) {
            if (!override.isEnabled()) return false;
            if ("DISABLED".equalsIgnoreCase(override.getAvailabilityStatus())) return false;
            Instant now = Instant.now();
            if (override.getEffectiveFrom() != null && override.getEffectiveFrom().isAfter(now)) return false;
            if (override.getEffectiveUntil() != null && override.getEffectiveUntil().isBefore(now)) return false;
        }
        return true;
    }

    // ------------------------------------------------------------------
    // Quota enforcement
    // ------------------------------------------------------------------

    @Override
    @Transactional
    public void assertWithinQuota(UUID tenantId, String quotaCode, int quantity) {
        consumeQuotaInternal(tenantId, quotaCode, quantity, null, null, null, false);
    }

    @Override
    @Transactional
    public UUID consumeQuota(UUID tenantId, String quotaCode, String idempotencyKey, String resourceType) {
        return consumeQuotaInternal(tenantId, quotaCode, 1, idempotencyKey, resourceType, null, true);
    }

    /**
     * Core quota check. When {@code recordReservation} is true a CONSUMED
     * reservation row is written for audit/idempotency; the pessimistic lock on
     * the subscription row serializes the check+insert so concurrent requests
     * cannot exceed the hard limit.
     */
    private UUID consumeQuotaInternal(
            UUID tenantId, String quotaCode, int quantity,
            String idempotencyKey, String resourceType, UUID resourceId,
            boolean recordReservation
    ) {
        if (quotaCode == null || quotaCode.isBlank()) {
            throw new IllegalArgumentException("quotaCode is required");
        }
        String code = quotaCode.trim().toUpperCase();
        if (quantity <= 0) throw new IllegalArgumentException("quantity must be positive");

        // Pessimistic lock: serializes all entitlement writes for this tenant.
        TenantSubscriptionEntity sub = subscriptionRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new BusinessRuleException(ERR_SUBSCRIPTION_NOT_FOUND,
                        "No subscription is assigned to this company"));
        throwIfNotUsable(sub, Instant.now());

        if (sub.getPlanId() == null) {
            throw new BusinessRuleException(ERR_SUBSCRIPTION_PLAN_INVALID,
                    "Subscription has no assigned plan");
        }

        SubscriptionPlanQuotaEntity quota = planQuotaRepository.findByPlanId(sub.getPlanId()).stream()
                .filter(q -> code.equals(q.getQuotaCode()))
                .findFirst().orElse(null);

        // Not configured for this plan -> not metered.
        if (quota == null) return null;
        // Configured with NULL limit -> unlimited.
        if (quota.getQuotaLimit() == null) return null;

        // Idempotent retry: return the existing reservation without re-consuming.
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            Optional<QuotaReservationEntity> existing = reservationRepository
                    .findByTenantIdAndQuotaCodeAndIdempotencyKey(tenantId, code, idempotencyKey);
            if (existing.isPresent()) {
                return recordReservation ? existing.get().getId() : null;
            }
        }

        long used = usageFor(code, tenantId);
        long limit = quota.getQuotaLimit();
        if (used + quantity > limit) {
            throw new BusinessRuleException(ERR_SUBSCRIPTION_QUOTA_EXCEEDED,
                    "Quota '" + code + "' exceeded: " + used + " of " + limit + " allowed");
        }

        if (!recordReservation) return null;

        QuotaReservationEntity reservation = new QuotaReservationEntity();
        reservation.setTenantId(tenantId);
        reservation.setQuotaCode(code);
        reservation.setQuantity(quantity);
        reservation.setStatus(QuotaReservationEntity.STATUS_CONSUMED);
        reservation.setIdempotencyKey(idempotencyKey);
        reservation.setResourceType(resourceType);
        reservation.setResourceId(resourceId);
        try {
            return reservationRepository.saveAndFlush(reservation).getId();
        } catch (DataIntegrityViolationException e) {
            // Concurrent retry hit the unique idempotency index; treat as success.
            return reservationRepository
                    .findByTenantIdAndQuotaCodeAndIdempotencyKey(tenantId, code, idempotencyKey)
                    .map(QuotaReservationEntity::getId)
                    .orElseThrow(() -> e);
        }
    }

    @Override
    @Transactional
    public void releaseQuota(UUID tenantId, UUID reservationId) {
        QuotaReservationEntity reservation = reservationRepository.findById(reservationId)
                .filter(r -> r.getTenantId().equals(tenantId))
                .orElseThrow(() -> new BusinessRuleException(ERR_SUBSCRIPTION_NOT_FOUND,
                        "Quota reservation not found"));
        if (!QuotaReservationEntity.STATUS_RELEASED.equals(reservation.getStatus())) {
            reservation.setStatus(QuotaReservationEntity.STATUS_RELEASED);
            reservationRepository.save(reservation);
        }
    }

    private long usageFor(String quotaCode, UUID tenantId) {
        return usageProviders.stream()
                .filter(p -> quotaCode.equals(p.quotaCode()))
                .mapToLong(p -> p.countUsage(tenantId))
                .sum();
    }

    // ------------------------------------------------------------------
    // Reporting
    // ------------------------------------------------------------------

    @Override
    @Transactional(readOnly = true)
    public EntitlementSnapshot getEntitlementSnapshot(UUID tenantId) {
        TenantSubscriptionEntity sub = subscriptionRepository.findById(tenantId).orElse(null);
        SubscriptionPlanEntity plan = sub != null && sub.getPlanId() != null
                ? planRepository.findById(sub.getPlanId()).orElse(null) : null;
        List<String> features = sub != null && sub.getPlanId() != null
                ? planFeatureRepository.findFeatureKeysByPlanId(sub.getPlanId()) : List.of();
        return new EntitlementSnapshot(
                tenantId,
                sub != null ? sub.getPlanCode() : null,
                plan != null ? plan.getName() : null,
                sub != null ? sub.getStatus() : null,
                sub != null ? sub.getTrialEnd() : null,
                sub != null ? sub.getBillingPeriodEnd() : null,
                features,
                buildQuotaUsage(sub, tenantId)
        );
    }

    @Override
    @Transactional(readOnly = true)
    public UsageSummary getUsageSummary(UUID tenantId) {
        TenantSubscriptionEntity sub = subscriptionRepository.findById(tenantId).orElse(null);
        return new UsageSummary(tenantId, sub != null ? sub.getPlanCode() : null,
                buildQuotaUsage(sub, tenantId));
    }

    private List<QuotaUsage> buildQuotaUsage(TenantSubscriptionEntity sub, UUID tenantId) {
        if (sub == null || sub.getPlanId() == null) return List.of();
        Map<String, SubscriptionPlanQuotaEntity> quotas = planQuotaRepository
                .findByPlanId(sub.getPlanId()).stream()
                .collect(Collectors.toMap(SubscriptionPlanQuotaEntity::getQuotaCode, Function.identity()));
        return quotas.values().stream()
                .sorted(Comparator.comparing(SubscriptionPlanQuotaEntity::getQuotaCode))
                .map(q -> toQuotaUsage(q, tenantId))
                .toList();
    }

    private QuotaUsage toQuotaUsage(SubscriptionPlanQuotaEntity q, UUID tenantId) {
        long used = usageFor(q.getQuotaCode(), tenantId);
        Long limit = q.getQuotaLimit();
        boolean unlimited = limit == null;
        Long remaining = unlimited ? null : Math.max(0, limit - used);
        return new QuotaUsage(q.getQuotaCode(), limit, used, remaining, unlimited, true);
    }
}
