package com.project.modules.platformadmin.web.controller;

import com.project.modules.auditmanagement.domain.model.SecurityAuditLogEntity;
import com.project.modules.authorization.application.service.RoleManagementService;
import com.project.modules.authorization.application.service.RoleManagementService.*;
import com.project.modules.authorization.domain.model.RbacRoleAssignmentHistoryEntity;
import com.project.modules.authorization.domain.model.RbacUserPermissionOverrideEntity;
import com.project.modules.platformadmin.application.service.GlobalUserService;
import com.project.modules.platformadmin.application.service.GlobalUserService.*;
import com.project.modules.platformadmin.application.service.PlatformAdminService;
import com.project.modules.platformadmin.application.service.PlatformAdminService.*;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.tenancy.domain.model.CrossCompanyAccessGrantEntity;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/platform")
@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_SUPPORT','PLATFORM_SUPPORT_ADMIN','PLATFORM_FINANCE_ADMIN','PLATFORM_OPERATIONS_ADMIN','PLATFORM_AUDITOR')")
public class PlatformAdminController {

    private final PlatformAdminService platformAdminService;
    private final GlobalUserService globalUserService;
    private final RoleManagementService roleManagementService;

    public PlatformAdminController(
            PlatformAdminService platformAdminService,
            GlobalUserService globalUserService,
            RoleManagementService roleManagementService
    ) {
        this.platformAdminService = platformAdminService;
        this.globalUserService = globalUserService;
        this.roleManagementService = roleManagementService;
    }

    @GetMapping("/dashboard")
    public PlatformDashboardView getDashboard() {
        return platformAdminService.getDashboard();
    }

    @GetMapping("/companies")
    public List<CompanySummaryView> listCompanies() {
        return platformAdminService.listCompanies();
    }

    @PostMapping("/companies")
    @PreAuthorize("@authz.hasPermission(authentication, 'PLATFORM.COMPANY.MANAGE')")
    public ResponseEntity<CompanySummaryView> createCompany(
            @RequestBody CreateCompanyRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        CompanySummaryView created = platformAdminService.createCompany(
                req,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "platform_admin"
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/companies/{companyId}")
    public CompanySummaryView getCompany(@PathVariable UUID companyId) {
        return platformAdminService.getCompany(companyId);
    }

    @PatchMapping("/companies/{companyId}/status")
    @PreAuthorize("@authz.hasPermission(authentication, 'PLATFORM.COMPANY.MANAGE')")
    public CompanySummaryView updateCompanyStatus(
            @PathVariable UUID companyId,
            @RequestBody UpdateCompanyStatusRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return platformAdminService.updateCompanyStatus(
                companyId, req,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "platform_admin"
        );
    }

    @GetMapping("/companies/{companyId}/health")
    public CompanyHealthView getCompanyHealth(@PathVariable UUID companyId) {
        return platformAdminService.getCompanyHealth(companyId);
    }

    @GetMapping("/admins")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public List<PlatformAdminUserView> listPlatformAdmins() {
        return platformAdminService.listPlatformAdmins();
    }

    @PostMapping("/admins")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public ResponseEntity<PlatformAdminUserView> createPlatformAdmin(
            @RequestBody CreatePlatformAdminRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                platformAdminService.createPlatformAdmin(
                        req,
                        principal != null ? principal.getId() : null,
                        principal != null ? principal.getUsername() : "platform_admin"
                )
        );
    }

    @PatchMapping("/admins/{userId}/status")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public PlatformAdminUserView setPlatformAdminStatus(
            @PathVariable UUID userId,
            @RequestBody Map<String, Boolean> body,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        boolean active = Boolean.TRUE.equals(body.get("active"));
        return platformAdminService.setPlatformAdminActive(
                userId, active,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "platform_admin"
        );
    }

    @GetMapping("/audit-logs")
    public List<SecurityAuditLogEntity> getAuditLogs(
            @RequestParam(required = false) UUID companyId,
            @RequestParam(required = false) String eventType,
            @RequestParam(required = false) String outcome,
            @RequestParam(defaultValue = "50") int limit
    ) {
        return platformAdminService.listPlatformAuditLogs(companyId, eventType, outcome, limit);
    }

    @GetMapping(value = "/audit-logs/export", produces = "text/csv; charset=utf-8")
    public ResponseEntity<String> exportAuditLogsCsv(
            @RequestParam(required = false) UUID companyId,
            @RequestParam(required = false) String eventType,
            @RequestParam(required = false) String outcome,
            @RequestParam(defaultValue = "200") int limit
    ) {
        String csv = platformAdminService.exportAuditLogsCsv(companyId, eventType, outcome, limit);
        return ResponseEntity.ok()
                .header("Content-Disposition", "attachment; filename=\"platform-audit-logs.csv\"")
                .body(csv);
    }

    @GetMapping("/system-health")
    public Map<String, Object> getSystemHealth() {
        return platformAdminService.getSystemHealth();
    }

    @PostMapping("/cross-company-access")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public ResponseEntity<CrossCompanyAccessGrantEntity> grantCrossCompanyAccess(
            @RequestBody CrossCompanyAccessRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                platformAdminService.grantCrossCompanyAccess(
                        req,
                        principal != null ? principal.getId() : null,
                        principal != null ? principal.getUsername() : "platform_admin"
                )
        );
    }

    @GetMapping("/cross-company-access")
    public List<CrossCompanyAccessGrantEntity> listCrossCompanyGrants() {
        return platformAdminService.listCrossCompanyGrants();
    }

    @DeleteMapping("/cross-company-access/{grantId}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public ResponseEntity<Void> revokeCrossCompanyGrant(
            @PathVariable UUID grantId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        platformAdminService.revokeCrossCompanyGrant(
                grantId,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "platform_admin"
        );
        return ResponseEntity.noContent().build();
    }

    // ---- Global User Directory & Profile Inspection ----

    @GetMapping("/users")
    public GlobalUserPage listGlobalUsers(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) UUID companyId,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String department,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size
    ) {
        return globalUserService.listGlobalUsers(search, companyId, role, department, status, sortBy, sortDir, page, size);
    }

    @GetMapping("/users/{userId}")
    public GlobalUserProfileView inspectGlobalUser(@PathVariable UUID userId) {
        return globalUserService.inspectUser(userId);
    }

    @PatchMapping("/users/{userId}/status")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public GlobalUserView updateGlobalUserStatus(
            @PathVariable UUID userId,
            @RequestBody Map<String, Object> body,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        String status = body.get("status") != null ? body.get("status").toString() : null;
        Boolean mfaEnabled = body.get("mfa_enabled") instanceof Boolean b ? b : (body.get("mfaEnabled") instanceof Boolean b2 ? b2 : null);
        return globalUserService.updateUserStatus(
                userId, status, mfaEnabled,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "platform_admin"
        );
    }

    @PostMapping("/users/{userId}/revoke-sessions")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public Map<String, Object> revokeGlobalUserSessions(
            @PathVariable UUID userId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        int count = globalUserService.revokeUserSessions(
                userId,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "platform_admin"
        );
        return Map.of("userId", userId, "revokedSessions", count);
    }

    // ---- Global Role & Permission Matrix Management ----

    @GetMapping("/roles")
    public List<RbacRoleView> listPlatformRoles() {
        return roleManagementService.listPlatformRoles();
    }

    @GetMapping("/companies/{companyId}/roles")
    public List<RbacRoleView> listTenantRbacRoles(@PathVariable UUID companyId) {
        return roleManagementService.listCompanyRoles(companyId);
    }

    @PostMapping("/roles")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public ResponseEntity<RbacRoleView> createPlatformRole(
            @RequestBody CreateOrUpdateRoleRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                roleManagementService.createPlatformRole(
                        req,
                        principal != null ? principal.getId() : null,
                        principal != null ? principal.getUsername() : "platform_super_admin"
                )
        );
    }

    @PutMapping("/roles/{roleId}")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public RbacRoleView updatePlatformOrTenantRole(
            @PathVariable UUID roleId,
            @RequestBody CreateOrUpdateRoleRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return roleManagementService.updateRolePermissions(
                roleId, null, true, req,
                principal != null ? principal.getRole() : null,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "platform_super_admin"
        );
    }

    @PostMapping("/users/{userId}/roles")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public ResponseEntity<Void> assignRoleToAnyUser(
            @PathVariable UUID userId,
            @RequestBody AssignRoleRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        roleManagementService.assignRoleToUser(
                userId, req, null, true,
                principal != null ? principal.getRole() : null,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "platform_admin"
        );
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/users/{userId}/roles/{roleId}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public ResponseEntity<Void> revokeRoleFromAnyUser(
            @PathVariable UUID userId,
            @PathVariable UUID roleId,
            @RequestParam(required = false) String reason,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        roleManagementService.revokeRoleFromUser(
                userId, roleId, null, true,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "platform_admin",
                reason
        );
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/users/{userId}/overrides")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public RbacUserPermissionOverrideEntity setGlobalUserOverride(
            @PathVariable UUID userId,
            @RequestBody UserOverrideRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return roleManagementService.setUserOverride(
                userId, req, null, true,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "platform_admin"
        );
    }

    @GetMapping("/role-history")
    public List<RbacRoleAssignmentHistoryEntity> listGlobalRoleHistory() {
        return roleManagementService.getGlobalRoleHistory();
    }
}
