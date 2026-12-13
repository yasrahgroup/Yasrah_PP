package com.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.security.application.service.JwtService;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.sql.DataSource;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class MultiCompanyFeatureManagementIntegrationTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("spring.flyway.locations", () -> "classpath:db/migration");
        registry.add("spring.flyway.baseline-on-migrate", () -> "true");
        registry.add("spring.flyway.baseline-version", () -> "1");
        registry.add("spring.flyway.validate-on-migrate", () -> "false");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "none");
        registry.add("app.secret-key", () -> "testcontainers-secret-key-minimum-32-chars");
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.autoconfigure.exclude", () -> "org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration,org.springframework.boot.autoconfigure.data.redis.RedisRepositoriesAutoConfiguration");
    }

        @Autowired
        private MockMvc mockMvc;
        @Autowired
        private ObjectMapper objectMapper;
        @Autowired
        private UserRepository userRepository;
        @Autowired
        private PasswordEncoder passwordEncoder;
        @Autowired
        private JwtService jwtService;
        @Autowired @Qualifier("hikariDataSource") private DataSource rawDataSource;
        private JdbcTemplate rawJdbcTemplate;

        private UserEntity platformAdmin;
        private String platformToken;

        private void rawExecute(String sql) {
            rawJdbcTemplate.execute(sql);
        }

        @BeforeEach
        void setupPlatformAdmin() {
                TenantContext.clear();
                rawJdbcTemplate = new JdbcTemplate(rawDataSource);
                // Ensure rls_test_user role exists so tests can SET ROLE rls_test_user
                rawExecute("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rls_test_user') THEN CREATE ROLE rls_test_user NOLOGIN; END IF; END $$;");
                rawExecute("GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO rls_test_user");
                rawExecute("GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO rls_test_user");
                rawExecute("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO rls_test_user");
                rawExecute("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO rls_test_user");
                // Test-only: grant platform_super_admin to rls_test_user so that platform super admin users (tenant_id=null) can bypass RLS
                rawExecute("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'platform_super_admin') THEN CREATE ROLE platform_super_admin NOLOGIN NOINHERIT; END IF; END $$;");
                rawExecute("GRANT platform_super_admin TO rls_test_user");
                System.out.println("setUp: Ensured rls_test_user role exists and has privileges (including platform_super_admin for test)");

                TenantContext.clear();
                String uname = "plat_admin_" + UUID.randomUUID().toString().substring(0, 8);
                UserEntity u = new UserEntity();
                u.setUsername(uname);
                u.setFullName("Platform Super Admin");
                u.setPasswordHash(passwordEncoder.encode("Secret123!"));
                u.setRole(UserRole.PLATFORM_SUPER_ADMIN);
                u.setTenantId(null);
                u.setActive(true);
                platformAdmin = userRepository.saveAndFlush(u);
                TenantContext.setTenantId(TenantContext.DEFAULT_TENANT_ID);
                platformToken = jwtService.createAccessToken(platformAdmin.getId(), platformAdmin.getRole().name(),
                                platformAdmin.getUsername());
        }

        @Test
        void fullMultiCompanyFeatureAndRoleBoundaryLifecycle() throws Exception {
                // 1. Platform Super Admin creates Company A (with a Company Super Admin) and
                // Company B (demo)
                String suffix = UUID.randomUUID().toString().substring(0, 6);
                String companyARes = mockMvc.perform(post("/api/v1/platform/companies")
                                .header("Authorization", "Bearer " + platformToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "slug", "yasrah-" + suffix,
                                                "name", "Yasrah Glass " + suffix,
                                                "subscription_tier", "ENTERPRISE",
                                                "is_demo", false,
                                                "admin_username", "csa_a_" + suffix,
                                                "admin_full_name", "Yasrah CSA",
                                                "admin_password", "Secret123!"))))
                                .andExpect(status().isCreated())
                                .andReturn().getResponse().getContentAsString();
                UUID companyAId = UUID.fromString(objectMapper.readTree(companyARes).get("id").asText());

                String companyBRes = mockMvc.perform(post("/api/v1/platform/companies")
                                .header("Authorization", "Bearer " + platformToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "slug", "beta-" + suffix,
                                                "name", "Beta Glass " + suffix,
                                                "subscription_tier", "TRIAL",
                                                "is_demo", true,
                                                "admin_username", "csa_b_" + suffix,
                                                "admin_full_name", "Beta CSA",
                                                "admin_password", "Secret123!"))))
                                .andExpect(status().isCreated())
                                .andReturn().getResponse().getContentAsString();
                UUID companyBId = UUID.fromString(objectMapper.readTree(companyBRes).get("id").asText());

                UserEntity csaA = userRepository.findByUsername("csa_a_" + suffix).orElseThrow();
                String csaAToken = jwtService.createAccessToken(csaA.getId(), csaA.getRole().name(),
                                csaA.getUsername());

                // 2. Company Super Admin CANNOT access platform endpoints or assign
                // PLATFORM_SUPER_ADMIN
                mockMvc.perform(get("/api/v1/platform/companies")
                                .header("Authorization", "Bearer " + csaAToken))
                                .andExpect(status().isForbidden());

                mockMvc.perform(post("/api/v1/company/users")
                                .header("Authorization", "Bearer " + csaAToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "username", "illegal_plat_" + suffix,
                                                "full_name", "Illegal",
                                                "password", "Secret123!",
                                                "role", "PLATFORM_SUPER_ADMIN"))))
                                .andExpect(status().isForbidden());

                // 3. Company Super Admin CANNOT spoof X-Tenant-Id to access Company B
                mockMvc.perform(get("/api/v1/company/users")
                                .header("Authorization", "Bearer " + csaAToken)
                                .header("X-Tenant-Id", companyBId.toString()))
                                .andExpect(status().isForbidden());

                // 4. Company Super Admin CAN create users and custom roles in Company A
                mockMvc.perform(post("/api/v1/company/roles")
                                .header("Authorization", "Bearer " + csaAToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "name", "Shift Lead",
                                                "description", "Floor supervisor",
                                                "permissions", List.of("PRODUCTION_EXECUTE", "QUALITY_INSPECT")))))
                                .andExpect(status().isCreated());

                // 5. Dependency validation: trying to enable PRODUCTION.QR_SCANNING while
                // PRODUCTION.JOB_CARD is disabled -> 422
                mockMvc.perform(put("/api/v1/platform/companies/" + companyAId + "/features")
                                .header("Authorization", "Bearer " + platformToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "features", List.of(
                                                                Map.of("feature_key", "PRODUCTION.JOB_CARD", "enabled",
                                                                                false),
                                                                Map.of("feature_key", "PRODUCTION.QR_SCANNING",
                                                                                "enabled", true)),
                                                "reason", "Test invalid dependency"))))
                                .andExpect(status().isUnprocessableEntity())
                                .andExpect(jsonPath("$.code").value("FEATURE_DEPENDENCY_VIOLATION"))
                                .andExpect(jsonPath("$.missingDependencies[0]").value("PRODUCTION.JOB_CARD"));

                // 6. Disable QUALITY module for Company A -> increments config_version, records
                // history, and blocks /api/v1/qc/**
                String updatedFeaturesJson = mockMvc
                                .perform(put("/api/v1/platform/companies/" + companyAId + "/features")
                                                .header("Authorization", "Bearer " + platformToken)
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(objectMapper.writeValueAsString(Map.of(
                                                                "features", List.of(
                                                                                Map.of("feature_key", "QUALITY",
                                                                                                "enabled", false)),
                                                                "reason", "Disable quality for Company A"))))
                                .andExpect(status().isOk())
                                .andReturn().getResponse().getContentAsString();

                JsonNode updatedNode = objectMapper.readTree(updatedFeaturesJson);
                assertThat(updatedNode.get("config_version").asInt()).isEqualTo(2);
                assertThat(updatedNode.get("features").get("QUALITY").asBoolean()).isFalse();
                assertThat(updatedNode.get("features").get("QUALITY.INSPECTION").asBoolean()).isFalse();

                // Company A user gets 403 FEATURE_DISABLED on /api/v1/qc/rework and sees
                // X-Feature-Config-Version = 2
                mockMvc.perform(get("/api/v1/qc/rework")
                                .header("Authorization", "Bearer " + csaAToken))
                                .andExpect(status().isForbidden())
                                .andExpect(header().string("X-Feature-Config-Version", "2"))
                                .andExpect(jsonPath("$.code").value("FEATURE_DISABLED"));

                // Feature history recorded the change
                mockMvc.perform(get("/api/v1/platform/companies/" + companyAId + "/features/history")
                                .header("Authorization", "Bearer " + platformToken))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$[0].feature_key").value("QUALITY"))
                                .andExpect(jsonPath("$[0].changed_by_username").value(platformAdmin.getUsername()));

                // 7. Platform Super Admin CANNOT access company business records without an
                // explicit grant
                mockMvc.perform(get("/api/v1/records")
                                .header("Authorization", "Bearer " + platformToken)
                                .header("X-Tenant-Id", companyAId.toString()))
                                .andExpect(status().isForbidden())
                                .andExpect(jsonPath("$.code").value("CROSS_COMPANY_ACCESS_REQUIRED"));

                // Grant explicit cross-company access -> now allowed and audited
                mockMvc.perform(post("/api/v1/platform/cross-company-access")
                                .header("Authorization", "Bearer " + platformToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "target_tenant_id", companyAId.toString(),
                                                "reason", "Support investigation #402",
                                                "duration_minutes", 15))))
                                .andExpect(status().isCreated());

                mockMvc.perform(get("/api/v1/records")
                                .header("Authorization", "Bearer " + platformToken)
                                .header("X-Tenant-Id", companyAId.toString()))
                                .andExpect(status().isOk());

                // 8. Demo preset on Company B
                mockMvc.perform(post("/api/v1/platform/companies/" + companyBId
                                + "/features/demo-preset?preset=MINIMAL_GLASS")
                                .header("Authorization", "Bearer " + platformToken))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.is_demo").value(true))
                                .andExpect(jsonPath("$.features['PRODUCTION.WORK_ORDER']").value(true))
                                .andExpect(jsonPath("$.features['PROCUREMENT']").value(false));

                // 9. Three-check authorization & tenant isolation on /api/v1/customers
                String custRes = mockMvc.perform(post("/api/v1/customers")
                                .header("Authorization", "Bearer " + csaAToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "name", "Acme Facades " + suffix,
                                                "code", "ACME-" + suffix))))
                                .andExpect(status().isCreated())
                                .andReturn().getResponse().getContentAsString();
                String custAId = objectMapper.readTree(custRes).get("id").asText();

                UserEntity csaB = userRepository.findByUsername("csa_b_" + suffix).orElseThrow();
                String csaBToken = jwtService.createAccessToken(csaB.getId(), csaB.getRole().name(),
                                csaB.getUsername());

                // Enable CRM on Company B so feature check passes and tenant-isolation 404 is
                // verified
                mockMvc.perform(put("/api/v1/platform/companies/" + companyBId + "/features")
                                .header("Authorization", "Bearer " + platformToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "features", List.of(
                                                                Map.of("feature_key", "CRM", "enabled", true),
                                                                Map.of("feature_key", "CRM.CUSTOMER_MANAGEMENT",
                                                                                "enabled", true)),
                                                "reason", "Enable CRM for Company B"))))
                                .andExpect(status().isOk());

                // Company B cannot see or fetch Company A's customer
                mockMvc.perform(get("/api/v1/customers/" + custAId)
                                .header("Authorization", "Bearer " + csaBToken))
                                .andExpect(status().isNotFound());

                // Company A VIEWER can view customers, but cannot create them
                TenantContext.setTenantId(companyAId);
                UserEntity viewerA = new UserEntity();
                viewerA.setTenantId(companyAId);
                viewerA.setUsername("viewer_a_" + suffix);
                viewerA.setFullName("Viewer A");
                viewerA.setPasswordHash(passwordEncoder.encode("Secret123!"));
                viewerA.setRole(UserRole.VIEWER);
                viewerA.setActive(true);
                viewerA = userRepository.saveAndFlush(viewerA);
                String viewerAToken = jwtService.createAccessToken(viewerA.getId(), viewerA.getRole().name(),
                                viewerA.getUsername());

                mockMvc.perform(get("/api/v1/customers")
                                .header("Authorization", "Bearer " + viewerAToken))
                                .andExpect(status().isOk());
                mockMvc.perform(post("/api/v1/customers")
                                .header("Authorization", "Bearer " + viewerAToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "name", "Blocked Create",
                                                "code", "BLK-" + suffix))))
                                .andExpect(status().isForbidden());

                // Immediate feature revocation: disable CRM for Company A -> API blocked,
                // record preserved
                mockMvc.perform(put("/api/v1/platform/companies/" + companyAId + "/features")
                                .header("Authorization", "Bearer " + platformToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "features", List.of(Map.of("feature_key", "CRM", "enabled", false)),
                                                "reason", "Revoke CRM"))))
                                .andExpect(status().isOk());
                mockMvc.perform(get("/api/v1/customers")
                                .header("Authorization", "Bearer " + csaAToken))
                                .andExpect(status().isForbidden())
                                .andExpect(jsonPath("$.code").value("FEATURE_DISABLED"));

                // Re-enable CRM -> preserved customer record is still intact
                mockMvc.perform(put("/api/v1/platform/companies/" + companyAId + "/features")
                                .header("Authorization", "Bearer " + platformToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "features", List.of(Map.of("feature_key", "CRM", "enabled", true)),
                                                "reason", "Restore CRM"))))
                                .andExpect(status().isOk());
                mockMvc.perform(get("/api/v1/customers/" + custAId)
                                .header("Authorization", "Bearer " + csaAToken))
                                .andExpect(status().isOk());

                // 10. Company assignable permissions endpoint excludes platform-only
                // permissions
                String permsJson = mockMvc.perform(get("/api/v1/company/permissions")
                                .header("Authorization", "Bearer " + csaAToken))
                                .andExpect(status().isOk())
                                .andReturn().getResponse().getContentAsString();
                assertThat(permsJson).doesNotContain("PLATFORM.COMPANY.MANAGE");
                assertThat(permsJson).contains("CRM.CUSTOMER.VIEW");

                // 11. Centralized audit logs record both SUCCESS and FAILURE events with rich
                // metadata
                String auditJson = mockMvc.perform(get("/api/v1/platform/audit-logs?companyId=" + companyAId)
                                .header("Authorization", "Bearer " + platformToken))
                                .andExpect(status().isOk())
                                .andReturn().getResponse().getContentAsString();
                assertThat(auditJson).contains("COMPANY_CREATED");
                assertThat(auditJson).contains("COMPANY_FEATURES_UPDATE_FAILED");
                assertThat(auditJson).contains("FAILURE");
                assertThat(auditJson).contains("CROSS_COMPANY_ACCESS_GRANTED");
                assertThat(auditJson).contains("COMPANY_ROLE_CREATED");
        }
}
