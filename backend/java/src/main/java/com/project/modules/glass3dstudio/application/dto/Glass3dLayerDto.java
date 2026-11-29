package com.project.modules.glass3dstudio.application.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public class Glass3dLayerDto {
    private UUID id;
    private UUID configurationId;
    private Integer layerSequence;
    private String layerType;
    private UUID materialId;
    private BigDecimal thicknessMm;
    private String glassType;
    private String colorHex;
    private BigDecimal transparency;
    private String properties;
    private Instant createdAt;

    public Glass3dLayerDto() {}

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
