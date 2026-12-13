package com.project;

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
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Regression coverage for company user access revocation.
 *
 * Guards the fix for the previously non-functional "delete user" action in the
 * web Settings screen and the backend protections added alongside it:
 * a deactivation request must actually revoke access, an administrator must not
 * be able to lock the company out by deactivating themselves, and a company
 * administrator must never be able to touch a user belonging to another tenant.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class CompanyUserDeactivationTest {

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

    private String suffix;
    private String companyAdminToken;
    private UserEntity companyAdmin;
    private UserEntity operatorUser;

    private void rawExecute(String sql) {
        rawJdbcTemplate.execute(sql);
    }

    @BeforeEach
    void setupCompanyWithOperator() throws Exception {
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
        suffix = UUID.randomUUID().toString().substring(0, 8);

        UserEntity platformAdmin = new UserEntity();
        platformAdmin.setUsername("plat_" + suffix);
        platformAdmin.setFullName("Platform Super Admin");
        platformAdmin.setPasswordHash(passwordEncoder.encode("Secret123!"));
        platformAdmin.setRole(UserRole.PLATFORM_SUPER_ADMIN);
        platformAdmin.setTenantId(null);
        platformAdmin.setActive(true);
        platformAdmin = userRepository.saveAndFlush(platformAdmin);
        TenantContext.setTenantId(TenantContext.DEFAULT_TENANT_ID);
        String platformToken = jwtService.createAccessToken(
                platformAdmin.getId(), platformAdmin.getRole().name(), platformAdmin.getUsername());

        mockMvc.perform(post("/api/v1/platform/companies")
                        .header("Authorization", "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "slug", "deact-" + suffix,
                                "name", "Deactivation Co " + suffix,
                                "subscription_tier", "TRIAL",
                                "is_demo", false,
                                "admin_username", "csa_" + suffix,
                                "admin_full_name", "Company Admin",
                                "admin_password", "Secret123!"))))
                .andExpect(status().isCreated());

        companyAdmin = userRepository.findByUsername("csa_" + suffix).orElseThrow();
        companyAdminToken = jwtService.createAccessToken(
                companyAdmin.getId(), companyAdmin.getRole().name(), companyAdmin.getUsername());

        mockMvc.perform(post("/api/v1/company/users")
                        .header("Authorization", "Bearer " + companyAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "operator_" + suffix,
                                "full_name", "Floor Operator",
                                "password", "Secret123!",
                                "role", "OPERATOR"))))
                .andExpect(status().isCreated());

        operatorUser = userRepository.findByUsername("operator_" + suffix).orElseThrow();
    }

    @Test
    void deactivatingAUserActuallyRevokesAccess() throws Exception {
        mockMvc.perform(patch("/api/v1/company/users/" + operatorUser.getId())
                        .header("Authorization", "Bearer " + companyAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(operatorUser.getId().toString()))
                .andExpect(jsonPath("$.active").value(false));

        UserEntity reloaded = userRepository.findById(operatorUser.getId()).orElseThrow();
        assertThat(reloaded.isActive()).isFalse();

        // A deactivated user must no longer be able to authenticate.
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "operator_" + suffix,
                                "password", "Secret123!"))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void administratorCannotDeactivateTheirOwnAccount() throws Exception {
        mockMvc.perform(patch("/api/v1/company/users/" + companyAdmin.getId())
                        .header("Authorization", "Bearer " + companyAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("CANNOT_CHANGE_OWN_ADMIN_ACCESS"));

        UserEntity reloaded = userRepository.findById(companyAdmin.getId()).orElseThrow();
        assertThat(reloaded.isActive()).isTrue();
    }

    @Test
    void companyAdminCannotDeactivateAUserOfAnotherCompany() throws Exception {
        UserEntity platformAdmin = new UserEntity();
        platformAdmin.setUsername("plat_b_" + suffix);
        platformAdmin.setFullName("Platform Super Admin B");
        platformAdmin.setPasswordHash(passwordEncoder.encode("Secret123!"));
        platformAdmin.setRole(UserRole.PLATFORM_SUPER_ADMIN);
        platformAdmin.setTenantId(null);
        platformAdmin.setActive(true);
        platformAdmin = userRepository.save(platformAdmin);
        String platformToken = jwtService.createAccessToken(
                platformAdmin.getId(), platformAdmin.getRole().name(), platformAdmin.getUsername());

        mockMvc.perform(post("/api/v1/platform/companies")
                        .header("Authorization", "Bearer " + platformToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "slug", "other-" + suffix,
                                "name", "Other Co " + suffix,
                                "subscription_tier", "TRIAL",
                                "is_demo", false,
                                "admin_username", "csa_other_" + suffix,
                                "admin_full_name", "Other Admin",
                                "admin_password", "Secret123!"))))
                .andExpect(status().isCreated());

        UserEntity otherAdmin = userRepository.findByUsername("csa_other_" + suffix).orElseThrow();
        String otherAdminToken = jwtService.createAccessToken(
                otherAdmin.getId(), otherAdmin.getRole().name(), otherAdmin.getUsername());

        mockMvc.perform(patch("/api/v1/company/users/" + operatorUser.getId())
                        .header("Authorization", "Bearer " + otherAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isForbidden());

        UserEntity reloaded = userRepository.findById(operatorUser.getId()).orElseThrow();
        assertThat(reloaded.isActive()).isTrue();
    }

    @Test
    void companyUserListingStillReportsDeactivatedState() throws Exception {
        mockMvc.perform(patch("/api/v1/company/users/" + operatorUser.getId())
                        .header("Authorization", "Bearer " + companyAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/company/users")
                        .header("Authorization", "Bearer " + companyAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '" + operatorUser.getId() + "')].active").value(false));
    }
}
