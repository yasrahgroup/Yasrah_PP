package com.project.modules.sales.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "quotation_items")
public class QuotationItemEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;
    @Column(name = "quotation_id", nullable = false, columnDefinition = "uuid")
    private UUID quotationId;
    @Column(name = "revision_no", nullable = false)
    private Integer revisionNo = 1;
    @Column(name = "line_no", nullable = false)
    private Integer lineNo = 1;
    @Column(nullable = false, length = 240)
    private String description;
    @Column(name = "glass_type", length = 80)
    private String glassType;
    @Column(name = "thickness_mm", precision = 6, scale = 2)
    private BigDecimal thicknessMm;
    @Column(name = "width_mm", precision = 10, scale = 2)
    private BigDecimal widthMm;
    @Column(name = "height_mm", precision = 10, scale = 2)
    private BigDecimal heightMm;
    @Column(name = "area_m2", nullable = false, precision = 12, scale = 4)
    private BigDecimal areaM2 = BigDecimal.ZERO;
    @Column(nullable = false)
    private Integer quantity = 1;
    @Column(name = "unit_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal unitPrice = BigDecimal.ZERO;
    @Column(name = "line_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal lineTotal = BigDecimal.ZERO;
    @Column(name = "glass_3d_configuration_id", columnDefinition = "uuid")
    private UUID glass3dConfigurationId;
    @Column(name = "glass_3d_model_id", columnDefinition = "uuid")
    private UUID glass3dModelId;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (tenantId == null) tenantId = TenantContext.currentOrDefault();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getQuotationId() { return quotationId; }
    public void setQuotationId(UUID quotationId) { this.quotationId = quotationId; }
    public Integer getRevisionNo() { return revisionNo; }
    public void setRevisionNo(Integer revisionNo) { this.revisionNo = revisionNo; }
    public Integer getLineNo() { return lineNo; }
    public void setLineNo(Integer lineNo) { this.lineNo = lineNo; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getGlassType() { return glassType; }
    public void setGlassType(String glassType) { this.glassType = glassType; }
    public BigDecimal getThicknessMm() { return thicknessMm; }
    public void setThicknessMm(BigDecimal thicknessMm) { this.thicknessMm = thicknessMm; }
    public BigDecimal getWidthMm() { return widthMm; }
    public void setWidthMm(BigDecimal widthMm) { this.widthMm = widthMm; }
    public BigDecimal getHeightMm() { return heightMm; }
    public void setHeightMm(BigDecimal heightMm) { this.heightMm = heightMm; }
    public BigDecimal getAreaM2() { return areaM2; }
    public void setAreaM2(BigDecimal areaM2) { this.areaM2 = areaM2; }
    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public void setUnitPrice(BigDecimal unitPrice) { this.unitPrice = unitPrice; }
    public BigDecimal getLineTotal() { return lineTotal; }
    public void setLineTotal(BigDecimal lineTotal) { this.lineTotal = lineTotal; }
    public UUID getGlass3dConfigurationId() { return glass3dConfigurationId; }
    public void setGlass3dConfigurationId(UUID glass3dConfigurationId) { this.glass3dConfigurationId = glass3dConfigurationId; }
    public UUID getGlass3dModelId() { return glass3dModelId; }
    public void setGlass3dModelId(UUID glass3dModelId) { this.glass3dModelId = glass3dModelId; }
}
