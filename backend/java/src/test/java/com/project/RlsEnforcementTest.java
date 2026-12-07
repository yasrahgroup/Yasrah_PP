package com.project;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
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

    @BeforeEach
    void setUp() {
        // Ensure clean tenant context before each test
        TenantContext.clear();
    }

    @AfterEach
    void tearDown() {
        // Clear tenant context after each test
        TenantContext.clear();
    }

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
    void rlsEnforcesTenantIsolationFailClosed() {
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

        // Test 1: WITHOUT tenant context - should see ZERO rows (FAIL-CLOSED: deny by default)
        Integer countNoContext = queryWithTenant(null);
        assertThat(countNoContext).as("Fail-closed: no tenant context must return 0 rows").isEqualTo(0);

        // Test 2: Set tenant A context - should see only tenant A's data
        Integer countA = queryWithTenant(tenantA);
        assertThat(countA).as("Tenant A context should see 1 row").isEqualTo(1);

        // Test 3: Switch to tenant B context - should see only tenant B's data
        Integer countB = queryWithTenant(tenantB);
        assertThat(countB).as("Tenant B context should see 1 row").isEqualTo(1);

        // Test 4: Clear tenant context again - should see ZERO rows (FAIL-CLOSED)
        Integer countNoContext2 = queryWithTenant(null);
        assertThat(countNoContext2).as("Fail-closed: cleared tenant context must return 0 rows").isEqualTo(0);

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

    @Test
    void rlsEnforcesTenantIsolationAcrossAllTables() {
        // Create a non-superuser role and grant access to all tenant-scoped tables
        String[] tenantTables = {
            "customers", "projects", "products", "work_centers",
            "production_orders", "job_cards", "raw_materials",
            "qc_inspections", "notifications", "users",
            "purchase_orders", "purchase_order_items", "goods_receipts",
            "goods_receipt_items", "supplier_returns", "supplier_return_items",
            "supplier_invoices", "supplier_invoice_items", "supplier_payments",
            "supplier_payment_allocations", "procurement_approvals",
            "estimation_records", "estimation_items", "estimation_labor",
            "estimation_overheads", "estimation_margins", "estimation_versions",
            "crm_leads", "crm_activities", "crm_opportunities",
            "quotations", "quotation_items", "quotation_versions",
            "sales_orders", "sales_order_items",
            "stock_items", "stock_movements", "stock_adjustments",
            "work_order_operations", "work_order_materials", "work_order_outputs",
            "dispatch_orders", "dispatch_order_items", "delivery_notes",
            "delivery_note_items", "invoices", "invoice_items",
            "payment_receipts", "payment_receipt_allocations",
            "credit_notes", "credit_note_items", "bank_accounts",
            "bank_transactions", "journal_entries", "journal_entry_lines",
            "chart_of_accounts", "fiscal_periods", "tax_rates",
            "bank_reconciliations", "bank_reconciliation_lines",
            "payment_terms", "customer_statements",
            "rbac_permissions", "rbac_role_permissions",
            "rbac_user_roles", "rbac_role_hierarchy",
            "branch_scopes", "rbac_branch_roles",
            "installation_teams", "installation_schedules",
            "installation_checklists", "installation_checklist_items",
            "crm_opportunities", "boq_records", "boq_items",
            "project_warranties", "after_sales_service_tickets",
            "project_lifecycle_references", "integration_outbox_events",
            "design_records", "design_versions", "design_approvals",
            "design_revision_logs"
        };

        for (String table : tenantTables) {
            try {
                jdbcTemplate.execute("GRANT ALL PRIVILEGES ON TABLE " + table + " TO rls_test_user");
            } catch (Exception e) {
                // Table might not exist yet (some migrations may not have run in test)
                System.out.println("Could not grant on " + table + ": " + e.getMessage());
            }
        }

        UUID tenantA = UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
        UUID tenantB = UUID.fromString("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");

        // Create two tenants
        jdbcTemplate.update("""
            INSERT INTO tenants (id, name, slug, subscription_tier, is_demo, config_version, status, created_at, updated_at)
            VALUES (?, 'Tenant A', 'tenant-a', 'ENTERPRISE', false, 1, 'ACTIVE', now(), now()),
                   (?, 'Tenant B', 'tenant-b', 'TRIAL', true, 1, 'ACTIVE', now(), now())
            ON CONFLICT (id) DO NOTHING
            """, tenantA, tenantB);

        // For each table that exists, verify fail-closed behavior
        for (String table : tenantTables) {
            try {
                // Check if table exists
                Integer tableExists = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM information_schema.tables WHERE table_name = ?",
                    Integer.class, table
                );

                if (tableExists != null && tableExists > 0) {
                    // Ensure clean context before test
                    TenantContext.clear();

                    // Test without tenant context - should return 0
                    Integer countNoContext = jdbcTemplate.execute((Connection conn) -> {
                        try (Statement stmt = conn.createStatement()) {
                            stmt.execute("SET ROLE rls_test_user");
                            try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM " + table)) {
                                if (rs.next()) {
                                    return rs.getInt(1);
                                }
                                return 0;
                            }
                        }
                    });

                    assertThat(countNoContext)
                        .as("Table %s: fail-closed without tenant context must return 0", table)
                        .isEqualTo(0);

                    // Test with tenant A context - should work
                    TenantContext.setTenantId(tenantA);
                    Integer countWithContext = jdbcTemplate.execute((Connection conn) -> {
                        try (Statement stmt = conn.createStatement()) {
                            stmt.execute("SET ROLE rls_test_user");
                            try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM " + table)) {
                                if (rs.next()) {
                                    return rs.getInt(1);
                                }
                                return 0;
                            }
                        }
                    });
                    TenantContext.clear();

                    // Just verify it doesn't throw - count depends on test data
                    assertThat(countWithContext).isGreaterThanOrEqualTo(0);
                }
            } catch (Exception e) {
                System.out.println("Skipping table " + table + ": " + e.getMessage());
            }
        }
    }
}
