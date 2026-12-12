package com.project.modules.security.application.service;

import com.project.modules.authorization.application.service.PermissionService;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.platformsettings.config.AppProperties;
import com.project.modules.security.infrastructure.JwtAuthenticationFilter;
import com.project.modules.tenancy.api.TenantContext;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TokenRevocationSecurityTest {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
        SecurityContextHolder.clearContext();
    }

    @SuppressWarnings("unchecked")
    private TokenRevocationService createRevocationService() {
        ObjectProvider<StringRedisTemplate> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(null);
        return new TokenRevocationService(provider);
    }

    private JwtService createJwtService() {
        AppProperties props = new AppProperties();
        props.setSecretKey("test-secret-key-at-least-32-bytes-long-for-hs256");
        props.setAccessTokenMinutes(15);
        props.setRefreshTokenDays(7);
        return new JwtService(props);
    }

    @Test
    void accessTokenIncludesJtiAndCanBeRevoked() {
        JwtService jwtService = createJwtService();
        TokenRevocationService revocationService = createRevocationService();
        UUID userId = UUID.randomUUID();

        String token = jwtService.createAccessToken(userId, "COMPANY_ADMIN", "admin");
        Claims claims = jwtService.parseAndValidate(token, "access");
        assertNotNull(claims);
        assertNotNull(claims.getId());
        assertFalse(claims.getId().isBlank());

        assertFalse(revocationService.isRevoked(claims.getId()));
        revocationService.revokeToken(claims.getId(), Duration.ofMinutes(5));
        assertTrue(revocationService.isRevoked(claims.getId()));
    }

    @Test
    void bulkUserRevocationRejectsEarlierTokensOnly() {
        TokenRevocationService revocationService = createRevocationService();
        UUID userId = UUID.randomUUID();
        Instant issuedBefore = Instant.now().minusSeconds(10);

        revocationService.revokeAllForUser(userId, Duration.ofMinutes(5));

        assertTrue(revocationService.isUserRevoked(userId, issuedBefore));
        assertFalse(revocationService.isUserRevoked(userId, Instant.now().plusSeconds(2)));
    }

    @Test
    void jwtFilterRejectsRevokedAccessToken() throws Exception {
        JwtService jwtService = createJwtService();
        TokenRevocationService revocationService = createRevocationService();
        UserRepository userRepo = mock(UserRepository.class);
        PermissionService permService = mock(PermissionService.class);

        UUID tenantId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        UserEntity user = new UserEntity();
        user.setId(userId);
        user.setTenantId(tenantId);
        user.setUsername("ops_user");
        user.setRole(UserRole.COMPANY_ADMIN);
        user.setActive(true);

        when(userRepo.findById(userId)).thenReturn(Optional.of(user));
        when(permService.resolveEffectivePermissionCodes(user)).thenReturn(Set.of("USER_VIEW"));

        String token = jwtService.createAccessToken(userId, "COMPANY_ADMIN", "ops_user");
        Claims claims = jwtService.parseAndValidate(token, "access");
        assertNotNull(claims);
        revocationService.revokeToken(claims.getId(), Duration.ofMinutes(5));

        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(
                jwtService, userRepo, permService, null, revocationService
        );
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.addHeader("Authorization", "Bearer " + token);
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = Mockito.mock(FilterChain.class);

        filter.doFilter(req, res, chain);

        assertEquals(401, res.getStatus());
        assertNull(SecurityContextHolder.getContext().getAuthentication());
        verify(chain, never()).doFilter(req, res);
    }
}
