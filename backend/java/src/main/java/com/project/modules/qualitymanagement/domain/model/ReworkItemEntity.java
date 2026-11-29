package com.project.modules.qualitymanagement.domain.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "rework_items")
public class ReworkItemEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "qc_inspection_id", nullable = false, columnDefinition = "uuid")
    private UUID qcInspectionId;

    @Column(name = "reference_no", nullable = false, unique = true, length = 40)
    private String referenceNo;

    @Column(nullable = false)
    private Integer quantity;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String reason;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ReworkDisposition disposition = ReworkDisposition.REWORK_REQUIRED;

    @Column(name = "corrective_action", columnDefinition = "TEXT")
    private String correctiveAction;

    @Column(name = "reinspected_by", columnDefinition = "uuid")
    private UUID reinspectedBy;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private ReworkDecision decision;

    @Column(columnDefinition = "TEXT")
    private String comments;

    @Column(name = "released_at")
    private Instant releasedAt;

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
    public UUID getQcInspectionId() { return qcInspectionId; }
    public void setQcInspectionId(UUID qcInspectionId) { this.qcInspectionId = qcInspectionId; }
    public String getReferenceNo() { return referenceNo; }
    public void setReferenceNo(String referenceNo) { this.referenceNo = referenceNo; }
    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public ReworkDisposition getDisposition() { return disposition; }
    public void setDisposition(ReworkDisposition disposition) { this.disposition = disposition; }
    public String getCorrectiveAction() { return correctiveAction; }
    public void setCorrectiveAction(String correctiveAction) { this.correctiveAction = correctiveAction; }
    public UUID getReinspectedBy() { return reinspectedBy; }
    public void setReinspectedBy(UUID reinspectedBy) { this.reinspectedBy = reinspectedBy; }
    public ReworkDecision getDecision() { return decision; }
    public void setDecision(ReworkDecision decision) { this.decision = decision; }
    public String getComments() { return comments; }
    public void setComments(String comments) { this.comments = comments; }
    public Instant getReleasedAt() { return releasedAt; }
    public void setReleasedAt(Instant releasedAt) { this.releasedAt = releasedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }
}
