package com.project.modules.glass3dstudio.domain.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "glass_3d_layers")
public class Glass3dLayerEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "configuration_id", nullable = false, columnDefinition = "uuid")
    private UUID configurationId;
    @Column(name = "layer_sequence", nullable = false)
    private Integer layerSequence;
    @Column(name = "layer_type", nullable = false, length = 50)
    private String layerType;
    @Column(name = "material_id", columnDefinition = "uuid")
    private UUID materialId;
    @Column(name = "thickness_mm", precision = 10, scale = 2)
    private BigDecimal thicknessMm;
    @Column(name = "glass_type", length = 50)
    private String glassType;
    @Column(name = "color_hex", length = 7)
    private String colorHex;
    @Column(precision = 5, scale = 4)
    private BigDecimal transparency;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String properties;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (createdAt == null) createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getConfigurationId() { return configurationId; }
    public void setConfigurationId(UUID configurationId) { this.configurationId = configurationId; }
    public Integer getLayerSequence() { return layerSequence; }
    public void setLayerSequence(Integer layerSequence) { this.layerSequence = layerSequence; }
    public String getLayerType() { return layerType; }
    public void setLayerType(String layerType) { this.layerType = layerType; }
    public UUID getMaterialId() { return materialId; }
    public void setMaterialId(UUID materialId) { this.materialId = materialId; }
    public BigDecimal getThicknessMm() { return thicknessMm; }
    public void setThicknessMm(BigDecimal thicknessMm) { this.thicknessMm = thicknessMm; }
    public String getGlassType() { return glassType; }
    public void setGlassType(String glassType) { this.glassType = glassType; }
    public String getColorHex() { return colorHex; }
    public void setColorHex(String colorHex) { this.colorHex = colorHex; }
    public BigDecimal getTransparency() { return transparency; }
    public void setTransparency(BigDecimal transparency) { this.transparency = transparency; }
    public String getProperties() { return properties; }
    public void setProperties(String properties) { this.properties = properties; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
