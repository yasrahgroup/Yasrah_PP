package com.project.modules.production.domain.model;

import com.project.modules.organization.domain.model.StageEnum;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "routing_steps")
public class RoutingStepEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "job_card_id", nullable = false, columnDefinition = "uuid")
    private UUID jobCardId;

    @Column(nullable = false)
    private Integer sequence;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private StageEnum stage;

    @Column(name = "work_center_id", nullable = false, columnDefinition = "uuid")
    private UUID workCenterId;

    @Column(name = "planned_qty", nullable = false, precision = 12, scale = 3)
    private BigDecimal plannedQty;

    @Column(name = "qty_unit", nullable = false, length = 12)
    private String qtyUnit;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private RoutingStepStatus status = RoutingStepStatus.NOT_STARTED;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Version
    @Column(nullable = false)
    private Integer version = 1;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        updatedAt = Instant.now();
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getJobCardId() { return jobCardId; }
    public void setJobCardId(UUID jobCardId) { this.jobCardId = jobCardId; }
    public Integer getSequence() { return sequence; }
    public void setSequence(Integer sequence) { this.sequence = sequence; }
    public StageEnum getStage() { return stage; }
    public void setStage(StageEnum stage) { this.stage = stage; }
    public UUID getWorkCenterId() { return workCenterId; }
    public void setWorkCenterId(UUID workCenterId) { this.workCenterId = workCenterId; }
    public BigDecimal getPlannedQty() { return plannedQty; }
    public void setPlannedQty(BigDecimal plannedQty) { this.plannedQty = plannedQty; }
    public String getQtyUnit() { return qtyUnit; }
    public void setQtyUnit(String qtyUnit) { this.qtyUnit = qtyUnit; }
    public RoutingStepStatus getStatus() { return status; }
    public void setStatus(RoutingStepStatus status) { this.status = status; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }
}
