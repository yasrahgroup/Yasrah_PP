package com.project.modules.featuremanagement.web.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.featuremanagement.application.dto.FeatureDtos.*;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.featuremanagement.application.service.FeatureConfigurationException;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1")
public class FeatureController {

    private final FeatureAccessService featureAccessService;
    private final ObjectMapper objectMapper;

    public FeatureController(FeatureAccessService featureAccessService, ObjectMapper objectMapper) {
        this.featureAccessService = featureAccessService;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/features/enabled")
    public Map<String, Boolean> getEnabledFeatures() {
        return featureAccessService.listEffectiveFeatures();
    }

    @GetMapping("/features/effective")
    public EffectiveFeatureSetResponse getEffectiveFeatures() {
        return featureAccessService.getEffectiveFeaturesForTenant(TenantContext.currentOrDefault());
    }

    @GetMapping("/company/features")
    @PreAuthorize("hasAnyRole('COMPANY_SUPER_ADMIN','COMPANY_ADMIN','ADMIN','MANAGER')")
    public EffectiveFeatureSetResponse getCompanyEffectiveFeatures() {
        return featureAccessService.getEffectiveFeaturesForTenant(TenantContext.currentOrDefault());
    }

    @GetMapping("/platform/features/registry")
    @PreAuthorize("@authz.hasPermission(authentication, 'PLATFORM.FEATURE_CONFIGURATION.MANAGE')")
    public List<FeatureRegistryItem> getFeatureRegistry() {
        return featureAccessService.listRegistry();
    }

    @PostMapping("/platform/features/registry")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public ResponseEntity<FeatureRegistryItem> registerFeature(@RequestBody RegisterFeatureRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(featureAccessService.registerFeature(request));
    }

    @PutMapping("/platform/features/{featureKey}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PLATFORM.FEATURE_CONFIGURATION.MANAGE')")
    public Map<String, Boolean> togglePlatformFeature(
            @PathVariable String featureKey,
            @RequestBody ToggleGlobalFeatureRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return featureAccessService.setGlobalFeature(
                featureKey,
                request.enabled(),
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "platform_admin",
                request.reason()
        );
    }

    @GetMapping("/platform/companies/{companyId}/features")
    @PreAuthorize("@authz.hasPermission(authentication, 'PLATFORM.FEATURE_CONFIGURATION.MANAGE')")
    public EffectiveFeatureSetResponse getCompanyFeatures(@PathVariable UUID companyId) {
        return featureAccessService.getEffectiveFeaturesForTenant(companyId);
    }

    @PutMapping("/platform/companies/{companyId}/features")
    @PreAuthorize("@authz.hasPermission(authentication, 'PLATFORM.FEATURE_CONFIGURATION.MANAGE')")
    public EffectiveFeatureSetResponse updateCompanyFeatures(
            @PathVariable UUID companyId,
            @RequestBody Object requestBody,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        UpdateCompanyFeaturesRequest request;
        if (requestBody instanceof Map) {
            // Handle map format: { "features": { "FEATURE_KEY": true/false } }
            @SuppressWarnings("unchecked")
            Map<String, Object> body = (Map<String, Object>) requestBody;
            List<FeatureUpdateEntry> features = List.of();
            if (body.containsKey("features")) {
                Object featuresObj = body.get("features");
                if (featuresObj instanceof Map) {
                    @SuppressWarnings("unchecked")
                    Map<String, Boolean> featuresMap = (Map<String, Boolean>) featuresObj;
                    features = featuresMap.entrySet().stream()
                            .map(e -> new FeatureUpdateEntry(e.getKey(), e.getValue(), "ACTIVE", null, null, null))
                            .collect(Collectors.toList());
                } else if (featuresObj instanceof List) {
                    features = ((List<?>) featuresObj).stream()
                            .map(e -> objectMapper.convertValue(e, FeatureUpdateEntry.class))
                            .collect(Collectors.toList());
                }
            }
            Map<String, Object> capabilities = body.containsKey("companyCapabilities")
                ? (Map<String, Object>) body.get("companyCapabilities")
                : Map.of();
            String reason = body.containsKey("reason") ? (String) body.get("reason") : "E2E feature update";
            request = new UpdateCompanyFeaturesRequest(features, capabilities, reason);
        } else if (requestBody instanceof UpdateCompanyFeaturesRequest) {
            request = (UpdateCompanyFeaturesRequest) requestBody;
        } else {
            throw new IllegalArgumentException("Invalid request format");
        }
        return featureAccessService.updateCompanyFeatures(
                companyId,
                request,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "platform_admin"
        );
    }

    @PostMapping("/platform/companies/{companyId}/features/demo-preset")
    @PreAuthorize("@authz.hasPermission(authentication, 'PLATFORM.FEATURE_CONFIGURATION.MANAGE')")
    public EffectiveFeatureSetResponse applyDemoPreset(
            @PathVariable UUID companyId,
            @RequestParam(defaultValue = "FULL_DEMO") String preset,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return featureAccessService.applyDemoPreset(
                companyId,
                preset,
                principal != null ? principal.getId() : null,
                principal != null ? principal.getUsername() : "platform_admin"
        );
    }

    @GetMapping("/platform/companies/{companyId}/features/history")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public List<FeatureHistoryItem> getCompanyFeatureHistory(@PathVariable UUID companyId) {
        return featureAccessService.getFeatureHistory(companyId);
    }

    @ExceptionHandler(FeatureConfigurationException.class)
    public ResponseEntity<Map<String, Object>> handleFeatureConfigException(FeatureConfigurationException ex) {
        return ResponseEntity.unprocessableEntity().body(Map.of(
                "detail", ex.getMessage(),
                "code", "FEATURE_DEPENDENCY_VIOLATION",
                "featureKey", ex.getFeatureKey() != null ? ex.getFeatureKey() : "",
                "missingDependencies", ex.getMissingDependencies()
        ));
    }
}
