package com.project.modules.production.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "furnace_batch_profiles")
public class FurnaceBatchProfileEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "machine_id", nullable = false, columnDefinition = "uuid")
    private UUID machineId;

    @Column(name = "thermal_profile_code", nullable = false, length = 60)
    private String thermalProfileCode;

    @Column(name = "glass_thickness_mm", nullable = false, precision = 6, scale = 2)
    private BigDecimal glassThicknessMm;

    @Column(name = "target_temp_c", nullable = false, precision = 7, scale = 2)
    private BigDecimal targetTempC;

    @Column(name = "cycle_minutes", nullable = false)
    private Integer cycleMinutes;

    @Column(name = "max_area_sqm_per_batch", nullable = false, precision = 10, scale = 3)
    private BigDecimal maxAreaSqmPerBatch;

    @Column(nullable = false)
    private boolean active = true;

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
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getMachineId() { return machineId; }
    public void setMachineId(UUID machineId) { this.machineId = machineId; }
    public String getThermalProfileCode() { return thermalProfileCode; }
    public void setThermalProfileCode(String thermalProfileCode) { this.thermalProfileCode = thermalProfileCode; }
    public BigDecimal getGlassThicknessMm() { return glassThicknessMm; }
    public void setGlassThicknessMm(BigDecimal glassThicknessMm) { this.glassThicknessMm = glassThicknessMm; }
    public BigDecimal getTargetTempC() { return targetTempC; }
    public void setTargetTempC(BigDecimal targetTempC) { this.targetTempC = targetTempC; }
    public Integer getCycleMinutes() { return cycleMinutes; }
    public void setCycleMinutes(Integer cycleMinutes) { this.cycleMinutes = cycleMinutes; }
    public BigDecimal getMaxAreaSqmPerBatch() { return maxAreaSqmPerBatch; }
    public void setMaxAreaSqmPerBatch(BigDecimal maxAreaSqmPerBatch) { this.maxAreaSqmPerBatch = maxAreaSqmPerBatch; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
