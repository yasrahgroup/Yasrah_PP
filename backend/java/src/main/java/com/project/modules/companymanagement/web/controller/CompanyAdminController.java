package com.project.modules.companymanagement.web.controller;

import com.project.modules.authorization.api.Permission;
import com.project.modules.authorization.application.service.RoleManagementService;
import com.project.modules.authorization.application.service.RoleManagementService.*;
import com.project.modules.authorization.domain.model.DepartmentEntity;
import com.project.modules.authorization.domain.model.RbacRoleAssignmentHistoryEntity;
import com.project.modules.authorization.domain.model.RbacUserPermissionOverrideEntity;
import com.project.modules.companymanagement.application.service.CompanyAdminService;
import com.project.modules.companymanagement.application.service.CompanyAdminService.*;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/company")
@PreAuthorize("hasAnyRole('COMPANY_OWNER','COMPANY_SUPER_ADMIN','COMPANY_ADMIN','ADMIN')")
public class CompanyAdminController {

    private final CompanyAdminService companyAdminService;
    private final RoleManagementService roleManagementService;

    public CompanyAdminController(
            CompanyAdminService companyAdminService,
            RoleManagementService roleManagementService
    ) {
        this.companyAdminService = companyAdminService;
        this.roleManagementService = roleManagementService;
    }

    @GetMapping("/users")
    public List<CompanyUserView> listUsers() {
        return companyAdminService.listCompanyUsers();
    }

    @PostMapping("/users")
    public ResponseEntity<CompanyUserView> createUser(
            @RequestBody CreateCompanyUserRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                companyAdminService.createCompanyUser(
                        req,
                        principal != null ? principal.getId() : null,
                        principal != null ? principal.getUsername() : "company_admin"
                )
        );
    }

    @PatchMapping("/users/{userId}")
    public CompanyUserView updateUser(
            @PathVariable UUID userId,
            @RequestBody UpdateCompanyUserRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return companyAdminService.updateCompanyUser(
                userId, req,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "company_admin"
        );
    }

    @GetMapping("/roles")
    public List<CompanyRoleView> listRoles() {
        return companyAdminService.listCompanyRoles();
    }

    @PostMapping("/roles")
    public ResponseEntity<CompanyRoleView> createRole(
            @RequestBody SaveCompanyRoleRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                companyAdminService.createCompanyRole(
                        req,
                        principal != null ? principal.getId() : null,
                        principal != null ? principal.getUsername() : "company_admin"
                )
        );
    }

    @PutMapping("/roles/{roleId}")
    public CompanyRoleView updateRole(
            @PathVariable UUID roleId,
            @RequestBody SaveCompanyRoleRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return companyAdminService.updateCompanyRole(
                roleId, req,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "company_admin"
        );
    }

    @GetMapping("/permissions")
    public List<Map<String, String>> listAssignableCompanyPermissions() {
        return Arrays.stream(Permission.values())
                .filter(p -> !p.isPlatformOnly())
                .map(p -> Map.of("key", p.name(), "code", p.code()))
                .toList();
    }

    @GetMapping("/audit-logs")
    public List<com.project.modules.auditmanagement.domain.model.SecurityAuditLogEntity> listCompanyAuditLogs(
            @RequestParam(defaultValue = "50") int limit
    ) {
        return companyAdminService.listCompanyAuditLogs(limit);
    }

    // ---- Tenant-Scoped RBAC Roles, Multi-Role Assignments, Overrides, Departments & History ----

    @GetMapping("/rbac-roles")
    public List<RbacRoleView> listTenantRbacRoles() {
        return roleManagementService.listCompanyRoles(TenantContext.currentOrDefault());
    }

    @PostMapping("/rbac-roles")
    public ResponseEntity<RbacRoleView> createTenantRbacRole(
            @RequestBody CreateOrUpdateRoleRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        UUID tenantId = TenantContext.currentOrDefault();
        return ResponseEntity.status(HttpStatus.CREATED).body(
                roleManagementService.createCompanyRole(
                        tenantId, req,
                        principal != null ? principal.getRole() : null,
                        principal != null ? principal.getId() : null,
                        principal != null ? principal.getUsername() : "company_admin"
                )
        );
    }

    @PutMapping("/rbac-roles/{roleId}")
    public RbacRoleView updateTenantRbacRole(
            @PathVariable UUID roleId,
            @RequestBody CreateOrUpdateRoleRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        UUID tenantId = TenantContext.currentOrDefault();
        return roleManagementService.updateRolePermissions(
                roleId, tenantId, false, req,
                principal != null ? principal.getRole() : null,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "company_admin"
        );
    }

    @PostMapping("/users/{userId}/roles")
    public ResponseEntity<Void> assignRoleToCompanyUser(
            @PathVariable UUID userId,
            @RequestBody AssignRoleRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        UUID tenantId = TenantContext.currentOrDefault();
        roleManagementService.assignRoleToUser(
                userId, req, tenantId, false,
                principal != null ? principal.getRole() : null,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "company_admin"
        );
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/users/{userId}/roles/{roleId}")
    public ResponseEntity<Void> revokeRoleFromCompanyUser(
            @PathVariable UUID userId,
            @PathVariable UUID roleId,
            @RequestParam(required = false) String reason,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        UUID tenantId = TenantContext.currentOrDefault();
        roleManagementService.revokeRoleFromUser(
                userId, roleId, tenantId, false,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "company_admin",
                reason
        );
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/users/{userId}/overrides")
    public RbacUserPermissionOverrideEntity setCompanyUserOverride(
            @PathVariable UUID userId,
            @RequestBody UserOverrideRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        UUID tenantId = TenantContext.currentOrDefault();
        return roleManagementService.setUserOverride(
                userId, req, tenantId, false,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "company_admin"
        );
    }

    @GetMapping("/departments")
    public List<DepartmentEntity> listDepartments() {
        return roleManagementService.listDepartments(TenantContext.currentOrDefault());
    }

    @PostMapping("/departments")
    public DepartmentEntity saveDepartment(
            @RequestBody DepartmentRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return roleManagementService.saveDepartment(
                TenantContext.currentOrDefault(), req,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "company_admin"
        );
    }

    @GetMapping("/role-history")
    public List<RbacRoleAssignmentHistoryEntity> listTenantRoleHistory() {
        return roleManagementService.getTenantRoleHistory(TenantContext.currentOrDefault());
    }
}
