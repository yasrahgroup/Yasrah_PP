package com.project.modules.subscriptionmanagement.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Public port for the central subscription entitlement engine.
 *
 * All cross-module quota and feature enforcement must go through this API.
 * The tenant is always resolved server-side by callers via
 * {@link com.project.modules.tenancy.api.TenantContext}; implementations never
 * trust client-provided tenant, plan, role or quota data.
 */
public interface EntitlementPort {

    /** Business error codes thrown as {@code BusinessRuleException}. */
    String ERR_SUBSCRIPTION_NOT_FOUND = "SUBSCRIPTION_NOT_FOUND";
    String ERR_SUBSCRIPTION_INACTIVE = "SUBSCRIPTION_INACTIVE";
    String ERR_SUBSCRIPTION_EXPIRED = "SUBSCRIPTION_EXPIRED";
    String ERR_SUBSCRIPTION_SUSPENDED = "SUBSCRIPTION_SUSPENDED";
    String ERR_SUBSCRIPTION_FEATURE_NOT_INCLUDED = "SUBSCRIPTION_FEATURE_NOT_INCLUDED";
    String ERR_SUBSCRIPTION_QUOTA_EXCEEDED = "SUBSCRIPTION_QUOTA_EXCEEDED";
    String ERR_SUBSCRIPTION_BILLING_RESTRICTED = "SUBSCRIPTION_BILLING_RESTRICTED";
    String ERR_SUBSCRIPTION_PLAN_INVALID = "SUBSCRIPTION_PLAN_INVALID";

    /**
     * Throws when the tenant has no subscription in a usable lifecycle state.
     */
    void assertSubscriptionActive(UUID tenantId);

    /**
     * Throws when the feature is not included in the tenant's effective plan
     * entitlements or the subscription is not in a usable state.
     */
    void assertFeatureEnabled(UUID tenantId, String featureKey);

    /**
     * Non-throwing variant used by feature resolution. Returns true only when the
     * subscription is in a usable state AND the feature is entitled by the plan,
     * the platform registry and tenant overrides.
     */
    boolean isFeatureEntitled(UUID tenantId, String featureKey);

    /**
     * Throws {@code SUBSCRIPTION_QUOTA_EXCEEDED} when current authoritative usage
     * plus {@code quantity} exceeds the configured plan limit. Quotas that are
     * not configured for the plan, or configured with a NULL limit, are
     * unlimited and always pass.
     */
    void assertWithinQuota(UUID tenantId, String quotaCode, int quantity);

    /**
     * Atomically validates the quota and records a consumption reservation.
     * Must be called inside the same transaction as the business write so a
     * failed operation rolls the reservation back. Retries with the same
     * {@code idempotencyKey} return the existing reservation without consuming
     * quota twice.
     *
     * @return the reservation id
     */
    UUID consumeQuota(UUID tenantId, String quotaCode, String idempotencyKey, String resourceType);

    /**
     * Releases a previously recorded reservation (e.g. reserved capacity that was
     * never consumed). Usage derived from live records is released automatically
     * when the underlying resource is deleted.
     */
    void releaseQuota(UUID tenantId, UUID reservationId);

    /**
     * Full entitlement view: subscription state, plan, features and quotas.
     */
    EntitlementSnapshot getEntitlementSnapshot(UUID tenantId);

    /**
     * Per-quota usage summary for the tenant's current plan.
     */
    UsageSummary getUsageSummary(UUID tenantId);

    record QuotaUsage(String quotaCode, Long limit, long used, Long remaining, boolean unlimited, boolean configured) {}

    record EntitlementSnapshot(
            UUID tenantId,
            String planCode,
            String planName,
            String subscriptionStatus,
            Instant trialEnd,
            Instant billingPeriodEnd,
            List<String> entitledFeatures,
            List<QuotaUsage> quotas
    ) {}

    record UsageSummary(UUID tenantId, String planCode, List<QuotaUsage> quotas) {}
}
