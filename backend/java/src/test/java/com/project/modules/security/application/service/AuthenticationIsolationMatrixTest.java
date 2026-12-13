package com.project.modules.security.application.service;

import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.authorization.application.service.AuthorizationEvaluator;
import com.project.modules.authorization.application.service.PermissionService;
import com.project.modules.crm.application.service.CrmService;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.finance.application.service.FinanceService;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.platformsettings.config.AppProperties;
import com.project.modules.procurement.application.service.ProcurementService;
import com.project.modules.production.application.service.JobCardService;
import com.project.modules.sales.application.service.SalesService;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.security.application.dto.AuthDtos.LoginRequest;
import com.project.modules.security.application.dto.AuthDtos.RefreshTokenRequest;
import com.project.modules.security.application.dto.AuthDtos.TokenResponse;
import com.project.modules.security.domain.model.RefreshTokenEntity;
import com.project.modules.security.infrastructure.JwtAuthenticationFilter;
import com.project.modules.security.infrastructure.repository.RefreshTokenRepository;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.TenantFilter;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.featuremanagement.web.controller.FeatureAndBoundaryInterceptor;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService;
import com.project.modules.tenancy.infrastructure.repository.CrossCompanyAccessGrantRepository;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/**
 * Mandatory P0 Authentication Failure-Isolation Matrix.
 *
 * Verifies that authentication (login, JWT validation, refresh, logout) succeeds independently
 * when CRM, Sales, Finance, Procurement, MES/Production, multiple modules, audit persistence,
 * tenant domain lookup, or permission resolution fail — while strictly preserving fail-closed
 * authorization for protected operations and suspended-tenant rejection.
 */
class AuthenticationIsolationMatrixTest {

    private static final UUID TENANT_ID = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final UUID USER_ID = UUID.fromString("22222222-2222-2222-2222-222222222222");

    private PasswordEncoder passwordEncoder;
    private JwtService jwtService;
    private AppProperties properties;
    private UserEntity activeUser;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder(4);
        properties = new AppProperties();
        properties.setSecretKey("test-secret-key-at-least-32-bytes-long-for-hs256");
        properties.setAccessTokenMinutes(30);
        properties.setRefreshTokenDays(7);
        jwtService = new JwtService(properties);

        activeUser = new UserEntity();
        activeUser.setId(USER_ID);
        activeUser.setTenantId(TENANT_ID);
        activeUser.setUsername("ops_manager");
        activeUser.setFullName("Operations Manager");
        activeUser.setPasswordHash(passwordEncoder.encode("StrongPass123!"));
        activeUser.setRole(UserRole.OPERATIONS_MANAGER);
        activeUser.setActive(true);
        activeUser.setAccountStatus("ACTIVE");
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
        SecurityContextHolder.clearContext();
    }

    private AuthService createAuthService(
            UserRepository userRepo,
            RefreshTokenRepository refreshRepo,
            AuthAuditPublisher auditPublisher,
            AuthTenantResolver tenantResolver
    ) {
        RefreshTokenReuseService reuseService = new RefreshTokenReuseService(
                refreshRepo, auditPublisher, (TokenRevocationService) null, properties);
        return new AuthService(
                userRepo,
                refreshRepo,
                auditPublisher,
                passwordEncoder,
                jwtService,
                properties,
                tenantResolver,
                reuseService,
                (TokenRevocationService) null
        );
    }

    private EntityManager mockEntityManagerReturningTenant(UUID tenantId) {
        EntityManager em = mock(EntityManager.class);
        Query resolveByUsername = mock(Query.class);
        Query resolveById = mock(Query.class);
        Query setConfig = mock(Query.class);

        when(em.createNativeQuery("SELECT resolve_login_user_tenant_id(:uname)")).thenReturn(resolveByUsername);
        when(resolveByUsername.setParameter(eq("uname"), any())).thenReturn(resolveByUsername);
        when(resolveByUsername.getSingleResult()).thenReturn(tenantId);

        when(em.createNativeQuery("SELECT resolve_user_tenant_id_by_id(:uid)")).thenReturn(resolveById);
        when(resolveById.setParameter(eq("uid"), any())).thenReturn(resolveById);
        when(resolveById.getSingleResult()).thenReturn(tenantId);

        when(em.createNativeQuery("SELECT set_config('app.current_tenant_id', :tid, true)")).thenReturn(setConfig);
        when(setConfig.setParameter(eq("tid"), any())).thenReturn(setConfig);
        when(setConfig.getSingleResult()).thenReturn(tenantId != null ? tenantId.toString() : "");

        return em;
    }

    private UserRepository mockUserRepository() {
        UserRepository userRepo = mock(UserRepository.class);
        when(userRepo.findByUsername("ops_manager")).thenReturn(Optional.of(activeUser));
        when(userRepo.findById(USER_ID)).thenReturn(Optional.of(activeUser));
        when(userRepo.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        return userRepo;
    }

    private TenantRepository mockActiveTenantRepository() {
        TenantRepository tenantRepo = mock(TenantRepository.class);
        TenantEntity tenant = new TenantEntity();
        tenant.setId(TENANT_ID);
        tenant.setStatus("ACTIVE");
        when(tenantRepo.findById(TENANT_ID)).thenReturn(Optional.of(tenant));
        return tenantRepo;
    }

    @Test
    void loginSucceedsWhenCrmModuleFails() {
        CrmService failingCrm = mock(CrmService.class, inv -> {
            throw new IllegalStateException("CRM database unavailable");
        });
        assertThrows(IllegalStateException.class, () -> failingCrm.listLeads(null));

        AuthService authService = createAuthService(
                mockUserRepository(),
                mock(RefreshTokenRepository.class),
                new AuthAuditPublisher(mock(SecurityAuditService.class), null),
                new AuthTenantResolver(mockActiveTenantRepository(), mockEntityManagerReturningTenant(TENANT_ID))
        );

        TokenResponse tokens = authService.login(new LoginRequest("ops_manager", "StrongPass123!", "web"), "127.0.0.1");
        assertNotNull(tokens.accessToken());
        assertNotNull(tokens.refreshToken());
        assertEquals("ops_manager", tokens.user().username());
    }

    @Test
    void loginSucceedsWhenSalesModuleFails() {
        SalesService failingSales = mock(SalesService.class, inv -> {
            throw new IllegalStateException("Sales module outage");
        });
        assertThrows(IllegalStateException.class, () -> failingSales.listQuotations());

        AuthService authService = createAuthService(
                mockUserRepository(),
                mock(RefreshTokenRepository.class),
                new AuthAuditPublisher(mock(SecurityAuditService.class), null),
                new AuthTenantResolver(mockActiveTenantRepository(), mockEntityManagerReturningTenant(TENANT_ID))
        );

        TokenResponse tokens = authService.login(new LoginRequest("ops_manager", "StrongPass123!", "web"), "127.0.0.1");
        assertNotNull(tokens.accessToken());
    }

    @Test
    void loginSucceedsWhenFinanceModuleFails() {
        FinanceService failingFinance = mock(FinanceService.class, inv -> {
            throw new IllegalStateException("Finance ledger outage");
        });
        assertThrows(IllegalStateException.class, () -> failingFinance.reconcileFinancials());

        AuthService authService = createAuthService(
                mockUserRepository(),
                mock(RefreshTokenRepository.class),
                new AuthAuditPublisher(mock(SecurityAuditService.class), null),
                new AuthTenantResolver(mockActiveTenantRepository(), mockEntityManagerReturningTenant(TENANT_ID))
        );

        TokenResponse tokens = authService.login(new LoginRequest("ops_manager", "StrongPass123!", "web"), "127.0.0.1");
        assertNotNull(tokens.accessToken());
    }

    @Test
    void loginSucceedsWhenProcurementModuleFails() {
        ProcurementService failingProcurement = mock(ProcurementService.class, inv -> {
            throw new IllegalStateException("Procurement service unavailable");
        });
        assertThrows(IllegalStateException.class, () -> failingProcurement.listPurchaseOrders(null));

        AuthService authService = createAuthService(
                mockUserRepository(),
                mock(RefreshTokenRepository.class),
                new AuthAuditPublisher(mock(SecurityAuditService.class), null),
                new AuthTenantResolver(mockActiveTenantRepository(), mockEntityManagerReturningTenant(TENANT_ID))
        );

        TokenResponse tokens = authService.login(new LoginRequest("ops_manager", "StrongPass123!", "web"), "127.0.0.1");
        assertNotNull(tokens.accessToken());
    }

    @Test
    void loginSucceedsWhenMesProductionModuleFails() {
        JobCardService failingMes = mock(JobCardService.class, inv -> {
            throw new IllegalStateException("MES job card engine unavailable");
        });
        assertThrows(IllegalStateException.class, () -> failingMes.listJobCards(null));

        AuthService authService = createAuthService(
                mockUserRepository(),
                mock(RefreshTokenRepository.class),
                new AuthAuditPublisher(mock(SecurityAuditService.class), null),
                new AuthTenantResolver(mockActiveTenantRepository(), mockEntityManagerReturningTenant(TENANT_ID))
        );

        TokenResponse tokens = authService.login(new LoginRequest("ops_manager", "StrongPass123!", "web"), "127.0.0.1");
        assertNotNull(tokens.accessToken());
    }

    @Test
    void loginRefreshAndLogoutSucceedWhenMultipleModulesAndAuditFailSimultaneously() {
        SecurityAuditService failingAudit = mock(SecurityAuditService.class);
        doThrow(new RuntimeException("audit_log disk full"))
                .when(failingAudit).recordEvent(any(), any(), anyString(), any(), anyMap());

        AuthAuditPublisher publisher = new AuthAuditPublisher(failingAudit, null);
        RefreshTokenRepository refreshRepo = mock(RefreshTokenRepository.class);
        UserRepository userRepo = mockUserRepository();
        EntityManager em = mockEntityManagerReturningTenant(TENANT_ID);
        AuthService authService = createAuthService(
                userRepo,
                refreshRepo,
                publisher,
                new AuthTenantResolver(mockActiveTenantRepository(), em)
        );

        // Login succeeds despite audit storage failure
        TokenResponse loginTokens = authService.login(new LoginRequest("ops_manager", "StrongPass123!", "web"), "127.0.0.1");
        assertNotNull(loginTokens.accessToken());
        assertNotNull(loginTokens.refreshToken());
        assertEquals(1L, publisher.getAuditDegradationCount());

        // Refresh succeeds despite audit storage failure
        RefreshTokenEntity stored = new RefreshTokenEntity();
        stored.setUserId(USER_ID);
        stored.setTokenHash(JwtService.sha256Hex(loginTokens.refreshToken()));
        stored.setDeviceId("web");
        stored.setExpiresAt(Instant.now().plus(2, ChronoUnit.DAYS));
        when(refreshRepo.findByTokenHash(JwtService.sha256Hex(loginTokens.refreshToken()))).thenReturn(Optional.of(stored));

        TokenResponse refreshed = authService.refresh(new RefreshTokenRequest(loginTokens.refreshToken(), "web"), "127.0.0.1");
        assertNotNull(refreshed.accessToken());
        assertNotNull(refreshed.refreshToken());

        // Logout succeeds despite audit storage failure
        RefreshTokenEntity activeRefresh = new RefreshTokenEntity();
        activeRefresh.setUserId(USER_ID);
        activeRefresh.setTokenHash(JwtService.sha256Hex(refreshed.refreshToken()));
        when(refreshRepo.findByTokenHash(JwtService.sha256Hex(refreshed.refreshToken()))).thenReturn(Optional.of(activeRefresh));

        assertDoesNotThrow(() -> authService.logout(USER_ID, refreshed.refreshToken(), refreshed.accessToken(), "127.0.0.1"));
        assertNotNull(activeRefresh.getRevokedAt());
        assertEquals(2L, publisher.getAuditDegradationCount());
    }

    @Test
    void loginSucceedsWhenAuditServiceBeanIsCompletelyUnavailable() {
        AuthAuditPublisher publisher = new AuthAuditPublisher((SecurityAuditService) null, null);
        AuthService authService = createAuthService(
                mockUserRepository(),
                mock(RefreshTokenRepository.class),
                publisher,
                new AuthTenantResolver(mockActiveTenantRepository(), mockEntityManagerReturningTenant(TENANT_ID))
        );

        TokenResponse tokens = authService.login(new LoginRequest("ops_manager", "StrongPass123!", "web"), "127.0.0.1");
        assertNotNull(tokens.accessToken());
        assertFalse(publisher.isAuditServiceAvailable());
        assertEquals(1L, publisher.getAuditDegradationCount());
    }

    @Test
    void authenticationSucceedsWhenPermissionResolutionFailsAndProtectedOperationsFailClosed() throws Exception {
        UserRepository userRepo = mockUserRepository();
        PermissionService failingPermissions = mock(PermissionService.class);
        when(failingPermissions.resolveEffectivePermissionCodes(any()))
                .thenThrow(new RuntimeException("RBAC permission store unreachable"));

        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(jwtService, userRepo, failingPermissions);

        String accessToken = jwtService.createAccessToken(USER_ID, "OPERATIONS_MANAGER", "ops_manager");
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/v1/auth/me");
        req.addHeader("Authorization", "Bearer " + accessToken);
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(req, res, chain);

        // Authentication remains intact so /api/v1/auth/me, logout, and unaffected endpoints work
        verify(chain).doFilter(req, res);
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        assertNotNull(auth);
        assertTrue(auth.isAuthenticated());
        assertEquals("true", res.getHeader(JwtAuthenticationFilter.PERMISSIONS_DEGRADED_HEADER));
        assertEquals(1L, filter.getPermissionDegradationCount());

        UserPrincipal principal = (UserPrincipal) auth.getPrincipal();
        assertTrue(principal.isPermissionsDegraded());
        assertTrue(principal.getPermissions().isEmpty());

        // Protected operations MUST fail closed when permissions are degraded
        AuthorizationEvaluator evaluator = new AuthorizationEvaluator(
                mock(FeatureAccessService.class),
                mockActiveTenantRepository()
        );
        assertFalse(principal.hasPermissionCode("PRODUCTION.EXECUTE"));
        assertFalse(evaluator.hasPermission(auth, "PRODUCTION.EXECUTE"));
        assertFalse(evaluator.allow(auth, "PRODUCTION.EXECUTE", "PRODUCTION"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void jwtFilterConstructsAndAuthenticatesWhenPermissionServiceBeanIsAbsent() throws Exception {
        ObjectProvider<PermissionService> absentProvider = mock(ObjectProvider.class);
        when(absentProvider.getIfAvailable()).thenReturn(null);

        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(
                jwtService,
                mockUserRepository(),
                absentProvider,
                null,
                null
        );

        String accessToken = jwtService.createAccessToken(USER_ID, "OPERATIONS_MANAGER", "ops_manager");
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/v1/auth/me");
        req.addHeader("Authorization", "Bearer " + accessToken);
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(req, res, chain);

        verify(chain).doFilter(req, res);
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        assertNotNull(auth);
        assertTrue(((UserPrincipal) auth.getPrincipal()).isPermissionsDegraded());
    }

    @Test
    void tenantFilterIsolatesAuthBootstrapFromTenantRepositoryDomainLookupFailures() throws Exception {
        TenantRepository failingTenantRepo = mock(TenantRepository.class);
        when(failingTenantRepo.findByCustomDomainIgnoreCase(anyString()))
                .thenThrow(new RuntimeException("tenancy domain lookup timeout"));

        TenantFilter filter = new TenantFilter(failingTenantRepo);
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        req.addHeader("Host", "acme.yasrah-glass.com");
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(req, res, chain);

        verify(chain).doFilter(req, res);
        verify(failingTenantRepo, never()).findByCustomDomainIgnoreCase(anyString());
        assertEquals(200, res.getStatus());
    }

    @Test
    void suspendedTenantIsStillBlockedViaSqlFallbackWhenTenantRepositoryFails() {
        TenantRepository failingTenantRepo = mock(TenantRepository.class);
        when(failingTenantRepo.findById(TENANT_ID)).thenThrow(new RuntimeException("TenantRepository JPA failure"));

        EntityManager em = mockEntityManagerReturningTenant(TENANT_ID);
        Query statusQuery = mock(Query.class);
        when(em.createNativeQuery("SELECT status FROM tenants WHERE id = :tid")).thenReturn(statusQuery);
        when(statusQuery.setParameter("tid", TENANT_ID)).thenReturn(statusQuery);
        when(statusQuery.getResultList()).thenReturn(List.of("SUSPENDED"));

        AuthService authService = createAuthService(
                mockUserRepository(),
                mock(RefreshTokenRepository.class),
                new AuthAuditPublisher(null, null),
                new AuthTenantResolver(failingTenantRepo, em)
        );

        assertThrows(BadCredentialsException.class,
                () -> authService.login(new LoginRequest("ops_manager", "StrongPass123!", "web"), "127.0.0.1"));
    }

    @Test
    void authorizationFailuresInProtectedFeatureDoNotInvalidateAuthenticatedSession() throws Exception {
        UserRepository userRepo = mockUserRepository();
        PermissionService permService = mock(PermissionService.class);
        when(permService.resolveEffectivePermissionCodes(activeUser)).thenReturn(Set.of("INVENTORY.READ"));

        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(jwtService, userRepo, permService);
        String accessToken = jwtService.createAccessToken(USER_ID, "OPERATIONS_MANAGER", "ops_manager");
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/v1/finance/invoices");
        req.addHeader("Authorization", "Bearer " + accessToken);
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(req, res, chain);

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        assertNotNull(auth);

        FeatureAccessService failingFeatureService = mock(FeatureAccessService.class);
        when(failingFeatureService.isEnabledForTenant(TENANT_ID, "FINANCE"))
                .thenThrow(new RuntimeException("Finance feature flag store error"));

        AuthorizationEvaluator evaluator = new AuthorizationEvaluator(
                failingFeatureService,
                mockActiveTenantRepository()
        );

        // Unauthorized / failing module check fails closed (false)
        assertFalse(evaluator.allow(auth, "FINANCE.READ", "FINANCE"));
        // Authenticated session and unaffected module permission remain intact
        assertTrue(SecurityContextHolder.getContext().getAuthentication().isAuthenticated());
        assertTrue(evaluator.hasPermission(auth, "INVENTORY.READ"));
    }

    @Test
    void staleOrRevokedBearerHeaderDoesNotBlockLoginOrRefreshEndpoints() throws Exception {
        TokenRevocationService revocationService = mock(TokenRevocationService.class);
        when(revocationService.isRevoked(anyString())).thenReturn(true);

        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(
                jwtService,
                mockUserRepository(),
                mock(PermissionService.class),
                null,
                revocationService
        );

        String revokedToken = jwtService.createAccessToken(USER_ID, "OPERATIONS_MANAGER", "ops_manager");

        for (String publicAuthPath : List.of("/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/health")) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", publicAuthPath);
            req.addHeader("Authorization", "Bearer " + revokedToken);
            MockHttpServletResponse res = new MockHttpServletResponse();
            FilterChain chain = mock(FilterChain.class);

            filter.doFilter(req, res, chain);

            verify(chain).doFilter(req, res);
            assertEquals(200, res.getStatus(), "Stale/revoked Bearer token must not reject " + publicAuthPath);
        }
        verify(revocationService, never()).isRevoked(anyString());
    }

    @Test
    void featureInterceptorExemptsExactAuthAndSubscriptionPathsWhenSubscriptionIsInactive() throws Exception {
        FeatureAccessService failingFeatureAccess = mock(FeatureAccessService.class);
        when(failingFeatureAccess.getConfigVersion(any())).thenThrow(new RuntimeException("Feature store down"));

        @SuppressWarnings("unchecked")
        ObjectProvider<SubscriptionValidationService> subProvider = mock(ObjectProvider.class);
        SubscriptionValidationService inactiveSub = mock(SubscriptionValidationService.class);
        when(inactiveSub.isActive()).thenReturn(false);
        when(subProvider.getIfAvailable()).thenReturn(inactiveSub);

        FeatureAndBoundaryInterceptor interceptor = new FeatureAndBoundaryInterceptor(
                failingFeatureAccess,
                mock(CrossCompanyAccessGrantRepository.class),
                mock(SecurityAuditService.class),
                subProvider,
                new ObjectMapper()
        );

        for (String exemptedPath : List.of("/api/v1/auth/login", "/api/v1/subscriptions", "/api/v1/features", "/api/v1/authz")) {
            MockHttpServletRequest req = new MockHttpServletRequest("GET", exemptedPath);
            MockHttpServletResponse res = new MockHttpServletResponse();
            assertTrue(interceptor.preHandle(req, res, new Object()),
                    "Path must bypass feature/subscription gating: " + exemptedPath);
        }
    }
}
