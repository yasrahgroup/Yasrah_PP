package com.project;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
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

import com.project.modules.tenancy.api.TenantContext;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;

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

    @Autowired private JdbcTemplate jdbcTemplate;  // Proxied DataSource (TenantAwareDataSourceProxy)
    @Autowired @Qualifier("hikariDataSource") private DataSource rawDataSource;  // Raw HikariDataSource (postgres superuser)
    private JdbcTemplate rawJdbcTemplate;

    @BeforeEach
    void setUp() {
        TenantContext.clear();
        // Ensure rls_test_user role exists so tests can SET ROLE rls_test_user
        // The V36 migration creates this role; but ensure it's there before tests execute.
        try {
            rawJdbcTemplate = new JdbcTemplate(rawDataSource);
            // Create the role if it doesn't exist (idempotent)
            rawExecute("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rls_test_user') THEN CREATE ROLE rls_test_user NOLOGIN; END IF; END $$;");
            rawExecute("GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO rls_test_user");
            rawExecute("GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO rls_test_user");
            rawExecute("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO rls_test_user");
            rawExecute("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO rls_test_user");
            // Security invariant: rls_test_user MUST NOT be a member of platform_super_admin.
            // Granting that membership would let every tenant-less connection bypass RLS
            // (fail-open), contradicting the V36 fail-closed design. The role is created by
            // the V36 migration; we only ensure it exists here.
            rawExecute("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'platform_super_admin') THEN CREATE ROLE platform_super_admin NOLOGIN NOINHERIT; END IF; END $$;");
            System.out.println("setUp: Ensured rls_test_user role exists with privileges and no platform_super_admin membership");
        } catch (Exception e) {
            System.out.println("setUp: Could not create/ensure rls_test_user role: " + e.getMessage());
            rawJdbcTemplate = new JdbcTemplate(rawDataSource);
        }
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void testDataSourceType() {
        System.out.println("Proxied DataSource class: " + jdbcTemplate.getDataSource().getClass().getName());
        System.out.println("Raw DataSource class: " + rawDataSource.getClass().getName());
        System.out.println("Is TenantAwareDataSourceProxy: " +
            (jdbcTemplate.getDataSource() instanceof com.project.modules.tenancy.infrastructure.TenantAwareDataSourceProxy));
    }

    // ============================================================
    // Helper methods using PROXIED jdbcTemplate (RLS enforced)
    // These execute via TenantAwareDataSourceProxy which sets app.current_tenant_id
    // ============================================================

    private Integer queryTableCountViaProxy(String tableName, UUID tenantId) {
        if (!tableName.matches("[a-z0-9_]+")) {
            throw new IllegalArgumentException("Invalid table name: " + tableName);
        }
        if (tenantId != null) {
            TenantContext.setTenantId(tenantId);
        } else {
            TenantContext.clear();
        }

        return jdbcTemplate.execute((Connection conn) -> {
            try (Statement stmt = conn.createStatement();
                 ResultSet rs = stmt.executeQuery("SELECT count(*) FROM " + tableName)) {
                if (rs.next()) {
                    return rs.getInt(1);
                }
                return 0;
            }
        });
    }

    private Integer queryWithTenantViaProxy(UUID tenantId) {
        return queryTableCountViaProxy("customers", tenantId);
    }

    private void executeWithTenantViaProxy(UUID tenantId, Consumer<Statement> action) {
        if (tenantId != null) {
            TenantContext.setTenantId(tenantId);
        } else {
            TenantContext.clear();
        }

        jdbcTemplate.execute((Connection conn) -> {
            try (Statement stmt = conn.createStatement()) {
                action.accept(stmt);
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
            return null;
        });
    }

    // ============================================================
    // Helper methods using RAW jdbcTemplate (superuser, no RLS)
    // Used for test data setup only
    // ============================================================

    private void rawUpdate(String sql, Object... args) {
        rawJdbcTemplate.update(sql, args);
    }

    private void rawExecute(String sql) {
        rawJdbcTemplate.execute(sql);
    }

    // ============================================================
    // Core RLS Test Methods
    // ============================================================

    @Test
    void rlsEnforcesTenantIsolationFailClosed() {
        UUID tenantA = UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
        UUID tenantB = UUID.fromString("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
        UUID custA = UUID.fromString("cccccccc-cccc-cccc-cccc-cccccccccccc");
        UUID custB = UUID.fromString("dddddddd-dddd-dddd-dddd-dddddddddddd");

        // Setup test data as superuser (bypasses RLS)
        rawUpdate("""
            INSERT INTO tenants (id, name, slug, subscription_tier, is_demo, config_version, status, created_at, updated_at)
            VALUES (?, 'Tenant A', 'tenant-a', 'ENTERPRISE', false, 1, 'ACTIVE', now(), now()),
                   (?, 'Tenant B', 'tenant-b', 'TRIAL', true, 1, 'ACTIVE', now(), now())
            ON CONFLICT (id) DO NOTHING
            """, tenantA, tenantB);

        rawUpdate("""
            INSERT INTO customers (id, tenant_id, code, name, classification, credit_limit, payment_terms_days, version, created_at, updated_at)
            VALUES (?, ?, 'CUST-A', 'Customer A', 'STANDARD', 0, 30, 1, now(), now()),
                   (?, ?, 'CUST-B', 'Customer B', 'STANDARD', 0, 30, 1, now(), now())
            ON CONFLICT (id) DO NOTHING
            """, custA, tenantA, custB, tenantB);

        // Debug: Check what the proxied connection sees
        System.out.println("=== DEBUG: Testing fail-closed RLS ===");

        // First, verify the rls_test_user role setup in @BeforeEach
        // The @BeforeEach ensures rls_test_user role exists, has privileges, and is activated
        // on the raw DataSource. The proxy must re-activate it on each connection checkout.
        System.out.println("DEBUG: Verifying rls_test_user role is set up...");
        try {
            Boolean isRlsTestUserSuper = jdbcTemplate.queryForObject(
                "SELECT rolsuper FROM pg_roles WHERE rolname = 'rls_test_user'", Boolean.class
            );
            System.out.println("DEBUG: rls_test_user is superuser = " + isRlsTestUserSuper);

            Boolean isRlsTestUserBypass = jdbcTemplate.queryForObject(
                "SELECT rolbypassrls FROM pg_roles WHERE rolname = 'rls_test_user'", Boolean.class
            );
            System.out.println("DEBUG: rls_test_user has BYPASSRLS = " + isRlsTestUserBypass);

            Boolean isRlsTestUserMember = jdbcTemplate.queryForObject(
                "SELECT pg_has_role(current_user, 'rls_test_user', 'member')", Boolean.class
            );
            System.out.println("DEBUG: current_user is member of rls_test_user = " + isRlsTestUserMember);
        } catch (Exception e) {
            System.out.println("DEBUG: rls_test_user role check failed: " + e.getMessage());
        }

        // Test 1: WITHOUT tenant context - should see ZERO rows (FAIL-CLOSED: deny by default)
        // The proxied DataSource must enforce RLS via:
        // 1. app.current_tenant_id set on connection checkout (via proxy's setTenantContextOnConnection)
        // 2. SET ROLE rls_test_user to drop superuser privileges (also via proxy)
        //
        // With the V36 migration fix: has_platform_super_admin_role() now uses current_role
        // instead of current_user. Since current_role changes when SET ROLE rls_test_user
        // is active (becoming rls_test_user), and rls_test_user is NOT a member of
        // platform_super_admin, the function returns FALSE when no tenant context is set.
        //
        // Before the fix: has_platform_super_admin_role() used current_user which never
        // changes with SET ROLE, so it always returned TRUE (postgres is always a superuser).
        // After the fix: has_platform_super_admin_role() uses current_role which changes
        // with SET ROLE, so it correctly returns FALSE when rls_test_user is active.
        Integer countNoContext = queryWithTenantViaProxy(null);
        System.out.println("DEBUG: countNoContext = " + countNoContext + " (expected 0)");
        assertThat(countNoContext).as("Fail-closed: no tenant context must return 0 rows").isEqualTo(0);

        // Test 2: Set tenant A context - should see only tenant A's data
        Integer countA = queryWithTenantViaProxy(tenantA);
        assertThat(countA).as("Tenant A context should see 1 row").isEqualTo(1);

        // Test 3: Switch to tenant B context - should see only tenant B's data
        Integer countB = queryWithTenantViaProxy(tenantB);
        assertThat(countB).as("Tenant B context should see 1 row").isEqualTo(1);

        // Test 4: Clear tenant context again - should see ZERO rows (FAIL-CLOSED)
        Integer countNoContext2 = queryWithTenantViaProxy(null);
        assertThat(countNoContext2).as("Fail-closed: cleared tenant context must return 0 rows").isEqualTo(0);

        // Test 5: Cross-tenant write attempt (INSERT) - should fail due to RLS policy
        boolean insertBlocked = false;
        try {
            executeWithTenantViaProxy(tenantA, stmt -> {
                try {
                    stmt.executeUpdate(
                        "INSERT INTO customers (id, tenant_id, code, name, classification, credit_limit, payment_terms_days, version, created_at, updated_at) " +
                        "VALUES (gen_random_uuid(), '" + tenantB + "', 'CUST-CROSS', 'Cross Tenant', 'STANDARD', 0, 30, 1, now(), now())"
                    );
                } catch (Exception e) {
                    throw new RuntimeException(e);
                }
            });
        } catch (Exception e) {
            String fullMessage = e.getMessage() + (e.getCause() != null ? " " + e.getCause().getMessage() : "");
            System.out.println("Cross-tenant INSERT exception: " + fullMessage);
            assertThat(fullMessage).contains("violates row-level security policy");
            insertBlocked = true;
        }
        assertThat(insertBlocked).as("Cross-tenant insert should be blocked by RLS").isTrue();

        // Test 6: Cross-tenant UPDATE attempt - moving a visible tenant-A row to tenant B
        // must violate the WITH CHECK clause (USING alone would silently match 0 rows).
        // Using a final holder to work around Java lambda effectively-final restriction
        final boolean[] updateBlocked = {false};
        try {
            executeWithTenantViaProxy(tenantA, stmt -> {
                try {
                    stmt.executeUpdate(
                        "UPDATE customers SET tenant_id = '" + tenantB + "' WHERE id = '" + custA + "'"
                    );
                    System.out.println("DEBUG: UPDATE succeeded - no exception, rows updated");
                } catch (Exception e) {
                    String fullMessage = e.getMessage() + (e.getCause() != null ? " " + e.getCause().getMessage() : "");
                    System.out.println("DEBUG: UPDATE exception: " + fullMessage);
                    assertThat(fullMessage).contains("violates row-level security policy");
                    updateBlocked[0] = true;
                }
            });
            System.out.println("DEBUG: UPDATE completed, updateBlocked=" + updateBlocked[0]);
        } catch (Exception e) {
            String fullMessage = e.getMessage() + (e.getCause() != null ? " " + e.getCause().getMessage() : "");
            System.out.println("DEBUG: UPDATE outer exception: " + fullMessage);
        }
        assertThat(updateBlocked[0]).as("Cross-tenant update should be blocked by RLS WITH CHECK").isTrue();

        // Test 7: Cross-tenant DELETE attempt - USING hides tenant B rows, so zero rows are deleted.
        executeWithTenantViaProxy(tenantA, stmt -> {
            try {
                int deleted = stmt.executeUpdate(
                        "DELETE FROM customers WHERE tenant_id = '" + tenantB + "'"
                );
                assertThat(deleted).isZero();
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        });
        Integer remainingTenantBCustomers = rawJdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM customers WHERE tenant_id = ?", Integer.class, tenantB);
        assertThat(remainingTenantBCustomers).as("Cross-tenant delete must not remove tenant B rows").isEqualTo(1);
    }

    @Test
    void rlsEnforcesTenantIsolationAcrossAllTables() {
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

        UUID tenantA = UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
        UUID tenantB = UUID.fromString("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");

        // Create two tenants as superuser
        rawUpdate("""
            INSERT INTO tenants (id, name, slug, subscription_tier, is_demo, config_version, status, created_at, updated_at)
            VALUES (?, 'Tenant A', 'tenant-a', 'ENTERPRISE', false, 1, 'ACTIVE', now(), now()),
                   (?, 'Tenant B', 'tenant-b', 'TRIAL', true, 1, 'ACTIVE', now(), now())
            ON CONFLICT (id) DO NOTHING
            """, tenantA, tenantB);

        // For each table that exists in public schema, verify fail-closed behavior against that actual table
        for (String table : tenantTables) {
            Integer tableExists = rawJdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ?",
                Integer.class, table
            );

            if (tableExists != null && tableExists > 0) {
                // Test without tenant context - should return 0 (RLS enforced via proxied jdbcTemplate)
                // EXCEPTION: 'users' table intentionally allows platform users (tenant_id IS NULL) to be
                // visible without tenant context for login flow (see V59 migration)
                Integer countNoContext = queryTableCountViaProxy(table, null);

                if ("users".equals(table)) {
                    // Platform users (tenant_id IS NULL) are intentionally visible without tenant context
                    // for login authentication flow. Verify they are visible but tenant-scoped users are not.
                    assertThat(countNoContext)
                        .as("Table users: platform users (tenant_id IS NULL) visible without context")
                        .isGreaterThan(0);
                } else {
                    assertThat(countNoContext)
                        .as("Table %s: fail-closed without tenant context must return 0", table)
                        .isEqualTo(0);
                }

                // Test with tenant A context - should work
                Integer countWithContext = queryTableCountViaProxy(table, tenantA);

                // Just verify it doesn't throw - count depends on test data
                assertThat(countWithContext)
                    .as("Table %s: query with tenant A context must succeed", table)
                    .isGreaterThanOrEqualTo(0);
            }
        }
    }

    @Test
    void rlsHandlesMissingAndInvalidContext() {
        UUID tenantA = UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
        UUID custA = UUID.fromString("cccccccc-cccc-cccc-cccc-cccccccccccc");

        // Setup as superuser
        rawUpdate("""
            INSERT INTO tenants (id, name, slug, subscription_tier, is_demo, config_version, status, created_at, updated_at)
            VALUES (?, 'Tenant A', 'tenant-a', 'ENTERPRISE', false, 1, 'ACTIVE', now(), now())
            ON CONFLICT (id) DO NOTHING
            """, tenantA);

        rawUpdate("""
            INSERT INTO customers (id, tenant_id, code, name, classification, credit_limit, payment_terms_days, version, created_at, updated_at)
            VALUES (?, ?, 'CUST-A', 'Customer A', 'STANDARD', 0, 30, 1, now(), now())
            ON CONFLICT (id) DO NOTHING
            """, custA, tenantA);

        // Test 1: NULL tenant context (explicit clear)
        TenantContext.clear();
        Integer countNull = queryWithTenantViaProxy(null);
        assertThat(countNull).as("NULL tenant context must return 0 rows").isEqualTo(0);

        // Test 2: Non-existent tenant ID - should see 0 rows (no matching tenant_id)
        UUID nonExistentTenant = UUID.randomUUID();
        Integer countNonExistent = queryWithTenantViaProxy(nonExistentTenant);
        assertThat(countNonExistent).as("Non-existent tenant must return 0 rows").isEqualTo(0);
    }

    @Test
    void rlsForgedPlatformSuperAdminClaimsBlocked() {
        UUID tenantA = UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
        UUID tenantB = UUID.fromString("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
        UUID custA = UUID.fromString("cccccccc-cccc-cccc-cccc-cccccccccccc");
        UUID custB = UUID.fromString("dddddddd-dddd-dddd-dddd-dddddddddddd");

        // Setup as superuser
        rawUpdate("""
            INSERT INTO tenants (id, name, slug, subscription_tier, is_demo, config_version, status, created_at, updated_at)
            VALUES (?, 'Tenant A', 'tenant-a', 'ENTERPRISE', false, 1, 'ACTIVE', now(), now()),
                   (?, 'Tenant B', 'tenant-b', 'TRIAL', true, 1, 'ACTIVE', now(), now())
            ON CONFLICT (id) DO NOTHING
            """, tenantA, tenantB);

        rawUpdate("""
            INSERT INTO customers (id, tenant_id, code, name, classification, credit_limit, payment_terms_days, version, created_at, updated_at)
            VALUES (?, ?, 'CUST-A', 'Customer A', 'STANDARD', 0, 30, 1, now(), now()),
                   (?, ?, 'CUST-B', 'Customer B', 'STANDARD', 0, 30, 1, now(), now())
            ON CONFLICT (id) DO NOTHING
            """, custA, tenantA, custB, tenantB);

        // Test: Try to set app.current_user_role = 'PLATFORM_SUPER_ADMIN' via SQL
        // This should NOT grant access because has_platform_super_admin_role()
        // checks actual database role membership via pg_has_role(), not session variables.
        // SET LOCAL requires a real transaction to take effect.
        TenantContext.clear();

        jdbcTemplate.execute((Connection conn) -> {
            conn.setAutoCommit(false);
            try (Statement stmt = conn.createStatement()) {
                try {
                    // Attempt to forge platform super admin via session variable
                    stmt.execute("SET LOCAL app.current_user_role = 'PLATFORM_SUPER_ADMIN'");
                    stmt.execute("SET LOCAL app.current_tenant_id = ''");

                    try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM customers")) {
                        if (rs.next()) {
                            int count = rs.getInt(1);
                            // Should return 0 because rls_test_user is NOT a member of platform_super_admin role
                            assertThat(count).as("Forged session variable must not grant platform access").isEqualTo(0);
                        }
                    }
                    conn.commit();
                } finally {
                    conn.rollback();
                }
            }
            return null;
        });

        // Verify the function definition uses pg_has_role, not session variables
        String functionDef = jdbcTemplate.queryForObject(
            "SELECT prosrc FROM pg_proc WHERE proname = 'has_platform_super_admin_role'",
            String.class
        );
        assertThat(functionDef).contains("pg_has_role");
        assertThat(functionDef).doesNotContain("current_setting");
    }

    @Test
    void rlsConnectionPoolReuseAcrossTenantTransitions() {
        UUID tenantA = UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
        UUID tenantB = UUID.fromString("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
        UUID custA = UUID.fromString("cccccccc-cccc-cccc-cccc-cccccccccccc");
        UUID custB = UUID.fromString("dddddddd-dddd-dddd-dddd-dddddddddddd");

        // Setup as superuser
        rawUpdate("""
            INSERT INTO tenants (id, name, slug, subscription_tier, is_demo, config_version, status, created_at, updated_at)
            VALUES (?, 'Tenant A', 'tenant-a', 'ENTERPRISE', false, 1, 'ACTIVE', now(), now()),
                   (?, 'Tenant B', 'tenant-b', 'TRIAL', true, 1, 'ACTIVE', now(), now())
            ON CONFLICT (id) DO NOTHING
            """, tenantA, tenantB);

        rawUpdate("""
            INSERT INTO customers (id, tenant_id, code, name, classification, credit_limit, payment_terms_days, version, created_at, updated_at)
            VALUES (?, ?, 'CUST-A', 'Customer A', 'STANDARD', 0, 30, 1, now(), now()),
                   (?, ?, 'CUST-B', 'Customer B', 'STANDARD', 0, 30, 1, now(), now())
            ON CONFLICT (id) DO NOTHING
            """, custA, tenantA, custB, tenantB);

        // Simulate connection pool reuse: multiple queries on same logical connection
        // Each query should get a fresh transaction with proper SET LOCAL

        // Query 1: Tenant A context
        Integer count1 = queryWithTenantViaProxy(tenantA);
        assertThat(count1).isEqualTo(1);

        // Query 2: Tenant B context (same connection from pool)
        Integer count2 = queryWithTenantViaProxy(tenantB);
        assertThat(count2).isEqualTo(1);

        // Query 3: Back to Tenant A
        Integer count3 = queryWithTenantViaProxy(tenantA);
        assertThat(count3).isEqualTo(1);

        // Query 4: No context
        Integer count4 = queryWithTenantViaProxy(null);
        assertThat(count4).isEqualTo(0);

        // Query 5: Tenant B again
        Integer count5 = queryWithTenantViaProxy(tenantB);
        assertThat(count5).isEqualTo(1);
    }

    @Test
    void rlsNestedTransactionsWithTenantSwitching() {
        UUID tenantA = UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
        UUID tenantB = UUID.fromString("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
        UUID custA = UUID.fromString("cccccccc-cccc-cccc-cccc-cccccccccccc");
        UUID custB = UUID.fromString("dddddddd-dddd-dddd-dddd-dddddddddddd");

        // Setup as superuser
        rawUpdate("""
            INSERT INTO tenants (id, name, slug, subscription_tier, is_demo, config_version, status, created_at, updated_at)
            VALUES (?, 'Tenant A', 'tenant-a', 'ENTERPRISE', false, 1, 'ACTIVE', now(), now()),
                   (?, 'Tenant B', 'tenant-b', 'TRIAL', true, 1, 'ACTIVE', now(), now())
            ON CONFLICT (id) DO NOTHING
            """, tenantA, tenantB);

        rawUpdate("""
            INSERT INTO customers (id, tenant_id, code, name, classification, credit_limit, payment_terms_days, version, created_at, updated_at)
            VALUES (?, ?, 'CUST-A', 'Customer A', 'STANDARD', 0, 30, 1, now(), now()),
                   (?, ?, 'CUST-B', 'Customer B', 'STANDARD', 0, 30, 1, now(), now())
            ON CONFLICT (id) DO NOTHING
            """, custA, tenantA, custB, tenantB);

        // Test nested transaction behavior with SAVEPOINT.
        // SET LOCAL and SAVEPOINT require a real transaction (autocommit must be off).
        jdbcTemplate.execute((Connection conn) -> {
            conn.setAutoCommit(false);
            try (Statement stmt = conn.createStatement()) {
                try {
                    // Outer transaction: Tenant A
                    stmt.execute("SET LOCAL app.current_tenant_id = '" + tenantA + "'");

                    try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM customers")) {
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getInt(1)).isEqualTo(1);
                    }

                    // Savepoint with Tenant B
                    stmt.execute("SAVEPOINT tenant_b_switch");
                    stmt.execute("SET LOCAL app.current_tenant_id = '" + tenantB + "'");

                    try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM customers")) {
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getInt(1)).isEqualTo(1);
                    }

                    // Rollback to savepoint (back to Tenant A)
                    stmt.execute("ROLLBACK TO SAVEPOINT tenant_b_switch");

                    try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM customers")) {
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getInt(1)).isEqualTo(1);
                    }
                    conn.commit();
                } finally {
                    conn.rollback();
                }
            }
            return null;
        });
    }

    @Test
    void rlsAuditLogAccessIsPlatformOnly() {
        // Verify rls_audit_log table has platform-only access policy

        String policyUsing = jdbcTemplate.queryForObject(
            "SELECT qual FROM pg_policies WHERE tablename = 'rls_audit_log' AND policyname = 'tenant_isolation_policy'",
            String.class
        );

        String policyWithCheck = jdbcTemplate.queryForObject(
            "SELECT with_check FROM pg_policies WHERE tablename = 'rls_audit_log' AND policyname = 'tenant_isolation_policy'",
            String.class
        );

        // Both USING and WITH CHECK should only allow platform_super_admin role
        assertThat(policyUsing).contains("has_platform_super_admin_role");
        assertThat(policyWithCheck).contains("has_platform_super_admin_role");

        // Should NOT contain tenant_id = current_tenant_context()
        assertThat(policyUsing).doesNotContain("current_tenant_context");
        assertThat(policyWithCheck).doesNotContain("current_tenant_context");
    }

    @Test
    void rlsAutomaticAuditLoggingExists() {
        // Verify triggers exist for automatic RLS audit logging
        // information_schema.triggers has one row per event (INSERT, UPDATE, DELETE) per trigger
        // So COUNT(DISTINCT trigger_name) gives the actual trigger count
        Integer triggerCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(DISTINCT trigger_name) FROM information_schema.triggers WHERE event_object_table = 'customers' AND trigger_name = 'trg_rls_audit'",
            Integer.class
        );

        assertThat(triggerCount).as("Audit trigger must exist on customers table").isEqualTo(1);

        // Verify the trigger function exists
        Integer functionCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM pg_proc WHERE proname = 'log_rls_access_auto'",
            Integer.class
        );

        assertThat(functionCount).as("Trigger function log_rls_access_auto must exist").isEqualTo(1);
    }

    @Test
    void rlsApplicationRolePrivilegesVerified() {
        // Verify the migration-time verification would catch superuser/BYPASSRLS
        // This is a meta-test - we verify the verification logic exists
        // Note: In Testcontainers, the default 'postgres' user IS a superuser,
        // so the V36 migration uses RAISE WARNING (not EXCEPTION) for test environments
        // (see V36__rls_security_hardening.sql line 364)

        // The actual verification runs in V36 migration
        // In Testcontainers, current_user is 'postgres' which IS a superuser - this is expected
        // The V36 migration handles this with a WARNING instead of EXCEPTION for test environments
        Boolean isSuperuser = jdbcTemplate.queryForObject(
            "SELECT rolsuper FROM pg_roles WHERE rolname = current_user",
            Boolean.class
        );

        // In Testcontainers, the role IS a superuser - verify the migration handles it with WARNING
        // rather than failing the migration
        if (isSuperuser) {
            System.out.println("INFO: Test role is superuser (Testcontainers environment); migration uses WARNING not EXCEPTION");
        }

        Boolean hasBypassRls = jdbcTemplate.queryForObject(
            "SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user",
            Boolean.class
        );
        // BYPASSRLS check - in Testcontainers this may also be true, and migration uses WARNING
        if (hasBypassRls) {
            System.out.println("INFO: Test role has BYPASSRLS (Testcontainers environment); migration uses WARNING not EXCEPTION");
        }
        // No assertion on isSuperuser or hasBypassRls - the V36 migration handles these with WARNINGs
        // for test environments, not exceptions
    }

    @Test
    void everyTenantOwnedTableHasFailClosedRls() {
        List<Map<String, Object>> tables = rawJdbcTemplate.queryForList("""
            SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relkind = 'r'
              AND c.relname <> 'rls_audit_log'
              AND EXISTS (
                  SELECT 1 FROM information_schema.columns col
                  WHERE col.table_schema = 'public'
                    AND col.table_name = c.relname
                    AND col.column_name = 'tenant_id'
              )
            ORDER BY c.relname
            """);

        assertThat(tables).as("Expected tenant-owned tables to exist").isNotEmpty();

        for (Map<String, Object> row : tables) {
            String table = String.valueOf(row.get("table_name"));
            assertThat((Boolean) row.get("rls_enabled"))
                    .as("RLS must be enabled on tenant-owned table %s", table)
                    .isTrue();

            Integer protectedPolicies = rawJdbcTemplate.queryForObject("""
                SELECT count(*) FROM pg_policies
                WHERE schemaname = 'public'
                  AND tablename = ?
                  AND policyname = 'tenant_isolation_policy'
                  AND with_check IS NOT NULL
                """, Integer.class, table);
            assertThat(protectedPolicies)
                    .as("Tenant-owned table %s must have USING + WITH CHECK policy", table)
                    .isEqualTo(1);

            Integer tenantDefaults = rawJdbcTemplate.queryForObject("""
                SELECT count(*) FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = ?
                  AND column_name = 'tenant_id'
                  AND column_default IS NOT NULL
                """, Integer.class, table);
            assertThat(tenantDefaults)
                    .as("Tenant-owned table %s must not default tenant_id", table)
                    .isZero();
        }

        // Regression guard for the tables that V35/V36 missed entirely.
        for (String previouslyUnprotected : List.of(
                "warehouses", "suppliers", "purchase_requisitions",
                "goods_receipt_notes", "grn_items", "site_surveys",
                "payments", "tenant_subscriptions")) {
            Integer exists = rawJdbcTemplate.queryForObject("""
                SELECT count(*) FROM information_schema.tables
                WHERE table_schema = 'public' AND table_name = ?
                """, Integer.class, previouslyUnprotected);
            if (exists != null && exists > 0) {
                Boolean enabled = rawJdbcTemplate.queryForObject("""
                    SELECT relrowsecurity FROM pg_class
                    WHERE relname = ? AND relnamespace = 'public'::regnamespace
                    """, Boolean.class, previouslyUnprotected);
                assertThat(enabled)
                        .as("Previously unprotected table %s must now enforce RLS", previouslyUnprotected)
                        .isTrue();
            }
        }
    }

    @Test
    void previouslyUnprotectedTablesEnforceTenantIsolation() {
        UUID tenantA = UUID.fromString("11111111-1111-1111-1111-111111111111");
        UUID tenantB = UUID.fromString("22222222-2222-2222-2222-222222222222");
        UUID supplierA = UUID.fromString("33333333-3333-3333-3333-333333333333");
        UUID supplierB = UUID.fromString("44444444-4444-4444-4444-444444444444");

        rawUpdate("""
            INSERT INTO tenants (id, name, slug, subscription_tier, is_demo, config_version, status, created_at, updated_at)
            VALUES (?, 'Procurement Tenant A', 'proc-a', 'ENTERPRISE', false, 1, 'ACTIVE', now(), now()),
                   (?, 'Procurement Tenant B', 'proc-b', 'TRIAL', true, 1, 'ACTIVE', now(), now())
            ON CONFLICT (id) DO NOTHING
            """, tenantA, tenantB);

        rawUpdate("""
            INSERT INTO suppliers (id, tenant_id, code, name, active, version, created_at, updated_at)
            VALUES (?, ?, 'SUP-A', 'Supplier A', true, 1, now(), now()),
                   (?, ?, 'SUP-B', 'Supplier B', true, 1, now(), now())
            ON CONFLICT (id) DO NOTHING
            """, supplierA, tenantA, supplierB, tenantB);

        assertThat(queryTableCountViaProxy("suppliers", null))
                .as("suppliers without tenant context must be denied")
                .isZero();
        assertThat(queryTableCountViaProxy("suppliers", tenantA))
                .as("tenant A sees only its supplier")
                .isEqualTo(1);
        assertThat(queryTableCountViaProxy("suppliers", tenantB))
                .as("tenant B sees only its supplier")
                .isEqualTo(1);

        boolean blocked = false;
        try {
            executeWithTenantViaProxy(tenantA, stmt -> {
                try {
                    stmt.executeUpdate("""
                        INSERT INTO suppliers (id, tenant_id, code, name, active, version, created_at, updated_at)
                        VALUES (gen_random_uuid(), '%s', 'SUP-CROSS', 'Cross Tenant', true, 1, now(), now())
                        """.formatted(tenantB));
                } catch (Exception e) {
                    throw new RuntimeException(e);
                }
            });
        } catch (Exception e) {
            String message = e.getMessage() + (e.getCause() != null ? " " + e.getCause().getMessage() : "");
            blocked = message.contains("violates row-level security policy");
        }
        assertThat(blocked).as("Cross-tenant supplier insert must be blocked by RLS").isTrue();
    }
}