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
        return createDataSource(properties, "YasrahMigrationPool");
    }

    @Bean
    public DataSource applicationDataSource(DataSourceProperties properties) {
        return createDataSource(properties, "YasrahApplicationPool");
    }

    @Bean
    @Primary
    public TenantAwareDataSourceProxy dataSource(DataSource applicationDataSource) {
        System.out.println("TenantAwareDataSourceConfig: Creating tenantAwareDataSource proxy bean");
        return new TenantAwareDataSourceProxy(applicationDataSource);
    }

    private HikariDataSource createDataSource(DataSourceProperties properties, String poolName) {
        HikariConfig config = Binder.get(environment)
                .bind("spring.datasource.hikari", HikariConfig.class)
                .orElseGet(HikariConfig::new);
        config.setPoolName(poolName);
        config.setDriverClassName(properties.getDriverClassName());
        config.setJdbcUrl(properties.getUrl());
        config.setUsername(properties.getUsername());
        config.setPassword(properties.getPassword());
        config.setAutoCommit(true);
        return new HikariDataSource(config);
    }
}