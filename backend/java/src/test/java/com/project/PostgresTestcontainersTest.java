package com.project;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class PostgresTestcontainersTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("spring.flyway.locations", () -> "classpath:db/migration");
        registry.add("spring.flyway.baseline-on-migrate", () -> "true");
        registry.add("spring.flyway.baseline-version", () -> "1");  // Match production baseline
        registry.add("spring.flyway.validate-on-migrate", () -> "false");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
        registry.add("app.secret-key", () -> "testcontainers-secret-key-minimum-32-chars");
        // Override datasource to use testcontainers PostgreSQL instead of H2
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        // Disable Redis for this test
        registry.add("spring.autoconfigure.exclude", () -> "org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration,org.springframework.boot.autoconfigure.data.redis.RedisRepositoriesAutoConfiguration");
    }

    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void flywayBaselineAndHibernateValidationPassAgainstPostgres16() {
        assertThat(postgres.isRunning()).isTrue();
    }

    @Test
    void v3MigrationAddsRequestedRoutingConstraints() {
        assertThat(jdbcTemplate.queryForObject(
                "SELECT data_type FROM information_schema.columns WHERE table_name = 'routing_steps' AND column_name = 'planned_qty'",
                String.class
        )).isEqualTo("numeric");

        assertThat(jdbcTemplate.queryForObject(
                "SELECT numeric_scale FROM information_schema.columns WHERE table_name = 'routing_steps' AND column_name = 'planned_qty'",
                Integer.class
        )).isEqualTo(3);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT numeric_precision FROM information_schema.columns WHERE table_name = 'routing_steps' AND column_name = 'planned_qty'",
                Integer.class
        )).isEqualTo(12);

        String activeRunIndex = jdbcTemplate.queryForObject(
                "SELECT indexdef FROM pg_indexes WHERE indexname = 'uq_operation_runs_one_in_progress_per_step'",
                String.class
        );
        assertThat(activeRunIndex).contains("WHERE").contains("IN_PROGRESS");

        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_constraint WHERE conname = 'ck_routing_steps_sequence_positive'",
                Integer.class
        )).isEqualTo(1);
    }
}
