package com.project.modules.tenancy.infrastructure;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration;
import org.springframework.boot.autoconfigure.jdbc.DataSourceProperties;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.jdbc.DataSourceBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

import javax.sql.DataSource;

/**
 * Configures a tenant-aware DataSource proxy that sets PostgreSQL session variables
 * for Row-Level Security (RLS) on each connection checkout.
 *
 * Active when using PostgreSQL (not H2 test profile).
 */
@Configuration
@ConditionalOnProperty(name = "spring.datasource.driver-class-name", havingValue = "org.postgresql.Driver")
public class TenantAwareDataSourceConfig {

    @Bean
    @ConfigurationProperties(prefix = "spring.datasource.hikari")
    public DataSource hikariDataSource(DataSourceProperties properties) {
        System.out.println("TenantAwareDataSourceConfig: Creating hikariDataSource bean");
        return properties.initializeDataSourceBuilder()
                .type(com.zaxxer.hikari.HikariDataSource.class)
                .build();
    }

    @Bean
    @Primary
    public TenantAwareDataSourceProxy dataSource(DataSource hikariDataSource) {
        System.out.println("TenantAwareDataSourceConfig: Creating tenantAwareDataSource proxy bean");
        return new TenantAwareDataSourceProxy(hikariDataSource);
    }
}