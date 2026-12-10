package com.project.modules.qualitymanagement.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "qc_inspections")
public class QcInspectionEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "routing_step_id", nullable = false, columnDefinition = "uuid")
    private UUID routingStepId;

    @Column(name = "inspector_id", nullable = false, columnDefinition = "uuid")
    private UUID inspectorId;

    @Column(name = "checked_qty", nullable = false)
    private Integer checkedQty;

    @Column(name = "approved_qty", nullable = false)
    private Integer approvedQty;

    @Column(name = "hold_qty", nullable = false)
    private Integer holdQty;

    @Column(columnDefinition = "TEXT")
    private String comments;

    @Column(name = "inspected_at", nullable = false)
    private Instant inspectedAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Version
    @Column(nullable = false)
    private Integer version = 1;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (tenantId == null) tenantId = TenantContext.currentOrDefault();
        Instant now = Instant.now();
        if (inspectedAt == null) inspectedAt = now;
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
    public UUID getRoutingStepId() { return routingStepId; }
    public void setRoutingStepId(UUID routingStepId) { this.routingStepId = routingStepId; }
    public UUID getInspectorId() { return inspectorId; }
    public void setInspectorId(UUID inspectorId) { this.inspectorId = inspectorId; }
    public Integer getCheckedQty() { return checkedQty; }
    public void setCheckedQty(Integer checkedQty) { this.checkedQty = checkedQty; }
    public Integer getApprovedQty() { return approvedQty; }
    public void setApprovedQty(Integer approvedQty) { this.approvedQty = approvedQty; }
    public Integer getHoldQty() { return holdQty; }
    public void setHoldQty(Integer holdQty) { this.holdQty = holdQty; }
    public String getComments() { return comments; }
    public void setComments(String comments) { this.comments = comments; }
    public Instant getInspectedAt() { return inspectedAt; }
    public void setInspectedAt(Instant inspectedAt) { this.inspectedAt = inspectedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }
}
