package com.project.modules.inventory.domain.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "dispatch_note_items")
public class DispatchNoteItemEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "dispatch_note_id", nullable = false, columnDefinition = "uuid")
    private UUID dispatchNoteId;

    @Column(name = "packing_batch_id", columnDefinition = "uuid")
    private UUID packingBatchId;

    @Column(name = "job_card_id", columnDefinition = "uuid")
    private UUID jobCardId;

    @Column(name = "rack_no", length = 60)
    private String rackNo;

    @Column(nullable = false, length = 255)
    private String description;

    @Column(nullable = false)
    private Integer quantity = 1;

    @Column(name = "area_m2", nullable = false, precision = 12, scale = 3)
    private BigDecimal areaM2 = BigDecimal.ZERO;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (createdAt == null) createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getDispatchNoteId() { return dispatchNoteId; }
    public void setDispatchNoteId(UUID dispatchNoteId) { this.dispatchNoteId = dispatchNoteId; }
    public UUID getPackingBatchId() { return packingBatchId; }
    public void setPackingBatchId(UUID packingBatchId) { this.packingBatchId = packingBatchId; }
    public UUID getJobCardId() { return jobCardId; }
    public void setJobCardId(UUID jobCardId) { this.jobCardId = jobCardId; }
    public String getRackNo() { return rackNo; }
    public void setRackNo(String rackNo) { this.rackNo = rackNo; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public BigDecimal getAreaM2() { return areaM2; }
    public void setAreaM2(BigDecimal areaM2) { this.areaM2 = areaM2; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
