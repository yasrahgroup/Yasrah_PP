package com.project.modules.subscriptionmanagement.application.service;

import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionEntity;
import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionHistoryEntity;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.TenantSubscriptionHistoryRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.TenantSubscriptionRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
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
    private final SubscriptionPlanRepository planRepository;
    private final FeatureAccessService featureAccessService;
    private final TenantSubscriptionHistoryRepository historyRepository;

    public SubscriptionValidationService(
            TenantSubscriptionRepository subscriptionRepository,
            SubscriptionPlanRepository planRepository
    ) {
        this(subscriptionRepository, planRepository, (FeatureAccessService) null, (TenantSubscriptionHistoryRepository) null);
    }

    @Autowired
    public SubscriptionValidationService(
            TenantSubscriptionRepository subscriptionRepository,
            SubscriptionPlanRepository planRepository,
            ObjectProvider<FeatureAccessService> featureAccessServiceProvider,
            ObjectProvider<TenantSubscriptionHistoryRepository> historyRepositoryProvider
    ) {
        this(
                subscriptionRepository,
                planRepository,
                featureAccessServiceProvider != null ? featureAccessServiceProvider.getIfAvailable() : null,
                historyRepositoryProvider != null ? historyRepositoryProvider.getIfAvailable() : null
        );
    }

    public SubscriptionValidationService(
            TenantSubscriptionRepository subscriptionRepository,
            SubscriptionPlanRepository planRepository,
            FeatureAccessService featureAccessService,
            TenantSubscriptionHistoryRepository historyRepository
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.planRepository = planRepository;
        this.featureAccessService = featureAccessService;
        this.historyRepository = historyRepository;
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
        String prevStatus = creating ? null : existing.get().getStatus();
        String prevPlan = creating ? null : existing.get().getPlanCode();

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
            if ("TRIAL".equals(entity.getStatus())) {
                entity.setTrialEnd(req.validUntil());
            } else {
                entity.setBillingPeriodEnd(req.validUntil());
                entity.setRenewalDate(req.validUntil());
            }
        }
        if (req.billingCycle() != null && !req.billingCycle().isBlank()) {
            entity.setBillingCycle(req.billingCycle().trim().toUpperCase());
        }
        if (req.monthlyPrice() != null && req.monthlyPrice().compareTo(BigDecimal.ZERO) >= 0) {
            entity.setMonthlyPrice(req.monthlyPrice());
            entity.setPriceAmount(req.monthlyPrice());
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

        TenantSubscriptionEntity saved = subscriptionRepository.saveAndFlush(entity);
        if (historyRepository != null) {
            TenantSubscriptionHistoryEntity history = new TenantSubscriptionHistoryEntity();
            history.setTenantId(tenantId);
            history.setPlanId(saved.getPlanId());
            history.setFromStatus(prevStatus);
            history.setToStatus(saved.getStatus());
            history.setFromPlanCode(prevPlan);
            history.setToPlanCode(saved.getPlanCode());
            history.setChangedByUsername("platform-admin");
            history.setReason(req.notes() != null && !req.notes().isBlank()
                    ? req.notes()
                    : (creating ? "Subscription created via admin upsert" : "Subscription updated via admin upsert"));
            historyRepository.save(history);
        }
        if (featureAccessService != null) {
            featureAccessService.invalidateCache(tenantId);
        }
        return toView(saved);
    }

    @Transactional(readOnly = true)
    public boolean isActive() {
        UUID tenantId = TenantContext.requireTenantId();
        return subscriptionRepository.findById(tenantId)
                .map(e -> isCurrentlyActive(e, Instant.now()))
                .orElse(false);
    }

    /**
     * Read-only entitlement check. A tenant without a subscription cannot add users.
     */
    @Transactional(readOnly = true)
    public boolean canAddUser(UUID tenantId, long currentActiveUsers) {
        return subscriptionRepository.findById(tenantId)
                .map(e -> isCurrentlyActive(e, Instant.now()) && currentActiveUsers < e.getMaxUsers())
                .orElse(false);
    }

    /**
     * Evaluates whether a tenant subscription permits operational access.
     * Matches {@link EntitlementService} semantics so TRIAL tenants before trialEnd
     * and ACTIVE tenants within billing window (+ grace) are allowed, while
     * PAST_DUE, SUSPENDED, EXPIRED, CANCELLED, and missing subscriptions fail closed.
     */
    boolean isCurrentlyActive(TenantSubscriptionEntity entity, Instant now) {
        if (entity == null || entity.getStatus() == null) {
            return false;
        }
        return switch (entity.getStatus()) {
            case "TRIAL" -> {
                Instant trialDeadline = entity.getTrialEnd() != null ? entity.getTrialEnd() : entity.getValidUntil();
                yield trialDeadline == null || trialDeadline.isAfter(now);
            }
            case "ACTIVE" -> {
                Instant periodEnd = entity.getBillingPeriodEnd() != null ? entity.getBillingPeriodEnd() : entity.getValidUntil();
                yield periodEnd == null || !now.isAfter(periodEnd.plus(EntitlementService.BILLING_GRACE_DAYS, ChronoUnit.DAYS));
            }
            default -> false;
        };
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
