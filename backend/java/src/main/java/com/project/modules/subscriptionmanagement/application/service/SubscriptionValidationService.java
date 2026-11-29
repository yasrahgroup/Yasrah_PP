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

    private static final Set<String> VALID_STATUSES = Set.of("ACTIVE", "PAST_DUE", "CANCELLED");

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

    public SubscriptionValidationService(TenantSubscriptionRepository subscriptionRepository) {
        this.subscriptionRepository = subscriptionRepository;
    }

    @Transactional
    public SubscriptionStatus getStatusForCurrentTenant() {
        UUID tenantId = TenantContext.currentOrDefault();
        return getOrCreate(tenantId);
    }

    @Transactional
    public SubscriptionStatus getOrCreate(UUID tenantId) {
        TenantSubscriptionEntity entity = subscriptionRepository.findById(tenantId)
                .orElseGet(() -> {
                    TenantSubscriptionEntity created = new TenantSubscriptionEntity();
                    created.setTenantId(tenantId);
                    created.setPlanCode("ENTERPRISE");
                    created.setStatus("ACTIVE");
                    created.setMaxUsers(250);
                    created.setBillingCycle("ANNUAL");
                    created.setMonthlyPrice(BigDecimal.ZERO);
                    created.setCurrency("AED");
                    created.setAutoRenew(true);
                    return subscriptionRepository.saveAndFlush(created);
                });
        return toView(entity);
    }

    @Transactional(readOnly = true)
    public List<SubscriptionStatus> listAll() {
        return subscriptionRepository.findAll().stream()
                .map(this::toView)
                .toList();
    }

    @Transactional
    public SubscriptionStatus upsertSubscription(UUID tenantId, UpsertSubscriptionRequest req) {
        TenantSubscriptionEntity entity = subscriptionRepository.findById(tenantId)
                .orElseGet(() -> {
                    TenantSubscriptionEntity created = new TenantSubscriptionEntity();
                    created.setTenantId(tenantId);
                    return created;
                });

        if (req.planCode() != null && !req.planCode().isBlank()) {
            entity.setPlanCode(req.planCode().trim().toUpperCase());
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

    @Transactional
    public boolean isActive() {
        SubscriptionStatus status = getStatusForCurrentTenant();
        if (!"ACTIVE".equals(status.status())) {
            return false;
        }
        return status.validUntil() == null || status.validUntil().isAfter(Instant.now());
    }

    @Transactional
    public boolean canAddUser(UUID tenantId, long currentActiveUsers) {
        SubscriptionStatus status = getOrCreate(tenantId);
        return "ACTIVE".equals(status.status())
                && (status.validUntil() == null || status.validUntil().isAfter(Instant.now()))
                && currentActiveUsers < status.maxUsers();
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
