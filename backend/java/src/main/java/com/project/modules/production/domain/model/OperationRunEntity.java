package com.project.modules.production.domain.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "operation_runs")
public class OperationRunEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "routing_step_id", nullable = false, columnDefinition = "uuid")
    private UUID routingStepId;

    @Column(name = "operator_id", nullable = false, columnDefinition = "uuid")
    private UUID operatorId;

    @Column(name = "start_at")
    private Instant startAt;

    @Column(name = "end_at")
    private Instant endAt;

    @Column(name = "completed_qty", nullable = false)
    private Integer completedQty = 0;

    @Column(name = "rejected_qty", nullable = false)
    private Integer rejectedQty = 0;

    @Column(name = "breakage_qty", nullable = false)
    private Integer breakageQty = 0;

    @Column(name = "batch_no", length = 80)
    private String batchNo;

    @Column(columnDefinition = "TEXT")
    private String comments;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private OperationRunStatus status = OperationRunStatus.NOT_STARTED;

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
    public UUID getRoutingStepId() { return routingStepId; }
    public void setRoutingStepId(UUID routingStepId) { this.routingStepId = routingStepId; }
    public UUID getOperatorId() { return operatorId; }
    public void setOperatorId(UUID operatorId) { this.operatorId = operatorId; }
    public Instant getStartAt() { return startAt; }
    public void setStartAt(Instant startAt) { this.startAt = startAt; }
    public Instant getEndAt() { return endAt; }
    public void setEndAt(Instant endAt) { this.endAt = endAt; }
    public Integer getCompletedQty() { return completedQty; }
    public void setCompletedQty(Integer completedQty) { this.completedQty = completedQty; }
    public Integer getRejectedQty() { return rejectedQty; }
    public void setRejectedQty(Integer rejectedQty) { this.rejectedQty = rejectedQty; }
    public Integer getBreakageQty() { return breakageQty; }
    public void setBreakageQty(Integer breakageQty) { this.breakageQty = breakageQty; }
    public String getBatchNo() { return batchNo; }
    public void setBatchNo(String batchNo) { this.batchNo = batchNo; }
    public String getComments() { return comments; }
    public void setComments(String comments) { this.comments = comments; }
    public OperationRunStatus getStatus() { return status; }
    public void setStatus(OperationRunStatus status) { this.status = status; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }
}
