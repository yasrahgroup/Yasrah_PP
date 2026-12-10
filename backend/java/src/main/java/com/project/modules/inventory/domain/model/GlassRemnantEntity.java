package com.project.modules.inventory.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "glass_remnants")
public class GlassRemnantEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "remnant_code", nullable = false, length = 64)
    private String remnantCode;

    @Column(name = "qr_payload", nullable = false, length = 255)
    private String qrPayload;

    @Column(name = "parent_material_id", columnDefinition = "uuid")
    private UUID parentMaterialId;

    @Column(name = "glass_type", nullable = false, length = 120)
    private String glassType;

    @Column(name = "thickness_mm", nullable = false, precision = 6, scale = 2)
    private BigDecimal thicknessMm;

    @Column(name = "width_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal widthMm;

    @Column(name = "height_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal heightMm;

    @Column(name = "area_m2", nullable = false, precision = 12, scale = 4)
    private BigDecimal areaM2;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private GlassRemnantStatus status = GlassRemnantStatus.IDENTIFIED;

    @Column(name = "source_pattern_id", columnDefinition = "uuid")
    private UUID sourcePatternId;

    @Column(name = "source_job_card_id", columnDefinition = "uuid")
    private UUID sourceJobCardId;

    @Column(name = "source_sheet_index")
    private Integer sourceSheetIndex;

    @Column(name = "warehouse_id", columnDefinition = "uuid")
    private UUID warehouseId;

    @Column(name = "rack_code", length = 60)
    private String rackCode;

    @Column(nullable = false, length = 80)
    private String location = "REMNANT-ZONE";

    @Column(name = "batch_no", length = 80)
    private String batchNo;

    @Column(name = "reserved_for_order_id", columnDefinition = "uuid")
    private UUID reservedForOrderId;

    @Column(name = "reserved_for_job_id", columnDefinition = "uuid")
    private UUID reservedForJobId;

    @Column(name = "reserved_by", length = 120)
    private String reservedBy;

    @Column(name = "reserved_at")
    private Instant reservedAt;

    @Column(name = "reused_in_order_id", columnDefinition = "uuid")
    private UUID reusedInOrderId;

    @Column(name = "reused_in_job_id", columnDefinition = "uuid")
    private UUID reusedInJobId;

    @Column(name = "reused_area_m2", precision = 12, scale = 4)
    private BigDecimal reusedAreaM2;

    @Column(name = "reused_at")
    private Instant reusedAt;

    @Column(name = "scrapped_reason", columnDefinition = "TEXT")
    private String scrappedReason;

    @Column(name = "unit_cost_per_m2", nullable = false, precision = 12, scale = 4)
    private BigDecimal unitCostPerM2 = BigDecimal.ZERO;

    @Column(name = "estimated_value", nullable = false, precision = 14, scale = 2)
    private BigDecimal estimatedValue = BigDecimal.ZERO;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_by", nullable = false, length = 120)
    private String createdBy = "system";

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
        if (updatedAt == null) updatedAt = now;
        recalculateAreaAndValue();
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
        recalculateAreaAndValue();
    }

    public void recalculateAreaAndValue() {
        if (widthMm != null && heightMm != null) {
            this.areaM2 = widthMm.multiply(heightMm)
                    .divide(BigDecimal.valueOf(1_000_000L), 4, RoundingMode.HALF_UP);
        }
        if (areaM2 != null && unitCostPerM2 != null) {
            this.estimatedValue = areaM2.multiply(unitCostPerM2).setScale(2, RoundingMode.HALF_UP);
        }
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public String getRemnantCode() { return remnantCode; }
    public void setRemnantCode(String remnantCode) { this.remnantCode = remnantCode; }
    public String getQrPayload() { return qrPayload; }
    public void setQrPayload(String qrPayload) { this.qrPayload = qrPayload; }
    public UUID getParentMaterialId() { return parentMaterialId; }
    public void setParentMaterialId(UUID parentMaterialId) { this.parentMaterialId = parentMaterialId; }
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
    public GlassRemnantStatus getStatus() { return status; }
    public void setStatus(GlassRemnantStatus status) { this.status = status; }
    public UUID getSourcePatternId() { return sourcePatternId; }
    public void setSourcePatternId(UUID sourcePatternId) { this.sourcePatternId = sourcePatternId; }
    public UUID getSourceJobCardId() { return sourceJobCardId; }
    public void setSourceJobCardId(UUID sourceJobCardId) { this.sourceJobCardId = sourceJobCardId; }
    public Integer getSourceSheetIndex() { return sourceSheetIndex; }
    public void setSourceSheetIndex(Integer sourceSheetIndex) { this.sourceSheetIndex = sourceSheetIndex; }
    public UUID getWarehouseId() { return warehouseId; }
    public void setWarehouseId(UUID warehouseId) { this.warehouseId = warehouseId; }
    public String getRackCode() { return rackCode; }
    public void setRackCode(String rackCode) { this.rackCode = rackCode; }
    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }
    public String getBatchNo() { return batchNo; }
    public void setBatchNo(String batchNo) { this.batchNo = batchNo; }
    public UUID getReservedForOrderId() { return reservedForOrderId; }
    public void setReservedForOrderId(UUID reservedForOrderId) { this.reservedForOrderId = reservedForOrderId; }
    public UUID getReservedForJobId() { return reservedForJobId; }
    public void setReservedForJobId(UUID reservedForJobId) { this.reservedForJobId = reservedForJobId; }
    public String getReservedBy() { return reservedBy; }
    public void setReservedBy(String reservedBy) { this.reservedBy = reservedBy; }
    public Instant getReservedAt() { return reservedAt; }
    public void setReservedAt(Instant reservedAt) { this.reservedAt = reservedAt; }
    public UUID getReusedInOrderId() { return reusedInOrderId; }
    public void setReusedInOrderId(UUID reusedInOrderId) { this.reusedInOrderId = reusedInOrderId; }
    public UUID getReusedInJobId() { return reusedInJobId; }
    public void setReusedInJobId(UUID reusedInJobId) { this.reusedInJobId = reusedInJobId; }
    public BigDecimal getReusedAreaM2() { return reusedAreaM2; }
    public void setReusedAreaM2(BigDecimal reusedAreaM2) { this.reusedAreaM2 = reusedAreaM2; }
    public Instant getReusedAt() { return reusedAt; }
    public void setReusedAt(Instant reusedAt) { this.reusedAt = reusedAt; }
    public String getScrappedReason() { return scrappedReason; }
    public void setScrappedReason(String scrappedReason) { this.scrappedReason = scrappedReason; }
    public BigDecimal getUnitCostPerM2() { return unitCostPerM2; }
    public void setUnitCostPerM2(BigDecimal unitCostPerM2) { this.unitCostPerM2 = unitCostPerM2; }
    public BigDecimal getEstimatedValue() { return estimatedValue; }
    public void setEstimatedValue(BigDecimal estimatedValue) { this.estimatedValue = estimatedValue; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
