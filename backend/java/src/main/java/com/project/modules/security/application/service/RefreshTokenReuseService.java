package com.project.modules.security.application.service;

import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.security.domain.model.RefreshTokenEntity;
import com.project.modules.security.infrastructure.repository.RefreshTokenRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Persists session revocation independently from the failed refresh request transaction. */
@Service
public class RefreshTokenReuseService {
    private final RefreshTokenRepository refreshTokenRepository;
    private final SecurityAuditService securityAuditService;

    public RefreshTokenReuseService(
            RefreshTokenRepository refreshTokenRepository,
            SecurityAuditService securityAuditService
    ) {
        this.refreshTokenRepository = refreshTokenRepository;
        this.securityAuditService = securityAuditService;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void revokeAllUserSessions(UUID userId, String ipAddress) {
        List<RefreshTokenEntity> activeTokens = refreshTokenRepository.findByUserIdAndRevokedAtIsNull(userId);
        Instant now = Instant.now();
        activeTokens.forEach(token -> token.setRevokedAt(now));
        refreshTokenRepository.saveAll(activeTokens);
        securityAuditService.recordEvent(userId, null, "REFRESH_TOKEN_REUSE", ipAddress,
                Map.of("revoked_sessions", activeTokens.size()));
    }
}
