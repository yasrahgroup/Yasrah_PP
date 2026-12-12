package com.project.modules.security.application.service;

import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.platformsettings.config.AppProperties;
import com.project.modules.security.application.dto.AuthDtos.RefreshTokenRequest;
import com.project.modules.security.application.dto.AuthDtos.TokenResponse;
import com.project.modules.security.domain.model.RefreshTokenEntity;
import com.project.modules.security.infrastructure.repository.RefreshTokenRepository;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import io.jsonwebtoken.Claims;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AuthServiceRefreshTest {

    @AfterEach
    void clearTenantContext() {
        TenantContext.clear();
    }

    private AuthService buildService(
            UserRepository userRepo,
            RefreshTokenRepository refreshRepo,
            JwtService jwtService,
            RefreshTokenReuseService reuseService,
            EntityManager em
    ) {
        AppProperties props = new AppProperties();
        props.setAccessTokenMinutes(15);
        props.setRefreshTokenDays(7);
        return new AuthService(
                userRepo,
                refreshRepo,
                Mockito.mock(SecurityAuditService.class),
                Mockito.mock(PasswordEncoder.class),
                jwtService,
                props,
                Mockito.mock(TenantRepository.class),
                reuseService,
                em
        );
    }

    @Test
    void refreshResolvesTenantContextAndRotatesToken() {
        UUID userId = UUID.randomUUID();
        UUID tenantId = UUID.randomUUID();

        UserRepository userRepo = Mockito.mock(UserRepository.class);
        RefreshTokenRepository refreshRepo = Mockito.mock(RefreshTokenRepository.class);
        JwtService jwtService = Mockito.mock(JwtService.class);
        RefreshTokenReuseService reuseService = Mockito.mock(RefreshTokenReuseService.class);
        EntityManager em = Mockito.mock(EntityManager.class);
        Query resolveQuery = Mockito.mock(Query.class);
        Query setConfigQuery = Mockito.mock(Query.class);

        Claims claims = Mockito.mock(Claims.class);
        when(claims.getSubject()).thenReturn(userId.toString());
        when(jwtService.parseAndValidate("old-refresh", "refresh")).thenReturn(claims);
        when(jwtService.createAccessToken(userId, "SALES_EXECUTIVE", "salesexec")).thenReturn("new-access");
        when(jwtService.createRefreshToken(userId, "SALES_EXECUTIVE")).thenReturn("new-refresh");

        when(em.createNativeQuery("SELECT resolve_user_tenant_id_by_id(:uid)")).thenReturn(resolveQuery);
        when(resolveQuery.setParameter("uid", userId)).thenReturn(resolveQuery);
        when(resolveQuery.getSingleResult()).thenReturn(tenantId);

        when(em.createNativeQuery("SELECT set_config('app.current_tenant_id', :tid, true)")).thenReturn(setConfigQuery);
        when(setConfigQuery.setParameter("tid", tenantId.toString())).thenReturn(setConfigQuery);
        when(setConfigQuery.getSingleResult()).thenReturn(tenantId.toString());

        RefreshTokenEntity stored = new RefreshTokenEntity();
        stored.setUserId(userId);
        stored.setTokenHash(JwtService.sha256Hex("old-refresh"));
        stored.setDeviceId("web");
        stored.setExpiresAt(Instant.now().plus(1, ChronoUnit.DAYS));
        when(refreshRepo.findByTokenHash(JwtService.sha256Hex("old-refresh"))).thenReturn(Optional.of(stored));

        UserEntity user = new UserEntity();
        user.setId(userId);
        user.setTenantId(tenantId);
        user.setUsername("salesexec");
        user.setFullName("Sales Exec");
        user.setRole(UserRole.SALES_EXECUTIVE);
        user.setActive(true);
        when(userRepo.findById(userId)).thenReturn(Optional.of(user));

        AuthService service = buildService(userRepo, refreshRepo, jwtService, reuseService, em);
        TokenResponse response = service.refresh(new RefreshTokenRequest("old-refresh", "web"), "127.0.0.1");

        assertEquals("new-access", response.accessToken());
        assertEquals("new-refresh", response.refreshToken());
        assertEquals(tenantId, TenantContext.getTenantId());
        assertNotNull(stored.getRevokedAt());
        verify(refreshRepo, Mockito.times(2)).save(any(RefreshTokenEntity.class));
    }

    @Test
    void revokedRefreshTokenTriggersSessionRevocation() {
        UUID userId = UUID.randomUUID();
        RefreshTokenRepository refreshRepo = Mockito.mock(RefreshTokenRepository.class);
        JwtService jwtService = Mockito.mock(JwtService.class);
        RefreshTokenReuseService reuseService = Mockito.mock(RefreshTokenReuseService.class);
        EntityManager em = Mockito.mock(EntityManager.class);
        Query resolveQuery = Mockito.mock(Query.class);
        Query setConfigQuery = Mockito.mock(Query.class);

        Claims claims = Mockito.mock(Claims.class);
        when(claims.getSubject()).thenReturn(userId.toString());
        when(jwtService.parseAndValidate("reused-token", "refresh")).thenReturn(claims);
        when(em.createNativeQuery("SELECT resolve_user_tenant_id_by_id(:uid)")).thenReturn(resolveQuery);
        when(resolveQuery.setParameter("uid", userId)).thenReturn(resolveQuery);
        when(resolveQuery.getSingleResult()).thenReturn(null);
        when(em.createNativeQuery(anyString())).thenReturn(resolveQuery);

        RefreshTokenEntity stored = new RefreshTokenEntity();
        stored.setUserId(userId);
        stored.setRevokedAt(Instant.now().minusSeconds(60));
        when(refreshRepo.findByTokenHash(JwtService.sha256Hex("reused-token"))).thenReturn(Optional.of(stored));

        AuthService service = buildService(Mockito.mock(UserRepository.class), refreshRepo, jwtService, reuseService, em);
        assertThrows(BadCredentialsException.class,
                () -> service.refresh(new RefreshTokenRequest("reused-token", "web"), "127.0.0.1"));
        verify(reuseService).revokeAllUserSessions(userId, "127.0.0.1");
    }

    @Test
    void logoutResolvesTenantContextAndRevokesActiveTokens() {
        UUID userId = UUID.randomUUID();
        UUID tenantId = UUID.randomUUID();
        RefreshTokenRepository refreshRepo = Mockito.mock(RefreshTokenRepository.class);
        RefreshTokenEntity active = new RefreshTokenEntity();
        active.setUserId(userId);
        when(refreshRepo.findByUserIdAndRevokedAtIsNull(userId)).thenReturn(List.of(active));

        EntityManager em = Mockito.mock(EntityManager.class);
        Query resolveQuery = Mockito.mock(Query.class);
        Query setConfigQuery = Mockito.mock(Query.class);
        when(em.createNativeQuery("SELECT resolve_user_tenant_id_by_id(:uid)")).thenReturn(resolveQuery);
        when(resolveQuery.setParameter("uid", userId)).thenReturn(resolveQuery);
        when(resolveQuery.getSingleResult()).thenReturn(tenantId);
        when(em.createNativeQuery("SELECT set_config('app.current_tenant_id', :tid, true)")).thenReturn(setConfigQuery);
        when(setConfigQuery.setParameter("tid", tenantId.toString())).thenReturn(setConfigQuery);
        when(setConfigQuery.getSingleResult()).thenReturn(tenantId.toString());

        AuthService service = buildService(
                Mockito.mock(UserRepository.class),
                refreshRepo,
                Mockito.mock(JwtService.class),
                Mockito.mock(RefreshTokenReuseService.class),
                em
        );
        service.logout(userId, null, "127.0.0.1");

        assertNotNull(active.getRevokedAt());
        verify(refreshRepo).saveAll(List.of(active));
    }
}
