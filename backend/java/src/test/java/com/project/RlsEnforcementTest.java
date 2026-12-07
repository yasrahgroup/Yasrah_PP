package com.project;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import com.project.modules.tenancy.api.TenantContext;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class RlsEnforcementTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("spring.flyway.locations", () -> "classpath:db/migration");
        registry.add("spring.flyway.baseline-on-migrate", () -> "true");
        registry.add("spring.flyway.baseline-version", () -> "1");  // Match production baseline
        registry.add("spring.flyway.validate-on-migrate", () -> "false");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "none");
        registry.add("app.secret-key", () -> "testcontainers-secret-key-minimum-32-chars");
        // Override datasource to use testcontainers PostgreSQL instead of H2
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        // Disable Redis and other production features not needed for RLS test
        registry.add("spring.autoconfigure.exclude", () -> "org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration,org.springframework.boot.autoconfigure.data.redis.RedisRepositoriesAutoConfiguration");
    }

    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private javax.sql.DataSource dataSource;

    @Test
    void testDataSourceType() {
        System.out.println("DataSource class: " + dataSource.getClass().getName());
        System.out.println("Is TenantAwareDataSourceProxy: " + (dataSource instanceof com.project.modules.tenancy.infrastructure.TenantAwareDataSourceProxy));
    }

    private Integer queryWithTenant(UUID tenantId) {
        // Set tenant context BEFORE getting connection from pool
        if (tenantId != null) {
            TenantContext.setTenantId(tenantId);
        } else {
            TenantContext.clear();
        }

        return jdbcTemplate.execute((Connection conn) -> {
            try (Statement stmt = conn.createStatement()) {
                // Set role to rls_test_user for this connection to enforce RLS
                stmt.execute("SET ROLE rls_test_user");

                // Run the query in the SAME connection
                try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM customers")) {
                    if (rs.next()) {
                        return rs.getInt(1);
                    }
                    return 0;
                }
            }
        });
    }

    @Test
    void rlsEnforcesTenantIsolation() {
        // Create a non-superuser role and grant access to tables
        jdbcTemplate.execute("CREATE ROLE rls_test_user WITH LOGIN");
        jdbcTemplate.execute("GRANT ALL PRIVILEGES ON TABLE customers TO rls_test_user");
        jdbcTemplate.execute("GRANT ALL PRIVILEGES ON TABLE tenants TO rls_test_user");

        UUID tenantA = UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
        UUID tenantB = UUID.fromString("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
        UUID custA = UUID.fromString("cccccccc-cccc-cccc-cccc-cccccccccccc");
        UUID custB = UUID.fromString("dddddddd-dddd-dddd-dddd-dddddddddddd");

        // Create two tenants
        jdbcTemplate.update("""
            INSERT INTO tenants (id, name, slug, subscription_tier, is_demo, config_version, status, created_at, updated_at)
            VALUES (?, 'Tenant A', 'tenant-a', 'ENTERPRISE', false, 1, 'ACTIVE', now(), now()),
                   (?, 'Tenant B', 'tenant-b', 'TRIAL', true, 1, 'ACTIVE', now(), now())
            ON CONFLICT (id) DO NOTHING
            """, tenantA, tenantB);

        // Insert data for both tenants
        jdbcTemplate.update("""
            INSERT INTO customers (id, tenant_id, code, name, classification, credit_limit, payment_terms_days, version, created_at, updated_at)
            VALUES (?, ?, 'CUST-A', 'Customer A', 'STANDARD', 0, 30, 1, now(), now()),
                   (?, ?, 'CUST-B', 'Customer B', 'STANDARD', 0, 30, 1, now(), now())
            ON CONFLICT (id) DO NOTHING
            """, custA, tenantA, custB, tenantB);

        // Test 1: Without tenant context - should see all (RLS permits when unset)
        Integer countNoContext = queryWithTenant(null);
        assertThat(countNoContext).isEqualTo(2);

        // Test 2: Set tenant A context
        Integer countA = queryWithTenant(tenantA);
        assertThat(countA).isEqualTo(1);

        // Test 3: Switch to tenant B context
        Integer countB = queryWithTenant(tenantB);
        assertThat(countB).isEqualTo(1);

        // Test 4: Clear tenant context - should see all again
        Integer countNoContext2 = queryWithTenant(null);
        assertThat(countNoContext2).isEqualTo(2);

        // Test 5: Cross-tenant write attempt - should fail due to RLS policy
        try {
            TenantContext.setTenantId(tenantA); // Set BEFORE getting connection from pool
            jdbcTemplate.execute((Connection conn) -> {
                try (Statement stmt = conn.createStatement()) {
                    stmt.execute("SET ROLE rls_test_user");
                    stmt.executeUpdate(String.format("""
                        INSERT INTO customers (id, tenant_id, code, name, classification, credit_limit, payment_terms_days, version, created_at, updated_at)
                        VALUES (gen_random_uuid(), '%s', 'CUST-CROSS', 'Cross Tenant', 'STANDARD', 0, 30, 1, now(), now())
                        """, tenantB));
                }
                return null;
            });
            assertThat(true).as("Cross-tenant insert should have been blocked by RLS").isFalse();
        } catch (Exception e) {
            String fullMessage = e.getMessage() + (e.getCause() != null ? " " + e.getCause().getMessage() : "");
            System.out.println("Full exception: " + fullMessage);
            // Expected - RLS should block this with a 42501 (insufficient_privilege) error
            assertThat(fullMessage).contains("violates row-level security policy");
        }
    }
}
