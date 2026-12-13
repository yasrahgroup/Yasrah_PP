package com.project.modules.security.application.service;

import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.platformsettings.config.AppProperties;
import com.project.modules.security.domain.model.RefreshTokenEntity;
import com.project.modules.security.infrastructure.repository.RefreshTokenRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Persists session revocation independently from the failed refresh request transaction. */
@Service
public class RefreshTokenReuseService {
    private final RefreshTokenRepository refreshTokenRepository;
    private final AuthAuditPublisher authAuditPublisher;
    private final TokenRevocationService tokenRevocationService;
    private final AppProperties properties;

    public RefreshTokenReuseService(
            RefreshTokenRepository refreshTokenRepository,
            SecurityAuditService securityAuditService
    ) {
        this(refreshTokenRepository, new AuthAuditPublisher(securityAuditService, null), (TokenRevocationService) null, null);
    }

    @Autowired
    public RefreshTokenReuseService(
            RefreshTokenRepository refreshTokenRepository,
            AuthAuditPublisher authAuditPublisher,
            ObjectProvider<TokenRevocationService> tokenRevocationServiceProvider,
            ObjectProvider<AppProperties> propertiesProvider
    ) {
        this(
                refreshTokenRepository,
                authAuditPublisher,
                tokenRevocationServiceProvider != null ? tokenRevocationServiceProvider.getIfAvailable() : null,
                propertiesProvider != null ? propertiesProvider.getIfAvailable() : null
        );
    }

    public RefreshTokenReuseService(
            RefreshTokenRepository refreshTokenRepository,
            SecurityAuditService securityAuditService,
            TokenRevocationService tokenRevocationService,
            AppProperties properties
    ) {
        this(refreshTokenRepository, new AuthAuditPublisher(securityAuditService, null), tokenRevocationService, properties);
    }

    public RefreshTokenReuseService(
            RefreshTokenRepository refreshTokenRepository,
            AuthAuditPublisher authAuditPublisher,
            TokenRevocationService tokenRevocationService,
            AppProperties properties
    ) {
        this.refreshTokenRepository = refreshTokenRepository;
        this.authAuditPublisher = authAuditPublisher != null ? authAuditPublisher : new AuthAuditPublisher(null, null);
        this.tokenRevocationService = tokenRevocationService;
        this.properties = properties;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void revokeAllUserSessions(UUID userId, String ipAddress) {
        List<RefreshTokenEntity> activeTokens = refreshTokenRepository.findByUserIdAndRevokedAtIsNull(userId);
        Instant now = Instant.now();
        activeTokens.forEach(token -> token.setRevokedAt(now));
        refreshTokenRepository.saveAll(activeTokens);
        if (tokenRevocationService != null) {
            long minutes = properties != null ? properties.getAccessTokenMinutes() : 30L;
            tokenRevocationService.revokeAllForUser(userId, Duration.ofMinutes(minutes));
        }
        authAuditPublisher.publish(userId, null, "REFRESH_TOKEN_REUSE", ipAddress,
                Map.of("revoked_sessions", activeTokens.size()));
    }
}
