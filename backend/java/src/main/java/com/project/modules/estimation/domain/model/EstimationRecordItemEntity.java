package com.project.modules.estimation.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "estimation_record_items")
public class EstimationRecordItemEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;
    @Column(name = "estimation_id", nullable = false, columnDefinition = "uuid")
    private UUID estimationId;
    @Column(name = "line_no", nullable = false)
    private Integer lineNo = 1;
    @Column(nullable = false, length = 240)
    private String description;
    @Column(name = "glass_type", nullable = false, length = 80)
    private String glassType = "TEMPERED_CLEAR";
    @Column(name = "thickness_mm", nullable = false, precision = 6, scale = 2)
    private BigDecimal thicknessMm = BigDecimal.TEN;
    @Column(name = "width_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal widthMm;
    @Column(name = "height_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal heightMm;
    @Column(nullable = false)
    private Integer quantity = 1;
    @Column(name = "area_m2", nullable = false, precision = 12, scale = 4)
    private BigDecimal areaM2 = BigDecimal.ZERO;
    @Column(name = "area_sqft", nullable = false, precision = 12, scale = 4)
    private BigDecimal areaSqft = BigDecimal.ZERO;
    @Column(name = "unit_rate_per_m2", nullable = false, precision = 12, scale = 2)
    private BigDecimal unitRatePerM2 = BigDecimal.ZERO;
    @Column(name = "tempering_rate_per_m2", nullable = false, precision = 12, scale = 2)
    private BigDecimal temperingRatePerM2 = BigDecimal.ZERO;
    @Column(name = "lamination_rate_per_m2", nullable = false, precision = 12, scale = 2)
    private BigDecimal laminationRatePerM2 = BigDecimal.ZERO;
    @Column(name = "igu_rate_per_m2", nullable = false, precision = 12, scale = 2)
    private BigDecimal iguRatePerM2 = BigDecimal.ZERO;
    @Column(name = "processing_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal processingCost = BigDecimal.ZERO;
    @Column(name = "labor_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal laborCost = BigDecimal.ZERO;
    @Column(name = "line_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal lineTotal = BigDecimal.ZERO;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (tenantId == null) tenantId = TenantContext.currentOrDefault();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getEstimationId() { return estimationId; }
    public void setEstimationId(UUID estimationId) { this.estimationId = estimationId; }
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
    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public BigDecimal getAreaM2() { return areaM2; }
    public void setAreaM2(BigDecimal areaM2) { this.areaM2 = areaM2; }
    public BigDecimal getAreaSqft() { return areaSqft; }
    public void setAreaSqft(BigDecimal areaSqft) { this.areaSqft = areaSqft; }
    public BigDecimal getUnitRatePerM2() { return unitRatePerM2; }
    public void setUnitRatePerM2(BigDecimal unitRatePerM2) { this.unitRatePerM2 = unitRatePerM2; }
    public BigDecimal getTemperingRatePerM2() { return temperingRatePerM2; }
    public void setTemperingRatePerM2(BigDecimal temperingRatePerM2) { this.temperingRatePerM2 = temperingRatePerM2; }
    public BigDecimal getLaminationRatePerM2() { return laminationRatePerM2; }
    public void setLaminationRatePerM2(BigDecimal laminationRatePerM2) { this.laminationRatePerM2 = laminationRatePerM2; }
    public BigDecimal getIguRatePerM2() { return iguRatePerM2; }
    public void setIguRatePerM2(BigDecimal iguRatePerM2) { this.iguRatePerM2 = iguRatePerM2; }
    public BigDecimal getProcessingCost() { return processingCost; }
    public void setProcessingCost(BigDecimal processingCost) { this.processingCost = processingCost; }
    public BigDecimal getLaborCost() { return laborCost; }
    public void setLaborCost(BigDecimal laborCost) { this.laborCost = laborCost; }
    public BigDecimal getLineTotal() { return lineTotal; }
    public void setLineTotal(BigDecimal lineTotal) { this.lineTotal = lineTotal; }
}
