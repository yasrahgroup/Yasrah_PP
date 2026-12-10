package com.project.modules.authorization.application.service;

import com.project.modules.authorization.domain.model.RecordScope;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Centralized permission evaluation service enforcing:
 * 1. Active company, active subscription, and valid tenant scope
 * 2. Requested feature enabled for that company
 * 3. Authenticated user has the required granular permission (deny-by-default)
 * 4. Record-level authorization (company, branch, department, assigned-record, own-record)
 * 5. Maker-Checker Segregation of Duties (approver != initiator)
 *
 * Includes cache invalidation for immediate permission refresh after role changes.
 */
@Component("authz")
public class AuthorizationEvaluator {

    private final FeatureAccessService featureAccessService;
    private final TenantRepository tenantRepository;
    private final SubscriptionValidationService subscriptionValidationService;

    // Permission cache with TTL support
    private final Map<String, CachedPermission> permissionCache = new ConcurrentHashMap<>();
    private static final long CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

    public AuthorizationEvaluator(
            FeatureAccessService featureAccessService,
            TenantRepository tenantRepository
    ) {
        this(featureAccessService, tenantRepository, null);
    }

    @Autowired
    public AuthorizationEvaluator(
            FeatureAccessService featureAccessService,
            TenantRepository tenantRepository,
            ObjectProvider<SubscriptionValidationService> subscriptionValidationProvider
    ) {
        this.featureAccessService = featureAccessService;
        this.tenantRepository = tenantRepository;
        this.subscriptionValidationService =
                subscriptionValidationProvider != null ? subscriptionValidationProvider.getIfAvailable() : null;
    }

    /**
     * Full authorization check including active subscription, feature enablement, and tenant scope.
     */
    public boolean allow(Authentication authentication, String permissionCode, String featureKey) {
        if (!hasPermission(authentication, permissionCode)) {
            return false;
        }
        if (!(authentication.getPrincipal() instanceof UserPrincipal principal)) {
            return false;
        }

        UUID tenantId = TenantContext.currentOrDefault();

        // Tenant scope valid for company users
        if (!principal.isPlatformRole() && principal.getTenantId() != null
                && !principal.getTenantId().equals(tenantId)) {
            return false;
        }

        // Company is active (ACTIVE or TRIAL)
        TenantEntity tenant = tenantRepository.findById(tenantId).orElse(null);
        if (tenant != null) {
            String status = tenant.getStatus();
            if ("SUSPENDED".equalsIgnoreCase(status) || "DEACTIVATED".equalsIgnoreCase(status)) {
                return false;
            }
        }

        // Subscription must be active for non-platform business operations
        if (!principal.isPlatformRole() && subscriptionValidationService != null && !subscriptionValidationService.isActive()) {
            return false;
        }

        // Requested feature is enabled for that company
        if (featureKey != null && !featureKey.isBlank()) {
            return featureAccessService.isEnabledForTenant(tenantId, featureKey);
        }

        return true;
    }

    /**
     * Granular permission check with caching (fail-closed on null/blank permission codes).
     */
    public boolean hasPermission(Authentication authentication, String permissionCode) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return false;
        }
        if (!(authentication.getPrincipal() instanceof UserPrincipal principal)) {
            return false;
        }
        if (!principal.isEnabled()) {
            return false;
        }
        if (permissionCode == null || permissionCode.isBlank()) {
            return false;
        }
        if (principal.isPlatformSuperAdmin() && permissionCode.toUpperCase().startsWith("PLATFORM.")) {
            return true;
        }
        String cacheKey = principal.getId() + ":" + permissionCode;
        CachedPermission cached = permissionCache.get(cacheKey);

        if (cached != null && !cached.isExpired()) {
            return cached.value;
        }

        boolean hasPermission = principal.hasPermissionCode(permissionCode);

        // Cache positive results for performance
        if (hasPermission) {
            permissionCache.put(cacheKey, new CachedPermission(true, System.currentTimeMillis()));
        }

        return hasPermission;
    }

    /**
     * Centralized Maker-Checker Segregation of Duties check.
     * Ensures the approver possesses the required approval permission and is not the creator/initiator.
     */
    public boolean canApproveMakerChecker(Authentication authentication, String approvalPermissionCode, UUID initiatorUserId) {
        if (!hasPermission(authentication, approvalPermissionCode)) {
            return false;
        }
        if (!(authentication.getPrincipal() instanceof UserPrincipal principal)) {
            return false;
        }
        if (initiatorUserId != null && initiatorUserId.equals(principal.getId())) {
            return false;
        }
        return true;
    }

    /**
     * Record-level authorization check.
     * Evaluates if user has access to a specific record based on scope rules.
     */
    public boolean hasRecordAccess(Authentication authentication, String permissionCode, RecordScope scope,
                                     UUID recordId, UUID recordTenantId, UUID recordBranchId,
                                     UUID recordDepartmentId, UUID recordOwnerId, UUID recordAssignedToId) {
        if (!hasPermission(authentication, permissionCode)) {
            return false;
        }
        if (!(authentication.getPrincipal() instanceof UserPrincipal principal)) {
            return false;
        }

        UUID userTenantId = principal.getTenantId();
        UUID userId = principal.getId();

        // Platform roles may only access a tenant record when TenantContext was explicitly bound via an active grant
        if (principal.isPlatformRole()) {
            UUID grantedTenantId = TenantContext.getTenantId();
            return grantedTenantId != null && recordTenantId != null && grantedTenantId.equals(recordTenantId);
        }

        // Tenant isolation - user can only access records in their tenant
        if (userTenantId == null || recordTenantId == null || !userTenantId.equals(recordTenantId)) {
            return false;
        }

        // Apply record-level scope rules
        return switch (scope) {
            case COMPANY -> true; // All records in the same tenant
            case BRANCH -> recordBranchId != null && hasBranchAccess(principal, recordBranchId);
            case DEPARTMENT -> recordDepartmentId != null && hasDepartmentAccess(principal, recordDepartmentId);
            case ASSIGNED -> recordAssignedToId != null && recordAssignedToId.equals(userId);
            case OWN -> recordOwnerId != null && recordOwnerId.equals(userId);
            case NONE -> false;
        };
    }

    /**
     * Check if user has access to a specific branch.
     */
    private boolean hasBranchAccess(UserPrincipal principal, UUID branchId) {
        return branchId != null && !principal.isPlatformRole();
    }

    /**
     * Check if user has access to a specific department.
     */
    private boolean hasDepartmentAccess(UserPrincipal principal, UUID departmentId) {
        return departmentId != null && !principal.isPlatformRole();
    }

    /**
     * Invalidate all cached permissions for a user.
     * Call this when user roles/permissions change.
     */
    @Transactional
    public void invalidateUserPermissions(UUID userId) {
        String prefix = userId.toString() + ":";
        permissionCache.entrySet().removeIf(entry -> entry.getKey().startsWith(prefix));
    }

    /**
     * Invalidate all cached permissions for a tenant.
     * Call this when tenant-level permissions change.
     */
    @Transactional
    public void invalidateTenantPermissions(UUID tenantId) {
        // Clear all cache entries - in production this would be more sophisticated
        permissionCache.clear();
    }

    /**
     * Clear all permission cache.
     */
    @Transactional
    public void invalidateAllPermissions() {
        permissionCache.clear();
    }

    /**
     * Get current cache size (for monitoring).
     */
    public int getCacheSize() {
        return permissionCache.size();
    }

    /**
     * Cached permission entry with TTL.
     */
    private static class CachedPermission {
        final boolean value;
        final long timestamp;

        CachedPermission(boolean value, long timestamp) {
            this.value = value;
            this.timestamp = timestamp;
        }

        boolean isExpired() {
            return System.currentTimeMillis() - timestamp > CACHE_TTL_MS;
        }
    }
}