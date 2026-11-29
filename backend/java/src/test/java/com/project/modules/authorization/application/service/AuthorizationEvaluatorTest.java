package com.project.modules.authorization.application.service;

import com.project.modules.authorization.domain.model.RecordScope;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthorizationEvaluatorTest {

    @Mock
    private FeatureAccessService featureAccessService;

    @Mock
    private TenantRepository tenantRepository;

    private AuthorizationEvaluator evaluator;

    private UUID tenantId;
    private UUID userId;
    private UserEntity companyUserEntity;
    private UserEntity platformAdminEntity;

    @BeforeEach
    void setUp() {
        evaluator = new AuthorizationEvaluator(featureAccessService, tenantRepository);
        tenantId = UUID.randomUUID();
        userId = UUID.randomUUID();

        TenantContext.setTenantId(tenantId);

        companyUserEntity = new UserEntity();
        companyUserEntity.setId(userId);
        companyUserEntity.setTenantId(tenantId);
        companyUserEntity.setUsername("user1");
        companyUserEntity.setFullName("User One");
        companyUserEntity.setRole(UserRole.COMPANY_ADMIN);
        companyUserEntity.setActive(true);

        platformAdminEntity = new UserEntity();
        platformAdminEntity.setId(UUID.randomUUID());
        platformAdminEntity.setTenantId(null);
        platformAdminEntity.setUsername("admin1");
        platformAdminEntity.setFullName("Platform Admin");
        platformAdminEntity.setRole(UserRole.PLATFORM_SUPER_ADMIN);
        platformAdminEntity.setActive(true);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void allow_ShouldReturnTrue_WhenValidPermissionAndActiveTenantAndFeatureEnabled() {
        UserPrincipal principal = new UserPrincipal(companyUserEntity, Set.of("SALES.READ"));
        Authentication auth = new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        TenantEntity tenant = new TenantEntity();
        tenant.setStatus("ACTIVE");
        when(tenantRepository.findById(tenantId)).thenReturn(Optional.of(tenant));
        when(featureAccessService.isEnabledForTenant(tenantId, "SALES")).thenReturn(true);

        boolean result = evaluator.allow(auth, "SALES.READ", "SALES");

        assertTrue(result);
    }

    @Test
    void allow_ShouldReturnFalse_WhenUserLacksPermission() {
        UserPrincipal principal = new UserPrincipal(companyUserEntity, Set.of("SALES.READ"));
        Authentication auth = new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        boolean result = evaluator.allow(auth, "SALES.WRITE", "SALES");

        assertFalse(result);
    }

    @Test
    void allow_ShouldReturnFalse_WhenTenantIsSuspended() {
        UserPrincipal principal = new UserPrincipal(companyUserEntity, Set.of("SALES.READ"));
        Authentication auth = new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        TenantEntity tenant = new TenantEntity();
        tenant.setStatus("SUSPENDED");
        when(tenantRepository.findById(tenantId)).thenReturn(Optional.of(tenant));

        boolean result = evaluator.allow(auth, "SALES.READ", "SALES");

        assertFalse(result);
    }

    @Test
    void allow_ShouldReturnFalse_WhenFeatureIsDisabled() {
        UserPrincipal principal = new UserPrincipal(companyUserEntity, Set.of("SALES.READ"));
        Authentication auth = new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        TenantEntity tenant = new TenantEntity();
        tenant.setStatus("ACTIVE");
        when(tenantRepository.findById(tenantId)).thenReturn(Optional.of(tenant));
        when(featureAccessService.isEnabledForTenant(tenantId, "SALES")).thenReturn(false);

        boolean result = evaluator.allow(auth, "SALES.READ", "SALES");

        assertFalse(result);
    }

    @Test
    void hasRecordAccess_CompanyScope_ShouldAllowSameTenant() {
        UserPrincipal principal = new UserPrincipal(companyUserEntity, Set.of("SALES.READ"));
        Authentication auth = new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        boolean result = evaluator.hasRecordAccess(
                auth, "SALES.READ", RecordScope.COMPANY,
                UUID.randomUUID(), tenantId, null, null, null, null
        );

        assertTrue(result);
    }

    @Test
    void hasRecordAccess_CompanyScope_ShouldDenyDifferentTenant() {
        UserPrincipal principal = new UserPrincipal(companyUserEntity, Set.of("SALES.READ"));
        Authentication auth = new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        boolean result = evaluator.hasRecordAccess(
                auth, "SALES.READ", RecordScope.COMPANY,
                UUID.randomUUID(), UUID.randomUUID(), null, null, null, null
        );

        assertFalse(result);
    }

    @Test
    void hasRecordAccess_OwnScope_ShouldAllowIfUserIsOwner() {
        UserPrincipal principal = new UserPrincipal(companyUserEntity, Set.of("SALES.READ"));
        Authentication auth = new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        boolean result = evaluator.hasRecordAccess(
                auth, "SALES.READ", RecordScope.OWN,
                UUID.randomUUID(), tenantId, null, null, userId, null
        );

        assertTrue(result);
    }

    @Test
    void hasRecordAccess_OwnScope_ShouldDenyIfUserIsNotOwner() {
        UserPrincipal principal = new UserPrincipal(companyUserEntity, Set.of("SALES.READ"));
        Authentication auth = new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        boolean result = evaluator.hasRecordAccess(
                auth, "SALES.READ", RecordScope.OWN,
                UUID.randomUUID(), tenantId, null, null, UUID.randomUUID(), null
        );

        assertFalse(result);
    }

    @Test
    void invalidateUserPermissions_ShouldClearUserCache() {
        UserPrincipal principal = new UserPrincipal(companyUserEntity, Set.of("SALES.READ"));
        Authentication auth = new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        // Cache a permission result
        evaluator.hasPermission(auth, "SALES.READ");
        assertEquals(1, evaluator.getCacheSize());

        // Invalidate for user
        evaluator.invalidateUserPermissions(userId);

        assertEquals(0, evaluator.getCacheSize());
    }
}
