package com.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.authorization.api.Permission;
import com.project.modules.authorization.application.service.PermissionService;
import com.project.modules.companymanagement.application.service.CompanySettingsService;
import com.project.modules.companymanagement.domain.model.CompanySettingsEntity;
import com.project.modules.companymanagement.infrastructure.repository.CompanySettingsRepository;
import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.security.application.service.TokenRevocationService;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.infrastructure.TenantFilter;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.BeansException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.time.Duration;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class TenantIsolationAndSecurityTest {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
    }

    @Test
    void tenantFilterIsolatesAndClearsTenantContext() throws Exception {
        TenantFilter filter = new TenantFilter();
        UUID tenantA = UUID.randomUUID();
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.addHeader(TenantFilter.TENANT_HEADER, tenantA.toString());
        MockHttpServletResponse res = new MockHttpServletResponse();

        FilterChain chain = (request, response) ->
                assertThat(TenantContext.getTenantId()).isEqualTo(tenantA);

        filter.doFilter(req, res, chain);
        assertThat(TenantContext.getTenantId()).isNull();
        assertThat(res.getHeader(TenantFilter.TENANT_HEADER)).isEqualTo(tenantA.toString());
    }

    @Test
    void companySettingsAreIsolatedPerTenant() {
        Map<UUID, CompanySettingsEntity> store = new ConcurrentHashMap<>();
        CompanySettingsRepository repo = mock(CompanySettingsRepository.class);
        when(repo.findById(any(UUID.class))).thenAnswer(inv -> Optional.ofNullable(store.get(inv.getArgument(0))));
        when(repo.save(any(CompanySettingsEntity.class))).thenAnswer(inv -> {
            CompanySettingsEntity entity = inv.getArgument(0);
            store.put(entity.getTenantId(), entity);
            return entity;
        });

        FeatureAccessService featureAccessService = mock(FeatureAccessService.class);
        SecurityAuditService securityAuditService = mock(SecurityAuditService.class);
        CompanySettingsService service = new CompanySettingsService(repo, featureAccessService, securityAuditService);
        UUID tenantA = UUID.randomUUID();
        UUID tenantB = UUID.randomUUID();

        TenantContext.setTenantId(tenantA);
        service.updateCurrentSettings("Alpha Glass LLC", "Asia/Dubai", "AED");

        TenantContext.setTenantId(tenantB);
        service.updateCurrentSettings("Beta Glass Corp", "Europe/London", "GBP");

        TenantContext.setTenantId(tenantA);
        assertThat(service.getCurrentSettings().companyName()).isEqualTo("Alpha Glass LLC");

        TenantContext.setTenantId(tenantB);
        assertThat(service.getCurrentSettings().companyName()).isEqualTo("Beta Glass Corp");
    }

    @Test
    void tokenRevocationIsTenantScoped() {
        ObjectProvider<StringRedisTemplate> provider = new ObjectProvider<>() {
            @Override public StringRedisTemplate getObject(Object... args) throws BeansException { return null; }
            @Override public StringRedisTemplate getIfAvailable() throws BeansException { return null; }
            @Override public StringRedisTemplate getIfUnique() throws BeansException { return null; }
            @Override public StringRedisTemplate getObject() throws BeansException { return null; }
        };
        TokenRevocationService revocationService = new TokenRevocationService(provider);

        UUID tenantA = UUID.randomUUID();
        UUID tenantB = UUID.randomUUID();

        TenantContext.setTenantId(tenantA);
        revocationService.revokeToken("jti-123", Duration.ofMinutes(10));
        assertThat(revocationService.isRevoked("jti-123")).isTrue();

        TenantContext.setTenantId(tenantB);
        assertThat(revocationService.isRevoked("jti-123")).isFalse();
    }

    @Test
    void rbacAndFeatureAccessEnforcePlatformBoundaries() {
        PermissionService permissions = new PermissionService(null, new ObjectMapper());
        assertThat(permissions.hasPermission(UserRole.PLATFORM_SUPER_ADMIN, Permission.PLATFORM_SUPER_ADMIN)).isTrue();
        assertThat(permissions.hasPermission(UserRole.COMPANY_SUPER_ADMIN, Permission.PLATFORM_SUPER_ADMIN)).isFalse();
        assertThat(permissions.hasPermission(UserRole.ADMIN, Permission.PLATFORM_SUPER_ADMIN)).isFalse();
        assertThat(permissions.hasPermission(UserRole.COMPANY_SUPER_ADMIN, Permission.COMPANY_ADMIN)).isTrue();
        assertThat(permissions.hasPermission(UserRole.OPERATOR, Permission.PLATFORM_SUPER_ADMIN)).isFalse();
        assertThat(permissions.hasPermission(UserRole.OPERATOR, Permission.PRODUCTION_EXECUTE)).isTrue();

        FeatureAccessService features = new FeatureAccessService();
        assertThat(features.isEnabled("offline_sync")).isTrue();
        features.setGlobalFeature("offline_sync", false);
        assertThat(features.isEnabled("offline_sync")).isFalse();
    }
}
