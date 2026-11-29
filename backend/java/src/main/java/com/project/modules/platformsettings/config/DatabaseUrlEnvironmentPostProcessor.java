package com.project.modules.platformsettings.config;

import java.io.IOException;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.MutablePropertySources;
import org.springframework.core.env.Profiles;
import org.springframework.core.env.PropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.util.StringUtils;

/**
 * Translates common environment variables ({@code DATABASE_URL}, {@code JWT_SECRET_KEY},
 * {@code CORS_ORIGINS}, {@code PORT}) into Spring Boot properties when explicit primary
 * configuration variables ({@code DB_HOST}, {@code SECRET_KEY}, {@code ALLOWED_ORIGINS},
 * {@code SERVER_PORT}) are not set.
 */
public class DatabaseUrlEnvironmentPostProcessor implements EnvironmentPostProcessor, Ordered {

    static final String PROPERTY_SOURCE_NAME = "databaseUrlAndEnvAliases";
    static final String DOTENV_PROPERTY_SOURCE_NAME = "dotenv";
    private static final String CONFIG_RESOURCE_PREFIX = "Config resource ";
    private static final int MAX_DOTENV_PARENT_LEVELS = 3;

    @Override
    public int getOrder() {
        return Ordered.LOWEST_PRECEDENCE;
    }

    @Override
    public void postProcessEnvironment(
            ConfigurableEnvironment environment,
            SpringApplication application) {
        if (!environment.acceptsProfiles(Profiles.of("test"))
                && !"MockEnvironment".equals(environment.getClass().getSimpleName())) {
            loadDotenvIfPresent(environment, Path.of("").toAbsolutePath().normalize());
        }

        Map<String, Object> derived = new LinkedHashMap<>();

        if (!environment.acceptsProfiles(Profiles.of("test"))
                && !hasExplicitProperty(environment, "DB_HOST", "SPRING_DATASOURCE_URL", "spring.datasource.url")) {
            String databaseUrl = environment.getProperty("DATABASE_URL");
            if (StringUtils.hasText(databaseUrl)) {
                ParsedJdbcConfig parsed = parseDatabaseUrl(databaseUrl);
                derived.put("spring.datasource.url", parsed.jdbcUrl());
                if (parsed.username() != null
                        && !hasExplicitProperty(environment, "DB_USERNAME", "SPRING_DATASOURCE_USERNAME", "spring.datasource.username")) {
                    derived.put("spring.datasource.username", parsed.username());
                }
                if (parsed.password() != null
                        && !hasExplicitProperty(environment, "DB_PASSWORD", "SPRING_DATASOURCE_PASSWORD", "spring.datasource.password")) {
                    derived.put("spring.datasource.password", parsed.password());
                }
            }
        }

        mapFallbackIfAbsent(environment, derived, "JWT_SECRET_KEY", "SECRET_KEY", "APP_SECRET_KEY", "app.secret-key");
        mapFallbackIfAbsent(environment, derived, "CORS_ORIGINS", "ALLOWED_ORIGINS", "APP_ALLOWED_ORIGINS", "app.allowed-origins");
        mapFallbackIfAbsent(environment, derived, "PORT", "SERVER_PORT", "server.port");

        if (!derived.isEmpty()) {
            MutablePropertySources sources = environment.getPropertySources();
            MapPropertySource source = new MapPropertySource(PROPERTY_SOURCE_NAME, derived);
            if (sources.contains(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME)) {
                sources.addAfter(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME, source);
            } else {
                sources.addFirst(source);
            }
        }
    }

    static ParsedJdbcConfig parseDatabaseUrl(String rawUrl) {
        String trimmed = rawUrl.trim();
        String normalized = trimmed;
        if (normalized.regionMatches(true, 0, "jdbc:", 0, 5)) {
            normalized = normalized.substring(5);
        }

        URI uri;
        try {
            uri = URI.create(normalized);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Invalid DATABASE_URL format", ex);
        }

        String scheme = uri.getScheme();
        if (scheme == null) {
            throw new IllegalArgumentException("DATABASE_URL must include a scheme such as postgresql://");
        }
        String lowerScheme = scheme.toLowerCase(Locale.ROOT);
        if (!"postgresql".equals(lowerScheme) && !"postgres".equals(lowerScheme)) {
            throw new IllegalArgumentException("Unsupported DATABASE_URL scheme: " + scheme);
        }

        String host = uri.getHost();
        if (!StringUtils.hasText(host)) {
            throw new IllegalArgumentException("DATABASE_URL must include a database host");
        }

        int port = uri.getPort();
        String path = uri.getPath();
        String dbName = path != null && path.startsWith("/") ? path.substring(1) : (path != null ? path : "");
        if (!StringUtils.hasText(dbName)) {
            throw new IllegalArgumentException("DATABASE_URL must include a database name");
        }

        String username = null;
        String password = null;
        String rawUserInfo = uri.getRawUserInfo();
        if (StringUtils.hasText(rawUserInfo)) {
            int colonIndex = rawUserInfo.indexOf(':');
            if (colonIndex >= 0) {
                username = decodePercent(rawUserInfo.substring(0, colonIndex));
                password = decodePercent(rawUserInfo.substring(colonIndex + 1));
            } else {
                username = decodePercent(rawUserInfo);
            }
        }

        String query = appendDefaultTimeouts(uri.getRawQuery());
        StringBuilder jdbcUrl = new StringBuilder("jdbc:postgresql://").append(host);
        if (port > 0) {
            jdbcUrl.append(':').append(port);
        }
        jdbcUrl.append('/').append(dbName);
        if (StringUtils.hasText(query)) {
            jdbcUrl.append('?').append(query);
        }

        return new ParsedJdbcConfig(jdbcUrl.toString(), username, password);
    }

    private static String appendDefaultTimeouts(String rawQuery) {
        StringBuilder query = new StringBuilder(rawQuery != null ? rawQuery : "");
        if (!containsQueryParam(rawQuery, "connectTimeout")) {
            appendQueryParam(query, "connectTimeout=10");
        }
        if (!containsQueryParam(rawQuery, "socketTimeout")) {
            appendQueryParam(query, "socketTimeout=30");
        }
        return query.toString();
    }

    private static boolean containsQueryParam(String rawQuery, String paramName) {
        if (!StringUtils.hasText(rawQuery)) {
            return false;
        }
        String[] pairs = rawQuery.split("&");
        for (String pair : pairs) {
            int eqIndex = pair.indexOf('=');
            String key = eqIndex >= 0 ? pair.substring(0, eqIndex) : pair;
            if (paramName.equalsIgnoreCase(key)) {
                return true;
            }
        }
        return false;
    }

    private static void appendQueryParam(StringBuilder query, String param) {
        if (query.length() > 0) {
            query.append('&');
        }
        query.append(param);
    }

    private static String decodePercent(String value) {
        return URLDecoder.decode(value.replace("+", "%2B"), StandardCharsets.UTF_8);
    }

    private static void mapFallbackIfAbsent(
            ConfigurableEnvironment environment,
            Map<String, Object> derived,
            String fallbackEnv,
            String... primaryKeysAndTarget) {
        String targetProperty = primaryKeysAndTarget[primaryKeysAndTarget.length - 1];
        if (hasExplicitProperty(environment, primaryKeysAndTarget)) {
            return;
        }
        String value = environment.getProperty(fallbackEnv);
        if (StringUtils.hasText(value)) {
            derived.put(targetProperty, value.trim());
        }
    }

    /**
     * Checks non-ConfigData sources (env vars, JVM props, CLI args) so defaults declared in
     * {@code application.yml} do not mask {@code DATABASE_URL} or fallback environment aliases.
     */
    private static boolean hasExplicitProperty(ConfigurableEnvironment environment, String... keys) {
        for (PropertySource<?> source : environment.getPropertySources()) {
            if (source.getName().startsWith(CONFIG_RESOURCE_PREFIX)) {
                continue;
            }
            for (String key : keys) {
                Object value = source.getProperty(key);
                if (value != null && StringUtils.hasText(value.toString())) {
                    return true;
                }
            }
        }
        return false;
    }

    public static void loadDotenvIfPresent(ConfigurableEnvironment environment, Path startDir) {
        Path dotenvPath = findDotenv(startDir);
        if (dotenvPath == null) {
            return;
        }
        Map<String, Object> dotenvProps = parseDotenv(dotenvPath);
        if (dotenvProps.isEmpty()) {
            return;
        }
        MutablePropertySources sources = environment.getPropertySources();
        MapPropertySource source = new MapPropertySource(DOTENV_PROPERTY_SOURCE_NAME, dotenvProps);
        if (sources.contains(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME)) {
            sources.addAfter(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME, source);
        } else {
            sources.addFirst(source);
        }
    }

    private static Path findDotenv(Path startDir) {
        Path current = startDir;
        for (int i = 0; i <= MAX_DOTENV_PARENT_LEVELS && current != null; i++) {
            Path candidate = current.resolve(".env");
            if (Files.isRegularFile(candidate)) {
                return candidate;
            }
            current = current.getParent();
        }
        return null;
    }

    private static Map<String, Object> parseDotenv(Path dotenvPath) {
        Map<String, Object> result = new LinkedHashMap<>();
        List<String> lines;
        try {
            lines = Files.readAllLines(dotenvPath, StandardCharsets.UTF_8);
        } catch (IOException ex) {
            return result;
        }
        for (String rawLine : lines) {
            String line = rawLine.trim();
            if (line.isEmpty() || line.startsWith("#")) {
                continue;
            }
            if (line.startsWith("export ")) {
                line = line.substring("export ".length()).trim();
            }
            int eqIndex = line.indexOf('=');
            if (eqIndex <= 0) {
                continue;
            }
            String key = line.substring(0, eqIndex).trim();
            if (key.isEmpty()) {
                continue;
            }
            String value = line.substring(eqIndex + 1).trim();
            if (value.length() >= 2
                    && ((value.startsWith("\"") && value.endsWith("\""))
                            || (value.startsWith("'") && value.endsWith("'")))) {
                value = value.substring(1, value.length() - 1);
            }
            result.put(key, value);
        }
        return result;
    }

    record ParsedJdbcConfig(String jdbcUrl, String username, String password) {}
}
