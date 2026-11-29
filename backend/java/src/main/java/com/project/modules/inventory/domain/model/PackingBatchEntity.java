package com.project.modules.inventory.domain.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "packing_batches")
public class PackingBatchEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "routing_step_id", nullable = false, columnDefinition = "uuid")
    private UUID routingStepId;

    @Column(name = "operator_id", nullable = false, columnDefinition = "uuid")
    private UUID operatorId;

    @Column(name = "rack_no", nullable = false, length = 40)
    private String rackNo;

    @Column(name = "packed_qty", nullable = false)
    private Integer packedQty;

    @Column(columnDefinition = "TEXT")
    private String comments;

    @Column(name = "packed_at", nullable = false)
    private Instant packedAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Version
    @Column(nullable = false)
    private Integer version = 1;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        Instant now = Instant.now();
        if (packedAt == null) packedAt = now;
        updatedAt = now;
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
    public String getRackNo() { return rackNo; }
    public void setRackNo(String rackNo) { this.rackNo = rackNo; }
    public Integer getPackedQty() { return packedQty; }
    public void setPackedQty(Integer packedQty) { this.packedQty = packedQty; }
    public String getComments() { return comments; }
    public void setComments(String comments) { this.comments = comments; }
    public Instant getPackedAt() { return packedAt; }
    public void setPackedAt(Instant packedAt) { this.packedAt = packedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }
}
