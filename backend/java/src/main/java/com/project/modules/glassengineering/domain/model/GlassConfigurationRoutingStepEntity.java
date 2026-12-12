package com.project.modules.glassengineering.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "glass_configuration_routing_steps")
public class GlassConfigurationRoutingStepEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "configuration_id", nullable = false, columnDefinition = "uuid")
    private UUID configurationId;

    @Column(name = "version_number", nullable = false)
    private Integer versionNumber;

    @Column(name = "step_sequence", nullable = false)
    private Integer stepSequence;

    @Column(name = "operation_type", nullable = false, length = 50)
    private String operationType;

    @Column(name = "work_center_type", length = 50)
    private String workCenterType;

    @Column(name = "estimated_setup_minutes")
    private Integer estimatedSetupMinutes = 0;

    @Column(name = "estimated_cycle_minutes")
    private Integer estimatedCycleMinutes = 0;

    @Column(name = "estimated_run_minutes")
    private Integer estimatedRunMinutes = 0;

    @Column(name = "requires_operator_skill", length = 100)
    private String requiresOperatorSkill;

    @Column(name = "quality_checkpoint", nullable = false)
    private boolean qualityCheckpoint = false;

    @Column(name = "quality_checkpoint_type", length = 50)
    private String qualityCheckpointType;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "parameters_json", columnDefinition = "jsonb")
    private String parametersJson;

    @Column(name = "applies_to_layers", columnDefinition = "integer ARRAY")
    private Integer[] appliesToLayers;

    @Column(name = "dependency_step_ids", columnDefinition = "uuid ARRAY")
    private UUID[] dependencyStepIds;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (tenantId == null) tenantId = TenantContext.currentOrDefault();
        if (createdAt == null) createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getConfigurationId() { return configurationId; }
    public void setConfigurationId(UUID configurationId) { this.configurationId = configurationId; }
    public Integer getVersionNumber() { return versionNumber; }
    public void setVersionNumber(Integer versionNumber) { this.versionNumber = versionNumber; }
    public Integer getStepSequence() { return stepSequence; }
    public void setStepSequence(Integer stepSequence) { this.stepSequence = stepSequence; }
    public String getOperationType() { return operationType; }
    public void setOperationType(String operationType) { this.operationType = operationType; }
    public String getWorkCenterType() { return workCenterType; }
    public void setWorkCenterType(String workCenterType) { this.workCenterType = workCenterType; }
    public Integer getEstimatedSetupMinutes() { return estimatedSetupMinutes; }
    public void setEstimatedSetupMinutes(Integer estimatedSetupMinutes) { this.estimatedSetupMinutes = estimatedSetupMinutes; }
    public Integer getEstimatedCycleMinutes() { return estimatedCycleMinutes; }
    public void setEstimatedCycleMinutes(Integer estimatedCycleMinutes) { this.estimatedCycleMinutes = estimatedCycleMinutes; }
    public Integer getEstimatedRunMinutes() { return estimatedRunMinutes; }
    public void setEstimatedRunMinutes(Integer estimatedRunMinutes) { this.estimatedRunMinutes = estimatedRunMinutes; }
    public String getRequiresOperatorSkill() { return requiresOperatorSkill; }
    public void setRequiresOperatorSkill(String requiresOperatorSkill) { this.requiresOperatorSkill = requiresOperatorSkill; }
    public boolean isQualityCheckpoint() { return qualityCheckpoint; }
    public void setQualityCheckpoint(boolean qualityCheckpoint) { this.qualityCheckpoint = qualityCheckpoint; }
    public String getQualityCheckpointType() { return qualityCheckpointType; }
    public void setQualityCheckpointType(String qualityCheckpointType) { this.qualityCheckpointType = qualityCheckpointType; }
    public String getParametersJson() { return parametersJson; }
    public void setParametersJson(String parametersJson) { this.parametersJson = parametersJson; }
    public Integer[] getAppliesToLayers() { return appliesToLayers; }
    public void setAppliesToLayers(Integer[] appliesToLayers) { this.appliesToLayers = appliesToLayers; }
    public UUID[] getDependencyStepIds() { return dependencyStepIds; }
    public void setDependencyStepIds(UUID[] dependencyStepIds) { this.dependencyStepIds = dependencyStepIds; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}