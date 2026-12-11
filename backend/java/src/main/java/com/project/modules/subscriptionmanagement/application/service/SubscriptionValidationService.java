package com.project.modules.subscriptionmanagement.application.service;

import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionEntity;
import com.project.modules.subscriptionmanagement.infrastructure.repository.TenantSubscriptionRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Persists and validates tenant subscription plans and entitlements in PostgreSQL.
 */
@Service
public class SubscriptionValidationService {

    private static final Set<String> VALID_STATUSES = Set.of(
            "TRIAL", "ACTIVE", "PAST_DUE", "SUSPENDED", "EXPIRED", "CANCELLED");
    /** Returned for a tenant that has no subscription record yet. Never persisted. */
    public static final String STATUS_NONE = "NONE";

    public record SubscriptionStatus(
            UUID tenantId,
            String planCode,
            String status,
            int maxUsers,
            Instant validUntil,
            String billingCycle,
            BigDecimal monthlyPrice,
            String currency,
            boolean autoRenew,
            String notes,
            Instant updatedAt
    ) {}

    public record UpsertSubscriptionRequest(
            String planCode,
            String status,
            Integer maxUsers,
            Instant validUntil,
            String billingCycle,
            BigDecimal monthlyPrice,
            String currency,
            Boolean autoRenew,
            String notes
    ) {}

    private final TenantSubscriptionRepository subscriptionRepository;
    private final com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanRepository planRepository;

    public SubscriptionValidationService(
            TenantSubscriptionRepository subscriptionRepository,
            com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanRepository planRepository
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.planRepository = planRepository;
    }

    /**
     * Read-only lookup. A GET must never create or activate a subscription.
     */
    @Transactional(readOnly = true)
    public SubscriptionStatus getStatusForCurrentTenant() {
        UUID tenantId = TenantContext.requireTenantId();
        return getForTenant(tenantId);
    }

    /**
     * Read-only lookup. Returns {@link #STATUS_NONE} when the tenant has no subscription.
     */
    @Transactional(readOnly = true)
    public SubscriptionStatus getForTenant(UUID tenantId) {
        return subscriptionRepository.findById(tenantId)
                .map(this::toView)
                .orElseGet(() -> missingStatus(tenantId));
    }

    @Transactional(readOnly = true)
    public List<SubscriptionStatus> listAll() {
        return subscriptionRepository.findAll().stream()
                .map(this::toView)
                .toList();
    }

    @Transactional
    public SubscriptionStatus upsertSubscription(UUID tenantId, UpsertSubscriptionRequest req) {
        var existing = subscriptionRepository.findById(tenantId);
        boolean creating = existing.isEmpty();

        TenantSubscriptionEntity entity;
        if (creating) {
            if (req.planCode() == null || req.planCode().isBlank()) {
                throw new IllegalArgumentException("planCode is required when creating a subscription");
            }
            if (req.status() == null || req.status().isBlank()) {
                throw new IllegalArgumentException("status is required when creating a subscription");
            }
            entity = new TenantSubscriptionEntity();
            entity.setTenantId(tenantId);
            // Explicit, minimal defaults. Never grant a free ACTIVE Enterprise plan implicitly.
            entity.setMaxUsers(1);
            entity.setBillingCycle("MONTHLY");
            entity.setMonthlyPrice(BigDecimal.ZERO);
            entity.setCurrency("AED");
            entity.setAutoRenew(false);
        } else {
            entity = existing.get();
        }

        if (req.planCode() != null && !req.planCode().isBlank()) {
            String code = req.planCode().trim().toUpperCase();
            entity.setPlanCode(code);
            // Keep the authoritative plan reference in sync so plan quotas and
            // feature entitlements continue to resolve.
            planRepository.findByPlanCodeIgnoreCase(code)
                    .ifPresent(p -> entity.setPlanId(p.getId()));
        }
        if (req.status() != null && !req.status().isBlank()) {
            String normalized = req.status().trim().toUpperCase();
            if (!VALID_STATUSES.contains(normalized)) {
                throw new IllegalArgumentException("Invalid subscription status: " + normalized);
            }
            entity.setStatus(normalized);
        }
        if (req.maxUsers() != null && req.maxUsers() > 0) {
            entity.setMaxUsers(req.maxUsers());
        }
        if (req.validUntil() != null) {
            entity.setValidUntil(req.validUntil());
        }
        if (req.billingCycle() != null && !req.billingCycle().isBlank()) {
            entity.setBillingCycle(req.billingCycle().trim().toUpperCase());
        }
        if (req.monthlyPrice() != null && req.monthlyPrice().compareTo(BigDecimal.ZERO) >= 0) {
            entity.setMonthlyPrice(req.monthlyPrice());
        }
        if (req.currency() != null && !req.currency().isBlank()) {
            entity.setCurrency(req.currency().trim().toUpperCase());
        }
        if (req.autoRenew() != null) {
            entity.setAutoRenew(req.autoRenew());
        }
        if (req.notes() != null) {
            entity.setNotes(req.notes());
        }

        return toView(subscriptionRepository.saveAndFlush(entity));
    }

    @Transactional(readOnly = true)
    public boolean isActive() {
        SubscriptionStatus status = getStatusForCurrentTenant();
        return isCurrentlyActive(status);
    }

    /**
     * Read-only entitlement check. A tenant without a subscription cannot add users.
     */
    @Transactional(readOnly = true)
    public boolean canAddUser(UUID tenantId, long currentActiveUsers) {
        SubscriptionStatus status = getForTenant(tenantId);
        return isCurrentlyActive(status) && currentActiveUsers < status.maxUsers();
    }

    private boolean isCurrentlyActive(SubscriptionStatus status) {
        return "ACTIVE".equals(status.status())
                && (status.validUntil() == null || status.validUntil().isAfter(Instant.now()));
    }

    private SubscriptionStatus missingStatus(UUID tenantId) {
        return new SubscriptionStatus(
                tenantId,
                STATUS_NONE,
                STATUS_NONE,
                0,
                null,
                null,
                BigDecimal.ZERO,
                null,
                false,
                null,
                null
        );
    }

    private SubscriptionStatus toView(TenantSubscriptionEntity e) {
        return new SubscriptionStatus(
                e.getTenantId(),
                e.getPlanCode(),
                e.getStatus(),
                e.getMaxUsers(),
                e.getValidUntil(),
                e.getBillingCycle(),
                e.getMonthlyPrice(),
                e.getCurrency(),
                e.isAutoRenew(),
                e.getNotes(),
                e.getUpdatedAt()
        );
    }
}
