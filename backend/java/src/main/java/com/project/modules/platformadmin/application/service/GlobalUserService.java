package com.project.modules.platformadmin.application.service;

import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.auditmanagement.application.service.SecurityAuditService.AuditEventRequest;
import com.project.modules.auditmanagement.domain.model.SecurityAuditLogEntity;
import com.project.modules.auditmanagement.infrastructure.repository.SecurityAuditLogRepository;
import com.project.modules.authorization.application.service.AuthorizationEvaluator;
import com.project.modules.authorization.application.service.PermissionService;
import com.project.modules.authorization.application.service.RbacPermissionEngine;
import com.project.modules.authorization.application.service.RoleManagementService;
import com.project.modules.authorization.domain.model.RbacRoleAssignmentHistoryEntity;
import com.project.modules.authorization.domain.model.RbacUserRoleEntity;
import com.project.modules.authorization.infrastructure.repository.RbacRoleRepository;
import com.project.modules.authorization.infrastructure.repository.RbacUserRoleRepository;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.security.application.service.AuthService;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

/**
 * Global User Directory, Profile Inspection, MFA & Session Revocation Service for Platform Admins.
 */
@Service
public class GlobalUserService {

    public record GlobalUserView(
            UUID id,
            String username,
            String fullName,
            String email,
            String phone,
            UUID tenantId,
            String companyName,
            String department,
            String branch,
            String primaryRole,
            List<String> assignedRoles,
            String accountStatus,
            boolean active,
            boolean mfaEnabled,
            Instant lastLoginAt,
            Instant createdAt
    ) {}

    public record GlobalUserPage(
            List<GlobalUserView> items,
            long total,
            int page,
            int size
    ) {}

    public record GlobalUserProfileView(
            GlobalUserView user,
            Set<String> effectivePermissions,
            Map<String, RbacPermissionEngine.EffectivePermission> moduleMatrix,
            List<RbacRoleAssignmentHistoryEntity> roleHistory,
            List<SecurityAuditLogEntity> accessHistory
    ) {}

    private final UserRepository userRepository;
    private final TenantRepository tenantRepository;
    private final RbacUserRoleRepository userRoleRepository;
    private final RbacRoleRepository roleRepository;
    private final PermissionService permissionService;
    private final RbacPermissionEngine rbacPermissionEngine;
    private final RoleManagementService roleManagementService;
    private final SecurityAuditLogRepository auditLogRepository;
    private final SecurityAuditService securityAuditService;
    private final AuthorizationEvaluator authorizationEvaluator;
    private final AuthService authService;

    public GlobalUserService(
            UserRepository userRepository,
            TenantRepository tenantRepository,
            RbacUserRoleRepository userRoleRepository,
            RbacRoleRepository roleRepository,
            PermissionService permissionService,
            RbacPermissionEngine rbacPermissionEngine,
            RoleManagementService roleManagementService,
            SecurityAuditLogRepository auditLogRepository,
            SecurityAuditService securityAuditService,
            AuthorizationEvaluator authorizationEvaluator,
            AuthService authService
    ) {
        this.userRepository = userRepository;
        this.tenantRepository = tenantRepository;
        this.userRoleRepository = userRoleRepository;
        this.roleRepository = roleRepository;
        this.permissionService = permissionService;
        this.rbacPermissionEngine = rbacPermissionEngine;
        this.roleManagementService = roleManagementService;
        this.auditLogRepository = auditLogRepository;
        this.securityAuditService = securityAuditService;
        this.authorizationEvaluator = authorizationEvaluator;
        this.authService = authService;
    }

    public GlobalUserPage listGlobalUsers(
            String search,
            UUID companyId,
            String role,
            String department,
            String status,
            String sortBy,
            String sortDir,
            int page,
            int size
    ) {
        Map<UUID, String> companyNames = new HashMap<>();
        for (TenantEntity t : tenantRepository.findAll()) {
            companyNames.put(t.getId(), t.getName());
        }

        String q = search != null ? search.trim().toLowerCase(Locale.ROOT) : "";
        List<GlobalUserView> filtered = userRepository.findAll().stream()
                .filter(u -> companyId == null || Objects.equals(u.getTenantId(), companyId))
                .filter(u -> role == null || role.isBlank() || u.getRole().name().equalsIgnoreCase(role.trim()))
                .filter(u -> department == null || department.isBlank()
                        || (u.getDepartment() != null && u.getDepartment().equalsIgnoreCase(department.trim())))
                .filter(u -> status == null || status.isBlank()
                        || status.equalsIgnoreCase(u.getAccountStatus())
                        || ("ACTIVE".equalsIgnoreCase(status) && u.isActive())
                        || ("INACTIVE".equalsIgnoreCase(status) && !u.isActive()))
                .map(u -> toGlobalUserView(u, companyNames))
                .filter(v -> q.isEmpty()
                        || v.username().toLowerCase(Locale.ROOT).contains(q)
                        || v.fullName().toLowerCase(Locale.ROOT).contains(q)
                        || (v.email() != null && v.email().toLowerCase(Locale.ROOT).contains(q))
                        || (v.phone() != null && v.phone().toLowerCase(Locale.ROOT).contains(q))
                        || (v.companyName() != null && v.companyName().toLowerCase(Locale.ROOT).contains(q)))
                .sorted(buildComparator(sortBy, sortDir))
                .toList();

        int safeSize = Math.max(1, Math.min(size, 200));
        int safePage = Math.max(0, page);
        int from = Math.min(safePage * safeSize, filtered.size());
        int to = Math.min(from + safeSize, filtered.size());

        return new GlobalUserPage(filtered.subList(from, to), filtered.size(), safePage, safeSize);
    }

    public GlobalUserProfileView inspectUser(UUID userId) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        Map<UUID, String> companyNames = new HashMap<>();
        if (user.getTenantId() != null) {
            tenantRepository.findById(user.getTenantId())
                    .ifPresent(t -> companyNames.put(t.getId(), t.getName()));
        }
        GlobalUserView view = toGlobalUserView(user, companyNames);
        Set<String> effectivePerms = permissionService.resolveEffectivePermissionCodes(user);
        Map<String, RbacPermissionEngine.EffectivePermission> matrix = rbacPermissionEngine.evaluateUserMatrix(user);
        List<RbacRoleAssignmentHistoryEntity> roleHistory = roleManagementService.getUserRoleHistory(userId);
        List<SecurityAuditLogEntity> accessHistory = auditLogRepository.findAll().stream()
                .filter(a -> Objects.equals(a.getUserId(), userId))
                .sorted(Comparator.comparing(SecurityAuditLogEntity::getCreatedAt).reversed())
                .limit(50)
                .toList();
        return new GlobalUserProfileView(view, effectivePerms, matrix, roleHistory, accessHistory);
    }

    @Transactional
    public GlobalUserView updateUserStatus(UUID userId, String status, Boolean mfaEnabled, UUID actorId, String actorUsername) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        if (status != null && !status.isBlank()) {
            String normalized = status.trim().toUpperCase(Locale.ROOT);
            user.setAccountStatus(normalized);
            user.setActive("ACTIVE".equals(normalized));
            if (!user.isActive()) {
                authService.revokeAllUserSessions(userId, actorId, actorUsername);
            }
        }
        if (mfaEnabled != null) {
            user.setMfaEnabled(mfaEnabled);
        }
        user = userRepository.save(user);
        authorizationEvaluator.invalidateUserPermissions(userId);
        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, null, user.getTenantId(), "IAM", null, null, user.getAccountStatus(),
                null, null, "API", "SUCCESS", "GLOBAL_USER_STATUS_UPDATED", null,
                Map.of("target_user_id", userId.toString(), "account_status", user.getAccountStatus(), "mfa_enabled", user.isMfaEnabled())
        ));
        Map<UUID, String> companyNames = new HashMap<>();
        if (user.getTenantId() != null) {
            tenantRepository.findById(user.getTenantId()).ifPresent(t -> companyNames.put(t.getId(), t.getName()));
        }
        return toGlobalUserView(user, companyNames);
    }

    @Transactional
    public int revokeUserSessions(UUID userId, UUID actorId, String actorUsername) {
        authorizationEvaluator.invalidateUserPermissions(userId);
        return authService.revokeAllUserSessions(userId, actorId, actorUsername);
    }

    private GlobalUserView toGlobalUserView(UserEntity u, Map<UUID, String> companyNames) {
        List<String> extraRoles = userRoleRepository.findByUserIdAndActiveTrue(u.getId()).stream()
                .map(RbacUserRoleEntity::getRoleId)
                .map(rid -> roleRepository.findById(rid).map(r -> r.getCode()).orElse(rid.toString()))
                .toList();
        List<String> allRoles = new ArrayList<>();
        allRoles.add(u.getRole().name());
        for (String er : extraRoles) {
            if (!allRoles.contains(er)) allRoles.add(er);
        }
        String companyName = u.getTenantId() == null ? "Platform" : companyNames.getOrDefault(u.getTenantId(), u.getTenantId().toString());
        return new GlobalUserView(
                u.getId(),
                u.getUsername(),
                u.getFullName(),
                u.getEmail(),
                u.getPhone(),
                u.getTenantId(),
                companyName,
                u.getDepartment(),
                u.getBranch(),
                u.getRole().name(),
                allRoles,
                u.getAccountStatus() != null ? u.getAccountStatus() : (u.isActive() ? "ACTIVE" : "DEACTIVATED"),
                u.isActive(),
                u.isMfaEnabled(),
                u.getLastLoginAt(),
                u.getCreatedAt()
        );
    }

    private Comparator<GlobalUserView> buildComparator(String sortBy, String sortDir) {
        boolean desc = "desc".equalsIgnoreCase(sortDir);
        Comparator<GlobalUserView> cmp = switch (sortBy != null ? sortBy : "createdAt") {
            case "username" -> Comparator.comparing(GlobalUserView::username, Comparator.nullsLast(String::compareToIgnoreCase));
            case "fullName" -> Comparator.comparing(GlobalUserView::fullName, Comparator.nullsLast(String::compareToIgnoreCase));
            case "companyName" -> Comparator.comparing(GlobalUserView::companyName, Comparator.nullsLast(String::compareToIgnoreCase));
            case "primaryRole" -> Comparator.comparing(GlobalUserView::primaryRole, Comparator.nullsLast(String::compareToIgnoreCase));
            case "lastLoginAt" -> Comparator.comparing(GlobalUserView::lastLoginAt, Comparator.nullsLast(Comparator.naturalOrder()));
            default -> Comparator.comparing(GlobalUserView::createdAt, Comparator.nullsLast(Comparator.naturalOrder()));
        };
        return desc ? cmp.reversed() : cmp;
    }
}
