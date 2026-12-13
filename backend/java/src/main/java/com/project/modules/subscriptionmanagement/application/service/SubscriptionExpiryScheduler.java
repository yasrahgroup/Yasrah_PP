package com.project.modules.subscriptionmanagement.application.service;

import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionEntity;
import com.project.modules.subscriptionmanagement.infrastructure.repository.TenantSubscriptionRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.Set;

/**
 * Periodically transitions expired TRIAL, ACTIVE (past billing + grace), and PAST_DUE
 * subscriptions to EXPIRED so entitlement state stays authoritative even without traffic.
 */
@Component
public class SubscriptionExpiryScheduler {

    private static final Logger log = LoggerFactory.getLogger(SubscriptionExpiryScheduler.class);
    private static final Set<String> EXPIRABLE_STATUSES = Set.of("TRIAL", "ACTIVE", "PAST_DUE");

    private final TenantSubscriptionRepository subscriptionRepository;
    private final EntitlementService entitlementService;
    private final SubscriptionLifecycleService lifecycleService;
    private final RecurringBillingAndDunningService recurringBillingService;

    public SubscriptionExpiryScheduler(
            TenantSubscriptionRepository subscriptionRepository,
            EntitlementService entitlementService,
            SubscriptionLifecycleService lifecycleService,
            org.springframework.beans.factory.ObjectProvider<RecurringBillingAndDunningService> recurringProvider
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.entitlementService = entitlementService;
        this.lifecycleService = lifecycleService;
        this.recurringBillingService = recurringProvider != null ? recurringProvider.getIfAvailable() : null;
    }

    @Scheduled(fixedDelayString = "${app.subscription-expiry-check-ms:3600000}")
    public void enforceExpiredSubscriptions() {
        Instant now = Instant.now();
        if (recurringBillingService != null) {
            try {
                recurringBillingService.runBillingCycle(now, null, "system-scheduler");
            } catch (Exception ex) {
                log.warn("Recurring billing sweep encountered an error: {}", ex.getMessage());
            }
        }
        List<TenantSubscriptionEntity> all = subscriptionRepository.findAll();
        for (TenantSubscriptionEntity sub : all) {
            if (sub.getTenantId() == null || !EXPIRABLE_STATUSES.contains(sub.getStatus())) {
                continue;
            }
            if (entitlementService.evaluateUsability(sub, now) == EntitlementService.Usability.EXPIRED) {
                TenantContext.setTenantId(sub.getTenantId());
                try {
                    lifecycleService.transition(
                            sub.getTenantId(),
                            "EXPIRED",
                            null,
                            "system-scheduler",
                            "Subscription trial or billing grace period expired"
                    );
                } catch (Exception ex) {
                    log.warn("Failed to expire subscription for tenant {}: {}", sub.getTenantId(), ex.getMessage());
                } finally {
                    TenantContext.clear();
                }
            }
        }
    }
}
