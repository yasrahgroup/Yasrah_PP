package com.project.modules.inventory.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "glass_remnants",
        uniqueConstraints = @UniqueConstraint(name = "uq_glass_remnants_tenant_code", columnNames = {"tenant_id", "remnant_code"}))
public class GlassRemnantEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "source_material_id", columnDefinition = "uuid")
    private UUID sourceMaterialId;

    @Column(name = "source_run_id", columnDefinition = "uuid")
    private UUID sourceRunId;

    @Column(name = "remnant_code", nullable = false, length = 80)
    private String remnantCode;

    @Column(name = "glass_type", nullable = false, length = 80)
    private String glassType;

    @Column(name = "thickness_mm", nullable = false, precision = 6, scale = 2)
    private BigDecimal thicknessMm;

    @Column(name = "width_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal widthMm;

    @Column(name = "height_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal heightMm;

    @Column(name = "area_sqm", nullable = false, precision = 12, scale = 4)
    private BigDecimal areaSqm = BigDecimal.ZERO;

    @Column(name = "rack_id", columnDefinition = "uuid")
    private UUID rackId;

    @Column(nullable = false, length = 80)
    private String location = "REMNANT_RACK";

    @Column(nullable = false, length = 20)
    private String status = "AVAILABLE";

    @Column(name = "reserved_for_run_id", columnDefinition = "uuid")
    private UUID reservedForRunId;

    @Column(name = "consumed_at")
    private Instant consumedAt;

    @Column(columnDefinition = "TEXT")
    private String notes;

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
        recomputeArea();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        recomputeArea();
        updatedAt = Instant.now();
    }

    public void recomputeArea() {
        if (widthMm != null && heightMm != null) {
            areaSqm = widthMm.multiply(heightMm).divide(BigDecimal.valueOf(1_000_000), 4, RoundingMode.HALF_UP);
        }
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getSourceMaterialId() { return sourceMaterialId; }
    public void setSourceMaterialId(UUID sourceMaterialId) { this.sourceMaterialId = sourceMaterialId; }
    public UUID getSourceRunId() { return sourceRunId; }
    public void setSourceRunId(UUID sourceRunId) { this.sourceRunId = sourceRunId; }
    public String getRemnantCode() { return remnantCode; }
    public void setRemnantCode(String remnantCode) { this.remnantCode = remnantCode; }
    public String getGlassType() { return glassType; }
    public void setGlassType(String glassType) { this.glassType = glassType; }
    public BigDecimal getThicknessMm() { return thicknessMm; }
    public void setThicknessMm(BigDecimal thicknessMm) { this.thicknessMm = thicknessMm; }
    public BigDecimal getWidthMm() { return widthMm; }
    public void setWidthMm(BigDecimal widthMm) { this.widthMm = widthMm; }
    public BigDecimal getHeightMm() { return heightMm; }
    public void setHeightMm(BigDecimal heightMm) { this.heightMm = heightMm; }
    public BigDecimal getAreaSqm() { return areaSqm; }
    public void setAreaSqm(BigDecimal areaSqm) { this.areaSqm = areaSqm; }
    public UUID getRackId() { return rackId; }
    public void setRackId(UUID rackId) { this.rackId = rackId; }
    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public UUID getReservedForRunId() { return reservedForRunId; }
    public void setReservedForRunId(UUID reservedForRunId) { this.reservedForRunId = reservedForRunId; }
    public Instant getConsumedAt() { return consumedAt; }
    public void setConsumedAt(Instant consumedAt) { this.consumedAt = consumedAt; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Long getVersion() { return version; }
    public void setVersion(Long version) { this.version = version; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
