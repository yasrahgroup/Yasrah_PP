package com.project.modules.featuremanagement.domain.model;

import jakarta.persistence.*;
import org.hibernate.annotations.Immutable;

import java.time.Instant;
import java.util.UUID;

@Entity
@Immutable
@Table(name = "feature_config_history")
public class FeatureConfigHistoryEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "config_version", nullable = false)
    private int configVersion;

    @Column(name = "feature_key", nullable = false, length = 120)
    private String featureKey;

    @Column(nullable = false, length = 40)
    private String action;

    @Column(name = "previous_enabled")
    private Boolean previousEnabled;

    @Column(name = "new_enabled")
    private Boolean newEnabled;

    @Column(name = "previous_config_json", columnDefinition = "text")
    private String previousConfigJson;

    @Column(name = "new_config_json", columnDefinition = "text")
    private String newConfigJson;

    @Column(name = "changed_by_user_id", columnDefinition = "uuid")
    private UUID changedByUserId;

    @Column(name = "changed_by_username", length = 80)
    private String changedByUsername;

    @Column(name = "changed_by_role", length = 40)
    private String changedByRole;

    @Column(name = "module_name", length = 60)
    private String moduleName;

    @Column(name = "correlation_id", length = 80)
    private String correlationId;

    @Column(name = "action_source", length = 40)
    private String actionSource = "PLATFORM_ADMIN";

    @Column(nullable = false, length = 20)
    private String outcome = "SUCCESS";

    @Column(length = 500)
    private String reason;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (createdAt == null) createdAt = Instant.now();
        if (outcome == null) outcome = "SUCCESS";
    }

    @PreUpdate
    void preventUpdate() {
        throw new UnsupportedOperationException("Feature config history is append-only and cannot be modified");
    }

    @PreRemove
    void preventDelete() {
        throw new UnsupportedOperationException("Feature config history is append-only and cannot be deleted");
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public int getConfigVersion() { return configVersion; }
    public void setConfigVersion(int configVersion) { this.configVersion = configVersion; }
    public String getFeatureKey() { return featureKey; }
    public void setFeatureKey(String featureKey) { this.featureKey = featureKey; }
    public String getAction() { return action; }
    public void setAction(String action) { this.action = action; }
    public Boolean getPreviousEnabled() { return previousEnabled; }
    public void setPreviousEnabled(Boolean previousEnabled) { this.previousEnabled = previousEnabled; }
    public Boolean getNewEnabled() { return newEnabled; }
    public void setNewEnabled(Boolean newEnabled) { this.newEnabled = newEnabled; }
    public String getPreviousConfigJson() { return previousConfigJson; }
    public void setPreviousConfigJson(String previousConfigJson) { this.previousConfigJson = previousConfigJson; }
    public String getNewConfigJson() { return newConfigJson; }
    public void setNewConfigJson(String newConfigJson) { this.newConfigJson = newConfigJson; }
    public UUID getChangedByUserId() { return changedByUserId; }
    public void setChangedByUserId(UUID changedByUserId) { this.changedByUserId = changedByUserId; }
    public String getChangedByUsername() { return changedByUsername; }
    public void setChangedByUsername(String changedByUsername) { this.changedByUsername = changedByUsername; }
    public String getChangedByRole() { return changedByRole; }
    public void setChangedByRole(String changedByRole) { this.changedByRole = changedByRole; }
    public String getModuleName() { return moduleName; }
    public void setModuleName(String moduleName) { this.moduleName = moduleName; }
    public String getCorrelationId() { return correlationId; }
    public void setCorrelationId(String correlationId) { this.correlationId = correlationId; }
    public String getActionSource() { return actionSource; }
    public void setActionSource(String actionSource) { this.actionSource = actionSource; }
    public String getOutcome() { return outcome; }
    public void setOutcome(String outcome) { this.outcome = outcome; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
