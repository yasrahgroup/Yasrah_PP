package com.project.modules.featuremanagement.application.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public class FeatureDtos {

    public record FeatureRegistryItem(
            String featureKey,
            String name,
            String description,
            String parentModule,
            String parentFeatureKey,
            String category,
            boolean isModule,
            boolean defaultAvailable,
            boolean globallyEnabled,
            List<String> dependencies,
            List<String> apiPermissions,
            List<String> uiNavigation,
            String status,
            Map<String, Object> metadata,
            int sortOrder
    ) {}

    public record EffectiveFeatureItem(
            String featureKey,
            String name,
            String description,
            String parentModule,
            String parentFeatureKey,
            String category,
            boolean isModule,
            boolean globallyEnabled,
            boolean tenantEnabled,
            boolean effectiveEnabled,
            String availabilityStatus,
            List<String> dependencies,
            List<String> uiNavigation,
            Map<String, Object> config,
            Instant effectiveFrom,
            Instant effectiveUntil
    ) {}

    public record EffectiveFeatureSetResponse(
            UUID tenantId,
            int configVersion,
            boolean isDemo,
            Map<String, Boolean> features,
            List<EffectiveFeatureItem> details,
            Map<String, Object> companyCapabilities
    ) {}

    public record FeatureUpdateEntry(
            String featureKey,
            boolean enabled,
            String availabilityStatus,
            Map<String, Object> config,
            Instant effectiveFrom,
            Instant effectiveUntil
    ) {}

    public record UpdateCompanyFeaturesRequest(
            List<FeatureUpdateEntry> features,
            Map<String, Object> companyCapabilities,
            String reason
    ) {}

    public record RegisterFeatureRequest(
            String featureKey,
            String name,
            String description,
            String parentModule,
            String parentFeatureKey,
            String category,
            boolean isModule,
            boolean defaultAvailable,
            List<String> dependencies,
            List<String> apiPermissions,
            List<String> uiNavigation,
            String status,
            Map<String, Object> metadata,
            int sortOrder
    ) {}

    public record FeatureHistoryItem(
            UUID id,
            UUID tenantId,
            int configVersion,
            String featureKey,
            String moduleName,
            String action,
            Boolean previousEnabled,
            Boolean newEnabled,
            String changedByUsername,
            String changedByRole,
            String correlationId,
            String actionSource,
            String outcome,
            String reason,
            Instant createdAt
    ) {}

    public record ToggleGlobalFeatureRequest(boolean enabled, String reason) {}
}
