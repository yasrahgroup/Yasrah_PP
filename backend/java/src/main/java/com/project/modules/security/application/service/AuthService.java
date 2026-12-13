package com.project.modules.security.application.service;

import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.platformsettings.config.AppProperties;
import com.project.modules.security.application.dto.AuthDtos.*;
import com.project.modules.security.domain.model.RefreshTokenEntity;
import com.project.modules.security.infrastructure.repository.RefreshTokenRepository;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import io.jsonwebtoken.Claims;
import jakarta.persistence.EntityManager;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final AuthAuditPublisher authAuditPublisher;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AppProperties properties;
    private final AuthTenantResolver authTenantResolver;
    private final RefreshTokenReuseService refreshTokenReuseService;
    private final TokenRevocationService tokenRevocationService;

    @Autowired
    public AuthService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            AuthAuditPublisher authAuditPublisher,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            AppProperties properties,
            AuthTenantResolver authTenantResolver,
            RefreshTokenReuseService refreshTokenReuseService,
            ObjectProvider<TokenRevocationService> tokenRevocationServiceProvider
    ) {
        this(
                userRepository,
                refreshTokenRepository,
                authAuditPublisher,
                passwordEncoder,
                jwtService,
                properties,
                authTenantResolver,
                refreshTokenReuseService,
                tokenRevocationServiceProvider != null ? tokenRevocationServiceProvider.getIfAvailable() : null
        );
    }

    public AuthService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            AuthAuditPublisher authAuditPublisher,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            AppProperties properties,
            AuthTenantResolver authTenantResolver,
            RefreshTokenReuseService refreshTokenReuseService,
            TokenRevocationService tokenRevocationService
    ) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.authAuditPublisher = authAuditPublisher != null ? authAuditPublisher : new AuthAuditPublisher(null, null);
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.properties = properties;
        this.authTenantResolver = authTenantResolver != null ? authTenantResolver : new AuthTenantResolver((TenantRepository) null, null);
        this.refreshTokenReuseService = refreshTokenReuseService;
        this.tokenRevocationService = tokenRevocationService;
    }

    /** Legacy constructor retained for backward compatibility with existing unit tests. */
    public AuthService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            SecurityAuditService securityAuditService,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            AppProperties properties,
            TenantRepository tenantRepository,
            RefreshTokenReuseService refreshTokenReuseService,
            EntityManager entityManager
    ) {
        this(
                userRepository,
                refreshTokenRepository,
                new AuthAuditPublisher(securityAuditService, null),
                passwordEncoder,
                jwtService,
                properties,
                new AuthTenantResolver(tenantRepository, entityManager),
                refreshTokenReuseService,
                (TokenRevocationService) null
        );
    }

    /** Legacy constructor retained for backward compatibility with existing unit tests. */
    public AuthService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            SecurityAuditService securityAuditService,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            AppProperties properties,
            TenantRepository tenantRepository,
            RefreshTokenReuseService refreshTokenReuseService,
            EntityManager entityManager,
            TokenRevocationService tokenRevocationService
    ) {
        this(
                userRepository,
                refreshTokenRepository,
                new AuthAuditPublisher(securityAuditService, null),
                passwordEncoder,
                jwtService,
                properties,
                new AuthTenantResolver(tenantRepository, entityManager),
                refreshTokenReuseService,
                tokenRevocationService
        );
    }

    @Transactional
    public TokenResponse login(LoginRequest request, String ipAddress) {
        authTenantResolver.resolveAndBindForUsername(request.username());

        UserEntity user = userRepository.findByUsername(request.username()).orElse(null);
        if (user == null || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            authAuditPublisher.publish(user != null ? user.getId() : null, request.username(), "LOGIN_FAILED", ipAddress,
                    Map.of("reason", "Invalid username or password"));
            throw new BadCredentialsException("Invalid username or password");
        }
        if (!user.isActive() || "SUSPENDED".equalsIgnoreCase(user.getAccountStatus())
                || "LOCKED".equalsIgnoreCase(user.getAccountStatus())
                || "DEACTIVATED".equalsIgnoreCase(user.getAccountStatus())) {
            authAuditPublisher.publish(user.getId(), user.getUsername(), "LOGIN_FAILED", ipAddress,
                    Map.of("reason", "User account is inactive or " + user.getAccountStatus()));
            throw new BadCredentialsException("User account is inactive");
        }

        // Check if user's tenant is suspended/deactivated via isolated auth-facing boundary
        if (user.getTenantId() != null) {
            String tenantStatus = authTenantResolver.resolveTenantStatus(user.getTenantId());
            if ("SUSPENDED".equalsIgnoreCase(tenantStatus) || "DEACTIVATED".equalsIgnoreCase(tenantStatus)) {
                authAuditPublisher.publish(user.getId(), user.getUsername(), "LOGIN_FAILED", ipAddress,
                        Map.of("reason", "Tenant is " + tenantStatus));
                throw new BadCredentialsException("Tenant account is " + tenantStatus.toLowerCase());
            }
        }

        user.setLastLoginAt(Instant.now());
        userRepository.save(user);

        TokenResponse tokens = issueTokenPair(user, request.deviceId());
        authAuditPublisher.publish(user.getId(), user.getUsername(), "LOGIN_SUCCESS", ipAddress,
                Map.of("device_id", request.deviceId() != null ? request.deviceId() : "web"));
        return tokens;
    }

    @Transactional
    public TokenResponse refresh(RefreshTokenRequest request, String ipAddress) {
        Claims claims = jwtService.parseAndValidate(request.refreshToken(), "refresh");
        if (claims == null) {
            throw new BadCredentialsException("Invalid or expired refresh token");
        }

        UUID tokenUserId = null;
        try {
            tokenUserId = UUID.fromString(claims.getSubject());
        } catch (IllegalArgumentException ignored) {
        }
        if (tokenUserId != null) {
            authTenantResolver.resolveAndBindForUserId(tokenUserId);
        }

        String tokenHash = JwtService.sha256Hex(request.refreshToken());
        RefreshTokenEntity stored = refreshTokenRepository.findByTokenHash(tokenHash).orElse(null);

        if (stored == null) {
            authAuditPublisher.publish(tokenUserId, null, "REFRESH_TOKEN_UNRECOGNIZED", ipAddress,
                    Map.of("reason", "Refresh token not found in active store"));
            throw new BadCredentialsException("Invalid or unrecognized refresh token");
        }

        if (stored.getRevokedAt() != null) {
            // Refresh token reuse detected -> revoke all active sessions for this user
            // Use a separate transaction to ensure revocation persists even if this transaction rolls back
            refreshTokenReuseService.revokeAllUserSessions(stored.getUserId(), ipAddress);
            throw new BadCredentialsException("Refresh token has been revoked");
        }

        if (stored.getExpiresAt().isBefore(Instant.now())) {
            throw new BadCredentialsException("Refresh token has expired");
        }

        UserEntity user = userRepository.findById(stored.getUserId())
                .filter(UserEntity::isActive)
                .orElseThrow(() -> new BadCredentialsException("User not found or inactive"));

        // Ensure tenant was not suspended after token issuance
        if (user.getTenantId() != null) {
            String tenantStatus = authTenantResolver.resolveTenantStatus(user.getTenantId());
            if ("SUSPENDED".equalsIgnoreCase(tenantStatus) || "DEACTIVATED".equalsIgnoreCase(tenantStatus)) {
                authAuditPublisher.publish(user.getId(), user.getUsername(), "REFRESH_FAILED", ipAddress,
                        Map.of("reason", "Tenant is " + tenantStatus));
                throw new BadCredentialsException("Tenant account is " + tenantStatus.toLowerCase());
            }
        }

        String newAccessToken = jwtService.createAccessToken(user.getId(), user.getRole().name(), user.getUsername());
        String newRefreshToken = jwtService.createRefreshToken(user.getId(), user.getRole().name());
        String newHash = JwtService.sha256Hex(newRefreshToken);

        stored.setRevokedAt(Instant.now());
        stored.setReplacedByTokenHash(newHash);
        refreshTokenRepository.save(stored);

        RefreshTokenEntity replacement = new RefreshTokenEntity();
        replacement.setUserId(user.getId());
        replacement.setTokenHash(newHash);
        replacement.setDeviceId(request.deviceId() != null ? request.deviceId() : stored.getDeviceId());
        replacement.setExpiresAt(Instant.now().plus(properties.getRefreshTokenDays(), ChronoUnit.DAYS));
        refreshTokenRepository.save(replacement);

        return new TokenResponse(
                newAccessToken,
                "bearer",
                properties.getAccessTokenMinutes() * 60L,
                newRefreshToken,
                toUserResponse(user)
        );
    }

    @Transactional
    public void logout(UUID userId, String refreshToken, String ipAddress) {
        logout(userId, refreshToken, null, ipAddress);
    }

    @Transactional
    public void logout(UUID userId, String refreshToken, String accessToken, String ipAddress) {
        if (userId != null) {
            authTenantResolver.resolveAndBindForUserId(userId);
        }
        Instant now = Instant.now();
        if (tokenRevocationService != null && accessToken != null && !accessToken.isBlank()) {
            Claims accessClaims = jwtService.parseAndValidate(accessToken, "access");
            if (accessClaims != null && accessClaims.getId() != null && accessClaims.getExpiration() != null) {
                Duration remaining = Duration.between(now, accessClaims.getExpiration().toInstant());
                if (!remaining.isNegative() && !remaining.isZero()) {
                    tokenRevocationService.revokeToken(accessClaims.getId(), remaining);
                }
            }
        }
        if (refreshToken != null && !refreshToken.isBlank()) {
            String hash = JwtService.sha256Hex(refreshToken);
            refreshTokenRepository.findByTokenHash(hash).ifPresent(entity -> {
                entity.setRevokedAt(now);
                refreshTokenRepository.save(entity);
            });
        } else if (userId != null) {
            List<RefreshTokenEntity> active = refreshTokenRepository.findByUserIdAndRevokedAtIsNull(userId);
            active.forEach(t -> t.setRevokedAt(now));
            refreshTokenRepository.saveAll(active);
            if (tokenRevocationService != null) {
                tokenRevocationService.revokeAllForUser(userId, Duration.ofMinutes(properties.getAccessTokenMinutes()));
            }
        }
        authAuditPublisher.publish(userId, null, "LOGOUT", ipAddress, Map.of());
    }

    @Transactional
    public int revokeAllUserSessions(UUID targetUserId, UUID actorId, String actorUsername) {
        List<RefreshTokenEntity> active = refreshTokenRepository.findByUserIdAndRevokedAtIsNull(targetUserId);
        Instant now = Instant.now();
        active.forEach(t -> t.setRevokedAt(now));
        refreshTokenRepository.saveAll(active);
        if (tokenRevocationService != null) {
            tokenRevocationService.revokeAllForUser(targetUserId, Duration.ofMinutes(properties.getAccessTokenMinutes()));
        }
        authAuditPublisher.publish(targetUserId, actorUsername, "SESSIONS_REVOKED", null,
                Map.of("revoked_count", active.size(), "actor_id", actorId != null ? actorId.toString() : "system"));
        return active.size();
    }

    public UserResponse toUserResponse(UserEntity user) {
        return new UserResponse(
                user.getId(),
                user.getUsername(),
                user.getFullName(),
                user.getRole().name(),
                user.isActive(),
                user.getCreatedAt(),
                user.getTenantId()
        );
    }

    private TokenResponse issueTokenPair(UserEntity user, String deviceId) {
        String accessToken = jwtService.createAccessToken(user.getId(), user.getRole().name(), user.getUsername());
        String refreshToken = jwtService.createRefreshToken(user.getId(), user.getRole().name());

        RefreshTokenEntity entity = new RefreshTokenEntity();
        entity.setUserId(user.getId());
        entity.setTokenHash(JwtService.sha256Hex(refreshToken));
        entity.setDeviceId(deviceId);
        entity.setExpiresAt(Instant.now().plus(properties.getRefreshTokenDays(), ChronoUnit.DAYS));
        refreshTokenRepository.save(entity);

        return new TokenResponse(
                accessToken,
                "bearer",
                properties.getAccessTokenMinutes() * 60L,
                refreshToken,
                toUserResponse(user)
        );
    }
}
