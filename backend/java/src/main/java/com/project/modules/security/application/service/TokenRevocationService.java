package com.project.modules.security.application.service;

import com.project.modules.tenancy.api.TenantContext;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Supports distributed token revocation in Redis with a local fallback when Redis is disabled.
 */
@Service
public class TokenRevocationService {

    private final StringRedisTemplate redisTemplate;
    private final Map<String, Instant> localRevocations = new ConcurrentHashMap<>();

    public TokenRevocationService(ObjectProvider<StringRedisTemplate> redisTemplateProvider) {
        this.redisTemplate = redisTemplateProvider.getIfAvailable();
    }

    public void revokeToken(String tokenId, Duration ttl) {
        if (tokenId == null || tokenId.isBlank()) {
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
}
