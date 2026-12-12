package com.project.modules.glassengineering.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "glass_configuration_drilling_cutouts")
public class GlassConfigurationDrillingCutoutEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "configuration_id", nullable = false, columnDefinition = "uuid")
    private UUID configurationId;

    @Column(name = "item_index", nullable = false)
    private Integer itemIndex;

    @Column(name = "item_type", nullable = false, length = 20)
    private String itemType;

    @Column(name = "shape", nullable = false, length = 20)
    private String shape;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "dimensions_mm", nullable = false, columnDefinition = "jsonb")
    private String dimensionsMm;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "position_json", nullable = false, columnDefinition = "jsonb")
    private String positionJson;

    @Column(name = "tolerance_mm", precision = 4, scale = 2)
    private BigDecimal toleranceMm;

    @Column(name = "edge_finish", length = 20)
    private String edgeFinish;

    @Column(name = "applies_to_layer", nullable = false)
    private Integer appliesToLayer;

    @Column(name = "hardware_reference", length = 100)
    private String hardwareReference;

    @Column(columnDefinition = "TEXT")
    private String notes;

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
    public Integer getItemIndex() { return itemIndex; }
    public void setItemIndex(Integer itemIndex) { this.itemIndex = itemIndex; }
    public String getItemType() { return itemType; }
    public void setItemType(String itemType) { this.itemType = itemType; }
    public String getShape() { return shape; }
    public void setShape(String shape) { this.shape = shape; }
    public String getDimensionsMm() { return dimensionsMm; }
    public void setDimensionsMm(String dimensionsMm) { this.dimensionsMm = dimensionsMm; }
    public String getPositionJson() { return positionJson; }
    public void setPositionJson(String positionJson) { this.positionJson = positionJson; }
    public BigDecimal getToleranceMm() { return toleranceMm; }
    public void setToleranceMm(BigDecimal toleranceMm) { this.toleranceMm = toleranceMm; }
    public String getEdgeFinish() { return edgeFinish; }
    public void setEdgeFinish(String edgeFinish) { this.edgeFinish = edgeFinish; }
    public Integer getAppliesToLayer() { return appliesToLayer; }
    public void setAppliesToLayer(Integer appliesToLayer) { this.appliesToLayer = appliesToLayer; }
    public String getHardwareReference() { return hardwareReference; }
    public void setHardwareReference(String hardwareReference) { this.hardwareReference = hardwareReference; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}