package com.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.auditmanagement.domain.model.SecurityAuditLogEntity;
import com.project.modules.auditmanagement.infrastructure.repository.SecurityAuditLogRepository;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.featuremanagement.web.controller.FeatureAndBoundaryInterceptor;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.platformadmin.application.service.PlatformAdminService;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService;
import com.project.modules.subscriptionmanagement.domain.model.SubscriptionPlanEntity;
import com.project.modules.subscriptionmanagement.domain.model.TenantFeatureEntity;
import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionEntity;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanFeatureRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanQuotaRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.TenantFeatureRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.TenantSubscriptionHistoryRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.TenantSubscriptionRepository;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.infrastructure.repository.CrossCompanyAccessGrantRepository;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Commercial readiness unit tests covering P1-01 Platform Administration,
 * P1-02 Server-Side Feature Enforcement, and P1-03 Subscription Lifecycle & Entitlements.
 */
class PlatformFeatureSubscriptionTest {

    @AfterEach
    void cleanupContexts() {
        TenantContext.clear();
        SecurityContextHolder.clearContext();
    }

    // ------------------------------------------------------------------
    // P1-03 SubscriptionValidationService & SubscriptionLifecycleService
    // ------------------------------------------------------------------

    @Test
    void activeTrialTenantIsAllowedBySubscriptionValidationService() {
        TenantSubscriptionRepository subRepo = mock(TenantSubscriptionRepository.class);
        SubscriptionPlanRepository planRepo = mock(SubscriptionPlanRepository.class);
        UUID tenantId = UUID.randomUUID();
        TenantSubscriptionEntity trial = new TenantSubscriptionEntity();
        trial.setTenantId(tenantId);
        trial.setPlanCode("STARTER");
        trial.setStatus("TRIAL");
        trial.setTrialEnd(Instant.now().plus(7, ChronoUnit.DAYS));
        trial.setMaxUsers(5);

        when(subRepo.findById(tenantId)).thenReturn(Optional.of(trial));
        SubscriptionValidationService svc = new SubscriptionValidationService(subRepo, planRepo);

        TenantContext.setTenantId(tenantId);
        assertTrue(svc.isActive(), "Active TRIAL tenant before trialEnd must be permitted");
        assertTrue(svc.canAddUser(tenantId, 4));
        assertFalse(svc.canAddUser(tenantId, 5));
    }

    @Test
    void expiredTrialTenantIsDeniedBySubscriptionValidationService() {
        TenantSubscriptionRepository subRepo = mock(TenantSubscriptionRepository.class);
        SubscriptionPlanRepository planRepo = mock(SubscriptionPlanRepository.class);
        UUID tenantId = UUID.randomUUID();
        TenantSubscriptionEntity expiredTrial = new TenantSubscriptionEntity();
        expiredTrial.setTenantId(tenantId);
        expiredTrial.setPlanCode("STARTER");
        expiredTrial.setStatus("TRIAL");
        expiredTrial.setTrialEnd(Instant.now().minus(1, ChronoUnit.HOURS));
        expiredTrial.setMaxUsers(5);

        when(subRepo.findById(tenantId)).thenReturn(Optional.of(expiredTrial));
        SubscriptionValidationService svc = new SubscriptionValidationService(subRepo, planRepo);

        TenantContext.setTenantId(tenantId);
        assertFalse(svc.isActive(), "Expired TRIAL tenant must fail closed");
    }

    @Test
    void upsertSubscriptionInvalidatesFeatureCacheAndRecordsHistory() {
        TenantSubscriptionRepository subRepo = mock(TenantSubscriptionRepository.class);
        SubscriptionPlanRepository planRepo = mock(SubscriptionPlanRepository.class);
        FeatureAccessService featureService = mock(FeatureAccessService.class);
        TenantSubscriptionHistoryRepository historyRepo = mock(TenantSubscriptionHistoryRepository.class);

        UUID tenantId = UUID.randomUUID();
        when(subRepo.findById(tenantId)).thenReturn(Optional.empty());
        when(planRepo.findByPlanCodeIgnoreCase("ENTERPRISE")).thenReturn(Optional.empty());
        when(subRepo.saveAndFlush(any(TenantSubscriptionEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        SubscriptionValidationService svc = new SubscriptionValidationService(
                subRepo, planRepo, featureService, historyRepo);

        Instant validUntil = Instant.now().plus(30, ChronoUnit.DAYS);
        var res = svc.upsertSubscription(tenantId, new SubscriptionValidationService.UpsertSubscriptionRequest(
                "ENTERPRISE", "ACTIVE", 50, validUntil, "MONTHLY",
                new BigDecimal("1999.00"), "AED", true, "Enterprise activation"
        ));

        assertEquals("ENTERPRISE", res.planCode());
        assertEquals("ACTIVE", res.status());
        assertEquals(validUntil, res.validUntil());
        verify(featureService, times(1)).invalidateCache(tenantId);
        verify(historyRepo, times(1)).save(any());
    }

    @Test
    void reactivatingCancelledSubscriptionRestoresPlanFeaturesAndSyncsValidUntil() {
        TenantSubscriptionRepository subRepo = mock(TenantSubscriptionRepository.class);
        SubscriptionPlanRepository planRepo = mock(SubscriptionPlanRepository.class);
        SubscriptionPlanQuotaRepository quotaRepo = mock(SubscriptionPlanQuotaRepository.class);
        TenantSubscriptionHistoryRepository historyRepo = mock(TenantSubscriptionHistoryRepository.class);
        FeatureAccessService featureService = mock(FeatureAccessService.class);
        SubscriptionPlanFeatureRepository planFeatureRepo = mock(SubscriptionPlanFeatureRepository.class);
        TenantFeatureRepository tenantFeatureRepo = mock(TenantFeatureRepository.class);

        UUID tenantId = UUID.randomUUID();
        UUID planId = UUID.randomUUID();

        SubscriptionPlanEntity plan = new SubscriptionPlanEntity();
        plan.setId(planId);
        plan.setPlanCode("PRO");
        plan.setBillingCycle("MONTHLY");
        plan.setStatus("ACTIVE");

        TenantSubscriptionEntity sub = new TenantSubscriptionEntity();
        sub.setTenantId(tenantId);
        sub.setPlanId(planId);
        sub.setPlanCode("PRO");
        sub.setStatus("CANCELLED");

        TenantFeatureEntity disabledFeature = new TenantFeatureEntity();
        disabledFeature.setTenantId(tenantId);
        disabledFeature.setFeatureKey("SALES");
        disabledFeature.setEnabled(false);
        disabledFeature.setAvailabilityStatus("CANCELLED");

        when(subRepo.findByIdForUpdate(tenantId)).thenReturn(Optional.of(sub));
        when(planRepo.findById(planId)).thenReturn(Optional.of(plan));
        when(planFeatureRepo.findFeatureKeysByPlanId(planId)).thenReturn(List.of("SALES", "PRODUCTION"));
        when(tenantFeatureRepo.findByTenantIdAndFeatureKey(tenantId, "SALES")).thenReturn(Optional.of(disabledFeature));
        when(tenantFeatureRepo.findByTenantIdAndFeatureKey(tenantId, "PRODUCTION")).thenReturn(Optional.empty());
        when(subRepo.saveAndFlush(any(TenantSubscriptionEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        SubscriptionLifecycleService lifecycle = new SubscriptionLifecycleService(
                subRepo, planRepo, quotaRepo, historyRepo, featureService,
                planFeatureRepo, tenantFeatureRepo);

        TenantSubscriptionEntity reactivated = lifecycle.transition(
                tenantId, "ACTIVE", UUID.randomUUID(), "superadmin", "Customer renewed");

        assertEquals("ACTIVE", reactivated.getStatus());
        assertNotNull(reactivated.getValidUntil(), "validUntil must stay synced with billingPeriodEnd");
        assertTrue(disabledFeature.isEnabled(), "Previously cancelled tenant features must be restored");
        assertEquals("ACTIVE", disabledFeature.getAvailabilityStatus());
        verify(tenantFeatureRepo, times(2)).save(any(TenantFeatureEntity.class));
        verify(featureService, times(1)).invalidateCache(tenantId);
    }

    // ------------------------------------------------------------------
    // P1-02 FeatureAndBoundaryInterceptor isolation & fail-closed checks
    // ------------------------------------------------------------------

    @Test
    @SuppressWarnings("unchecked")
    void authEndpointsBypassFeatureAndSubscriptionChecksEvenWhenFeatureEngineFails() throws Exception {
        FeatureAccessService featureService = mock(FeatureAccessService.class);
        SubscriptionValidationService subService = mock(SubscriptionValidationService.class);
        CrossCompanyAccessGrantRepository grantRepo = mock(CrossCompanyAccessGrantRepository.class);
        SecurityAuditService auditService = mock(SecurityAuditService.class);
        ObjectProvider<SubscriptionValidationService> subProvider = mock(ObjectProvider.class);
        when(subProvider.getIfAvailable()).thenReturn(subService);
        when(featureService.getConfigVersion(any())).thenThrow(new RuntimeException("Feature DB offline"));
        when(subService.isActive()).thenThrow(new RuntimeException("Subscription DB offline"));

        FeatureAndBoundaryInterceptor interceptor = new FeatureAndBoundaryInterceptor(
                featureService, grantRepo, auditService, subProvider, new ObjectMapper());
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        MockHttpServletResponse res = new MockHttpServletResponse();

        assertTrue(interceptor.preHandle(req, res, new Object()),
                "Authentication endpoints must never be blocked by feature or subscription outages");
        verifyNoInteractions(subService);
    }

    @Test
    @SuppressWarnings("unchecked")
    void businessRouteFailsClosedWithoutClearingAuthWhenFeatureServiceErrors() throws Exception {
        FeatureAccessService featureService = mock(FeatureAccessService.class);
        SubscriptionValidationService subService = mock(SubscriptionValidationService.class);
        CrossCompanyAccessGrantRepository grantRepo = mock(CrossCompanyAccessGrantRepository.class);
        SecurityAuditService auditService = mock(SecurityAuditService.class);
        ObjectProvider<SubscriptionValidationService> subProvider = mock(ObjectProvider.class);
        when(subProvider.getIfAvailable()).thenReturn(subService);
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setTenantId(tenantId);
        user.setUsername("ops");
        user.setFullName("Ops User");
        user.setPasswordHash("hash");
        user.setRole(UserRole.OPERATOR);
        user.setActive(true);
        UserPrincipal principal = new UserPrincipal(user);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        when(subService.isActive()).thenReturn(true);
        when(featureService.isEnabled("DISPATCH.DELIVERY"))
                .thenThrow(new RuntimeException("Redis timeout"));

        FeatureAndBoundaryInterceptor interceptor = new FeatureAndBoundaryInterceptor(
                featureService, grantRepo, auditService, subProvider, new ObjectMapper());
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/v1/dispatch-notes");
        MockHttpServletResponse res = new MockHttpServletResponse();

        assertFalse(interceptor.preHandle(req, res, new Object()),
                "Protected business route must fail closed when feature resolution throws");
        assertEquals(403, res.getStatus());
        assertNotNull(SecurityContextHolder.getContext().getAuthentication(),
                "Feature enforcement failure must not invalidate authentication");
    }

    // ------------------------------------------------------------------
    // P1-01 PlatformAdminService guards & CSV export security
    // ------------------------------------------------------------------

    @Test
    void platformAdminCannotSelfDeactivateAndCsvExportNeutralizesFormulaInjection() {
        TenantRepository tenantRepo = mock(TenantRepository.class);
        UserRepository userRepo = mock(UserRepository.class);
        SecurityAuditLogRepository auditRepo = mock(SecurityAuditLogRepository.class);
        CrossCompanyAccessGrantRepository grantRepo = mock(CrossCompanyAccessGrantRepository.class);
        FeatureAccessService featureService = mock(FeatureAccessService.class);
        SecurityAuditService auditService = mock(SecurityAuditService.class);
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        SubscriptionPlanRepository planRepo = mock(SubscriptionPlanRepository.class);
        SubscriptionLifecycleService lifecycle = mock(SubscriptionLifecycleService.class);

        PlatformAdminService svc = new PlatformAdminService(
                tenantRepo, userRepo, auditRepo, grantRepo, featureService,
                auditService, encoder, planRepo, lifecycle);

        UUID selfId = UUID.randomUUID();
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> svc.setPlatformAdminActive(selfId, false, selfId, "superadmin"));
        assertTrue(ex.getMessage().toLowerCase().contains("own"));

        SecurityAuditLogEntity log = new SecurityAuditLogEntity();
        log.setUsername("=HYPERLINK(\"http://evil\")");
        log.setEventType("CONFIG_CHANGE");
        log.setOutcome("SUCCESS");
        log.setReason("+cmd|' /C calc'!A0");
        Page<SecurityAuditLogEntity> page = new PageImpl<>(List.of(log));
        when(auditRepo.findAll(any(Pageable.class))).thenReturn(page);

        String csv = svc.exportAuditLogsCsv(null, null, null, 50);
        assertTrue(csv.contains("'=HYPERLINK"), "Formula prefix '=' must be neutralized in CSV export");
        assertTrue(csv.contains("'+cmd"), "Formula prefix '+' must be neutralized in CSV export");
    }
}
