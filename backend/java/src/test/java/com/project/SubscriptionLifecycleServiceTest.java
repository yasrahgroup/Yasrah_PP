package com.project;

import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService.CreateSubscriptionRequest;
import com.project.modules.subscriptionmanagement.domain.model.SubscriptionPlanEntity;
import com.project.modules.subscriptionmanagement.domain.model.SubscriptionPlanQuotaEntity;
import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionEntity;
import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionHistoryEntity;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SubscriptionLifecycleServiceTest {

    @Mock TenantSubscriptionRepository subscriptionRepository;
    @Mock SubscriptionPlanRepository planRepository;
    @Mock SubscriptionPlanQuotaRepository planQuotaRepository;
    @Mock TenantSubscriptionHistoryRepository historyRepository;
    @Mock FeatureAccessService featureAccessService;

    private SubscriptionLifecycleService service;
    private final UUID tenantId = UUID.randomUUID();
    private final UUID planId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new SubscriptionLifecycleService(subscriptionRepository, planRepository,
                planQuotaRepository, historyRepository, featureAccessService);
    }

    private SubscriptionPlanEntity starterPlan() {
        SubscriptionPlanEntity p = new SubscriptionPlanEntity();
        p.setId(planId);
        p.setPlanCode("STARTER");
        p.setName("Starter");
        p.setBillingCycle("MONTHLY");
        p.setCurrency("AED");
        p.setPrice(new BigDecimal("499.00"));
        p.setTrialEligible(true);
        p.setTrialDays(14);
        p.setStatus("ACTIVE");
        return p;
    }

    @Test
    void createSubscription_usesSelectedPlanAndSnapshotsPrice() {
        when(planRepository.findByPlanCodeIgnoreCase("STARTER")).thenReturn(Optional.of(starterPlan()));
        when(subscriptionRepository.existsById(tenantId)).thenReturn(false);
        when(planQuotaRepository.findByPlanId(planId)).thenReturn(List.of());
        when(subscriptionRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        TenantSubscriptionEntity sub = service.createSubscription(tenantId,
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, true, null, "onboarding"),
                UUID.randomUUID(), "admin");

        assertThat(sub.getPlanId()).isEqualTo(planId);
        assertThat(sub.getPlanCode()).isEqualTo("STARTER");
        assertThat(sub.getStatus()).isEqualTo("ACTIVE");
        assertThat(sub.getPriceAmount()).isEqualByComparingTo("499.00");
        assertThat(sub.getBillingPeriodEnd()).isAfter(Instant.now().plus(25, ChronoUnit.DAYS));
        verify(historyRepository).save(any(TenantSubscriptionHistoryEntity.class));
        verify(featureAccessService).invalidateCache(tenantId);
    }

    @Test
    void createSubscription_rejectsUnknownPlan() {
        when(planRepository.findByPlanCodeIgnoreCase("NOPE")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.createSubscription(tenantId,
                new CreateSubscriptionRequest("NOPE", "ACTIVE", false, null, null, null),
                null, "admin"))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("SUBSCRIPTION_PLAN_INVALID");
    }

    @Test
    void createSubscription_rejectsDuplicate() {
        when(planRepository.findByPlanCodeIgnoreCase("STARTER")).thenReturn(Optional.of(starterPlan()));
        when(subscriptionRepository.existsById(tenantId)).thenReturn(true);
        assertThatThrownBy(() -> service.createSubscription(tenantId,
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, null, null, null),
                null, "admin"))
                .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void createSubscription_trialOnlyWhenPlanEligible() {
        SubscriptionPlanEntity p = starterPlan();
        p.setTrialEligible(false);
        when(planRepository.findByPlanCodeIgnoreCase("STARTER")).thenReturn(Optional.of(p));
        when(subscriptionRepository.existsById(tenantId)).thenReturn(false);
        when(planQuotaRepository.findByPlanId(planId)).thenReturn(List.of());
        when(subscriptionRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        TenantSubscriptionEntity sub = service.createSubscription(tenantId,
                new CreateSubscriptionRequest("STARTER", "ACTIVE", true, null, null, null),
                null, "admin");
        assertThat(sub.getStatus()).isEqualTo("ACTIVE");
        assertThat(sub.getTrialEnd()).isNull();
    }

    @Test
    void transition_rejectsIllegalTransition() {
        TenantSubscriptionEntity sub = subscription("CANCELLED");
        when(subscriptionRepository.findByIdForUpdate(tenantId)).thenReturn(Optional.of(sub));
        assertThatThrownBy(() -> service.transition(tenantId, "SUSPENDED", null, "admin", null))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("Invalid subscription transition");
    }

    @Test
    void transition_cancelSetsCancelledAtAndRecordsHistory() {
        TenantSubscriptionEntity sub = subscription("ACTIVE");
        when(subscriptionRepository.findByIdForUpdate(tenantId)).thenReturn(Optional.of(sub));
        when(subscriptionRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        TenantSubscriptionEntity result = service.transition(tenantId, "CANCELLED", null, "admin", "customer request");
        assertThat(result.getStatus()).isEqualTo("CANCELLED");
        assertThat(result.getCancelledAt()).isNotNull();
        ArgumentCaptor<TenantSubscriptionHistoryEntity> captor = ArgumentCaptor.forClass(TenantSubscriptionHistoryEntity.class);
        verify(historyRepository).save(captor.capture());
        assertThat(captor.getValue().getFromStatus()).isEqualTo("ACTIVE");
        assertThat(captor.getValue().getToStatus()).isEqualTo("CANCELLED");
    }

    @Test
    void renew_advancesBillingPeriodAndActivates() {
        TenantSubscriptionEntity sub = subscription("PAST_DUE");
        sub.setPlanId(planId);
        sub.setBillingPeriodEnd(Instant.now().minus(1, ChronoUnit.DAYS));
        when(subscriptionRepository.findByIdForUpdate(tenantId)).thenReturn(Optional.of(sub));
        when(planRepository.findById(planId)).thenReturn(Optional.of(starterPlan()));
        when(subscriptionRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        TenantSubscriptionEntity result = service.renew(tenantId, null, "admin", "payment received");
        assertThat(result.getStatus()).isEqualTo("ACTIVE");
        assertThat(result.getBillingPeriodEnd()).isAfter(Instant.now().plus(25, ChronoUnit.DAYS));
    }

    @Test
    void changePlan_updatesPlanAndInvalidatesFeatureCache() {
        TenantSubscriptionEntity sub = subscription("ACTIVE");
        sub.setPlanId(UUID.randomUUID());
        sub.setPlanCode("STARTER");
        SubscriptionPlanEntity pro = starterPlan();
        pro.setId(UUID.randomUUID());
        pro.setPlanCode("PROFESSIONAL");
        pro.setPrice(new BigDecimal("1499.00"));
        when(subscriptionRepository.findByIdForUpdate(tenantId)).thenReturn(Optional.of(sub));
        when(planRepository.findByPlanCodeIgnoreCase("PROFESSIONAL")).thenReturn(Optional.of(pro));
        when(planQuotaRepository.findByPlanId(pro.getId())).thenReturn(List.of());
        when(subscriptionRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        TenantSubscriptionEntity result = service.changePlan(tenantId, "PROFESSIONAL", null, "admin", "upgrade");
        assertThat(result.getPlanCode()).isEqualTo("PROFESSIONAL");
        assertThat(result.getPriceAmount()).isEqualByComparingTo("1499.00");
        verify(featureAccessService).invalidateCache(tenantId);
    }

    private TenantSubscriptionEntity subscription(String status) {
        TenantSubscriptionEntity s = new TenantSubscriptionEntity();
        s.setTenantId(tenantId);
        s.setPlanId(planId);
        s.setPlanCode("STARTER");
        s.setStatus(status);
        s.setBillingPeriodEnd(Instant.now().plus(30, ChronoUnit.DAYS));
        return s;
    }
}
