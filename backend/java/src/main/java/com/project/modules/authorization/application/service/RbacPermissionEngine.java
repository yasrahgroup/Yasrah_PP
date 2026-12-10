package com.project.modules.authorization.application.service;

import com.project.modules.authorization.domain.model.*;
import com.project.modules.authorization.infrastructure.repository.RbacRolePermissionRepository;
import com.project.modules.authorization.infrastructure.repository.RbacRoleRepository;
import com.project.modules.authorization.infrastructure.repository.RbacUserPermissionOverrideRepository;
import com.project.modules.authorization.infrastructure.repository.RbacUserRoleRepository;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import org.springframework.stereotype.Service;

import java.util.*;

/**
 * Centralized RBAC resolution engine supporting:
 * - 13 segregated ERP modules x 10 granular actions
 * - Multi-role assignment per user
 * - Explicit DENY overrides ALLOW (deny-by-default)
 * - Data-level RecordScope (OWN < ASSIGNED < DEPARTMENT < BRANCH < COMPANY)
 */
@Service
public class RbacPermissionEngine {

    public record EffectivePermission(
            String moduleKey,
            String action,
            boolean allowed,
            RecordScope dataScope,
            boolean explicitlyDenied,
            String source
    ) {}

    private static final Map<RecordScope, Integer> SCOPE_RANK = Map.of(
            RecordScope.NONE, 0,
            RecordScope.OWN, 1,
            RecordScope.ASSIGNED, 2,
            RecordScope.DEPARTMENT, 3,
            RecordScope.BRANCH, 4,
            RecordScope.COMPANY, 5
    );

    private final RbacUserRoleRepository userRoleRepository;
    private final RbacRoleRepository roleRepository;
    private final RbacRolePermissionRepository rolePermissionRepository;
    private final RbacUserPermissionOverrideRepository overrideRepository;

    public RbacPermissionEngine(
            RbacUserRoleRepository userRoleRepository,
            RbacRoleRepository roleRepository,
            RbacRolePermissionRepository rolePermissionRepository,
            RbacUserPermissionOverrideRepository overrideRepository
    ) {
        this.userRoleRepository = userRoleRepository;
        this.roleRepository = roleRepository;
        this.rolePermissionRepository = rolePermissionRepository;
        this.overrideRepository = overrideRepository;
    }

    /**
     * Resolves effective module-action permissions for a user.
     * Deny-by-default; explicit DENY from any role or user override always wins.
     */
    public Map<String, EffectivePermission> evaluateUserMatrix(UserEntity user) {
        Map<String, EffectivePermission> matrix = new LinkedHashMap<>();
        Set<String> explicitlyDeniedKeys = new HashSet<>();

        // 1. Seed baseline permissions from primary UserRole (company roles only for ERP modules)
        if (user.getRole() != null && !user.getRole().isPlatformRole()) {
            seedBaseRolePermissions(user.getRole(), matrix);
        }

        // 2. Apply multi-role assignments from rbac_user_roles
        List<RbacUserRoleEntity> assignedRoles = userRoleRepository.findByUserIdAndActiveTrue(user.getId());
        if (!assignedRoles.isEmpty()) {
            List<UUID> roleIds = assignedRoles.stream().map(RbacUserRoleEntity::getRoleId).toList();
            Map<UUID, RbacRoleEntity> activeRoles = new HashMap<>();
            for (RbacRoleEntity r : roleRepository.findAllById(roleIds)) {
                if (r.isActive() && (user.getRole().isPlatformRole() || !"PLATFORM".equalsIgnoreCase(r.getScope()))) {
                    activeRoles.put(r.getId(), r);
                }
            }

            List<RbacRolePermissionEntity> rolePerms = rolePermissionRepository.findByRoleIdIn(new ArrayList<>(activeRoles.keySet()));
            for (RbacRolePermissionEntity rp : rolePerms) {
                String key = permKey(rp.getModuleKey(), rp.getAction());
                if ("DENY".equalsIgnoreCase(rp.getEffect())) {
                    explicitlyDeniedKeys.add(key);
                    matrix.put(key, new EffectivePermission(rp.getModuleKey(), rp.getAction(), false, RecordScope.NONE, true, "ROLE_DENY"));
                } else if (!explicitlyDeniedKeys.contains(key)) {
                    RecordScope incomingScope = parseScope(rp.getDataScope());
                    EffectivePermission existing = matrix.get(key);
                    RecordScope mergedScope = maxScope(existing != null ? existing.dataScope() : RecordScope.NONE, incomingScope);
                    matrix.put(key, new EffectivePermission(rp.getModuleKey(), rp.getAction(), true, mergedScope, false, "ROLE_ALLOW"));
                }
            }
        }

        // 3. Apply explicit user-level overrides (DENY always wins; ALLOW can grant or narrow/broaden scope)
        List<RbacUserPermissionOverrideEntity> overrides = overrideRepository.findByUserId(user.getId());
        for (RbacUserPermissionOverrideEntity ov : overrides) {
            if (!user.getRole().isPlatformRole() && ov.getModuleKey().startsWith("PLATFORM")) {
                continue;
            }
            String key = permKey(ov.getModuleKey(), ov.getAction());
            if ("DENY".equalsIgnoreCase(ov.getEffect())) {
                explicitlyDeniedKeys.add(key);
                matrix.put(key, new EffectivePermission(ov.getModuleKey(), ov.getAction(), false, RecordScope.NONE, true, "USER_OVERRIDE_DENY"));
            } else if (!explicitlyDeniedKeys.contains(key)) {
                RecordScope scope = parseScope(ov.getDataScope());
                matrix.put(key, new EffectivePermission(ov.getModuleKey(), ov.getAction(), true, scope, false, "USER_OVERRIDE_ALLOW"));
            }
        }

        return matrix;
    }

    public Set<String> resolveEffectivePermissionCodes(UserEntity user) {
        Map<String, EffectivePermission> matrix = evaluateUserMatrix(user);
        Set<String> allowed = new LinkedHashSet<>();
        for (EffectivePermission ep : matrix.values()) {
            if (ep.allowed() && !ep.explicitlyDenied()) {
                allowed.add(permKey(ep.moduleKey(), ep.action()));
            }
        }
        return allowed;
    }

    public Set<String> resolveDeniedPermissionCodes(UserEntity user) {
        Map<String, EffectivePermission> matrix = evaluateUserMatrix(user);
        Set<String> denied = new LinkedHashSet<>();
        for (EffectivePermission ep : matrix.values()) {
            if (ep.explicitlyDenied()) {
                denied.add(permKey(ep.moduleKey(), ep.action()));
            }
        }
        return denied;
    }

    private void seedBaseRolePermissions(UserRole role, Map<String, EffectivePermission> matrix) {
        switch (role) {
            case COMPANY_OWNER, COMPANY_SUPER_ADMIN, COMPANY_ADMIN, ADMIN -> {
                for (RbacModule m : RbacModule.values()) {
                    for (PermissionAction a : PermissionAction.values()) {
                        allow(matrix, m, a, RecordScope.COMPANY, "BASE_ROLE");
                    }
                }
            }
            case MANAGER, DEPARTMENT_MANAGER -> {
                for (RbacModule m : RbacModule.values()) {
                    if (m == RbacModule.COMPANY_ADMINISTRATION) {
                        allow(matrix, m, PermissionAction.VIEW, RecordScope.DEPARTMENT, "BASE_ROLE");
                    } else {
                        for (PermissionAction a : PermissionAction.values()) {
                            if (a != PermissionAction.DELETE && a != PermissionAction.CONFIGURE) {
                                allow(matrix, m, a, RecordScope.DEPARTMENT, "BASE_ROLE");
                            }
                        }
                    }
                }
            }
            case SUPERVISOR, PRODUCTION_SUPERVISOR -> {
                allowActions(matrix, RbacModule.PRODUCTION, RecordScope.DEPARTMENT, PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT, PermissionAction.ASSIGN, PermissionAction.PRINT);
                allowActions(matrix, RbacModule.INVENTORY, RecordScope.DEPARTMENT, PermissionAction.VIEW, PermissionAction.EDIT);
                allowActions(matrix, RbacModule.QUALITY, RecordScope.DEPARTMENT, PermissionAction.VIEW, PermissionAction.CREATE);
                allowActions(matrix, RbacModule.NOTIFICATIONS, RecordScope.OWN, PermissionAction.VIEW);
            }
            case EXECUTIVE, SALES_EXECUTIVE -> {
                allowActions(matrix, RbacModule.SALES_CRM, RecordScope.OWN, PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT, PermissionAction.EXPORT, PermissionAction.PRINT);
                allowActions(matrix, RbacModule.REPORTING, RecordScope.OWN, PermissionAction.VIEW);
                allowActions(matrix, RbacModule.NOTIFICATIONS, RecordScope.OWN, PermissionAction.VIEW);
            }
            case SALES_MANAGER -> allowActions(matrix, RbacModule.SALES_CRM, RecordScope.DEPARTMENT, PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT, PermissionAction.APPROVE, PermissionAction.REJECT, PermissionAction.EXPORT, PermissionAction.PRINT, PermissionAction.ASSIGN);
            case PROCUREMENT_MANAGER -> allowActions(matrix, RbacModule.PROCUREMENT, RecordScope.COMPANY, PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT, PermissionAction.APPROVE, PermissionAction.REJECT, PermissionAction.EXPORT, PermissionAction.PRINT);
            case STORE_MANAGER -> allowActions(matrix, RbacModule.INVENTORY, RecordScope.BRANCH, PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT, PermissionAction.APPROVE, PermissionAction.EXPORT, PermissionAction.PRINT);
            case PRODUCTION_MANAGER -> {
                allowActions(matrix, RbacModule.PRODUCTION, RecordScope.COMPANY, PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT, PermissionAction.APPROVE, PermissionAction.ASSIGN, PermissionAction.EXPORT, PermissionAction.PRINT);
                allowActions(matrix, RbacModule.GLASS_ENGINEERING, RecordScope.COMPANY, PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT, PermissionAction.EXECUTE, PermissionAction.EXPORT, PermissionAction.MANAGE);
            }
            case ESTIMATOR -> allowActions(matrix, RbacModule.GLASS_ENGINEERING, RecordScope.COMPANY, PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT, PermissionAction.EXECUTE, PermissionAction.EXPORT);
            case QUALITY_MANAGER -> allowActions(matrix, RbacModule.QUALITY, RecordScope.COMPANY, PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT, PermissionAction.APPROVE, PermissionAction.REJECT, PermissionAction.EXPORT, PermissionAction.PRINT);
            case DISPATCH_MANAGER -> allowActions(matrix, RbacModule.DISPATCH_LOGISTICS, RecordScope.COMPANY, PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT, PermissionAction.APPROVE, PermissionAction.ASSIGN, PermissionAction.PRINT);
            case FINANCE_MANAGER, ACCOUNTANT -> allowActions(matrix, RbacModule.FINANCE, RecordScope.COMPANY, PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT, PermissionAction.APPROVE, PermissionAction.EXPORT, PermissionAction.PRINT);
            case AUDITOR, VIEWER -> {
                for (RbacModule m : RbacModule.values()) {
                    if (m != RbacModule.COMPANY_ADMINISTRATION) {
                        allow(matrix, m, PermissionAction.VIEW, RecordScope.COMPANY, "BASE_ROLE");
                    }
                }
            }
            // Production Station-Specific Roles (Granular Access)
            case CUTTING_OPERATOR -> {
                allowActions(matrix, RbacModule.PRODUCTION, RecordScope.ASSIGNED, PermissionAction.VIEW, PermissionAction.EDIT);
                allowActions(matrix, RbacModule.GLASS_ENGINEERING, RecordScope.ASSIGNED, PermissionAction.VIEW, PermissionAction.EXPORT);
                allowActions(matrix, RbacModule.INVENTORY, RecordScope.ASSIGNED, PermissionAction.VIEW);
                allowActions(matrix, RbacModule.NOTIFICATIONS, RecordScope.OWN, PermissionAction.VIEW);
            }
            case GRINDING_OPERATOR -> {
                allowActions(matrix, RbacModule.PRODUCTION, RecordScope.ASSIGNED, PermissionAction.VIEW, PermissionAction.EDIT);
                allowActions(matrix, RbacModule.INVENTORY, RecordScope.ASSIGNED, PermissionAction.VIEW);
                allowActions(matrix, RbacModule.NOTIFICATIONS, RecordScope.OWN, PermissionAction.VIEW);
            }
            case TEMPERING_OPERATOR -> {
                allowActions(matrix, RbacModule.PRODUCTION, RecordScope.ASSIGNED, PermissionAction.VIEW, PermissionAction.EDIT);
                allowActions(matrix, RbacModule.INVENTORY, RecordScope.ASSIGNED, PermissionAction.VIEW);
                allowActions(matrix, RbacModule.NOTIFICATIONS, RecordScope.OWN, PermissionAction.VIEW);
            }
            case IGU_ASSEMBLY_OPERATOR -> {
                allowActions(matrix, RbacModule.PRODUCTION, RecordScope.ASSIGNED, PermissionAction.VIEW, PermissionAction.EDIT);
                allowActions(matrix, RbacModule.INVENTORY, RecordScope.ASSIGNED, PermissionAction.VIEW);
                allowActions(matrix, RbacModule.NOTIFICATIONS, RecordScope.OWN, PermissionAction.VIEW);
            }
            case PACKING_OPERATOR -> {
                allowActions(matrix, RbacModule.PRODUCTION, RecordScope.ASSIGNED, PermissionAction.VIEW, PermissionAction.EDIT);
                allowActions(matrix, RbacModule.INVENTORY, RecordScope.ASSIGNED, PermissionAction.VIEW, PermissionAction.EDIT);
                allowActions(matrix, RbacModule.DISPATCH_LOGISTICS, RecordScope.ASSIGNED, PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT);
                allowActions(matrix, RbacModule.NOTIFICATIONS, RecordScope.OWN, PermissionAction.VIEW);
            }
            case QC_INSPECTOR -> {
                allowActions(matrix, RbacModule.QUALITY, RecordScope.ASSIGNED, PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT, PermissionAction.APPROVE, PermissionAction.REJECT);
                allowActions(matrix, RbacModule.PRODUCTION, RecordScope.ASSIGNED, PermissionAction.VIEW);
                allowActions(matrix, RbacModule.SALES_CRM, RecordScope.ASSIGNED, PermissionAction.VIEW);
                allowActions(matrix, RbacModule.NOTIFICATIONS, RecordScope.OWN, PermissionAction.VIEW);
            }
            default -> {
                allowActions(matrix, RbacModule.PRODUCTION, RecordScope.ASSIGNED, PermissionAction.VIEW, PermissionAction.EDIT);
                allowActions(matrix, RbacModule.NOTIFICATIONS, RecordScope.OWN, PermissionAction.VIEW);
            }
        }
    }

    private void allowActions(Map<String, EffectivePermission> matrix, RbacModule module, RecordScope scope, PermissionAction... actions) {
        for (PermissionAction action : actions) {
            allow(matrix, module, action, scope, "BASE_ROLE");
        }
    }

    private void allow(Map<String, EffectivePermission> matrix, RbacModule module, PermissionAction action, RecordScope scope, String source) {
        String key = permKey(module.name(), action.name());
        matrix.put(key, new EffectivePermission(module.name(), action.name(), true, scope, false, source));
    }

    public static String permKey(String moduleKey, String action) {
        return moduleKey.toUpperCase() + "." + action.toUpperCase();
    }

    private static RecordScope parseScope(String raw) {
        if (raw == null || raw.isBlank()) return RecordScope.OWN;
        try {
            return RecordScope.valueOf(raw.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return RecordScope.OWN;
        }
    }

    private static RecordScope maxScope(RecordScope a, RecordScope b) {
        return SCOPE_RANK.getOrDefault(a, 0) >= SCOPE_RANK.getOrDefault(b, 0) ? a : b;
    }
}
