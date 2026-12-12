package com.project;

import com.project.modules.reporting.application.service.WebhookDeliveryScheduler;
import com.project.modules.reporting.application.service.WebhookService;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.TenantFilter;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

/**
 * G3.1-R1 / G3.1-R3 / G3.1-R4 negative security tests verifying fail-closed tenant
 * resolution in {@link TenantFilter} and per-tenant context isolation in {@link WebhookDeliveryScheduler}.
 */
class TenantFilterSecurityTest {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
    }

    @Test
    void missingTenantOnProtectedEndpointReturns401AndNeverFallsBackToPrimary() throws Exception {
        TenantFilter filter = new TenantFilter();
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/v1/orders");
        MockHttpServletResponse res = new MockHttpServletResponse();
        AtomicBoolean chainCalled = new AtomicBoolean(false);

        FilterChain chain = (request, response) -> chainCalled.set(true);
        filter.doFilter(req, res, chain);

        assertThat(res.getStatus()).isEqualTo(401);
        assertThat(chainCalled.get()).isFalse();
        assertThat(TenantContext.getTenantId()).isNull();
    }

    @Test
    void invalidTenantHeaderUuidReturns400BadRequest() throws Exception {
        TenantFilter filter = new TenantFilter();
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/v1/orders");
        req.addHeader(TenantFilter.TENANT_HEADER, "not-a-valid-uuid");
        MockHttpServletResponse res = new MockHttpServletResponse();
        AtomicBoolean chainCalled = new AtomicBoolean(false);

        filter.doFilter(req, res, (request, response) -> chainCalled.set(true));

        assertThat(res.getStatus()).isEqualTo(400);
        assertThat(chainCalled.get()).isFalse();
        assertThat(TenantContext.getTenantId()).isNull();
    }

    @Test
    void unresolvedCustomDomainOnProtectedEndpointReturns401() throws Exception {
        TenantRepository repo = mock(TenantRepository.class);
        when(repo.findByCustomDomainIgnoreCase("unknown.example.com")).thenReturn(Optional.empty());
        when(repo.findBySlug("unknown")).thenReturn(Optional.empty());

        TenantFilter filter = new TenantFilter(repo);
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/v1/crm/customers");
        req.addHeader("Host", "unknown.example.com");
        MockHttpServletResponse res = new MockHttpServletResponse();
        AtomicBoolean chainCalled = new AtomicBoolean(false);

        filter.doFilter(req, res, (request, response) -> chainCalled.set(true));

        assertThat(res.getStatus()).isEqualTo(401);
        assertThat(chainCalled.get()).isFalse();
    }

    @Test
    void publicBootstrapEndpointProceedsWithoutFallingBackToPrimaryTenant() throws Exception {
        TenantFilter filter = new TenantFilter();
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        MockHttpServletResponse res = new MockHttpServletResponse();
        AtomicBoolean chainCalled = new AtomicBoolean(false);

        filter.doFilter(req, res, (request, response) -> {
            chainCalled.set(true);
            assertThat(TenantContext.getTenantId()).isNull();
        });

        assertThat(chainCalled.get()).isTrue();
        assertThat(res.getStatus()).isEqualTo(200);
        assertThat(res.getHeader(TenantFilter.TENANT_HEADER)).isNull();
    }

    @Test
    void bearerRequestProceedsWithEmptyTenantContextForJwtFilterBinding() throws Exception {
        TenantFilter filter = new TenantFilter();
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/v1/orders");
        req.addHeader("Authorization", "Bearer mock-jwt-token");
        MockHttpServletResponse res = new MockHttpServletResponse();
        AtomicBoolean chainCalled = new AtomicBoolean(false);

        filter.doFilter(req, res, (request, response) -> {
            chainCalled.set(true);
            assertThat(TenantContext.getTenantId()).isNull();
        });

        assertThat(chainCalled.get()).isTrue();
        assertThat(TenantContext.getTenantId()).isNull();
    }

    @Test
    void resolvedDomainBindsTenantContextAndClearsOnExit() throws Exception {
        UUID tenantId = UUID.randomUUID();
        TenantEntity tenant = new TenantEntity();
        tenant.setId(tenantId);
        tenant.setSlug("acme");
        tenant.setCustomDomain("acme.glass.io");

        TenantRepository repo = mock(TenantRepository.class);
        when(repo.findByCustomDomainIgnoreCase("acme.glass.io")).thenReturn(Optional.of(tenant));

        TenantFilter filter = new TenantFilter(repo);
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/v1/crm/customers");
        req.addHeader("Host", "acme.glass.io");
        MockHttpServletResponse res = new MockHttpServletResponse();

        filter.doFilter(req, res, (request, response) ->
                assertThat(TenantContext.getTenantId()).isEqualTo(tenantId));

        assertThat(TenantContext.getTenantId()).isNull();
        assertThat(res.getHeader(TenantFilter.TENANT_HEADER)).isEqualTo(tenantId.toString());
    }

    @Test
    void webhookDeliverySchedulerIteratesActiveTenantsAndIsolatesContext() {
        UUID activeA = UUID.randomUUID();
        UUID activeB = UUID.randomUUID();
        UUID suspended = UUID.randomUUID();

        TenantEntity tA = new TenantEntity();
        tA.setId(activeA);
        tA.setStatus("ACTIVE");

        TenantEntity tSuspended = new TenantEntity();
        tSuspended.setId(suspended);
        tSuspended.setStatus("SUSPENDED");

        TenantEntity tB = new TenantEntity();
        tB.setId(activeB);
        tB.setStatus("ACTIVE");

        TenantRepository tenantRepo = mock(TenantRepository.class);
        when(tenantRepo.findAll()).thenReturn(List.of(tA, tSuspended, tB));

        List<UUID> dispatchedTenants = new ArrayList<>();
        WebhookService webhookService = mock(WebhookService.class);
        doAnswer(inv -> {
            dispatchedTenants.add(TenantContext.requireTenantId());
            return null;
        }).when(webhookService).dispatchDueDeliveries();

        WebhookDeliveryScheduler scheduler = new WebhookDeliveryScheduler(webhookService, tenantRepo);
        scheduler.deliverDueEvents();

        assertThat(dispatchedTenants).containsExactly(activeA, activeB);
        assertThat(TenantContext.getTenantId()).isNull();
    }
}
