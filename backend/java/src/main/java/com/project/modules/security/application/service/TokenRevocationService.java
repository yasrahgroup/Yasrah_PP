package com.project.modules.security.application.service;

import com.project.modules.tenancy.api.TenantContext;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Supports distributed token revocation in Redis with a local fallback when Redis is disabled.
 */
@Service
public class TokenRevocationService {

    private final StringRedisTemplate redisTemplate;
    private final Map<String, Instant> localRevocations = new ConcurrentHashMap<>();
    private final Map<String, UserRevocationEntry> localUserRevocations = new ConcurrentHashMap<>();

    private record UserRevocationEntry(Instant revokedAt, Instant expiresAt) {}

    public TokenRevocationService(ObjectProvider<StringRedisTemplate> redisTemplateProvider) {
        this.redisTemplate = redisTemplateProvider.getIfAvailable();
    }

    public void revokeToken(String tokenId, Duration ttl) {
        if (tokenId == null || tokenId.isBlank() || ttl == null || ttl.isNegative() || ttl.isZero()) {
            return;
        }
        String key = TenantContext.tenantCacheKey("revoked-token", tokenId);
        if (redisTemplate != null) {
            try {
                redisTemplate.opsForValue().set(key, "1", ttl);
                return;
            } catch (Exception ignored) {
                // Fall back to local store if Redis is unreachable
            }
        }
        localRevocations.put(key, Instant.now().plus(ttl));
    }

    public boolean isRevoked(String tokenId) {
        if (tokenId == null || tokenId.isBlank()) {
            return false;
        }
        String key = TenantContext.tenantCacheKey("revoked-token", tokenId);
        if (redisTemplate != null) {
            try {
                return Boolean.TRUE.equals(redisTemplate.hasKey(key));
            } catch (Exception ignored) {
                // Fall back to local store
            }
        }
        Instant expiresAt = localRevocations.get(key);
        if (expiresAt == null) {
            return false;
        }
        if (Instant.now().isAfter(expiresAt)) {
            localRevocations.remove(key);
            return false;
        }
        return true;
    }

    /** Revokes all access tokens issued at or before now for the given user. */
    public void revokeAllForUser(UUID userId, Duration ttl) {
        if (userId == null || ttl == null || ttl.isNegative() || ttl.isZero()) {
            return;
        }
        Instant now = Instant.now();
        String key = "revoked-user:" + userId;
        if (redisTemplate != null) {
            try {
                redisTemplate.opsForValue().set(key, String.valueOf(now.toEpochMilli()), ttl);
                return;
            } catch (Exception ignored) {
                // Fall back to local store if Redis is unreachable
            }
        }
        localUserRevocations.put(key, new UserRevocationEntry(now, now.plus(ttl)));
    }

    /** Returns true if the user's tokens issued at {@code tokenIssuedAt} have been bulk-revoked. */
    public boolean isUserRevoked(UUID userId, Instant tokenIssuedAt) {
        if (userId == null || tokenIssuedAt == null) {
            return false;
        }
        String key = "revoked-user:" + userId;
        if (redisTemplate != null) {
            try {
                String raw = redisTemplate.opsForValue().get(key);
                if (raw != null) {
                    Instant revokedAt = Instant.ofEpochMilli(Long.parseLong(raw));
                    return !tokenIssuedAt.isAfter(revokedAt);
                }
                return false;
            } catch (Exception ignored) {
                // Fall back to local store
            }
        }
        UserRevocationEntry entry = localUserRevocations.get(key);
        if (entry == null) {
            return false;
        }
        if (Instant.now().isAfter(entry.expiresAt())) {
            localUserRevocations.remove(key);
            return false;
        }
        return !tokenIssuedAt.isAfter(entry.revokedAt());
    }
}
