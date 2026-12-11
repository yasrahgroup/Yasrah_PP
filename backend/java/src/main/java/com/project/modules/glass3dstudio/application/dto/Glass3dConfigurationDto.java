package com.project.modules.glass3dstudio.application.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public class Glass3dConfigurationDto {
    private UUID id;
    private UUID companyId;
    private UUID modelId;
    private UUID productId;
    private UUID glassConfigurationId;
    private UUID quotationId;
    private UUID salesOrderId;
    private UUID customerId;
    private String code;
    private String name;
    private String description;
    private String glassType;
    private BigDecimal widthMm;
    private BigDecimal heightMm;
    private BigDecimal thicknessMm;
    private Integer numLayers;
    private String colorHex;
    private BigDecimal transparency;
    private String shape;
    private BigDecimal cornerRadiusMm;
    private String edgeType;
    private String surfaceTreatment;
    private String interlayerType;
    private BigDecimal spacerThicknessMm;
    private String customProperties;
    private Boolean isTemplate;
    private String status;
    private Instant createdAt;
    private Instant updatedAt;
    private UUID createdBy;
    private UUID approvedBy;
    private Instant approvedAt;
    private List<Glass3dLayerDto> layers;

    public Glass3dConfigurationDto() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getCompanyId() { return companyId; }
    public void setCompanyId(UUID companyId) { this.companyId = companyId; }
    public UUID getModelId() { return modelId; }
    public void setModelId(UUID modelId) { this.modelId = modelId; }
    public UUID getProductId() { return productId; }
    public void setProductId(UUID productId) { this.productId = productId; }
    public UUID getGlassConfigurationId() { return glassConfigurationId; }
    public void setGlassConfigurationId(UUID glassConfigurationId) { this.glassConfigurationId = glassConfigurationId; }
    public UUID getQuotationId() { return quotationId; }
    public void setQuotationId(UUID quotationId) { this.quotationId = quotationId; }
    public UUID getSalesOrderId() { return salesOrderId; }
    public void setSalesOrderId(UUID salesOrderId) { this.salesOrderId = salesOrderId; }
    public UUID getCustomerId() { return customerId; }
    public void setCustomerId(UUID customerId) { this.customerId = customerId; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getGlassType() { return glassType; }
    public void setGlassType(String glassType) { this.glassType = glassType; }
    public BigDecimal getWidthMm() { return widthMm; }
    public void setWidthMm(BigDecimal widthMm) { this.widthMm = widthMm; }
    public BigDecimal getHeightMm() { return heightMm; }
    public void setHeightMm(BigDecimal heightMm) { this.heightMm = heightMm; }
    public BigDecimal getThicknessMm() { return thicknessMm; }
    public void setThicknessMm(BigDecimal thicknessMm) { this.thicknessMm = thicknessMm; }
    public Integer getNumLayers() { return numLayers; }
    public void setNumLayers(Integer numLayers) { this.numLayers = numLayers; }
    public String getColorHex() { return colorHex; }
    public void setColorHex(String colorHex) { this.colorHex = colorHex; }
    public BigDecimal getTransparency() { return transparency; }
    public void setTransparency(BigDecimal transparency) { this.transparency = transparency; }
    public String getShape() { return shape; }
    public void setShape(String shape) { this.shape = shape; }
    public BigDecimal getCornerRadiusMm() { return cornerRadiusMm; }
    public void setCornerRadiusMm(BigDecimal cornerRadiusMm) { this.cornerRadiusMm = cornerRadiusMm; }
    public String getEdgeType() { return edgeType; }
    public void setEdgeType(String edgeType) { this.edgeType = edgeType; }
    public String getSurfaceTreatment() { return surfaceTreatment; }
    public void setSurfaceTreatment(String surfaceTreatment) { this.surfaceTreatment = surfaceTreatment; }
    public String getInterlayerType() { return interlayerType; }
    public void setInterlayerType(String interlayerType) { this.interlayerType = interlayerType; }
    public BigDecimal getSpacerThicknessMm() { return spacerThicknessMm; }
    public void setSpacerThicknessMm(BigDecimal spacerThicknessMm) { this.spacerThicknessMm = spacerThicknessMm; }
    public String getCustomProperties() { return customProperties; }
    public void setCustomProperties(String customProperties) { this.customProperties = customProperties; }
    public Boolean getIsTemplate() { return isTemplate; }
    public void setIsTemplate(Boolean isTemplate) { this.isTemplate = isTemplate; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public UUID getCreatedBy() { return createdBy; }
    public void setCreatedBy(UUID createdBy) { this.createdBy = createdBy; }
    public UUID getApprovedBy() { return approvedBy; }
    public void setApprovedBy(UUID approvedBy) { this.approvedBy = approvedBy; }
    public Instant getApprovedAt() { return approvedAt; }
    public void setApprovedAt(Instant approvedAt) { this.approvedAt = approvedAt; }
    public List<Glass3dLayerDto> getLayers() { return layers; }
    public void setLayers(List<Glass3dLayerDto> layers) { this.layers = layers; }
}
