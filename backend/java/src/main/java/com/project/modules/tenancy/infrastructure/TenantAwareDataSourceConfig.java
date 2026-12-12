package com.project.modules.tenancy.infrastructure;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.flyway.FlywayDataSource;
import org.springframework.boot.autoconfigure.jdbc.DataSourceProperties;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.core.env.Environment;

import javax.sql.DataSource;

/**
 * Configures a tenant-aware DataSource proxy that sets PostgreSQL session variables
 * for Row-Level Security (RLS) on each connection checkout.
 *
 * Active when using PostgreSQL (not H2 test profile).
 *
 * The raw Hikari pool is reserved for Flyway migrations, while the application pool is
 * wrapped by TenantAwareDataSourceProxy to activate rls_test_user and tenant context on checkout.
 */
@Configuration
@ConditionalOnProperty(name = "spring.datasource.driver-class-name", havingValue = "org.postgresql.Driver")
public class TenantAwareDataSourceConfig {

    private final Environment environment;

    public TenantAwareDataSourceConfig(Environment environment) {
        this.environment = environment;
    }

    @Bean
    @FlywayDataSource
    public DataSource hikariDataSource(DataSourceProperties properties) {
        // Flyway must run as the owning login role. Neon's pooled (-pooler) endpoint
        // forces "SET ROLE rls_test_user" on every connection, which lacks table
        // ownership and makes DDL migrations fail with "must be owner of table".
        // Connect the migration pool to the direct endpoint instead.
        return createDataSource(properties, "YasrahMigrationPool", toDirectJdbcUrl(properties.getUrl()));
    }

    @Bean
    public DataSource applicationDataSource(DataSourceProperties properties) {
        return createDataSource(properties, "YasrahApplicationPool", properties.getUrl());
    }

    @Bean
    @Primary
    public TenantAwareDataSourceProxy dataSource(DataSource applicationDataSource) {
        System.out.println("TenantAwareDataSourceConfig: Creating tenantAwareDataSource proxy bean");
        return new TenantAwareDataSourceProxy(applicationDataSource);
    }

    private HikariDataSource createDataSource(DataSourceProperties properties, String poolName, String jdbcUrl) {
        HikariConfig config = Binder.get(environment)
                .bind("spring.datasource.hikari", HikariConfig.class)
                .orElseGet(HikariConfig::new);
        config.setPoolName(poolName);
        config.setDriverClassName(properties.getDriverClassName());
        config.setJdbcUrl(jdbcUrl);
        config.setUsername(properties.getUsername());
        config.setPassword(properties.getPassword());
        config.setAutoCommit(true);
        return new HikariDataSource(config);
    }

    /**
     * Converts a Neon pooled JDBC URL (host containing "-pooler") to the direct endpoint.
     * The pooled endpoint switches the session to a restricted role, which cannot run
     * schema migrations. Non-Neon / already-direct URLs are returned unchanged.
     */
    static String toDirectJdbcUrl(String url) {
        if (url == null) {
            return null;
        }
        java.util.regex.Matcher matcher = java.util.regex.Pattern
                .compile("^(jdbc:postgresql://)([^:/?]+)(.*)$")
                .matcher(url);
        if (matcher.matches()) {
            String host = matcher.group(2);
            String directHost = host.contains("-pooler") ? host.replace("-pooler", "") : host;
            return matcher.group(1) + directHost + matcher.group(3);
        }
        return url;
    }
}