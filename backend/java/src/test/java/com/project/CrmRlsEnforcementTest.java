package com.project;

import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.Statement;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * PostgreSQL 16 Testcontainers RLS verification for CRM tables (V49/V55/V59),
 * V58 lifecycle tables, and V59 tenant-scoped webhook tables.
 */
@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class CrmRlsEnforcementTest {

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
        registry.add("spring.autoconfigure.exclude",
                () -> "org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration,org.springframework.boot.autoconfigure.data.redis.RedisRepositoriesAutoConfiguration");
    }

    @Autowired
    @Qualifier("hikariDataSource")
    private DataSource rawDataSource;

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void v59EnforcesFailClosedForceRlsOnCrmLifecycleAndWebhookTables() {
        JdbcTemplate rawJdbc = new JdbcTemplate(rawDataSource);
        List<String> expectedTables = List.of(
                "customers",
                "customer_contacts",
                "crm_leads",
                "crm_opportunities",
                "crm_enquiries",
                "crm_follow_ups",
                "crm_communications",
                "crm_documents",
                "boq_records",
                "boq_items",
                "project_warranties",
                "after_sales_service_tickets",
                "project_lifecycle_references",
                "integration_outbox_events",
                "integration_webhooks",
                "integration_events",
                "webhook_deliveries"
        );

        for (String table : expectedTables) {
            Boolean forceRls = rawJdbc.queryForObject("""
                    SELECT c.relrowsecurity AND c.relforcerowsecurity
                    FROM pg_class c
                    JOIN pg_namespace n ON n.oid = c.relnamespace
                    WHERE n.nspname = 'public' AND c.relname = ?
                    """, Boolean.class, table);
            assertThat(forceRls).as("FORCE RLS enabled on %s", table).isTrue();

            Integer auditTriggers = rawJdbc.queryForObject("""
                    SELECT COUNT(*)
                    FROM pg_trigger trg
                    JOIN pg_class tbl ON tbl.oid = trg.tgrelid
                    JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
                    WHERE ns.nspname = 'public' AND tbl.relname = ? AND trg.tgname = 'trg_rls_audit'
                    """, Integer.class, table);
            assertThat(auditTriggers).as("trg_rls_audit present on %s", table).isGreaterThanOrEqualTo(1);
        }
    }

    @Test
    void crmCustomersLeadsAndWebhooksIsolateRowsAcrossTenantsUnderRls() throws Exception {
        UUID tenantA = UUID.randomUUID();
        UUID tenantB = UUID.randomUUID();
        UUID customerA = UUID.randomUUID();
        UUID webhookA = UUID.randomUUID();

        try (Connection conn = rawDataSource.getConnection(); Statement stmt = conn.createStatement()) {
            stmt.execute("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rls_test_user') THEN CREATE ROLE rls_test_user NOLOGIN NOINHERIT; END IF; END $$;");
            stmt.execute("GRANT USAGE ON SCHEMA public TO rls_test_user");
            stmt.execute("GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO rls_test_user");

            stmt.execute("INSERT INTO tenants (id, name, slug, status) VALUES ('" + tenantA + "', 'Tenant A', 'tenant-a-" + tenantA.toString().substring(0, 6) + "', 'ACTIVE')");
            stmt.execute("INSERT INTO tenants (id, name, slug, status) VALUES ('" + tenantB + "', 'Tenant B', 'tenant-b-" + tenantB.toString().substring(0, 6) + "', 'ACTIVE')");

            // SET LOCAL ROLE only takes effect inside an explicit transaction (autocommit = false).
            conn.setAutoCommit(false);
            try {
                stmt.execute("SET LOCAL ROLE rls_test_user");
                stmt.execute("SELECT set_config('app.current_tenant_id', '" + tenantA + "', true)");
                stmt.execute("INSERT INTO customers (id, tenant_id, name, code) VALUES ('" + customerA + "', '" + tenantA + "', 'Tenant A Glass', 'TA-01')");
                stmt.execute("INSERT INTO integration_webhooks (id, tenant_id, target_url, event_types, encrypted_signing_secret) VALUES ('" + webhookA + "', '" + tenantA + "', 'https://hooks.tenant-a.yasrah-glass.com', '[\"*\"]', 'enc-secret')");

                // Switch to Tenant B: Tenant A customer and webhook must be invisible
                stmt.execute("SELECT set_config('app.current_tenant_id', '" + tenantB + "', true)");
                try (var rsCust = stmt.executeQuery("SELECT COUNT(*) FROM customers WHERE id = '" + customerA + "'")) {
                    rsCust.next();
                    assertThat(rsCust.getInt(1)).isZero();
                }

                try (var rsHook = stmt.executeQuery("SELECT COUNT(*) FROM integration_webhooks WHERE id = '" + webhookA + "'")) {
                    rsHook.next();
                    assertThat(rsHook.getInt(1)).isZero();
                }

                // Fail-closed: clearing tenant context must return zero rows
                stmt.execute("SELECT set_config('app.current_tenant_id', '', true)");
                try (var rsClosed = stmt.executeQuery("SELECT COUNT(*) FROM customers WHERE id = '" + customerA + "'")) {
                    rsClosed.next();
                    assertThat(rsClosed.getInt(1)).isZero();
                }
            } finally {
                conn.rollback();
                conn.setAutoCommit(true);
            }
        }
    }
}
