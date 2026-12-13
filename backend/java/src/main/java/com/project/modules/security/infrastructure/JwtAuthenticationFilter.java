package com.project.modules.security.infrastructure;

import com.project.modules.authorization.application.service.PermissionService;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.security.application.service.JwtService;
import com.project.modules.security.application.service.TokenRevocationService;
import com.project.modules.tenancy.api.TenantContext;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Authenticates Bearer JWT tokens independently from business-module and permission-store failures.
 *
 * Phase 1 (Authentication): validates JWT signature/type, checks token revocation, loads active user,
 * and binds authoritative TenantContext (strictly rejecting cross-tenant header mismatches).
 * Phase 2 (Authorization enrichment): resolves effective permissions via optional {@link PermissionService}.
 * If {@link PermissionService} is unavailable or throws, the user remains authenticated with
 * {@code permissionsDegraded = true} and an empty permission set (fail-closed for protected operations).
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JwtAuthenticationFilter.class);
    private static final String TENANT_HEADER = "X-Tenant-Id";
    public static final String PERMISSIONS_DEGRADED_HEADER = "X-Permissions-Degraded";

    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final ObjectProvider<PermissionService> permissionServiceProvider;
    private final PermissionService directPermissionService;
    private final JdbcTemplate jdbcTemplate;
    private final TokenRevocationService tokenRevocationService;
    private final AtomicLong permissionDegradationCount = new AtomicLong();

    public JwtAuthenticationFilter(
            JwtService jwtService,
            UserRepository userRepository,
            PermissionService permissionService
    ) {
        this(jwtService, userRepository, permissionService, (JdbcTemplate) null, null);
    }

    @Autowired
    public JwtAuthenticationFilter(
            JwtService jwtService,
            UserRepository userRepository,
            ObjectProvider<PermissionService> permissionServiceProvider,
            ObjectProvider<JdbcTemplate> jdbcTemplateProvider,
            ObjectProvider<TokenRevocationService> tokenRevocationServiceProvider
    ) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
        this.permissionServiceProvider = permissionServiceProvider;
        this.directPermissionService = null;
        this.jdbcTemplate = jdbcTemplateProvider != null ? jdbcTemplateProvider.getIfAvailable() : null;
        this.tokenRevocationService = tokenRevocationServiceProvider != null ? tokenRevocationServiceProvider.getIfAvailable() : null;
    }

    public JwtAuthenticationFilter(
            JwtService jwtService,
            UserRepository userRepository,
            PermissionService permissionService,
            JdbcTemplate jdbcTemplate
    ) {
        this(jwtService, userRepository, permissionService, jdbcTemplate, null);
    }

    public JwtAuthenticationFilter(
            JwtService jwtService,
            UserRepository userRepository,
            PermissionService permissionService,
            JdbcTemplate jdbcTemplate,
            TokenRevocationService tokenRevocationService
    ) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
        this.permissionServiceProvider = null;
        this.directPermissionService = permissionService;
        this.jdbcTemplate = jdbcTemplate;
        this.tokenRevocationService = tokenRevocationService;
    }

    private static final Set<String> PUBLIC_AUTH_PATHS = Set.of(
            "/api/v1/auth/login",
            "/api/v1/auth/refresh",
            "/api/v1/auth/health"
    );

    @Override
    protected boolean shouldNotFilter(@NonNull HttpServletRequest request) {
        String path = request.getRequestURI();
        return path != null && PUBLIC_AUTH_PATHS.contains(path);
    }

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        String authHeader = request.getHeader("Authorization");
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = authHeader.substring(7).trim();
        Claims claims = jwtService.parseAndValidate(token, "access");
        if (claims != null && SecurityContextHolder.getContext().getAuthentication() == null) {
            try {
                UUID userId = UUID.fromString(claims.getSubject());
                String claimRole = claims.get("role", String.class);
                if ("PLATFORM_SUPER_ADMIN".equals(claimRole)) {
                    TenantContext.clear();
                }
                UserEntity user = userRepository.findById(userId).orElse(null);
                if (user == null && !"PLATFORM_SUPER_ADMIN".equals(claimRole)) {
                    UUID resolvedTenantId = resolveActiveUserTenantId(userId);
                    if (resolvedTenantId != null) {
                        String requestedTenant = request.getHeader(TENANT_HEADER);
                        if (requestedTenant != null && !requestedTenant.isBlank()
                                && !resolvedTenantId.toString().equals(requestedTenant.trim())) {
                            response.sendError(HttpServletResponse.SC_FORBIDDEN,
                                    "Cross-tenant access denied for company user");
                            return;
                        }
                        TenantContext.setTenantId(resolvedTenantId);
                        user = userRepository.findById(userId).orElse(null);
                    }
                }
                if (user != null && user.isActive()) {
                    // Enforce strict tenant isolation for company-scoped users.
                    // Database RLS session variables are applied on connection checkout by TenantAwareDataSourceProxy.
                    if (!user.getRole().isPlatformRole() && user.getTenantId() != null) {
                        String requestedTenant = request.getHeader(TENANT_HEADER);
                        if (requestedTenant != null && !requestedTenant.isBlank()
                                && !user.getTenantId().toString().equals(requestedTenant.trim())) {
                            response.sendError(HttpServletResponse.SC_FORBIDDEN,
                                    "Cross-tenant access denied for company user");
                            return;
                        }
                        TenantContext.setTenantId(user.getTenantId());
                        MDC.put("tenantId", user.getTenantId().toString());
                        response.setHeader(TENANT_HEADER, user.getTenantId().toString());
                    } else if (user.getRole().isPlatformRole() && user.getTenantId() != null) {
                        TenantContext.setTenantId(user.getTenantId());
                        MDC.put("tenantId", user.getTenantId().toString());
                        response.setHeader(TENANT_HEADER, user.getTenantId().toString());
                    } else if (user.getRole().isPlatformRole()) {
                        TenantContext.clear();
                        MDC.remove("tenantId");
                    }

                    if (tokenRevocationService != null) {
                        java.util.Date iat = claims.getIssuedAt();
                        boolean tokenRevoked = tokenRevocationService.isRevoked(claims.getId());
                        boolean userRevoked = iat != null && tokenRevocationService.isUserRevoked(user.getId(), iat.toInstant());
                        if (tokenRevoked || userRevoked) {
                            response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Token has been revoked");
                            return;
                        }
                    }

                    // Phase 2: Optional permission enrichment — fail-closed on protected operations
                    // without invalidating identity authentication when authorization resolution fails.
                    UserPrincipal principal = buildAuthenticatedPrincipal(user, response);
                    UsernamePasswordAuthenticationToken authToken = new UsernamePasswordAuthenticationToken(
                            principal, null, principal.getAuthorities());
                    authToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(authToken);
                }
            } catch (IllegalArgumentException ignored) {
                // Invalid UUID in subject; leave unauthenticated
            }
        }
        filterChain.doFilter(request, response);
    }

    private UserPrincipal buildAuthenticatedPrincipal(UserEntity user, HttpServletResponse response) {
        PermissionService service = resolvePermissionService();
        if (service == null) {
            permissionDegradationCount.incrementAndGet();
            response.setHeader(PERMISSIONS_DEGRADED_HEADER, "true");
            log.warn("PermissionService unavailable during JWT authentication for user {}; proceeding with degraded fail-closed principal",
                    user.getId());
            return new UserPrincipal(user, Set.of(), true);
        }
        try {
            Set<String> perms = service.resolveEffectivePermissionCodes(user);
            return new UserPrincipal(user, perms, false);
        } catch (RuntimeException ex) {
            permissionDegradationCount.incrementAndGet();
            response.setHeader(PERMISSIONS_DEGRADED_HEADER, "true");
            log.warn("Permission resolution degraded for user {}; keeping authentication valid with fail-closed permissions: {}",
                    user.getId(), ex.getMessage());
            return new UserPrincipal(user, Set.of(), true);
        }
    }

    private PermissionService resolvePermissionService() {
        if (directPermissionService != null) {
            return directPermissionService;
        }
        if (permissionServiceProvider != null) {
            try {
                return permissionServiceProvider.getIfAvailable();
            } catch (RuntimeException ex) {
                log.warn("PermissionService bean lookup failed: {}", ex.getMessage());
                return null;
            }
        }
        return null;
    }

    public long getPermissionDegradationCount() {
        return permissionDegradationCount.get();
    }

    private UUID resolveActiveUserTenantId(UUID userId) {
        if (jdbcTemplate == null) {
            return null;
        }
        try {
            return jdbcTemplate.queryForObject(
                    "SELECT resolve_active_user_tenant_id(?)",
                    UUID.class,
                    userId
            );
        } catch (Exception ignored) {
            return null;
        }
    }
}
