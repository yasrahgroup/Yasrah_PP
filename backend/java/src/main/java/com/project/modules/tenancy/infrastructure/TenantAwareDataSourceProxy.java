package com.project.modules.tenancy.infrastructure;

import com.project.modules.tenancy.api.TenantContext;
import org.springframework.jdbc.datasource.DelegatingDataSource;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.UUID;

/**
 * DataSource proxy that propagates the current tenant context to PostgreSQL session variables
 * on each connection checkout from the pool.
 *
 * This ensures PostgreSQL Row-Level Security (RLS) policies work correctly with HikariCP.
 * On each checkout:
 * 1. Activates rls_test_user NOLOGIN role to enforce RLS policies (PostgreSQL superusers
 *    always bypass Row Level Security, so we must drop superuser privileges).
 * 2. Sets app.current_tenant_id for application-level routing.
 *
 * If the login role can bypass RLS, activation of rls_test_user is mandatory and failures
 * are propagated so the connection cannot silently bypass tenant isolation.
 */
public class TenantAwareDataSourceProxy extends DelegatingDataSource {

    private volatile Boolean pooledLoginBypassesRls;

    public TenantAwareDataSourceProxy(DataSource targetDataSource) {
        super(targetDataSource);
    }

    @Override
    public Connection getConnection() throws SQLException {
        Connection conn = super.getConnection();
        try {
            setTenantContextOnConnection(conn, true);
            return conn;
        } catch (SQLException | RuntimeException ex) {
            closeQuietly(conn, ex);
            throw ex;
        }
    }

    @Override
    public Connection getConnection(String username, String password) throws SQLException {
        Connection conn = super.getConnection(username, password);
        try {
            setTenantContextOnConnection(conn, false);
            return conn;
        } catch (SQLException | RuntimeException ex) {
            closeQuietly(conn, ex);
            throw ex;
        }
    }

    private void closeQuietly(Connection conn, Throwable primary) {
        try {
            conn.close();
        } catch (SQLException suppressed) {
            primary.addSuppressed(suppressed);
        }
    }

    private void setTenantContextOnConnection(Connection conn, boolean usePooledLoginCache) throws SQLException {
        UUID tenantId = TenantContext.getTenantId();

        boolean isH2 = isH2Database(conn);

        // Superusers and BYPASSRLS roles ignore row-level security. Switch those login roles
        // to the restricted NOLOGIN role on every checkout; fail closed if that is impossible.
        // Skip for H2 (test profile) as it doesn't support SET ROLE or pg_roles.
        if (!isH2 && loginRoleBypassesRls(conn, usePooledLoginCache)) {
            try (var stmt = conn.createStatement()) {
                stmt.execute("SET ROLE rls_test_user");
            } catch (SQLException e) {
                throw new SQLException("Failed to activate restricted database role for RLS enforcement", e);
            }
        }

        // Set application tenant context variable for RLS USING/WITH CHECK policies.
        // Use SET (not SET LOCAL) so it survives transaction boundaries on this connection;
        // it is re-applied from TenantContext on every pool checkout.
        // Skip for H2 (test profile) as it doesn't support SET app.current_tenant_id.
        if (!isH2) {
            if (tenantId != null) {
                try (var stmt = conn.createStatement()) {
                    stmt.execute("SET app.current_tenant_id = '" + tenantId + "'");
                }
            } else {
                try (var stmt = conn.createStatement()) {
                    stmt.execute("SET app.current_tenant_id = ''");
                }
            }
        }
    }

    private boolean isH2Database(Connection conn) throws SQLException {
        try {
            String dbProductName = conn.getMetaData().getDatabaseProductName();
            return dbProductName != null && dbProductName.toLowerCase().contains("h2");
        } catch (SQLException e) {
            return false;
        }
    }

    private boolean loginRoleBypassesRls(Connection conn, boolean usePooledLoginCache) throws SQLException {
        if (usePooledLoginCache) {
            Boolean cached = pooledLoginBypassesRls;
            if (cached != null) {
                return cached;
            }
            boolean bypasses = queryLoginRoleBypassesRls(conn);
            pooledLoginBypassesRls = bypasses;
            return bypasses;
        }
        return queryLoginRoleBypassesRls(conn);
    }

    private boolean queryLoginRoleBypassesRls(Connection conn) throws SQLException {
        try (var stmt = conn.createStatement();
             var rs = stmt.executeQuery("SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = session_user")) {
            return !rs.next() || rs.getBoolean(1);
        } catch (SQLException e) {
            return true;
        }
    }
}