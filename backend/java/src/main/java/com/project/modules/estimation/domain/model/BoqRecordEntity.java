package com.project.modules.estimation.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "boq_records")
public class BoqRecordEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;
    @Column(name = "boq_no", nullable = false, length = 40)
    private String boqNo;
    @Column(name = "project_id", columnDefinition = "uuid")
    private UUID projectId;
    @Column(name = "customer_id", nullable = false, columnDefinition = "uuid")
    private UUID customerId;
    @Column(name = "estimation_id", columnDefinition = "uuid")
    private UUID estimationId;
    @Column(name = "quotation_id", columnDefinition = "uuid")
    private UUID quotationId;
    @Column(name = "design_id", columnDefinition = "uuid")
    private UUID designId;
    @Column(name = "design_version_id", columnDefinition = "uuid")
    private UUID designVersionId;
    @Column(name = "revision_no", nullable = false)
    private Integer revisionNo = 1;
    @Column(nullable = false, length = 30)
    private String status = "DRAFT";
    @Column(name = "total_area_m2", nullable = false, precision = 12, scale = 4)
    private BigDecimal totalAreaM2 = BigDecimal.ZERO;
    @Column(name = "total_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalAmount = BigDecimal.ZERO;
    @Column(name = "approved_by", length = 160)
    private String approvedBy;
    @Column(name = "approved_at")
    private Instant approvedAt;
    @Column(name = "superseded_by", columnDefinition = "uuid")
    private UUID supersededBy;
    @Column(columnDefinition = "TEXT")
    private String notes;
    @Column(name = "created_by", length = 160)
    private String createdBy;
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
    void onUpdate() { updatedAt = Instant.now(); }

    public UUID getId() { return id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public String getBoqNo() { return boqNo; }
    public void setBoqNo(String boqNo) { this.boqNo = boqNo; }
    public UUID getProjectId() { return projectId; }
    public void setProjectId(UUID projectId) { this.projectId = projectId; }
    public UUID getCustomerId() { return customerId; }
    public void setCustomerId(UUID customerId) { this.customerId = customerId; }
    public UUID getEstimationId() { return estimationId; }
    public void setEstimationId(UUID estimationId) { this.estimationId = estimationId; }
    public UUID getQuotationId() { return quotationId; }
    public void setQuotationId(UUID quotationId) { this.quotationId = quotationId; }
    public UUID getDesignId() { return designId; }
    public void setDesignId(UUID designId) { this.designId = designId; }
    public UUID getDesignVersionId() { return designVersionId; }
    public void setDesignVersionId(UUID designVersionId) { this.designVersionId = designVersionId; }
    public Integer getRevisionNo() { return revisionNo; }
    public void setRevisionNo(Integer revisionNo) { this.revisionNo = revisionNo; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public BigDecimal getTotalAreaM2() { return totalAreaM2; }
    public void setTotalAreaM2(BigDecimal totalAreaM2) { this.totalAreaM2 = totalAreaM2; }
    public BigDecimal getTotalAmount() { return totalAmount; }
    public void setTotalAmount(BigDecimal totalAmount) { this.totalAmount = totalAmount; }
    public String getApprovedBy() { return approvedBy; }
    public void setApprovedBy(String approvedBy) { this.approvedBy = approvedBy; }
    public Instant getApprovedAt() { return approvedAt; }
    public void setApprovedAt(Instant approvedAt) { this.approvedAt = approvedAt; }
    public UUID getSupersededBy() { return supersededBy; }
    public void setSupersededBy(UUID supersededBy) { this.supersededBy = supersededBy; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
