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
 * This ensures PostgreSQL Row-Level Security (RLS) policies work correctly with HikariCP
 * connection pooling, since SET LOCAL only affects the current transaction and is lost
 * when connections are returned to the pool.
 */
public class TenantAwareDataSourceProxy extends DelegatingDataSource {

    public TenantAwareDataSourceProxy(DataSource targetDataSource) {
        super(targetDataSource);
    }

    @Override
    public Connection getConnection() throws SQLException {
        Connection conn = super.getConnection();
        setTenantContextOnConnection(conn);
        return conn;
    }

    @Override
    public Connection getConnection(String username, String password) throws SQLException {
        Connection conn = super.getConnection(username, password);
        setTenantContextOnConnection(conn);
        return conn;
    }

    private void setTenantContextOnConnection(Connection conn) throws SQLException {
        UUID tenantId = TenantContext.getTenantId();
        System.out.println("TenantAwareDataSourceProxy: ThreadLocal tenantId = " + tenantId);
        if (tenantId != null) {
            try (var stmt = conn.createStatement()) {
                // Use SET (not SET LOCAL) so the variable persists for the connection lifetime
                // and is automatically reset when the connection is returned to the pool
                stmt.execute("SET app.current_tenant_id = '" + tenantId + "'");
                System.out.println("TenantAwareDataSourceProxy: Successfully set app.current_tenant_id = '" + tenantId + "'");
            }
        } else {
            try (var stmt = conn.createStatement()) {
                // Clear the setting when no tenant context
                stmt.execute("SET app.current_tenant_id = ''");
                System.out.println("TenantAwareDataSourceProxy: Successfully cleared app.current_tenant_id");
            }
        }
    }
}