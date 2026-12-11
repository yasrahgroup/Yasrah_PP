package com.project.modules.subscriptionmanagement.api;

import java.util.UUID;

/**
 * SPI implemented by each module that owns a quota-metered resource.
 * Implementations must return an authoritative, tenant-scoped count of live
 * (non-deleted, billable) records. The entitlement engine combines these counts
 * with pessimistic subscription locking to enforce hard limits atomically.
 */
public interface QuotaUsageProvider {

    /** Stable quota code matching subscription_plan_quotas.quota_code. */
    String quotaCode();

    /** Authoritative count of currently consumed units for the tenant. */
    long countUsage(UUID tenantId);
}
