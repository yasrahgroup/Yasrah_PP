package com.project;

import com.project.modules.platformsettings.config.AppProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.web.client.RestClient;

@SpringBootApplication
@EnableConfigurationProperties(AppProperties.class)
@EnableScheduling
public class ProjectApplication {

    private final org.springframework.core.env.Environment env;
    private final AppProperties props;

    public ProjectApplication(org.springframework.core.env.Environment env, AppProperties props) {
        this.env = env;
        this.props = props;
    }

    public static void main(String[] args) {
        SpringApplication.run(ProjectApplication.class, args);
    }

    @jakarta.annotation.PostConstruct
    public void validateProductionSecuritySecrets() {
        // Only validate in production profiles; dev/profile-less runs skip validation
        boolean isProduction = "production".equalsIgnoreCase(props.getEnv())
                || java.util.Arrays.asList(env.getActiveProfiles()).contains("prod")
                || java.util.Arrays.asList(env.getActiveProfiles()).contains("production");
        if (isProduction) {
            String secret = props.getSecretKey();
            if (secret == null || secret.isBlank() || secret.equals("prod-only-replace-this-in-production-with-32-chars-random")
                    || secret.length() < 32) {
                throw new IllegalStateException(
                        "CRITICAL SECURITY CONFIGURATION ERROR: Production mode requires a strong, random SECRET_KEY "
                                + "environment variable of at least 32 characters. Found default or insecure secret."
                );
            }
        }
    }

    @Bean
    @ConditionalOnProperty(name = "app.env", havingValue = "development", matchIfMissing = true)
    public FlywayMigrationStrategy repairThenMigrateStrategy() {
        return flyway -> {
            flyway.repair();
            flyway.migrate();
        };
    }

    @Bean
    public RestClient restClient() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(10000);
        return RestClient.builder()
                .requestFactory(factory)
                .build();
    }
}
