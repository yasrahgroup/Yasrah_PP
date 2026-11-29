package com.project.modules.security.infrastructure;

import com.project.modules.authorization.application.service.PermissionService;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.security.application.service.JwtService;
import com.project.modules.tenancy.api.TenantContext;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Set;
import java.util.UUID;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final String TENANT_HEADER = "X-Tenant-Id";

    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final PermissionService permissionService;

    public JwtAuthenticationFilter(
            JwtService jwtService,
            UserRepository userRepository,
            PermissionService permissionService
    ) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
        this.permissionService = permissionService;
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
                UserEntity user = userRepository.findById(userId).orElse(null);
                if (user != null && user.isActive()) {
                    // Enforce strict tenant isolation for company-scoped users.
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
                    }

                    Set<String> perms = permissionService.resolveEffectivePermissionCodes(user);
                    UserPrincipal principal = new UserPrincipal(user, perms);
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
}
