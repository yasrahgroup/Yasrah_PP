package com.project.modules.glassengineering.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "glass_configuration_layers",
        uniqueConstraints = @UniqueConstraint(name = "uq_glass_config_layer_seq", columnNames = {"configuration_id", "layer_sequence"}))
public class GlassConfigurationLayerEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "configuration_id", nullable = false, columnDefinition = "uuid")
    private UUID configurationId;

    @Column(name = "layer_sequence", nullable = false)
    private Integer layerSequence;

    @Column(name = "layer_type", nullable = false, length = 30)
    private String layerType;

    @Column(name = "material_id", columnDefinition = "uuid")
    private UUID materialId;

    @Column(name = "glass_type", length = 60)
    private String glassType;

    @Column(name = "thickness_mm", nullable = false, precision = 8, scale = 2)
    private BigDecimal thicknessMm = BigDecimal.ZERO;

    @Column(length = 40)
    private String tint;

    @Column(length = 60)
    private String coating;

    @Column(name = "spacer_material", length = 40)
    private String spacerMaterial;

    @Column(name = "gas_fill", length = 30)
    private String gasFill;

    @Column(name = "interlayer_type", length = 30)
    private String interlayerType;

    @Column(name = "properties_json", columnDefinition = "TEXT")
    private String propertiesJson;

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
    public Integer getLayerSequence() { return layerSequence; }
    public void setLayerSequence(Integer layerSequence) { this.layerSequence = layerSequence; }
    public String getLayerType() { return layerType; }
    public void setLayerType(String layerType) { this.layerType = layerType; }
    public UUID getMaterialId() { return materialId; }
    public void setMaterialId(UUID materialId) { this.materialId = materialId; }
    public String getGlassType() { return glassType; }
    public void setGlassType(String glassType) { this.glassType = glassType; }
    public BigDecimal getThicknessMm() { return thicknessMm; }
    public void setThicknessMm(BigDecimal thicknessMm) { this.thicknessMm = thicknessMm; }
    public String getTint() { return tint; }
    public void setTint(String tint) { this.tint = tint; }
    public String getCoating() { return coating; }
    public void setCoating(String coating) { this.coating = coating; }
    public String getSpacerMaterial() { return spacerMaterial; }
    public void setSpacerMaterial(String spacerMaterial) { this.spacerMaterial = spacerMaterial; }
    public String getGasFill() { return gasFill; }
    public void setGasFill(String gasFill) { this.gasFill = gasFill; }
    public String getInterlayerType() { return interlayerType; }
    public void setInterlayerType(String interlayerType) { this.interlayerType = interlayerType; }
    public String getPropertiesJson() { return propertiesJson; }
    public void setPropertiesJson(String propertiesJson) { this.propertiesJson = propertiesJson; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
