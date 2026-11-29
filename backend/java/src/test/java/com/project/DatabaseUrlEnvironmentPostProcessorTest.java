package com.project;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.project.modules.platformsettings.config.DatabaseUrlEnvironmentPostProcessor;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.SpringApplication;
import org.springframework.core.env.MapPropertySource;
import org.springframework.mock.env.MockEnvironment;

class DatabaseUrlEnvironmentPostProcessorTest {

    private final DatabaseUrlEnvironmentPostProcessor processor =
            new DatabaseUrlEnvironmentPostProcessor();

    @Test
    void parsesNeonPostgresUrlIntoSpringDatasourceProperties() {
        MockEnvironment env = new MockEnvironment();
        env.getPropertySources().addFirst(new MapPropertySource(
                "testEnv",
                Map.of("DATABASE_URL",
                        "postgresql://demo_user:demo_pass@db.example.com/appdb?sslmode=require&channel_binding=require")));

        processor.postProcessEnvironment(env, new SpringApplication(ProjectApplication.class));

        assertThat(env.getProperty("spring.datasource.url"))
                .isEqualTo("jdbc:postgresql://db.example.com/appdb?sslmode=require&channel_binding=require&connectTimeout=10&socketTimeout=30");
        assertThat(env.getProperty("spring.datasource.username")).isEqualTo("demo_user");
        assertThat(env.getProperty("spring.datasource.password")).isEqualTo("demo_pass");
    }

    @Test
    void parsesPostgresAliasPortAndPercentEncodedCredentials() {
        MockEnvironment env = new MockEnvironment();
        env.getPropertySources().addFirst(new MapPropertySource(
                "testEnv",
                Map.of("DATABASE_URL",
                        "postgres://user_1:p%40ss%3A%2Bword@localhost:5433/yasrah")));

        processor.postProcessEnvironment(env, new SpringApplication(ProjectApplication.class));

        assertThat(env.getProperty("spring.datasource.url"))
                .isEqualTo("jdbc:postgresql://localhost:5433/yasrah?connectTimeout=10&socketTimeout=30");
        assertThat(env.getProperty("spring.datasource.username")).isEqualTo("user_1");
        assertThat(env.getProperty("spring.datasource.password")).isEqualTo("p@ss:+word");
    }

    @Test
    void skipsDatabaseUrlWhenDbHostOrTestProfileIsActive() {
        MockEnvironment withDbHost = new MockEnvironment();
        withDbHost.getPropertySources().addFirst(new MapPropertySource(
                "testEnv",
                Map.of(
                        "DB_HOST", "custom-host",
                        "DATABASE_URL", "postgresql://u:p@other-host/db")));

        processor.postProcessEnvironment(withDbHost, new SpringApplication(ProjectApplication.class));
        assertThat(withDbHost.getProperty("spring.datasource.url")).isNull();

        MockEnvironment withTestProfile = new MockEnvironment();
        withTestProfile.setActiveProfiles("test");
        withTestProfile.getPropertySources().addFirst(new MapPropertySource(
                "testEnv",
                Map.of("DATABASE_URL", "postgresql://u:p@other-host/db")));

        processor.postProcessEnvironment(withTestProfile, new SpringApplication(ProjectApplication.class));
        assertThat(withTestProfile.getProperty("spring.datasource.url")).isNull();
    }

    @Test
    void mapsEnvAliasesOnlyWhenPrimaryVariablesAreAbsent() {
        MockEnvironment fallbackEnv = new MockEnvironment();
        fallbackEnv.getPropertySources().addFirst(new MapPropertySource(
                "testEnv",
                Map.of(
                        "JWT_SECRET_KEY", "jwt-secret-value-for-test-only",
                        "CORS_ORIGINS", "http://localhost:5173",
                        "PORT", "9000")));

        processor.postProcessEnvironment(fallbackEnv, new SpringApplication(ProjectApplication.class));

        assertThat(fallbackEnv.getProperty("app.secret-key")).isEqualTo("jwt-secret-value-for-test-only");
        assertThat(fallbackEnv.getProperty("app.allowed-origins")).isEqualTo("http://localhost:5173");
        assertThat(fallbackEnv.getProperty("server.port")).isEqualTo("9000");

        MockEnvironment primaryEnv = new MockEnvironment();
        primaryEnv.getPropertySources().addFirst(new MapPropertySource(
                "testEnv",
                Map.of(
                        "SECRET_KEY", "primary-secret",
                        "JWT_SECRET_KEY", "fallback-secret",
                        "SERVER_PORT", "8080",
                        "PORT", "9000")));

        processor.postProcessEnvironment(primaryEnv, new SpringApplication(ProjectApplication.class));

        assertThat(primaryEnv.getProperty("app.secret-key")).isNull();
        assertThat(primaryEnv.getProperty("server.port")).isNull();
    }

    @Test
    void overridesApplicationYmlDefaultsWhenDatabaseUrlOrAliasesAreSet() {
        MockEnvironment env = new MockEnvironment();
        env.getPropertySources().addLast(new MapPropertySource(
                "Config resource 'class path resource [application.yml]' via location 'optional:classpath:/'",
                Map.of(
                        "spring.datasource.url", "jdbc:postgresql://localhost:5432/neondb?sslmode=require",
                        "spring.datasource.username", "postgres",
                        "spring.datasource.password", "postgres",
                        "app.secret-key", "dev-only-insecure-secret-key",
                        "server.port", "8000")));
        env.getPropertySources().addFirst(new MapPropertySource(
                "systemEnvironment",
                Map.of(
                        "DATABASE_URL", "postgresql://neon_user:neon_pass@ep-demo.aws.neon.tech/neondb?sslmode=require",
                        "JWT_SECRET_KEY", "jwt-secret-value-for-test-only",
                        "PORT", "9090")));

        processor.postProcessEnvironment(env, new SpringApplication(ProjectApplication.class));

        assertThat(env.getProperty("spring.datasource.url"))
                .isEqualTo("jdbc:postgresql://ep-demo.aws.neon.tech/neondb?sslmode=require&connectTimeout=10&socketTimeout=30");
        assertThat(env.getProperty("spring.datasource.username")).isEqualTo("neon_user");
        assertThat(env.getProperty("spring.datasource.password")).isEqualTo("neon_pass");
        assertThat(env.getProperty("app.secret-key")).isEqualTo("jwt-secret-value-for-test-only");
        assertThat(env.getProperty("server.port")).isEqualTo("9090");
    }

    @Test
    void rejectsUnsupportedScheme() {
        MockEnvironment env = new MockEnvironment();
        env.getPropertySources().addFirst(new MapPropertySource(
                "testEnv",
                Map.of("DATABASE_URL", "mysql://u:p@localhost:3306/db")));

        assertThatThrownBy(() -> processor.postProcessEnvironment(env, new SpringApplication(ProjectApplication.class)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Unsupported DATABASE_URL scheme");
    }

    @Test
    void loadsDotenvFromParentDirectoryWithoutOverridingSystemEnvironment(@TempDir Path tempDir)
            throws IOException {
        Path nestedDir = Files.createDirectories(tempDir.resolve("backend/java"));
        Files.writeString(
                tempDir.resolve(".env"),
                """
                # comment
                DATABASE_URL=postgresql://dotenv_user:dotenv_pass@ep-demo.aws.neon.tech/neondb?sslmode=require
                SECRET_KEY='dotenv-secret-key-value'
                APP_ENV="development"
                """);

        MockEnvironment env = new MockEnvironment();
        env.getPropertySources().addFirst(new MapPropertySource(
                "systemEnvironment",
                Map.of("APP_ENV", "staging")));

        DatabaseUrlEnvironmentPostProcessor.loadDotenvIfPresent(env, nestedDir);
        processor.postProcessEnvironment(env, new SpringApplication(ProjectApplication.class));

        assertThat(env.getProperty("spring.datasource.url"))
                .isEqualTo("jdbc:postgresql://ep-demo.aws.neon.tech/neondb?sslmode=require&connectTimeout=10&socketTimeout=30");
        assertThat(env.getProperty("spring.datasource.username")).isEqualTo("dotenv_user");
        assertThat(env.getProperty("spring.datasource.password")).isEqualTo("dotenv_pass");
        assertThat(env.getProperty("SECRET_KEY")).isEqualTo("dotenv-secret-key-value");
        assertThat(env.getProperty("APP_ENV")).isEqualTo("staging");
    }
}
