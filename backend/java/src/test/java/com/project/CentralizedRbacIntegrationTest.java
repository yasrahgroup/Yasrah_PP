package com.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.authorization.application.service.RbacPermissionEngine;
import com.project.modules.authorization.application.service.RoleManagementService;
import com.project.modules.authorization.application.service.RoleManagementService.*;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.security.application.service.JwtService;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CentralizedRbacIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private TenantRepository tenantRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtService jwtService;
    @Autowired private RoleManagementService roleManagementService;
    @Autowired private RbacPermissionEngine rbacPermissionEngine;

    @Test
    void platformSuperAdminCanListGlobalUsersAcrossTenantsWhileCompanyAdminIsBlocked() throws Exception {
        TenantEntity tenantA = createTenant("rbac-a-" + UUID.randomUUID().toString().substring(0, 6), "Alpha Glass");
        TenantEntity tenantB = createTenant("rbac-b-" + UUID.randomUUID().toString().substring(0, 6), "Beta Glass");

        UserEntity superAdmin = createUser(null, "super_" + UUID.randomUUID().toString().substring(0, 6), UserRole.PLATFORM_SUPER_ADMIN);
        UserEntity companyAdminA = createUser(tenantA.getId(), "ca_" + UUID.randomUUID().toString().substring(0, 6), UserRole.COMPANY_ADMIN);
        UserEntity execB = createUser(tenantB.getId(), "exec_" + UUID.randomUUID().toString().substring(0, 6), UserRole.EXECUTIVE);

        String superToken = jwtService.createAccessToken(superAdmin.getId(), superAdmin.getRole().name(), superAdmin.getUsername());
        String companyAToken = jwtService.createAccessToken(companyAdminA.getId(), companyAdminA.getRole().name(), companyAdminA.getUsername());

        String body = mockMvc.perform(get("/api/v1/platform/users")
                        .param("search", execB.getUsername())
                        .header("Authorization", "Bearer " + superToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode json = objectMapper.readTree(body);
        assertThat(json.get("total").asLong()).isGreaterThanOrEqualTo(1);
        assertThat(json.get("items").get(0).get("company_name").asText()).isEqualTo("Beta Glass");

        // Company admin must be rejected from platform global user directory
        mockMvc.perform(get("/api/v1/platform/users")
                        .header("Authorization", "Bearer " + companyAToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void explicitDenyOverridesRoleAllowAndCompanyAdminCannotEscalatePrivileges() throws Exception {
        TenantEntity tenant = createTenant("rbac-c-" + UUID.randomUUID().toString().substring(0, 6), "Gamma Glass");
        UserEntity companyAdmin = createUser(tenant.getId(), "ca2_" + UUID.randomUUID().toString().substring(0, 6), UserRole.COMPANY_ADMIN);
        UserEntity executive = createUser(tenant.getId(), "exec2_" + UUID.randomUUID().toString().substring(0, 6), UserRole.EXECUTIVE);

        String companyToken = jwtService.createAccessToken(companyAdmin.getId(), companyAdmin.getRole().name(), companyAdmin.getUsername());

        // Company admin cannot create a PLATFORM-scoped role
        mockMvc.perform(post("/api/v1/company/rbac-roles")
                        .header("Authorization", "Bearer " + companyToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "FAKE_PLATFORM",
                                "name", "Fake Platform",
                                "scope", "PLATFORM",
                                "permissions", List.of()
                        ))))
                .andExpect(status().isForbidden());

        // Create a company role granting FINANCE.EXPORT (ALLOW)
        RbacRoleView financeExporter = roleManagementService.createCompanyRole(
                tenant.getId(),
                new CreateOrUpdateRoleRequest(
                        "FIN_EXP_" + UUID.randomUUID().toString().substring(0, 4),
                        "Finance Exporter",
                        "Can export finance",
                        "COMPANY",
                        60,
                        List.of(new RolePermissionRuleDto("FINANCE", "EXPORT", "ALLOW", "COMPANY"))
                ),
                UserRole.COMPANY_ADMIN,
                companyAdmin.getId(),
                companyAdmin.getUsername()
        );

        roleManagementService.assignRoleToUser(
                executive.getId(),
                new AssignRoleRequest(financeExporter.id(), null, "Test assignment"),
                tenant.getId(),
                false,
                UserRole.COMPANY_ADMIN,
                companyAdmin.getId(),
                companyAdmin.getUsername()
        );

        assertThat(rbacPermissionEngine.resolveEffectivePermissionCodes(executive)).contains("FINANCE.EXPORT");

        // Now add an explicit DENY override on FINANCE.EXPORT -> DENY must override ALLOW
        roleManagementService.setUserOverride(
                executive.getId(),
                new UserOverrideRequest("FINANCE", "EXPORT", "DENY", "OWN", "Compliance block"),
                tenant.getId(),
                false,
                companyAdmin.getId(),
                companyAdmin.getUsername()
        );

        assertThat(rbacPermissionEngine.resolveEffectivePermissionCodes(executive)).doesNotContain("FINANCE.EXPORT");
        assertThat(rbacPermissionEngine.resolveDeniedPermissionCodes(executive)).contains("FINANCE.EXPORT");

        // Delegation limit: Company Admin (hierarchy 30) cannot create a role with hierarchy 10 (higher privilege)
        assertThrows(org.springframework.security.access.AccessDeniedException.class, () ->
                roleManagementService.createCompanyRole(
                        tenant.getId(),
                        new CreateOrUpdateRoleRequest("TOO_HIGH", "Too High", null, "COMPANY", 10, List.of()),
                        UserRole.COMPANY_ADMIN,
                        companyAdmin.getId(),
                        companyAdmin.getUsername()
                ));
    }

    private TenantEntity createTenant(String slug, String name) {
        TenantEntity t = new TenantEntity();
        t.setSlug(slug);
        t.setName(name);
        t.setStatus("ACTIVE");
        t.setSubscriptionTier("ENTERPRISE");
        return tenantRepository.save(t);
    }

    private UserEntity createUser(UUID tenantId, String username, UserRole role) {
        UserEntity u = new UserEntity();
        u.setTenantId(tenantId);
        u.setUsername(username);
        u.setFullName("Test " + username);
        u.setEmail(username + "@example.com");
        u.setPasswordHash(passwordEncoder.encode("Secret123!"));
        u.setRole(role);
        u.setActive(true);
        u.setAccountStatus("ACTIVE");
        return userRepository.save(u);
    }
}
