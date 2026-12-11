package com.project.modules.glassengineering.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "glass_configuration_edge_processing")
public class GlassConfigurationEdgeProcessingEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "configuration_id", nullable = false, columnDefinition = "uuid")
    private UUID configurationId;

    @Column(name = "edge_type", nullable = false, length = 30)
    private String edgeType;

    @Column(name = "edge_width_mm", precision = 5, scale = 2)
    private BigDecimal edgeWidthMm;

    @Column(name = "edge_angle_degrees", precision = 5, scale = 2)
    private BigDecimal edgeAngleDegrees;

    @Column(name = "polish_level", length = 20)
    private String polishLevel;

    @Column(name = "arris_removal", nullable = false)
    private boolean arrisRemoval = true;

    @Column(name = "applies_to_layers", columnDefinition = "integer ARRAY")
    private Integer[] appliesToLayers;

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
    public String getEdgeType() { return edgeType; }
    public void setEdgeType(String edgeType) { this.edgeType = edgeType; }
    public BigDecimal getEdgeWidthMm() { return edgeWidthMm; }
    public void setEdgeWidthMm(BigDecimal edgeWidthMm) { this.edgeWidthMm = edgeWidthMm; }
    public BigDecimal getEdgeAngleDegrees() { return edgeAngleDegrees; }
    public void setEdgeAngleDegrees(BigDecimal edgeAngleDegrees) { this.edgeAngleDegrees = edgeAngleDegrees; }
    public String getPolishLevel() { return polishLevel; }
    public void setPolishLevel(String polishLevel) { this.polishLevel = polishLevel; }
    public boolean isArrisRemoval() { return arrisRemoval; }
    public void setArrisRemoval(boolean arrisRemoval) { this.arrisRemoval = arrisRemoval; }
    public Integer[] getAppliesToLayers() { return appliesToLayers; }
    public void setAppliesToLayers(Integer[] appliesToLayers) { this.appliesToLayers = appliesToLayers; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}