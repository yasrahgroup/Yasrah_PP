package com.project.modules.featuremanagement.web.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.infrastructure.repository.CrossCompanyAccessGrantRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Enforces:
 * 1. All platform roles accessing company business records require an explicit, active cross-company grant.
 * 2. Active tenant subscription validation for business module routes.
 * 3. Backend API feature-enablement checks against the Centralized Feature Registry.
 * 4. X-Feature-Config-Version response header for safe frontend cache invalidation.
 */
@Component
public class FeatureAndBoundaryInterceptor implements HandlerInterceptor {

    private static final Map<String, String> ROUTE_FEATURE_MAP = new LinkedHashMap<>();

    static {
        // Order matters: more specific prefixes first
        ROUTE_FEATURE_MAP.put("/api/v1/glass-configurations", "GLASS_CONFIGURATOR");
        ROUTE_FEATURE_MAP.put("/api/v1/engineering/design-revisions", "GLASS_CONFIGURATOR");
        ROUTE_FEATURE_MAP.put("/api/v1/cutting-optimizations", "CUTTING_OPTIMIZATION_AI");
        ROUTE_FEATURE_MAP.put("/api/v1/planning/finite-schedule", "ADVANCED_PLANNING");
        ROUTE_FEATURE_MAP.put("/api/v1/planning/bottlenecks", "ADVANCED_PLANNING");
        ROUTE_FEATURE_MAP.put("/api/v1/planning/reschedule", "ADVANCED_PLANNING");
        ROUTE_FEATURE_MAP.put("/api/v1/passports", "DIGITAL_PASSPORT");
        ROUTE_FEATURE_MAP.put("/api/v1/qc/ncrs", "QUALITY_INTELLIGENCE");
        ROUTE_FEATURE_MAP.put("/api/v1/qc/analytics", "QUALITY_INTELLIGENCE");
        ROUTE_FEATURE_MAP.put("/api/v1/qc/rework", "QUALITY.REWORK");
        ROUTE_FEATURE_MAP.put("/api/v1/qc", "QUALITY.INSPECTION");
        ROUTE_FEATURE_MAP.put("/api/v1/crm", "CRM");
        ROUTE_FEATURE_MAP.put("/api/v1/customers", "CRM.CUSTOMER_MANAGEMENT");
        ROUTE_FEATURE_MAP.put("/api/v1/sales", "SALES");
        ROUTE_FEATURE_MAP.put("/api/v1/quotations", "SALES");
        ROUTE_FEATURE_MAP.put("/api/v1/surveys", "SITE_SURVEY");
        ROUTE_FEATURE_MAP.put("/api/v1/estimations", "ESTIMATION");
        ROUTE_FEATURE_MAP.put("/api/v1/boqs", "ESTIMATION");
        ROUTE_FEATURE_MAP.put("/api/v1/products", "ESTIMATION.GLASS_AREA_CALCULATION");
        ROUTE_FEATURE_MAP.put("/api/v1/projects", "PROJECTS");
        ROUTE_FEATURE_MAP.put("/api/v1/planning", "PRODUCTION");
        ROUTE_FEATURE_MAP.put("/api/v1/workflows", "PRODUCTION");
        ROUTE_FEATURE_MAP.put("/api/v1/job-cards", "PRODUCTION.JOB_CARD");
        ROUTE_FEATURE_MAP.put("/api/v1/scan", "PRODUCTION.QR_SCANNING");
        ROUTE_FEATURE_MAP.put("/api/v1/scans", "PRODUCTION.QR_SCANNING");
        ROUTE_FEATURE_MAP.put("/api/v1/sync", "PRODUCTION.QR_SCANNING.OFFLINE_MODE");
        ROUTE_FEATURE_MAP.put("/api/v1/shift-handovers", "PRODUCTION.SHIFT_HANDOVER");
        ROUTE_FEATURE_MAP.put("/api/v1/work-centers/downtime", "PRODUCTION.WORK_CENTER_DOWNTIME");
        ROUTE_FEATURE_MAP.put("/api/v1/work-center-downtimes", "PRODUCTION.WORK_CENTER_DOWNTIME");
        ROUTE_FEATURE_MAP.put("/api/v1/work-centers", "ORGANIZATION.MASTER_DATA");
        ROUTE_FEATURE_MAP.put("/api/v1/orders", "PRODUCTION.WORK_ORDER");
        ROUTE_FEATURE_MAP.put("/api/v1/records", "PRODUCTION.WORK_ORDER");
        ROUTE_FEATURE_MAP.put("/api/v1/packing", "PACKING.RACK_MANAGEMENT");
        ROUTE_FEATURE_MAP.put("/api/v1/dispatch-notes", "DISPATCH.DELIVERY");
        ROUTE_FEATURE_MAP.put("/api/v1/dispatch", "DISPATCH.DELIVERY");
        ROUTE_FEATURE_MAP.put("/api/v1/procurement", "PROCUREMENT.PURCHASE_ORDER");
        ROUTE_FEATURE_MAP.put("/api/v1/raw-materials", "INVENTORY.STOCK_MANAGEMENT");
        ROUTE_FEATURE_MAP.put("/api/v1/inventory", "INVENTORY.STOCK_MANAGEMENT");
        ROUTE_FEATURE_MAP.put("/api/v1/reports", "REPORTS.PRODUCTION_DASHBOARD");
        ROUTE_FEATURE_MAP.put("/api/v1/audit", "REPORTS.AUDIT_LOGS");
        ROUTE_FEATURE_MAP.put("/api/v1/company/settings", "ORGANIZATION.SETTINGS");
        ROUTE_FEATURE_MAP.put("/api/v1/company/users", "ORGANIZATION.USER_MANAGEMENT");
        ROUTE_FEATURE_MAP.put("/api/v1/company/roles", "ORGANIZATION.USER_MANAGEMENT");
        ROUTE_FEATURE_MAP.put("/api/v1/finance/manufacturing-costs", "COST_INTELLIGENCE");
        ROUTE_FEATURE_MAP.put("/api/v1/finance", "FINANCE.CUSTOMER_INVOICE");
        ROUTE_FEATURE_MAP.put("/api/glass3d/configurations", "GLASS_3D_STUDIO.CONFIGURATOR");
        ROUTE_FEATURE_MAP.put("/api/glass3d/models", "GLASS_3D_STUDIO.MODEL_LIBRARY");
        ROUTE_FEATURE_MAP.put("/api/glass3d/export", "GLASS_3D_STUDIO.EXPORT");
        ROUTE_FEATURE_MAP.put("/api/glass3d", "GLASS_3D_STUDIO");
    }

    private final FeatureAccessService featureAccessService;
    private final CrossCompanyAccessGrantRepository grantRepository;
    private final SecurityAuditService securityAuditService;
    private final SubscriptionValidationService subscriptionValidationService;
    private final ObjectMapper objectMapper;

    public FeatureAndBoundaryInterceptor(
            FeatureAccessService featureAccessService,
            CrossCompanyAccessGrantRepository grantRepository,
            SecurityAuditService securityAuditService,
            ObjectMapper objectMapper
    ) {
        this(featureAccessService, grantRepository, securityAuditService, null, objectMapper);
    }

    @Autowired
    public FeatureAndBoundaryInterceptor(
            FeatureAccessService featureAccessService,
            CrossCompanyAccessGrantRepository grantRepository,
            SecurityAuditService securityAuditService,
            ObjectProvider<SubscriptionValidationService> subscriptionValidationProvider,
            ObjectMapper objectMapper
    ) {
        this.featureAccessService = featureAccessService;
        this.grantRepository = grantRepository;
        this.securityAuditService = securityAuditService;
        this.subscriptionValidationService =
                subscriptionValidationProvider != null ? subscriptionValidationProvider.getIfAvailable() : null;
        this.objectMapper = objectMapper;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String path = request.getRequestURI();
        if (path == null || (!path.startsWith("/api/v1/") && !path.equals("/api/glass3d") && !path.startsWith("/api/glass3d/"))) {
            return true;
        }
        // Auth endpoints must never depend on feature-config or tenant-repository availability
        if (path.equals("/api/v1/auth") || path.startsWith("/api/v1/auth/")) {
            return true;
        }
        if (path.equals("/api/v1/features") || path.startsWith("/api/v1/features/")
                || path.equals("/api/v1/subscriptions") || path.startsWith("/api/v1/subscriptions/")
                || path.equals("/api/v1/authz") || path.startsWith("/api/v1/authz/")) {
            attachConfigVersionHeaderSafely(response);
            return true;
        }

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof UserPrincipal principal) {
            if (principal.isPlatformRole()) {
                if (path.startsWith("/api/v1/platform/")) {
                    if (principal.getRole() == UserRole.PLATFORM_AUDITOR && !"GET".equalsIgnoreCase(request.getMethod())) {
                        writeForbidden(response, "FORBIDDEN", null,
                                "Platform Auditor is restricted to read-only access.");
                        return false;
                    }
                    return true;
                }
                if (principal.getRole() == UserRole.PLATFORM_AUDITOR && !"GET".equalsIgnoreCase(request.getMethod())) {
                    writeForbidden(response, "FORBIDDEN", null,
                            "Platform Auditor is restricted to read-only access.");
                    return false;
                }
                // All platform roles accessing company business records require an explicit, active grant
                String rawTenant = request.getHeader("X-Tenant-Id");
                UUID targetTenantId = parseUuidOrNull(rawTenant);
                if (targetTenantId == null) {
                    writeForbidden(response, "CROSS_COMPANY_ACCESS_REQUIRED", null,
                            "Platform roles do not have unrestricted access to company business records. Specify X-Tenant-Id with an active cross-company access grant.");
                    return false;
                }
                Instant now = Instant.now();
                boolean hasGrant = grantRepository
                        .findByAdminUserIdAndTargetTenantIdAndRevokedAtIsNull(principal.getId(), targetTenantId)
                        .stream()
                        .anyMatch(g -> g.isCurrentlyActive(now));
                if (!hasGrant) {
                    writeForbidden(response, "CROSS_COMPANY_ACCESS_REQUIRED", null,
                            "No active cross-company access grant found for target company " + targetTenantId);
                    return false;
                }
                TenantContext.setTenantId(targetTenantId);
                try {
                    securityAuditService.recordEvent(principal.getId(), principal.getUsername(),
                            "CROSS_COMPANY_DATA_ACCESS", request.getRemoteAddr(),
                            Map.of("targetTenantId", targetTenantId.toString(), "method", request.getMethod(), "path", path));
                } catch (Exception ignored) {
                    // Do not break authorized support access if audit logging is temporarily degraded
                }
            } else if (subscriptionValidationService != null) {
                boolean active;
                try {
                    active = subscriptionValidationService.isActive();
                } catch (Exception ex) {
                    writeForbidden(response, "SUBSCRIPTION_CHECK_UNAVAILABLE", null,
                            "Subscription verification is temporarily unavailable. Access denied fail-closed.");
                    return false;
                }
                if (!active) {
                    writeForbidden(response, "SUBSCRIPTION_INACTIVE", null,
                            "Company subscription is not active. Renew subscription to continue accessing ERP modules.");
                    return false;
                }
            }
        }

        attachConfigVersionHeaderSafely(response);

        if (path.startsWith("/api/v1/platform/")) {
            return true;
        }

        String requiredFeature = resolveFeatureForPath(path);
        if (requiredFeature != null) {
            boolean enabled;
            try {
                enabled = featureAccessService.isEnabled(requiredFeature);
            } catch (Exception ex) {
                writeForbidden(response, "FEATURE_CHECK_UNAVAILABLE", requiredFeature,
                        "Feature verification for '" + requiredFeature + "' is temporarily unavailable.");
                return false;
            }
            if (!enabled) {
                writeForbidden(response, "FEATURE_DISABLED", requiredFeature,
                        "Feature '" + requiredFeature + "' is disabled for this company.");
                return false;
            }
        }

        return true;
    }

    private void attachConfigVersionHeaderSafely(HttpServletResponse response) {
        try {
            UUID tenantId = TenantContext.currentOrDefault();
            response.setHeader("X-Feature-Config-Version", String.valueOf(featureAccessService.getConfigVersion(tenantId)));
        } catch (Exception ignored) {
            // Never fail a request solely due to optional cache-version header lookup
        }
    }

    private String resolveFeatureForPath(String path) {
        for (Map.Entry<String, String> entry : ROUTE_FEATURE_MAP.entrySet()) {
            if (path.startsWith(entry.getKey())) {
                return entry.getValue();
            }
        }
        return null;
    }

    private UUID parseUuidOrNull(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            return UUID.fromString(raw.trim());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private void writeForbidden(HttpServletResponse response, String code, String featureKey, String detail) throws Exception {
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("code", code);
        body.put("detail", detail);
        if (featureKey != null) {
            body.put("featureKey", featureKey);
        }
        body.put("timestamp", Instant.now().toString());
        // Attach trace context (correlation_id, tenant_id) for debugging consistency
        String correlationId = org.slf4j.MDC.get("correlationId");
        if (correlationId != null && !correlationId.isBlank()) {
            body.put("correlation_id", correlationId);
        }
        java.util.UUID tenantId = com.project.modules.tenancy.api.TenantContext.getTenantId();
        if (tenantId != null) {
            body.put("tenant_id", tenantId.toString());
        }
        objectMapper.writeValue(response.getWriter(), body);
    }

    @Configuration
    static class FeatureInterceptorWebConfig implements WebMvcConfigurer {
        private final FeatureAndBoundaryInterceptor interceptor;

        FeatureInterceptorWebConfig(FeatureAndBoundaryInterceptor interceptor) {
            this.interceptor = interceptor;
        }

        @Override
        public void addInterceptors(InterceptorRegistry registry) {
            registry.addInterceptor(interceptor).addPathPatterns("/api/v1/**", "/api/glass3d/**");
        }
    }
}
