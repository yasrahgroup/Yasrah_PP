package com.project.modules.authorization.web.controller;

import com.project.modules.authorization.application.service.AuthorizationEvaluator;
import com.project.modules.authorization.application.service.RbacPermissionEngine;
import com.project.modules.authorization.domain.model.PermissionAction;
import com.project.modules.authorization.domain.model.RbacModule;
import com.project.modules.authorization.domain.model.RecordScope;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.security.api.UserPrincipal;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/**
 * REST endpoints for authorization management including permission resolution, catalog, and cache refresh.
 */
@RestController
@RequestMapping("/api/v1/authz")
public class AuthorizationController {

    private final AuthorizationEvaluator authz;
    private final RbacPermissionEngine rbacPermissionEngine;
    private final UserRepository userRepository;

    public AuthorizationController(
            AuthorizationEvaluator authz,
            RbacPermissionEngine rbacPermissionEngine,
            UserRepository userRepository
    ) {
        this.authz = authz;
        this.rbacPermissionEngine = rbacPermissionEngine;
        this.userRepository = userRepository;
    }

    @GetMapping("/permissions")
    public ResponseEntity<Map<String, Object>> getMyPermissions(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) UUID userId
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        UUID targetId = (userId != null && (principal.isPlatformRole() || userId.equals(principal.getId())))
                ? userId : principal.getId();
        UserEntity user = userRepository.findById(targetId).orElse(null);
        Map<String, RbacPermissionEngine.EffectivePermission> matrix = user != null
                ? rbacPermissionEngine.evaluateUserMatrix(user)
                : Map.of();
        return ResponseEntity.ok(Map.of(
                "userId", targetId,
                "role", principal.getRole().name(),
                "isPlatformRole", principal.isPlatformRole(),
                "permissions", principal.getPermissions(),
                "moduleMatrix", matrix
        ));
    }

    @GetMapping("/catalog")
    public ResponseEntity<Map<String, Object>> getRbacCatalog() {
        List<Map<String, String>> modules = Arrays.stream(RbacModule.values())
                .map(m -> Map.of("key", m.name(), "name", m.displayName(), "featureKey", m.featureKey()))
                .toList();
        List<String> actions = Arrays.stream(PermissionAction.values()).map(Enum::name).toList();
        List<String> scopes = Arrays.stream(RecordScope.values()).filter(s -> s != RecordScope.NONE).map(Enum::name).toList();
        return ResponseEntity.ok(Map.of(
                "modules", modules,
                "actions", actions,
                "dataScopes", scopes
        ));
    }

    /**
     * Check if the current user has a specific permission.
     */
    @GetMapping("/check")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR','PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_SUPPORT')")
    public ResponseEntity<Map<String, Object>> checkPermission(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam String permissionCode,
            @RequestParam(required = false) String featureKey
    ) {
        Authentication auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        boolean allowed = authz.allow(auth, permissionCode, featureKey);
        return ResponseEntity.ok(Map.of(
                "permissionCode", permissionCode,
                "featureKey", featureKey,
                "allowed", allowed
        ));
    }

    /**
     * Check if the current user has record-level access.
     */
    @PostMapping("/check-record")
    public ResponseEntity<Map<String, Object>> checkRecordAccess(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody RecordAccessRequest request
    ) {
        Authentication auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        boolean allowed = authz.hasRecordAccess(
                auth,
                request.permissionCode(),
                request.scope(),
                request.recordId(),
                request.recordTenantId(),
                request.recordBranchId(),
                request.recordDepartmentId(),
                request.recordOwnerId(),
                request.recordAssignedToId()
        );
        return ResponseEntity.ok(Map.of(
                "permissionCode", request.permissionCode(),
                "scope", request.scope(),
                "recordId", request.recordId(),
                "allowed", allowed
        ));
    }

    /**
     * Refresh/invalidate user's permission cache.
     * Call this after role changes to immediately reflect new permissions.
     */
    @PostMapping("/refresh")
    public ResponseEntity<Map<String, Object>> refreshPermissions(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        authz.invalidateUserPermissions(principal.getId());
        return ResponseEntity.ok(Map.of(
                "message", "Permission cache invalidated",
                "userId", principal.getId(),
                "timestamp", System.currentTimeMillis()
        ));
    }

    /**
     * Admin endpoint to refresh all permissions for a tenant.
     */
    @PostMapping("/refresh/tenant/{tenantId}")
    public ResponseEntity<Map<String, Object>> refreshTenantPermissions(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID tenantId
    ) {
        if (!principal.isPlatformRole() && !principal.getTenantId().equals(tenantId)) {
            return ResponseEntity.status(403).body(Map.of("error", "Access denied"));
        }
        authz.invalidateTenantPermissions(tenantId);
        return ResponseEntity.ok(Map.of(
                "message", "Tenant permission cache invalidated",
                "tenantId", tenantId,
                "timestamp", System.currentTimeMillis()
        ));
    }

    /**
     * Admin endpoint to refresh all permissions globally.
     */
    @PostMapping("/refresh/all")
    public ResponseEntity<Map<String, Object>> refreshAllPermissions(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        if (!principal.isPlatformRole()) {
            return ResponseEntity.status(403).body(Map.of("error", "Platform admin access required"));
        }
        authz.invalidateAllPermissions();
        return ResponseEntity.ok(Map.of(
                "message", "All permission caches invalidated",
                "timestamp", System.currentTimeMillis()
        ));
    }

    /**
     * Get cache statistics.
     */
    @GetMapping("/cache/stats")
    public ResponseEntity<Map<String, Object>> getCacheStats(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        if (!principal.isPlatformRole()) {
            return ResponseEntity.status(403).body(Map.of("error", "Platform admin access required"));
        }
        return ResponseEntity.ok(Map.of(
                "cacheSize", authz.getCacheSize(),
                "timestamp", System.currentTimeMillis()
        ));
    }

    public record RecordAccessRequest(
            String permissionCode,
            RecordScope scope,
            UUID recordId,
            UUID recordTenantId,
            UUID recordBranchId,
            UUID recordDepartmentId,
            UUID recordOwnerId,
            UUID recordAssignedToId
    ) {}
}