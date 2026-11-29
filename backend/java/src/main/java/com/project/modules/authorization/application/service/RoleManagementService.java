package com.project.modules.authorization.application.service;

import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.auditmanagement.application.service.SecurityAuditService.AuditEventRequest;
import com.project.modules.authorization.domain.model.*;
import com.project.modules.authorization.infrastructure.repository.*;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Centralized Role, Module Permission, Department Access, and Delegation Management Service.
 */
@Service
public class RoleManagementService {

    public record RolePermissionRuleDto(
            String moduleKey,
            String action,
            String effect,
            String dataScope
    ) {}

    public record CreateOrUpdateRoleRequest(
            String code,
            String name,
            String description,
            String scope,
            Integer hierarchyLevel,
            List<RolePermissionRuleDto> permissions
    ) {}

    public record RbacRoleView(
            UUID id,
            UUID tenantId,
            String code,
            String name,
            String description,
            String scope,
            int hierarchyLevel,
            boolean isSystem,
            boolean active,
            List<RolePermissionRuleDto> permissions
    ) {}

    public record AssignRoleRequest(
            UUID roleId,
            UUID departmentId,
            String reason
    ) {}

    public record UserOverrideRequest(
            String moduleKey,
            String action,
            String effect,
            String dataScope,
            String reason
    ) {}

    public record DepartmentRequest(
            String code,
            String name,
            String branch,
            UUID managerUserId,
            Boolean active
    ) {}

    private final RbacRoleRepository roleRepository;
    private final RbacRolePermissionRepository rolePermissionRepository;
    private final RbacUserRoleRepository userRoleRepository;
    private final RbacUserPermissionOverrideRepository overrideRepository;
    private final RbacRoleAssignmentHistoryRepository historyRepository;
    private final DepartmentRepository departmentRepository;
    private final UserRepository userRepository;
    private final AuthorizationEvaluator authorizationEvaluator;
    private final SecurityAuditService securityAuditService;

    public RoleManagementService(
            RbacRoleRepository roleRepository,
            RbacRolePermissionRepository rolePermissionRepository,
            RbacUserRoleRepository userRoleRepository,
            RbacUserPermissionOverrideRepository overrideRepository,
            RbacRoleAssignmentHistoryRepository historyRepository,
            DepartmentRepository departmentRepository,
            UserRepository userRepository,
            AuthorizationEvaluator authorizationEvaluator,
            SecurityAuditService securityAuditService
    ) {
        this.roleRepository = roleRepository;
        this.rolePermissionRepository = rolePermissionRepository;
        this.userRoleRepository = userRoleRepository;
        this.overrideRepository = overrideRepository;
        this.historyRepository = historyRepository;
        this.departmentRepository = departmentRepository;
        this.userRepository = userRepository;
        this.authorizationEvaluator = authorizationEvaluator;
        this.securityAuditService = securityAuditService;
    }

    public List<RbacRoleView> listPlatformRoles() {
        return roleRepository.findByTenantIdIsNullOrderByHierarchyLevelAscNameAsc().stream()
                .map(this::toRoleView)
                .toList();
    }

    public List<RbacRoleView> listCompanyRoles(UUID tenantId) {
        return roleRepository.findByTenantIdOrderByHierarchyLevelAscNameAsc(tenantId).stream()
                .map(this::toRoleView)
                .toList();
    }

    @Transactional
    public RbacRoleView createPlatformRole(CreateOrUpdateRoleRequest req, UUID actorId, String actorUsername) {
        String code = normalizeCode(req.code());
        if (roleRepository.findByTenantIdIsNullAndCode(code).isPresent()) {
            throw new IllegalArgumentException("Platform role code already exists: " + code);
        }
        RbacRoleEntity role = new RbacRoleEntity();
        role.setTenantId(null);
        role.setCode(code);
        role.setName(req.name().trim());
        role.setDescription(req.description());
        role.setScope("PLATFORM");
        role.setHierarchyLevel(req.hierarchyLevel() != null ? req.hierarchyLevel() : 10);
        role.setSystem(false);
        role.setActive(true);
        role = roleRepository.save(role);

        saveRolePermissions(role, req.permissions(), true);
        authorizationEvaluator.invalidateAllPermissions();
        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, null, null, "RBAC", null, null, code,
                null, null, "API", "SUCCESS", "PLATFORM_ROLE_CREATED", null, Map.of("role_id", role.getId().toString(), "code", code)
        ));
        return toRoleView(role);
    }

    @Transactional
    public RbacRoleView createCompanyRole(UUID tenantId, CreateOrUpdateRoleRequest req, UserRole actorRole, UUID actorId, String actorUsername) {
        if ("PLATFORM".equalsIgnoreCase(req.scope())) {
            throw new AccessDeniedException("Company administrators cannot create platform-level roles");
        }
        int requestedLevel = req.hierarchyLevel() != null ? req.hierarchyLevel() : 50;
        if (actorRole != null && !actorRole.isPlatformRole() && requestedLevel < actorRole.hierarchyLevel()) {
            throw new AccessDeniedException("Cannot create a role with higher privilege than your own delegation limit");
        }
        String code = normalizeCode(req.code());
        if (roleRepository.findByTenantIdAndCode(tenantId, code).isPresent()) {
            throw new IllegalArgumentException("Role code already exists in this company: " + code);
        }
        RbacRoleEntity role = new RbacRoleEntity();
        role.setTenantId(tenantId);
        role.setCode(code);
        role.setName(req.name().trim());
        role.setDescription(req.description());
        role.setScope("COMPANY");
        role.setHierarchyLevel(requestedLevel);
        role.setSystem(false);
        role.setActive(true);
        role = roleRepository.save(role);

        saveRolePermissions(role, req.permissions(), false);
        authorizationEvaluator.invalidateTenantPermissions(tenantId);
        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, actorRole != null ? actorRole.name() : null, tenantId, "RBAC", null, null, code,
                null, null, "API", "SUCCESS", "COMPANY_ROLE_CREATED", null, Map.of("role_id", role.getId().toString(), "code", code)
        ));
        return toRoleView(role);
    }

    @Transactional
    public RbacRoleView updateRolePermissions(UUID roleId, UUID expectedTenantId, boolean allowPlatformScope, CreateOrUpdateRoleRequest req, UserRole actorRole, UUID actorId, String actorUsername) {
        RbacRoleEntity role = roleRepository.findById(roleId)
                .orElseThrow(() -> new IllegalArgumentException("Role not found"));
        if (!allowPlatformScope) {
            if (role.getTenantId() == null || !role.getTenantId().equals(expectedTenantId)) {
                throw new AccessDeniedException("Cannot modify roles outside your company");
            }
            if (actorRole != null && !actorRole.isPlatformRole() && role.getHierarchyLevel() < actorRole.hierarchyLevel()) {
                throw new AccessDeniedException("Cannot modify a role above your delegation level");
            }
        }
        if (req.name() != null && !req.name().isBlank()) {
            role.setName(req.name().trim());
        }
        if (req.description() != null) {
            role.setDescription(req.description());
        }
        role = roleRepository.save(role);

        rolePermissionRepository.deleteByRoleId(role.getId());
        saveRolePermissions(role, req.permissions(), allowPlatformScope);

        if (role.getTenantId() != null) {
            authorizationEvaluator.invalidateTenantPermissions(role.getTenantId());
        } else {
            authorizationEvaluator.invalidateAllPermissions();
        }
        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, actorRole != null ? actorRole.name() : null, role.getTenantId(), "RBAC", null, null, role.getCode(),
                null, null, "API", "SUCCESS", "ROLE_PERMISSIONS_UPDATED", null, Map.of("role_id", role.getId().toString(), "code", role.getCode())
        ));
        return toRoleView(role);
    }

    @Transactional
    public void assignRoleToUser(UUID userId, AssignRoleRequest req, UUID expectedTenantId, boolean isPlatformActor, UserRole actorRole, UUID actorId, String actorUsername) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        if (!isPlatformActor && !Objects.equals(user.getTenantId(), expectedTenantId)) {
            throw new AccessDeniedException("Cannot manage users outside your company");
        }
        RbacRoleEntity role = roleRepository.findById(req.roleId())
                .orElseThrow(() -> new IllegalArgumentException("Role not found"));

        if (!isPlatformActor) {
            if ("PLATFORM".equalsIgnoreCase(role.getScope()) || !Objects.equals(role.getTenantId(), expectedTenantId)) {
                throw new AccessDeniedException("Company admins cannot assign platform or cross-tenant roles");
            }
            if (actorRole != null && role.getHierarchyLevel() < actorRole.hierarchyLevel()) {
                throw new AccessDeniedException("Delegation limit exceeded: cannot assign higher-privilege role");
            }
        }

        RbacUserRoleEntity assignment = userRoleRepository.findByUserIdAndRoleId(userId, role.getId())
                .orElseGet(RbacUserRoleEntity::new);
        assignment.setUserId(userId);
        assignment.setRoleId(role.getId());
        assignment.setTenantId(user.getTenantId());
        assignment.setDepartmentId(req.departmentId());
        assignment.setAssignedBy(actorId);
        assignment.setActive(true);
        userRoleRepository.save(assignment);

        recordHistory(userId, user.getTenantId(), role.getId(), role.getCode(), "ASSIGNED", actorId, actorUsername, req.reason());
        authorizationEvaluator.invalidateUserPermissions(userId);
    }

    @Transactional
    public void revokeRoleFromUser(UUID userId, UUID roleId, UUID expectedTenantId, boolean isPlatformActor, UUID actorId, String actorUsername, String reason) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        if (!isPlatformActor && !Objects.equals(user.getTenantId(), expectedTenantId)) {
            throw new AccessDeniedException("Cannot manage users outside your company");
        }
        RbacRoleEntity role = roleRepository.findById(roleId).orElse(null);
        userRoleRepository.deleteByUserIdAndRoleId(userId, roleId);

        recordHistory(userId, user.getTenantId(), roleId, role != null ? role.getCode() : roleId.toString(),
                "REVOKED", actorId, actorUsername, reason);
        authorizationEvaluator.invalidateUserPermissions(userId);
    }

    @Transactional
    public RbacUserPermissionOverrideEntity setUserOverride(UUID userId, UserOverrideRequest req, UUID expectedTenantId, boolean isPlatformActor, UUID actorId, String actorUsername) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        if (!isPlatformActor && !Objects.equals(user.getTenantId(), expectedTenantId)) {
            throw new AccessDeniedException("Cannot manage users outside your company");
        }
        String moduleKey = req.moduleKey().trim().toUpperCase();
        String action = req.action().trim().toUpperCase();
        String effect = req.effect().trim().toUpperCase();
        if (!isPlatformActor && moduleKey.startsWith("PLATFORM")) {
            throw new AccessDeniedException("Cannot assign platform permissions to company user");
        }
        RbacUserPermissionOverrideEntity entity = overrideRepository
                .findByUserIdAndModuleKeyAndAction(userId, moduleKey, action)
                .orElseGet(RbacUserPermissionOverrideEntity::new);
        entity.setUserId(userId);
        entity.setTenantId(user.getTenantId());
        entity.setModuleKey(moduleKey);
        entity.setAction(action);
        entity.setEffect(effect);
        entity.setDataScope(req.dataScope() != null ? req.dataScope().trim().toUpperCase() : "OWN");
        entity.setReason(req.reason());
        entity.setCreatedBy(actorId);
        entity = overrideRepository.save(entity);

        recordHistory(userId, user.getTenantId(), null, moduleKey + "." + action + ":" + effect,
                "PERMISSION_OVERRIDE", actorId, actorUsername, req.reason());
        authorizationEvaluator.invalidateUserPermissions(userId);
        return entity;
    }

    public List<DepartmentEntity> listDepartments(UUID tenantId) {
        return departmentRepository.findByTenantIdOrderByNameAsc(tenantId);
    }

    @Transactional
    public DepartmentEntity saveDepartment(UUID tenantId, DepartmentRequest req, UUID actorId, String actorUsername) {
        String code = normalizeCode(req.code());
        DepartmentEntity dept = departmentRepository.findByTenantIdAndCode(tenantId, code)
                .orElseGet(DepartmentEntity::new);
        dept.setTenantId(tenantId);
        dept.setCode(code);
        dept.setName(req.name().trim());
        dept.setBranch(req.branch());
        dept.setManagerUserId(req.managerUserId());
        if (req.active() != null) {
            dept.setActive(req.active());
        }
        dept = departmentRepository.save(dept);
        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, null, tenantId, "RBAC", null, null, code,
                null, null, "API", "SUCCESS", "DEPARTMENT_SAVED", null, Map.of("department_id", dept.getId().toString(), "code", code)
        ));
        return dept;
    }

    public List<RbacRoleAssignmentHistoryEntity> getUserRoleHistory(UUID userId) {
        return historyRepository.findTop100ByUserIdOrderByCreatedAtDesc(userId);
    }

    public List<RbacRoleAssignmentHistoryEntity> getTenantRoleHistory(UUID tenantId) {
        return historyRepository.findTop100ByTenantIdOrderByCreatedAtDesc(tenantId);
    }

    public List<RbacRoleAssignmentHistoryEntity> getGlobalRoleHistory() {
        return historyRepository.findTop200ByOrderByCreatedAtDesc();
    }

    private void saveRolePermissions(RbacRoleEntity role, List<RolePermissionRuleDto> rules, boolean allowPlatformScope) {
        if (rules == null) return;
        for (RolePermissionRuleDto r : rules) {
            String moduleKey = r.moduleKey().trim().toUpperCase();
            String action = r.action().trim().toUpperCase();
            if (!allowPlatformScope && moduleKey.startsWith("PLATFORM")) {
                throw new AccessDeniedException("Company roles cannot include platform permissions");
            }
            RbacRolePermissionEntity entity = new RbacRolePermissionEntity();
            entity.setRoleId(role.getId());
            entity.setTenantId(role.getTenantId());
            entity.setModuleKey(moduleKey);
            entity.setAction(action);
            entity.setEffect(r.effect() != null ? r.effect().trim().toUpperCase() : "ALLOW");
            entity.setDataScope(r.dataScope() != null ? r.dataScope().trim().toUpperCase() : "COMPANY");
            rolePermissionRepository.save(entity);
        }
    }

    private RbacRoleView toRoleView(RbacRoleEntity role) {
        List<RolePermissionRuleDto> perms = rolePermissionRepository.findByRoleId(role.getId()).stream()
                .map(p -> new RolePermissionRuleDto(p.getModuleKey(), p.getAction(), p.getEffect(), p.getDataScope()))
                .toList();
        return new RbacRoleView(
                role.getId(), role.getTenantId(), role.getCode(), role.getName(),
                role.getDescription(), role.getScope(), role.getHierarchyLevel(),
                role.isSystem(), role.isActive(), perms
        );
    }

    private void recordHistory(UUID userId, UUID tenantId, UUID roleId, String roleCode, String actionType, UUID actorId, String actorUsername, String reason) {
        RbacRoleAssignmentHistoryEntity h = new RbacRoleAssignmentHistoryEntity();
        h.setUserId(userId);
        h.setTenantId(tenantId);
        h.setRoleId(roleId);
        h.setRoleCode(roleCode);
        h.setActionType(actionType);
        h.setActorUserId(actorId);
        h.setActorUsername(actorUsername);
        h.setReason(reason);
        historyRepository.save(h);
    }

    private static String normalizeCode(String raw) {
        if (raw == null || raw.isBlank()) throw new IllegalArgumentException("Code is required");
        return raw.trim().toUpperCase().replaceAll("[^A-Z0-9_]", "_");
    }
}
