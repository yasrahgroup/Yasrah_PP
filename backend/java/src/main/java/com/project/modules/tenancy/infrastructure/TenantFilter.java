package com.project.modules.tenancy.infrastructure;

import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Resolves and enforces tenant context in fail-closed mode (G3.1-R1):
 * 1. From X-Tenant-Id header if provided (invalid UUID -> 400 Bad Request).
 * 2. From incoming request Host / X-Forwarded-Host (custom domain or subdomain slug).
 * 3. Never silently falls back to {@link TenantContext#DEFAULT_TENANT_ID}.
 *    - Explicitly documented public bootstrap paths and CORS preflight (OPTIONS) proceed with an empty
 *      TenantContext so PostgreSQL RLS remains fail-closed.
 *    - Authenticated Bearer JWT requests proceed with an empty TenantContext so
 *      {@code JwtAuthenticationFilter} validates the token and binds the user's authoritative tenant
 *      (or keeps TenantContext cleared for PLATFORM_SUPER_ADMIN).
 *    - All other unresolved requests are rejected immediately with 401 Unauthorized.
 *
 * PostgreSQL session variables are enforced on each connection checkout by {@link TenantAwareDataSourceProxy}.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 2)
public class TenantFilter extends OncePerRequestFilter {

    public static final String TENANT_HEADER = "X-Tenant-Id";

    private static final List<String> PUBLIC_EXACT_PATHS = List.of(
            "/",
            "/health",
            "/actuator/health",
            "/docs",
            "/openapi.json",
            "/api/v1/auth/login",
            "/api/v1/auth/refresh",
            "/api/v1/auth/logout",
            "/api/v1/auth/health"
    );

    private static final List<String> AUTH_BOOTSTRAP_PATHS = List.of(
            "/api/v1/auth/login",
            "/api/v1/auth/refresh",
            "/api/v1/auth/logout",
            "/api/v1/auth/health"
    );

    private static final List<String> PUBLIC_PATH_PREFIXES = List.of(
            "/docs/",
            "/swagger-ui/",
            "/openapi.json/",
            "/api/v1/public/"
    );

    private final TenantRepository tenantRepository;

    public TenantFilter() {
        this(null);
    }

    @Autowired
    public TenantFilter(TenantRepository tenantRepository) {
        this.tenantRepository = tenantRepository;
    }

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        String rawTenantId = request.getHeader(TENANT_HEADER);
        UUID tenantId = null;

        if (rawTenantId != null && !rawTenantId.isBlank()) {
            try {
                tenantId = UUID.fromString(rawTenantId.trim());
            } catch (IllegalArgumentException ex) {
                response.sendError(HttpServletResponse.SC_BAD_REQUEST, "Invalid X-Tenant-Id header");
                return;
            }
        }

        // Domain-based tenant resolution (Host header / X-Forwarded-Host).
        // Skip for auth bootstrap endpoints so authentication resolves the user's authoritative tenant
        // via AuthTenantResolver without failing on tenancy-module domain lookup outages.
        boolean isAuthBootstrap = isAuthBootstrapRequest(request);
        if (tenantId == null && tenantRepository != null && !isAuthBootstrap) {
            String host = request.getHeader("X-Forwarded-Host");
            if (host == null || host.isBlank()) {
                host = request.getHeader("Host");
            }
            if (host != null && !host.isBlank()) {
                try {
                    String cleanHost = host.split(":")[0].trim().toLowerCase();
                    Optional<TenantEntity> byDomain = tenantRepository.findByCustomDomainIgnoreCase(cleanHost);
                    if (byDomain.isPresent()) {
                        tenantId = byDomain.get().getId();
                    } else if (cleanHost.contains(".")) {
                        String sub = cleanHost.split("\\.")[0];
                        Optional<TenantEntity> bySlug = tenantRepository.findBySlug(sub);
                        if (bySlug.isPresent()) {
                            tenantId = bySlug.get().getId();
                        }
                    }
                } catch (RuntimeException ex) {
                    if (!isPublicBootstrapRequest(request) && !hasBearerAuthorization(request)) {
                        response.sendError(HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                                "Tenant resolution temporarily unavailable");
                        return;
                    }
                }
            }
        }

        if (tenantId == null) {
            if (!isPublicBootstrapRequest(request) && !hasBearerAuthorization(request)) {
                response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Tenant context could not be resolved");
                return;
            }
            TenantContext.clear();
            MDC.remove("tenantId");
            try {
                filterChain.doFilter(request, response);
            } finally {
                TenantContext.clear();
                MDC.remove("tenantId");
            }
            return;
        }

        TenantContext.setTenantId(tenantId);
        MDC.put("tenantId", tenantId.toString());
        response.setHeader(TENANT_HEADER, tenantId.toString());

        try {
            filterChain.doFilter(request, response);
        } finally {
            TenantContext.clear();
            MDC.remove("tenantId");
        }
    }

    static boolean isAuthBootstrapRequest(HttpServletRequest request) {
        String path = request.getRequestURI();
        return path != null && AUTH_BOOTSTRAP_PATHS.contains(path);
    }

    static boolean isPublicBootstrapRequest(HttpServletRequest request) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String path = request.getRequestURI();
        if (path == null || path.isBlank()) {
            return false;
        }
        if (PUBLIC_EXACT_PATHS.contains(path)) {
            return true;
        }
        for (String prefix : PUBLIC_PATH_PREFIXES) {
            if (path.startsWith(prefix)) {
                return true;
            }
        }
        return false;
    }

    private static boolean hasBearerAuthorization(HttpServletRequest request) {
        String authHeader = request.getHeader("Authorization");
        return authHeader != null && authHeader.startsWith("Bearer ") && authHeader.length() > 7;
    }
}
