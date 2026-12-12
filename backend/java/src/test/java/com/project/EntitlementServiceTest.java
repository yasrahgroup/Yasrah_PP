package com.project;

import com.project.modules.featuremanagement.domain.model.PlatformFeatureEntity;
import com.project.modules.featuremanagement.domain.model.TenantFeatureEntity;
import com.project.modules.featuremanagement.infrastructure.repository.PlatformFeatureRepository;
import com.project.modules.featuremanagement.infrastructure.repository.TenantFeatureRepository;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.subscriptionmanagement.api.QuotaUsageProvider;
import com.project.modules.subscriptionmanagement.application.service.EntitlementService;
import com.project.modules.subscriptionmanagement.domain.model.*;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EntitlementServiceTest {

    @Mock TenantSubscriptionRepository subscriptionRepository;
    @Mock SubscriptionPlanRepository planRepository;
    @Mock SubscriptionPlanFeatureRepository planFeatureRepository;
    @Mock SubscriptionPlanQuotaRepository planQuotaRepository;
    @Mock QuotaReservationRepository reservationRepository;
    @Mock PlatformFeatureRepository platformFeatureRepository;
    @Mock TenantFeatureRepository tenantFeatureRepository;

    private EntitlementService service;
    private final UUID tenantId = UUID.randomUUID();
    private final UUID planId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        QuotaUsageProvider usersProvider = mock(QuotaUsageProvider.class);
        lenient().when(usersProvider.quotaCode()).thenReturn("USERS");
        service = new EntitlementService(subscriptionRepository, planRepository, planFeatureRepository,
                planQuotaRepository, reservationRepository, platformFeatureRepository,
                tenantFeatureRepository, List.of(usersProvider));
    }

    private TenantSubscriptionEntity activeSub() {
        TenantSubscriptionEntity s = new TenantSubscriptionEntity();
        s.setTenantId(tenantId);
        s.setPlanId(planId);
        s.setPlanCode("STARTER");
        s.setStatus("ACTIVE");
        s.setBillingPeriodEnd(Instant.now().plus(30, ChronoUnit.DAYS));
        return s;
    }

    private void stubActiveSubscription() {
        TenantSubscriptionEntity sub = activeSub();
        lenient().when(subscriptionRepository.findById(tenantId)).thenReturn(Optional.of(sub));
        lenient().when(subscriptionRepository.findByIdForUpdate(tenantId)).thenReturn(Optional.of(sub));
    }

    // ---------------- assertSubscriptionActive ----------------

    @Test
    void assertSubscriptionActive_failsWhenMissing() {
        when(subscriptionRepository.findById(tenantId)).thenReturn(Optional.empty());
        BusinessRuleException ex = catchThrowableOfType(
                () -> service.assertSubscriptionActive(tenantId), BusinessRuleException.class);
        assertThat(ex.getCode()).isEqualTo("SUBSCRIPTION_NOT_FOUND");
    }

    @Test
    void assertSubscriptionActive_failsWhenSuspended() {
        TenantSubscriptionEntity s = activeSub();
        s.setStatus("SUSPENDED");
        when(subscriptionRepository.findById(tenantId)).thenReturn(Optional.of(s));
        BusinessRuleException ex = catchThrowableOfType(
                () -> service.assertSubscriptionActive(tenantId), BusinessRuleException.class);
        assertThat(ex.getCode()).isEqualTo("SUBSCRIPTION_SUSPENDED");
    }

    @Test
    void assertSubscriptionActive_failsWhenExpired() {
        TenantSubscriptionEntity s = activeSub();
        s.setStatus("EXPIRED");
        when(subscriptionRepository.findById(tenantId)).thenReturn(Optional.of(s));
        BusinessRuleException ex = catchThrowableOfType(
                () -> service.assertSubscriptionActive(tenantId), BusinessRuleException.class);
        assertThat(ex.getCode()).isEqualTo("SUBSCRIPTION_EXPIRED");
    }

    @Test
    void assertSubscriptionActive_failsWhenCancelled() {
        TenantSubscriptionEntity s = activeSub();
        s.setStatus("CANCELLED");
        when(subscriptionRepository.findById(tenantId)).thenReturn(Optional.of(s));
        BusinessRuleException ex = catchThrowableOfType(
                () -> service.assertSubscriptionActive(tenantId), BusinessRuleException.class);
        assertThat(ex.getCode()).isEqualTo("SUBSCRIPTION_INACTIVE");
    }

    @Test
    void assertSubscriptionActive_failsWhenActiveButBillingPeriodLongPast() {
        TenantSubscriptionEntity s = activeSub();
        s.setBillingPeriodEnd(Instant.now().minus(30, ChronoUnit.DAYS));
        when(subscriptionRepository.findById(tenantId)).thenReturn(Optional.of(s));
        BusinessRuleException ex = catchThrowableOfType(
                () -> service.assertSubscriptionActive(tenantId), BusinessRuleException.class);
        assertThat(ex.getCode()).isEqualTo("SUBSCRIPTION_EXPIRED");
    }

    @Test
    void assertSubscriptionActive_passesForActiveWithinGrace() {
        TenantSubscriptionEntity s = activeSub();
        s.setBillingPeriodEnd(Instant.now().minus(3, ChronoUnit.DAYS)); // within 7d grace
        when(subscriptionRepository.findById(tenantId)).thenReturn(Optional.of(s));
        assertThatCode(() -> service.assertSubscriptionActive(tenantId)).doesNotThrowAnyException();
    }

    @Test
    void assertSubscriptionActive_pastDueIsBillingRestricted() {
        TenantSubscriptionEntity s = activeSub();
        s.setStatus("PAST_DUE");
        s.setBillingPeriodEnd(Instant.now().plus(5, ChronoUnit.DAYS));
        when(subscriptionRepository.findById(tenantId)).thenReturn(Optional.of(s));
        BusinessRuleException ex = catchThrowableOfType(
                () -> service.assertSubscriptionActive(tenantId), BusinessRuleException.class);
        assertThat(ex.getCode()).isEqualTo("SUBSCRIPTION_BILLING_RESTRICTED");
    }

    @Test
    void assertSubscriptionActive_passesForValidTrial() {
        TenantSubscriptionEntity s = activeSub();
        s.setStatus("TRIAL");
        s.setTrialEnd(Instant.now().plus(7, ChronoUnit.DAYS));
        when(subscriptionRepository.findById(tenantId)).thenReturn(Optional.of(s));
        assertThatCode(() -> service.assertSubscriptionActive(tenantId)).doesNotThrowAnyException();
    }

    // ---------------- feature entitlements ----------------

    private void stubFeatureChecks(boolean inPlan, boolean platformEnabled) {
        lenient().when(planFeatureRepository.existsByPlanIdAndFeatureKey(planId, "CRM.LEAD_MANAGEMENT"))
                .thenReturn(inPlan);
        PlatformFeatureEntity pf = new PlatformFeatureEntity();
        pf.setFeatureKey("CRM.LEAD_MANAGEMENT");
        pf.setGloballyEnabled(platformEnabled);
        pf.setStatus("ACTIVE");
        pf.setDefaultAvailable(true);
        lenient().when(platformFeatureRepository.findById("CRM.LEAD_MANAGEMENT")).thenReturn(Optional.of(pf));
        lenient().when(tenantFeatureRepository.findByTenantId(tenantId)).thenReturn(List.of());
    }

    @Test
    void isFeatureEntitled_trueWhenPlanPlatformAndSubscriptionAllow() {
        stubActiveSubscription();
        stubFeatureChecks(true, true);
        assertThat(service.isFeatureEntitled(tenantId, "CRM.LEAD_MANAGEMENT")).isTrue();
    }

    @Test
    void isFeatureEntitled_falseWhenNotInPlan() {
        stubActiveSubscription();
        stubFeatureChecks(false, true);
        assertThat(service.isFeatureEntitled(tenantId, "CRM.LEAD_MANAGEMENT")).isFalse();
    }

    @Test
    void isFeatureEntitled_falseWhenPlatformDisabled() {
        stubActiveSubscription();
        stubFeatureChecks(true, false);
        assertThat(service.isFeatureEntitled(tenantId, "CRM.LEAD_MANAGEMENT")).isFalse();
    }

    @Test
    void isFeatureEntitled_falseWhenSubscriptionExpired() {
        TenantSubscriptionEntity s = activeSub();
        s.setStatus("EXPIRED");
        when(subscriptionRepository.findById(tenantId)).thenReturn(Optional.of(s));
        assertThat(service.isFeatureEntitled(tenantId, "CRM.LEAD_MANAGEMENT")).isFalse();
    }

    @Test
    void isFeatureEntitled_tenantOverrideCannotGrantBeyondPlan() {
        stubActiveSubscription();
        stubFeatureChecks(false, true);
        TenantFeatureEntity override = new TenantFeatureEntity();
        override.setTenantId(tenantId);
        override.setFeatureKey("CRM.LEAD_MANAGEMENT");
        override.setEnabled(true);
        lenient().when(tenantFeatureRepository.findByTenantId(tenantId)).thenReturn(List.of(override));
        // Plan does not include the feature: override must not grant it.
        assertThat(service.isFeatureEntitled(tenantId, "CRM.LEAD_MANAGEMENT")).isFalse();
    }

    @Test
    void isFeatureEntitled_tenantOverrideCanRestrictPlanFeature() {
        stubActiveSubscription();
        stubFeatureChecks(true, true);
        TenantFeatureEntity override = new TenantFeatureEntity();
        override.setTenantId(tenantId);
        override.setFeatureKey("CRM.LEAD_MANAGEMENT");
        override.setEnabled(false);
        lenient().when(tenantFeatureRepository.findByTenantId(tenantId)).thenReturn(List.of(override));
        assertThat(service.isFeatureEntitled(tenantId, "CRM.LEAD_MANAGEMENT")).isFalse();
    }

    @Test
    void assertFeatureEnabled_throwsStandardCode() {
        stubActiveSubscription();
        stubFeatureChecks(false, true);
        BusinessRuleException ex = catchThrowableOfType(
                () -> service.assertFeatureEnabled(tenantId, "CRM.LEAD_MANAGEMENT"), BusinessRuleException.class);
        assertThat(ex.getCode()).isEqualTo("SUBSCRIPTION_FEATURE_NOT_INCLUDED");
    }

    // ---------------- quota enforcement ----------------

    private void stubQuota(long limit, long used) {
        SubscriptionPlanQuotaEntity q = new SubscriptionPlanQuotaEntity();
        q.setPlanId(planId);
        q.setQuotaCode("USERS");
        q.setQuotaLimit(limit);
        lenient().when(planQuotaRepository.findByPlanId(planId)).thenReturn(List.of(q));
        QuotaUsageProvider provider = mock(QuotaUsageProvider.class);
        lenient().when(provider.quotaCode()).thenReturn("USERS");
        lenient().when(provider.countUsage(tenantId)).thenReturn(used);
        // rebuild service with this provider
        service = new EntitlementService(subscriptionRepository, planRepository, planFeatureRepository,
                planQuotaRepository, reservationRepository, platformFeatureRepository,
                tenantFeatureRepository, List.of(provider));
    }

    @Test
    void consumeQuota_succeedsBelowLimit() {
        stubActiveSubscription();
        stubQuota(5, 3);
        QuotaReservationEntity saved = new QuotaReservationEntity();
        saved.setId(UUID.randomUUID());
        when(reservationRepository.saveAndFlush(any())).thenReturn(saved);
        UUID id = service.consumeQuota(tenantId, "USERS", "key-1", "COMPANY_USER");
        assertThat(id).isEqualTo(saved.getId());
        verify(reservationRepository).saveAndFlush(argThat(r ->
                "USERS".equals(r.getQuotaCode()) && r.getQuantity() == 1));
    }

    @Test
    void consumeQuota_failsAtLimit() {
        stubActiveSubscription();
        stubQuota(5, 5);
        BusinessRuleException ex = catchThrowableOfType(
                () -> service.consumeQuota(tenantId, "USERS", "key-2", "COMPANY_USER"),
                BusinessRuleException.class);
        assertThat(ex.getCode()).isEqualTo("SUBSCRIPTION_QUOTA_EXCEEDED");
        verify(reservationRepository, never()).saveAndFlush(any());
    }

    @Test
    void consumeQuota_idempotentRetryDoesNotDoubleConsume() {
        stubActiveSubscription();
        stubQuota(5, 5); // already at limit
        QuotaReservationEntity existing = new QuotaReservationEntity();
        existing.setId(UUID.randomUUID());
        when(reservationRepository.findByTenantIdAndQuotaCodeAndIdempotencyKey(tenantId, "USERS", "key-3"))
                .thenReturn(Optional.of(existing));
        UUID id = service.consumeQuota(tenantId, "USERS", "key-3", "COMPANY_USER");
        assertThat(id).isEqualTo(existing.getId());
        verify(reservationRepository, never()).saveAndFlush(any());
    }

    @Test
    void consumeQuota_unconfiguredQuotaIsNotMetered() {
        stubActiveSubscription();
        when(planQuotaRepository.findByPlanId(planId)).thenReturn(List.of());
        assertThat(service.consumeQuota(tenantId, "CRM_LEADS", "k", "CRM_LEAD")).isNull();
    }

    @Test
    void consumeQuota_unlimitedQuotaPasses() {
        stubActiveSubscription();
        SubscriptionPlanQuotaEntity q = new SubscriptionPlanQuotaEntity();
        q.setPlanId(planId);
        q.setQuotaCode("USERS");
        q.setQuotaLimit(null);
        when(planQuotaRepository.findByPlanId(planId)).thenReturn(List.of(q));
        assertThat(service.consumeQuota(tenantId, "USERS", "k2", "COMPANY_USER")).isNull();
    }

    @Test
    void consumeQuota_failsWithoutSubscription() {
        when(subscriptionRepository.findByIdForUpdate(tenantId)).thenReturn(Optional.empty());
        BusinessRuleException ex = catchThrowableOfType(
                () -> service.consumeQuota(tenantId, "USERS", "k3", "COMPANY_USER"),
                BusinessRuleException.class);
        assertThat(ex.getCode()).isEqualTo("SUBSCRIPTION_NOT_FOUND");
    }

    @Test
    void releaseQuota_marksReservationReleased() {
        QuotaReservationEntity r = new QuotaReservationEntity();
        r.setId(UUID.randomUUID());
        r.setTenantId(tenantId);
        r.setStatus(QuotaReservationEntity.STATUS_CONSUMED);
        when(reservationRepository.findById(r.getId())).thenReturn(Optional.of(r));
        service.releaseQuota(tenantId, r.getId());
        assertThat(r.getStatus()).isEqualTo(QuotaReservationEntity.STATUS_RELEASED);
    }

    @Test
    void usageSummary_reportsConfiguredQuotas() {
        stubActiveSubscription();
        SubscriptionPlanQuotaEntity q = new SubscriptionPlanQuotaEntity();
        q.setPlanId(planId);
        q.setQuotaCode("USERS");
        q.setQuotaLimit(10L);
        when(planQuotaRepository.findByPlanId(planId)).thenReturn(List.of(q));
        QuotaUsageProvider provider = mock(QuotaUsageProvider.class);
        when(provider.quotaCode()).thenReturn("USERS");
        when(provider.countUsage(tenantId)).thenReturn(4L);
        service = new EntitlementService(subscriptionRepository, planRepository, planFeatureRepository,
                planQuotaRepository, reservationRepository, platformFeatureRepository,
                tenantFeatureRepository, List.of(provider));

        EntitlementPort.UsageSummary summary = service.getUsageSummary(tenantId);
        assertThat(summary.quotas()).hasSize(1);
        assertThat(summary.quotas().get(0).used()).isEqualTo(4);
        assertThat(summary.quotas().get(0).remaining()).isEqualTo(6);
    }
}
