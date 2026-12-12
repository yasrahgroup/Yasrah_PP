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
import java.util.Optional;
import java.util.UUID;

/**
 * Resolves and enforces tenant context:
 * 1. From X-Tenant-Id header if provided.
 * 2. From incoming request Host / X-Forwarded-Host (custom domain or slug matching) to support multi-tenant URL deployment.
 * 3. Defaulting to the primary tenant for backward compatibility.
 *
 * PostgreSQL session variables are enforced on each connection checkout by {@link TenantAwareDataSourceProxy}.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 2)
public class TenantFilter extends OncePerRequestFilter {

    public static final String TENANT_HEADER = "X-Tenant-Id";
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

        // Domain-based tenant resolution (Host header / X-Forwarded-Host)
        if (tenantId == null && tenantRepository != null) {
            String host = request.getHeader("X-Forwarded-Host");
            if (host == null || host.isBlank()) {
                host = request.getHeader("Host");
            }
            if (host != null && !host.isBlank()) {
                String cleanHost = host.split(":")[0].trim().toLowerCase();
                // Check if host matches custom domain
                Optional<TenantEntity> byDomain = tenantRepository.findByCustomDomainIgnoreCase(cleanHost);
                if (byDomain.isPresent()) {
                    tenantId = byDomain.get().getId();
                } else if (cleanHost.contains(".")) {
                    // Check subdomain / slug (e.g. acme.erp.example.com -> acme)
                    String sub = cleanHost.split("\\.")[0];
                    Optional<TenantEntity> bySlug = tenantRepository.findBySlug(sub);
                    if (bySlug.isPresent()) {
                        tenantId = bySlug.get().getId();
                    }
                }
            }
        }

        // Skip default tenant assignment for public auth endpoints to allow platform users (tenant_id = NULL) to login
        String requestUri = request.getRequestURI();
        boolean isPublicAuthEndpoint = requestUri.equals("/api/v1/auth/login")
                || requestUri.equals("/api/v1/auth/refresh")
                || requestUri.equals("/api/v1/auth/logout");

        if (tenantId == null && !isPublicAuthEndpoint) {
            tenantId = TenantContext.DEFAULT_TENANT_ID;
        }

        if (tenantId != null) {
            TenantContext.setTenantId(tenantId);
            MDC.put("tenantId", tenantId.toString());
            response.setHeader(TENANT_HEADER, tenantId.toString());
        } else {
            TenantContext.clear();
        }

        try {
            filterChain.doFilter(request, response);
        } finally {
            TenantContext.clear();
            MDC.remove("tenantId");
        }
    }
}
