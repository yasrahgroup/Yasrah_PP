package com.project.modules.finance.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "manufacturing_cost_ledgers")
public class ManufacturingCostLedgerEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "production_order_id", nullable = false, columnDefinition = "uuid")
    private UUID productionOrderId;

    @Column(name = "estimation_id", columnDefinition = "uuid")
    private UUID estimationId;

    @Column(name = "currency_code", nullable = false, length = 10)
    private String currencyCode = "AED";

    @Column(name = "planned_material_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal plannedMaterialCost = BigDecimal.ZERO;

    @Column(name = "planned_furnace_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal plannedFurnaceCost = BigDecimal.ZERO;

    @Column(name = "planned_labor_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal plannedLaborCost = BigDecimal.ZERO;

    @Column(name = "planned_rework_scrap_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal plannedReworkScrapCost = BigDecimal.ZERO;

    @Column(name = "planned_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal plannedTotal = BigDecimal.ZERO;

    @Column(name = "actual_material_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal actualMaterialCost = BigDecimal.ZERO;

    @Column(name = "actual_furnace_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal actualFurnaceCost = BigDecimal.ZERO;

    @Column(name = "actual_labor_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal actualLaborCost = BigDecimal.ZERO;

    @Column(name = "actual_rework_scrap_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal actualReworkScrapCost = BigDecimal.ZERO;

    @Column(name = "actual_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal actualTotal = BigDecimal.ZERO;

    @Column(name = "variance_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal varianceAmount = BigDecimal.ZERO;

    @Column(name = "variance_percent", nullable = false, precision = 7, scale = 2)
    private BigDecimal variancePercent = BigDecimal.ZERO;

    @Column(nullable = false, length = 30)
    private String status = "OPEN";

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "last_calculated_at")
    private Instant lastCalculatedAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (tenantId == null) tenantId = TenantContext.currentOrDefault();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getProductionOrderId() { return productionOrderId; }
    public void setProductionOrderId(UUID productionOrderId) { this.productionOrderId = productionOrderId; }
    public UUID getEstimationId() { return estimationId; }
    public void setEstimationId(UUID estimationId) { this.estimationId = estimationId; }
    public String getCurrencyCode() { return currencyCode; }
    public void setCurrencyCode(String currencyCode) { this.currencyCode = currencyCode; }
    public BigDecimal getPlannedMaterialCost() { return plannedMaterialCost; }
    public void setPlannedMaterialCost(BigDecimal plannedMaterialCost) { this.plannedMaterialCost = plannedMaterialCost; }
    public BigDecimal getPlannedFurnaceCost() { return plannedFurnaceCost; }
    public void setPlannedFurnaceCost(BigDecimal plannedFurnaceCost) { this.plannedFurnaceCost = plannedFurnaceCost; }
    public BigDecimal getPlannedLaborCost() { return plannedLaborCost; }
    public void setPlannedLaborCost(BigDecimal plannedLaborCost) { this.plannedLaborCost = plannedLaborCost; }
    public BigDecimal getPlannedReworkScrapCost() { return plannedReworkScrapCost; }
    public void setPlannedReworkScrapCost(BigDecimal plannedReworkScrapCost) { this.plannedReworkScrapCost = plannedReworkScrapCost; }
    public BigDecimal getPlannedTotal() { return plannedTotal; }
    public void setPlannedTotal(BigDecimal plannedTotal) { this.plannedTotal = plannedTotal; }
    public BigDecimal getActualMaterialCost() { return actualMaterialCost; }
    public void setActualMaterialCost(BigDecimal actualMaterialCost) { this.actualMaterialCost = actualMaterialCost; }
    public BigDecimal getActualFurnaceCost() { return actualFurnaceCost; }
    public void setActualFurnaceCost(BigDecimal actualFurnaceCost) { this.actualFurnaceCost = actualFurnaceCost; }
    public BigDecimal getActualLaborCost() { return actualLaborCost; }
    public void setActualLaborCost(BigDecimal actualLaborCost) { this.actualLaborCost = actualLaborCost; }
    public BigDecimal getActualReworkScrapCost() { return actualReworkScrapCost; }
    public void setActualReworkScrapCost(BigDecimal actualReworkScrapCost) { this.actualReworkScrapCost = actualReworkScrapCost; }
    public BigDecimal getActualTotal() { return actualTotal; }
    public void setActualTotal(BigDecimal actualTotal) { this.actualTotal = actualTotal; }
    public BigDecimal getVarianceAmount() { return varianceAmount; }
    public void setVarianceAmount(BigDecimal varianceAmount) { this.varianceAmount = varianceAmount; }
    public BigDecimal getVariancePercent() { return variancePercent; }
    public void setVariancePercent(BigDecimal variancePercent) { this.variancePercent = variancePercent; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Instant getLastCalculatedAt() { return lastCalculatedAt; }
    public void setLastCalculatedAt(Instant lastCalculatedAt) { this.lastCalculatedAt = lastCalculatedAt; }
    public Long getVersion() { return version; }
    public void setVersion(Long version) { this.version = version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
