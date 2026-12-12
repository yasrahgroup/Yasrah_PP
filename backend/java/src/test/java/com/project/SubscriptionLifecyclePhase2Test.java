package com.project;

import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.subscriptionmanagement.application.service.EntitlementService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionExpiryScheduler;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService;
import com.project.modules.subscriptionmanagement.domain.model.SubscriptionPlanEntity;
import com.project.modules.subscriptionmanagement.domain.model.TenantFeatureEntity;
import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionEntity;
import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionHistoryEntity;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanFeatureRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanQuotaRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.TenantFeatureRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.TenantSubscriptionHistoryRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.TenantSubscriptionRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SubscriptionLifecyclePhase2Test {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
    }

    @Test
    void previewPlanChangeCalculatesHalfPeriodUpgradeProration() {
        TenantSubscriptionRepository subRepo = mock(TenantSubscriptionRepository.class);
        SubscriptionPlanRepository planRepo = mock(SubscriptionPlanRepository.class);
        SubscriptionPlanQuotaRepository quotaRepo = mock(SubscriptionPlanQuotaRepository.class);
        TenantSubscriptionHistoryRepository historyRepo = mock(TenantSubscriptionHistoryRepository.class);
        FeatureAccessService featureAccessService = mock(FeatureAccessService.class);

        UUID tenantId = UUID.randomUUID();
        Instant now = Instant.now();
        TenantSubscriptionEntity sub = new TenantSubscriptionEntity();
        sub.setTenantId(tenantId);
        sub.setPlanCode("STARTER");
        sub.setStatus("ACTIVE");
        sub.setBillingCycle("MONTHLY");
        sub.setMonthlyPrice(new BigDecimal("100.00"));
        sub.setBillingPeriodStart(now.minus(15, ChronoUnit.DAYS));
        sub.setBillingPeriodEnd(now.plus(15, ChronoUnit.DAYS));

        SubscriptionPlanEntity targetPlan = new SubscriptionPlanEntity();
        targetPlan.setId(UUID.randomUUID());
        targetPlan.setPlanCode("ENTERPRISE");
        targetPlan.setStatus("ACTIVE");
        targetPlan.setCurrency("AED");
        targetPlan.setPrice(new BigDecimal("300.00"));

        when(subRepo.findById(tenantId)).thenReturn(Optional.of(sub));
        when(planRepo.findByPlanCodeIgnoreCase("ENTERPRISE")).thenReturn(Optional.of(targetPlan));

        SubscriptionLifecycleService service = new SubscriptionLifecycleService(
                subRepo, planRepo, quotaRepo, historyRepo, featureAccessService
        );

        SubscriptionLifecycleService.ProrationPreview preview = service.previewPlanChange(tenantId, "ENTERPRISE");

        assertEquals("STARTER", preview.currentPlanCode());
        assertEquals("ENTERPRISE", preview.targetPlanCode());
        assertEquals(30L, preview.totalPeriodDays());
        assertTrue(preview.remainingDays() >= 14L && preview.remainingDays() <= 15L);
        assertTrue(preview.netAmountDue().compareTo(BigDecimal.ZERO) > 0);
    }

    @Test
    void getBillingHistoryMapsLifecycleEventsAndZeroesCancelledCharges() {
        TenantSubscriptionRepository subRepo = mock(TenantSubscriptionRepository.class);
        SubscriptionPlanRepository planRepo = mock(SubscriptionPlanRepository.class);
        SubscriptionPlanQuotaRepository quotaRepo = mock(SubscriptionPlanQuotaRepository.class);
        TenantSubscriptionHistoryRepository historyRepo = mock(TenantSubscriptionHistoryRepository.class);
        FeatureAccessService featureAccessService = mock(FeatureAccessService.class);

        UUID tenantId = UUID.randomUUID();
        TenantSubscriptionEntity sub = new TenantSubscriptionEntity();
        sub.setTenantId(tenantId);
        sub.setCurrency("AED");
        sub.setBillingCycle("MONTHLY");

        SubscriptionPlanEntity plan = new SubscriptionPlanEntity();
        plan.setPlanCode("PRO");
        plan.setPrice(new BigDecimal("250.00"));
        plan.setCurrency("AED");
        plan.setBillingCycle("MONTHLY");

        TenantSubscriptionHistoryEntity h1 = new TenantSubscriptionHistoryEntity();
        h1.setId(UUID.randomUUID());
        h1.setTenantId(tenantId);
        h1.setToPlanCode("PRO");
        h1.setToStatus("ACTIVE");
        h1.setReason("Initial activation");

        TenantSubscriptionHistoryEntity h2 = new TenantSubscriptionHistoryEntity();
        h2.setId(UUID.randomUUID());
        h2.setTenantId(tenantId);
        h2.setFromStatus("ACTIVE");
        h2.setToStatus("CANCELLED");
        h2.setToPlanCode("PRO");
        h2.setReason("Customer cancelled");

        when(subRepo.findById(tenantId)).thenReturn(Optional.of(sub));
        when(planRepo.findAll()).thenReturn(List.of(plan));
        when(historyRepo.findByTenantIdOrderByCreatedAtDesc(tenantId)).thenReturn(List.of(h2, h1));

        SubscriptionLifecycleService service = new SubscriptionLifecycleService(
                subRepo, planRepo, quotaRepo, historyRepo, featureAccessService
        );

        List<SubscriptionLifecycleService.BillingHistoryEntry> entries = service.getBillingHistory(tenantId);
        assertEquals(2, entries.size());
        assertEquals(BigDecimal.ZERO, entries.get(0).amount());
        assertEquals("CANCELLED", entries.get(0).eventType());
        assertEquals(new BigDecimal("250.00"), entries.get(1).amount());
        assertEquals("PROVISION", entries.get(1).eventType());
    }

    @Test
    void expirySchedulerTransitionsExpiredTrialsOnly() {
        TenantSubscriptionRepository subRepo = mock(TenantSubscriptionRepository.class);
        EntitlementService entitlementService = mock(EntitlementService.class);
        SubscriptionLifecycleService lifecycleService = mock(SubscriptionLifecycleService.class);

        UUID expiredTenant = UUID.randomUUID();
        UUID activeTenant = UUID.randomUUID();

        TenantSubscriptionEntity expiredTrial = new TenantSubscriptionEntity();
        expiredTrial.setTenantId(expiredTenant);
        expiredTrial.setStatus("TRIAL");

        TenantSubscriptionEntity activeSub = new TenantSubscriptionEntity();
        activeSub.setTenantId(activeTenant);
        activeSub.setStatus("ACTIVE");

        when(subRepo.findAll()).thenReturn(List.of(expiredTrial, activeSub));
        when(entitlementService.evaluateUsability(eq(expiredTrial), any(Instant.class)))
                .thenReturn(EntitlementService.Usability.EXPIRED);
        when(entitlementService.evaluateUsability(eq(activeSub), any(Instant.class)))
                .thenReturn(EntitlementService.Usability.USABLE);

        SubscriptionExpiryScheduler scheduler = new SubscriptionExpiryScheduler(
                subRepo, entitlementService, lifecycleService
        );
        scheduler.enforceExpiredSubscriptions();

        verify(lifecycleService).transition(
                eq(expiredTenant),
                eq("EXPIRED"),
                eq(null),
                eq("system-scheduler"),
                any(String.class)
        );
        verify(lifecycleService, never()).transition(eq(activeTenant), any(), any(), any(), any());
    }

    @Test
    void changePlanUpdatesTenantFeatureOverridesAndCancellationDisablesThem() {
        TenantSubscriptionRepository subRepo = mock(TenantSubscriptionRepository.class);
        SubscriptionPlanRepository planRepo = mock(SubscriptionPlanRepository.class);
        SubscriptionPlanQuotaRepository quotaRepo = mock(SubscriptionPlanQuotaRepository.class);
        TenantSubscriptionHistoryRepository historyRepo = mock(TenantSubscriptionHistoryRepository.class);
        FeatureAccessService featureAccessService = mock(FeatureAccessService.class);
        SubscriptionPlanFeatureRepository planFeatureRepo = mock(SubscriptionPlanFeatureRepository.class);
        TenantFeatureRepository tenantFeatureRepo = mock(TenantFeatureRepository.class);

        UUID tenantId = UUID.randomUUID();
        UUID oldPlanId = UUID.randomUUID();
        UUID newPlanId = UUID.randomUUID();

        TenantSubscriptionEntity sub = new TenantSubscriptionEntity();
        sub.setTenantId(tenantId);
        sub.setPlanId(oldPlanId);
        sub.setPlanCode("STARTER");
        sub.setStatus("ACTIVE");

        SubscriptionPlanEntity newPlan = new SubscriptionPlanEntity();
        newPlan.setId(newPlanId);
        newPlan.setPlanCode("PRO");
        newPlan.setStatus("ACTIVE");
        newPlan.setCurrency("AED");
        newPlan.setPrice(new BigDecimal("250.00"));
        newPlan.setBillingCycle("MONTHLY");

        TenantFeatureEntity oldOnlyFeature = new TenantFeatureEntity();
        oldOnlyFeature.setTenantId(tenantId);
        oldOnlyFeature.setFeatureKey("legacy_feature");
        oldOnlyFeature.setEnabled(true);

        when(subRepo.findByIdForUpdate(tenantId)).thenReturn(Optional.of(sub));
        when(planRepo.findByPlanCodeIgnoreCase("PRO")).thenReturn(Optional.of(newPlan));
        when(planQuotaRepositoryOrEmpty(quotaRepo, newPlanId)).thenReturn(List.of());
        when(planFeatureRepo.findFeatureKeysByPlanId(oldPlanId)).thenReturn(List.of("legacy_feature", "core_erp"));
        when(planFeatureRepo.findFeatureKeysByPlanId(newPlanId)).thenReturn(List.of("core_erp", "advanced_mes"));
        when(tenantFeatureRepo.findByTenantIdAndFeatureKey(tenantId, "legacy_feature"))
                .thenReturn(Optional.of(oldOnlyFeature));
        when(tenantFeatureRepo.findByTenantIdAndFeatureKey(tenantId, "core_erp"))
                .thenReturn(Optional.empty());
        when(tenantFeatureRepo.findByTenantIdAndFeatureKey(tenantId, "advanced_mes"))
                .thenReturn(Optional.empty());
        when(subRepo.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(tenantFeatureRepo.findByTenantId(tenantId)).thenReturn(List.of(oldOnlyFeature));

        SubscriptionLifecycleService service = new SubscriptionLifecycleService(
                subRepo, planRepo, quotaRepo, historyRepo, featureAccessService, planFeatureRepo, tenantFeatureRepo
        );

        service.changePlan(tenantId, "PRO", UUID.randomUUID(), "admin", "Upgrade to PRO");
        assertEquals("EXPIRED", oldOnlyFeature.getAvailabilityStatus());
        assertEquals(false, oldOnlyFeature.isEnabled());

        service.transition(tenantId, "CANCELLED", UUID.randomUUID(), "admin", "Customer churn");
        assertEquals("CANCELLED", oldOnlyFeature.getAvailabilityStatus());
        assertEquals(false, oldOnlyFeature.isEnabled());
    }

    private List<com.project.modules.subscriptionmanagement.domain.model.SubscriptionPlanQuotaEntity> planQuotaRepositoryOrEmpty(
            SubscriptionPlanQuotaRepository repo, UUID planId
    ) {
        return repo.findByPlanId(planId);
    }
}
