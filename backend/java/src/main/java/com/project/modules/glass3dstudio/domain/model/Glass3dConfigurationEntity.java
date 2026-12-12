package com.project.modules.glass3dstudio.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "glass_3d_configurations")
public class Glass3dConfigurationEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "company_id", nullable = false, columnDefinition = "uuid")
    private UUID companyId;
    @Column(name = "model_id", columnDefinition = "uuid")
    private UUID modelId;
    @Column(name = "product_id", columnDefinition = "uuid")
    private UUID productId;
    @Column(name = "glass_configuration_id", columnDefinition = "uuid")
    private UUID glassConfigurationId;
    @Column(name = "quotation_id", columnDefinition = "uuid")
    private UUID quotationId;
    @Column(name = "sales_order_id", columnDefinition = "uuid")
    private UUID salesOrderId;
    @Column(name = "customer_id", columnDefinition = "uuid")
    private UUID customerId;
    @Column(nullable = false, length = 40)
    private String code;
    @Column(nullable = false, length = 160)
    private String name;
    @Column(columnDefinition = "TEXT")
    private String description;
    @Column(name = "glass_type", length = 50)
    private String glassType;
    @Column(name = "width_mm", precision = 10, scale = 2)
    private BigDecimal widthMm;
    @Column(name = "height_mm", precision = 10, scale = 2)
    private BigDecimal heightMm;
    @Column(name = "thickness_mm", precision = 10, scale = 2)
    private BigDecimal thicknessMm;
    @Column(name = "num_layers")
    private Integer numLayers = 1;
    @Column(name = "color_hex", length = 7)
    private String colorHex;
    @Column(precision = 5, scale = 4)
    private BigDecimal transparency;
    @Column(length = 20)
    private String shape = "RECTANGULAR";
    @Column(name = "corner_radius_mm", precision = 10, scale = 2)
    private BigDecimal cornerRadiusMm;
    @Column(name = "edge_type", length = 50)
    private String edgeType;
    @Column(name = "surface_treatment", length = 50)
    private String surfaceTreatment;
    @Column(name = "interlayer_type", length = 50)
    private String interlayerType;
    @Column(name = "spacer_thickness_mm", precision = 10, scale = 2)
    private BigDecimal spacerThicknessMm;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "custom_properties", columnDefinition = "jsonb")
    private String customProperties;
    @Column(name = "is_template")
    private Boolean isTemplate = false;
    @Column(nullable = false, length = 20)
    private String status = "DRAFT";
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
    @Column(name = "created_by", columnDefinition = "uuid")
    private UUID createdBy;
    @Column(name = "approved_by", columnDefinition = "uuid")
    private UUID approvedBy;
    @Column(name = "approved_at")
    private Instant approvedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (companyId == null) companyId = TenantContext.currentOrDefault();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }
    @PreUpdate
    void onUpdate() { updatedAt = Instant.now(); }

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
}
