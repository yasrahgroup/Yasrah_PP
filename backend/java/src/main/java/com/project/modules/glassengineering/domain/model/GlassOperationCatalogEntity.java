package com.project.modules.glassengineering.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "glass_operation_catalog",
        uniqueConstraints = @UniqueConstraint(name = "uq_glass_op_catalog_tenant_code", columnNames = {"tenant_id", "operation_code"}))
public class GlassOperationCatalogEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "operation_code", nullable = false, length = 60)
    private String operationCode;

    @Column(name = "operation_name", nullable = false, length = 160)
    private String operationName;

    @Column(nullable = false, length = 40)
    private String stage;

    @Column(name = "default_work_center_code", length = 60)
    private String defaultWorkCenterCode;

    @Column(name = "qty_type", nullable = false, length = 20)
    private String qtyType = "LITE";

    @Column(name = "setup_minutes", nullable = false)
    private Integer setupMinutes = 10;

    @Column(name = "run_minutes_per_unit", nullable = false, precision = 10, scale = 2)
    private BigDecimal runMinutesPerUnit = BigDecimal.valueOf(5);

    @Column(name = "rate_per_unit", nullable = false, precision = 12, scale = 2)
    private BigDecimal ratePerUnit = BigDecimal.ZERO;

    @Column(name = "applicable_glazing_types", length = 200)
    private String applicableGlazingTypes;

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
    public String getOperationCode() { return operationCode; }
    public void setOperationCode(String operationCode) { this.operationCode = operationCode; }
    public String getOperationName() { return operationName; }
    public void setOperationName(String operationName) { this.operationName = operationName; }
    public String getStage() { return stage; }
    public void setStage(String stage) { this.stage = stage; }
    public String getDefaultWorkCenterCode() { return defaultWorkCenterCode; }
    public void setDefaultWorkCenterCode(String defaultWorkCenterCode) { this.defaultWorkCenterCode = defaultWorkCenterCode; }
    public String getQtyType() { return qtyType; }
    public void setQtyType(String qtyType) { this.qtyType = qtyType; }
    public Integer getSetupMinutes() { return setupMinutes; }
    public void setSetupMinutes(Integer setupMinutes) { this.setupMinutes = setupMinutes; }
    public BigDecimal getRunMinutesPerUnit() { return runMinutesPerUnit; }
    public void setRunMinutesPerUnit(BigDecimal runMinutesPerUnit) { this.runMinutesPerUnit = runMinutesPerUnit; }
    public BigDecimal getRatePerUnit() { return ratePerUnit; }
    public void setRatePerUnit(BigDecimal ratePerUnit) { this.ratePerUnit = ratePerUnit; }
    public String getApplicableGlazingTypes() { return applicableGlazingTypes; }
    public void setApplicableGlazingTypes(String applicableGlazingTypes) { this.applicableGlazingTypes = applicableGlazingTypes; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
