package com.project.modules.featuremanagement.domain.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "platform_features")
public class PlatformFeatureEntity {

    @Id
    @Column(name = "feature_key", length = 120)
    private String featureKey;

    @Column(nullable = false, length = 160)
    private String name;

    @Column(nullable = false, length = 500)
    private String description;

    @Column(name = "parent_module", nullable = false, length = 60)
    private String parentModule;

    @Column(name = "parent_feature_key", length = 120)
    private String parentFeatureKey;

    @Column(nullable = false, length = 60)
    private String category = "CORE";

    @Column(name = "is_module", nullable = false)
    private boolean module = false;

    @Column(name = "default_available", nullable = false)
    private boolean defaultAvailable = true;

    @Column(name = "globally_enabled", nullable = false)
    private boolean globallyEnabled = true;

    @Column(name = "dependencies_json", columnDefinition = "text")
    private String dependenciesJson = "[]";

    @Column(name = "api_permissions_json", columnDefinition = "text")
    private String apiPermissionsJson = "[]";

    @Column(name = "ui_navigation_json", columnDefinition = "text")
    private String uiNavigationJson = "[]";

    @Column(nullable = false, length = 30)
    private String status = "ACTIVE";

    @Column(name = "metadata_json", columnDefinition = "text")
    private String metadataJson = "{}";

    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 0;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public String getFeatureKey() { return featureKey; }
    public void setFeatureKey(String featureKey) { this.featureKey = featureKey; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getParentModule() { return parentModule; }
    public void setParentModule(String parentModule) { this.parentModule = parentModule; }
    public String getParentFeatureKey() { return parentFeatureKey; }
    public void setParentFeatureKey(String parentFeatureKey) { this.parentFeatureKey = parentFeatureKey; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public boolean isModule() { return module; }
    public void setModule(boolean module) { this.module = module; }
    public boolean isDefaultAvailable() { return defaultAvailable; }
    public void setDefaultAvailable(boolean defaultAvailable) { this.defaultAvailable = defaultAvailable; }
    public boolean isGloballyEnabled() { return globallyEnabled; }
    public void setGloballyEnabled(boolean globallyEnabled) { this.globallyEnabled = globallyEnabled; }
    public String getDependenciesJson() { return dependenciesJson; }
    public void setDependenciesJson(String dependenciesJson) { this.dependenciesJson = dependenciesJson; }
    public String getApiPermissionsJson() { return apiPermissionsJson; }
    public void setApiPermissionsJson(String apiPermissionsJson) { this.apiPermissionsJson = apiPermissionsJson; }
    public String getUiNavigationJson() { return uiNavigationJson; }
    public void setUiNavigationJson(String uiNavigationJson) { this.uiNavigationJson = uiNavigationJson; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getMetadataJson() { return metadataJson; }
    public void setMetadataJson(String metadataJson) { this.metadataJson = metadataJson; }
    public int getSortOrder() { return sortOrder; }
    public void setSortOrder(int sortOrder) { this.sortOrder = sortOrder; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
