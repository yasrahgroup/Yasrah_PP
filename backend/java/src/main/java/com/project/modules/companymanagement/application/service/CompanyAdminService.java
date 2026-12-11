package com.project.modules.companymanagement.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.auditmanagement.application.service.SecurityAuditService.AuditEventRequest;
import com.project.modules.auditmanagement.domain.model.SecurityAuditLogEntity;
import com.project.modules.auditmanagement.infrastructure.repository.SecurityAuditLogRepository;
import com.project.modules.authorization.api.Permission;
import com.project.modules.companymanagement.domain.model.CompanyRoleEntity;
import com.project.modules.companymanagement.infrastructure.repository.CompanyRoleRepository;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.tenancy.api.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Company-scoped user and role management for Company Super Admins.
 * Enforces strict tenant isolation and blocks assignment of platform-level roles/permissions.
 */
@Service
public class CompanyAdminService {

    private static final Logger log = LoggerFactory.getLogger(CompanyAdminService.class);
    private static final TypeReference<List<String>> LIST_TYPE = new TypeReference<>() {};

    public record CompanyUserView(
            UUID id,
            UUID tenantId,
            String username,
            String fullName,
            String role,
            UUID companyRoleId,
            List<String> customPermissions,
            boolean active,
            Instant createdAt
    ) {}

    public record CreateCompanyUserRequest(
            String username,
            String fullName,
            String password,
            String role,
            UUID companyRoleId,
            List<String> customPermissions
    ) {}

    public record UpdateCompanyUserRequest(
            String fullName,
            String role,
            UUID companyRoleId,
            List<String> customPermissions,
            Boolean active
    ) {}

    public record CompanyRoleView(
            UUID id,
            UUID tenantId,
            String name,
            String description,
            List<String> permissions,
            Instant createdAt
    ) {}

    public record SaveCompanyRoleRequest(
            String name,
            String description,
            List<String> permissions
    ) {}

    private final UserRepository userRepository;
    private final CompanyRoleRepository companyRoleRepository;
    private final PasswordEncoder passwordEncoder;
    private final SecurityAuditService securityAuditService;
    private final SecurityAuditLogRepository auditLogRepository;
    private final ObjectMapper objectMapper;
    private final EntitlementPort entitlementPort;

    public CompanyAdminService(
            UserRepository userRepository,
            CompanyRoleRepository companyRoleRepository,
            PasswordEncoder passwordEncoder,
            SecurityAuditService securityAuditService,
            SecurityAuditLogRepository auditLogRepository,
            ObjectMapper objectMapper,
            EntitlementPort entitlementPort
    ) {
        this.userRepository = userRepository;
        this.companyRoleRepository = companyRoleRepository;
        this.passwordEncoder = passwordEncoder;
        this.securityAuditService = securityAuditService;
        this.auditLogRepository = auditLogRepository;
        this.objectMapper = objectMapper;
        this.entitlementPort = entitlementPort;
    }

    public List<CompanyUserView> listCompanyUsers() {
        UUID tenantId = TenantContext.currentOrDefault();
        return userRepository.findByTenantId(tenantId).stream()
                .map(this::toUserView)
                .toList();
    }

    @Transactional
    public CompanyUserView createCompanyUser(CreateCompanyUserRequest req, UUID actorId, String actorUsername) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (req.username() == null || req.username().isBlank() || req.password() == null || req.password().isBlank()) {
            throw new IllegalArgumentException("Username and password are required");
        }
        UserRole role = parseAndValidateCompanyRole(req.role());
        validatePermissions(req.customPermissions());

        if (userRepository.findByUsername(req.username().trim()).isPresent()) {
            throw new IllegalArgumentException("Username already exists: " + req.username());
        }

        // Subscription entitlement: the tenant must have a usable subscription
        // and active-user capacity. The reservation and the user insert share
        // this transaction, and the idempotency key makes retries safe.
        entitlementPort.assertSubscriptionActive(tenantId);
        entitlementPort.consumeQuota(tenantId, "USERS",
                "company-user:" + req.username().trim().toLowerCase(), "COMPANY_USER");

        UserEntity user = new UserEntity();
        user.setTenantId(tenantId);
        user.setUsername(req.username().trim());
        user.setFullName(req.fullName() != null && !req.fullName().isBlank() ? req.fullName().trim() : req.username().trim());
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setRole(role);
        user.setCompanyRoleId(req.companyRoleId());
        user.setCustomPermissionsJson(toJson(req.customPermissions() != null ? req.customPermissions() : List.of()));
        user.setActive(true);
        UserEntity saved = userRepository.save(user);

        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, null, tenantId,
                "ORGANIZATION", "ORGANIZATION.USER_MANAGEMENT",
                null, saved.getUsername() + ":" + role.name(),
                null, "Company user created", "COMPANY_ADMIN", "SUCCESS",
                "COMPANY_USER_CREATED", null,
                Map.of("tenantId", tenantId.toString(), "targetUserId", saved.getId().toString(), "role", role.name())
        ));
        return toUserView(saved);
    }

    @Transactional
    public CompanyUserView updateCompanyUser(UUID userId, UpdateCompanyUserRequest req, UUID actorId, String actorUsername) {
        UUID tenantId = TenantContext.currentOrDefault();
        UserEntity user = userRepository.findByIdAndTenantId(userId, tenantId)
                .orElseThrow(() -> new AccessDeniedException("User not found in your company"));

        String prevRole = user.getRole().name();
        boolean prevActive = user.isActive();
        String prevPerms = user.getCustomPermissionsJson();

        UserRole requestedRole = (req.role() != null && !req.role().isBlank())
                ? parseAndValidateCompanyRole(req.role())
                : user.getRole();
        boolean wasActiveAdmin = prevActive && isAdminCompanyRole(user.getRole());
        boolean remainsActiveAdmin = (req.active() == null || req.active())
                && isAdminCompanyRole(requestedRole);
        if (wasActiveAdmin && !remainsActiveAdmin) {
            if (actorId != null && actorId.equals(userId)) {
                throw new BusinessRuleException("CANNOT_CHANGE_OWN_ADMIN_ACCESS",
                        "You cannot deactivate or demote your own administrator account");
            }
            boolean anotherActiveAdmin = userRepository.findByTenantId(tenantId).stream()
                    .anyMatch(u -> !u.getId().equals(userId)
                            && u.isActive()
                            && isAdminCompanyRole(u.getRole()));
            if (!anotherActiveAdmin) {
                throw new BusinessRuleException("LAST_ADMIN_REQUIRED",
                        "At least one active company administrator must remain");
            }
        }

        if (req.role() != null && !req.role().isBlank()) {
            user.setRole(requestedRole);
        }
        if (req.fullName() != null && !req.fullName().isBlank()) {
            user.setFullName(req.fullName().trim());
        }
        if (req.companyRoleId() != null) {
            companyRoleRepository.findByIdAndTenantId(req.companyRoleId(), tenantId)
                    .orElseThrow(() -> new IllegalArgumentException("Company role not found in your company"));
            user.setCompanyRoleId(req.companyRoleId());
        }
        if (req.customPermissions() != null) {
            validatePermissions(req.customPermissions());
            user.setCustomPermissionsJson(toJson(req.customPermissions()));
        }
        if (req.active() != null) {
            // Reactivation consumes user quota again; deactivation never does.
            // Deactivation is always allowed so tenants can reduce usage even
            // when the subscription has expired.
            if (req.active() && !prevActive) {
                entitlementPort.assertSubscriptionActive(tenantId);
                // Pure quota check: live active-user count is the usage, so
                // repeated deactivate/reactivate cycles never double-count.
                entitlementPort.assertWithinQuota(tenantId, "USERS", 1);
            }
            user.setActive(req.active());
        }

        UserEntity saved = userRepository.save(user);
        String eventType = "COMPANY_USER_UPDATED";
        if (req.active() != null && req.active() != prevActive) {
            eventType = req.active() ? "USER_ACTIVATED" : "USER_DEACTIVATED";
        } else if (req.role() != null && !prevRole.equals(saved.getRole().name())) {
            eventType = "USER_ROLE_CHANGED";
        } else if (req.customPermissions() != null) {
            eventType = "USER_PERMISSIONS_CHANGED";
        }

        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, null, tenantId,
                "ORGANIZATION", "ORGANIZATION.USER_MANAGEMENT",
                prevRole + " (active=" + prevActive + ")",
                saved.getRole().name() + " (active=" + saved.isActive() + ")",
                null, "Company user updated", "COMPANY_ADMIN", "SUCCESS",
                eventType, null,
                Map.of("tenantId", tenantId.toString(), "targetUserId", saved.getId().toString(),
                        "prevPerms", prevPerms != null ? prevPerms : "[]")
        ));
        return toUserView(saved);
    }

    public List<CompanyRoleView> listCompanyRoles() {
        UUID tenantId = TenantContext.currentOrDefault();
        return companyRoleRepository.findByTenantIdOrderByNameAsc(tenantId).stream()
                .map(this::toRoleView)
                .toList();
    }

    @Transactional
    public CompanyRoleView createCompanyRole(SaveCompanyRoleRequest req, UUID actorId, String actorUsername) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (req.name() == null || req.name().isBlank()) {
            throw new IllegalArgumentException("Role name is required");
        }
        validatePermissions(req.permissions());
        if (companyRoleRepository.existsByTenantIdAndNameIgnoreCase(tenantId, req.name().trim())) {
            throw new IllegalArgumentException("Company role already exists: " + req.name());
        }
        CompanyRoleEntity role = new CompanyRoleEntity();
        role.setTenantId(tenantId);
        role.setName(req.name().trim());
        role.setDescription(req.description());
        role.setPermissionsJson(toJson(req.permissions() != null ? req.permissions() : List.of()));
        CompanyRoleEntity saved = companyRoleRepository.save(role);

        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, null, tenantId,
                "ORGANIZATION", "ORGANIZATION.USER_MANAGEMENT",
                null, saved.getName() + ":" + saved.getPermissionsJson(),
                null, "Company role created", "COMPANY_ADMIN", "SUCCESS",
                "COMPANY_ROLE_CREATED", null,
                Map.of("tenantId", tenantId.toString(), "roleId", saved.getId().toString(), "name", saved.getName())
        ));
        return toRoleView(saved);
    }

    @Transactional
    public CompanyRoleView updateCompanyRole(UUID roleId, SaveCompanyRoleRequest req, UUID actorId, String actorUsername) {
        UUID tenantId = TenantContext.currentOrDefault();
        CompanyRoleEntity role = companyRoleRepository.findByIdAndTenantId(roleId, tenantId)
                .orElseThrow(() -> new AccessDeniedException("Company role not found in your company"));
        String prevPerms = role.getPermissionsJson();
        validatePermissions(req.permissions());
        if (req.name() != null && !req.name().isBlank()) {
            role.setName(req.name().trim());
        }
        if (req.description() != null) {
            role.setDescription(req.description());
        }
        if (req.permissions() != null) {
            role.setPermissionsJson(toJson(req.permissions()));
        }
        CompanyRoleEntity saved = companyRoleRepository.save(role);
        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, null, tenantId,
                "ORGANIZATION", "ORGANIZATION.USER_MANAGEMENT",
                prevPerms, saved.getPermissionsJson(),
                null, "Company role updated", "COMPANY_ADMIN", "SUCCESS",
                "COMPANY_ROLE_UPDATED", null,
                Map.of("tenantId", tenantId.toString(), "roleId", saved.getId().toString())
        ));
        return toRoleView(saved);
    }

    public List<SecurityAuditLogEntity> listCompanyAuditLogs(int limit) {
        UUID tenantId = TenantContext.currentOrDefault();
        int clamped = Math.max(1, Math.min(limit, 200));
        return auditLogRepository.findByCompanyIdOrderByCreatedAtDesc(
                tenantId, org.springframework.data.domain.PageRequest.of(0, clamped));
    }

    private boolean isAdminCompanyRole(UserRole role) {
        return switch (role) {
            case COMPANY_OWNER, COMPANY_SUPER_ADMIN, COMPANY_ADMIN, ADMIN -> true;
            default -> false;
        };
    }

    private UserRole parseAndValidateCompanyRole(String rawRole) {
        if (rawRole == null || rawRole.isBlank()) {
            return UserRole.OPERATOR;
        }
        UserRole role;
        try {
            role = UserRole.valueOf(rawRole.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Unknown role: " + rawRole);
        }
        if (role.isPlatformRole()) {
            throw new AccessDeniedException("Company Super Admin cannot assign platform-level role: " + role.name());
        }
        return role;
    }

    private void validatePermissions(List<String> permissions) {
        if (permissions == null) return;
        for (String perm : permissions) {
            for (Permission p : Permission.values()) {
                if ((p.name().equalsIgnoreCase(perm) || p.code().equalsIgnoreCase(perm)) && p.isPlatformOnly()) {
                    throw new AccessDeniedException("Company Super Admin cannot assign platform-level permission: " + perm);
                }
            }
        }
    }

    private CompanyUserView toUserView(UserEntity u) {
        return new CompanyUserView(
                u.getId(), u.getTenantId(), u.getUsername(), u.getFullName(),
                u.getRole().name(), u.getCompanyRoleId(),
                parseList(u.getCustomPermissionsJson()), u.isActive(), u.getCreatedAt()
        );
    }

    private CompanyRoleView toRoleView(CompanyRoleEntity r) {
        return new CompanyRoleView(
                r.getId(), r.getTenantId(), r.getName(), r.getDescription(),
                parseList(r.getPermissionsJson()), r.getCreatedAt()
        );
    }

    private List<String> parseList(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, LIST_TYPE);
        } catch (Exception e) {
            log.warn("Failed to parse permissions JSON: {}", e.getMessage());
            return List.of();
        }
    }

    private String toJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize permissions to JSON", e);
        }
    }
}
