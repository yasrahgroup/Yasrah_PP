package com.project.modules.glassengineering.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "engineering_design_revisions")
public class EngineeringDesignRevisionEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;
    @Column(name = "design_id", nullable = false, columnDefinition = "uuid")
    private UUID designId;
    @Column(name = "revision_no", nullable = false)
    private Integer revisionNo;
    @Column(nullable = false, length = 20)
    private String status = "DRAFT";
    @Column(name = "specification_json", nullable = false, columnDefinition = "TEXT")
    private String specificationJson;
    @Column(name = "change_reason", columnDefinition = "TEXT")
    private String changeReason;
    @Column(name = "impact_analysis_json", columnDefinition = "TEXT")
    private String impactAnalysisJson;
    @Column(name = "created_by", length = 160)
    private String createdBy;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    @Column(name = "approved_by", length = 160)
    private String approvedBy;
    @Column(name = "approved_at")
    private Instant approvedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (tenantId == null) tenantId = TenantContext.currentOrDefault();
        if (createdAt == null) createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getDesignId() { return designId; }
    public void setDesignId(UUID designId) { this.designId = designId; }
    public Integer getRevisionNo() { return revisionNo; }
    public void setRevisionNo(Integer revisionNo) { this.revisionNo = revisionNo; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getSpecificationJson() { return specificationJson; }
    public void setSpecificationJson(String specificationJson) { this.specificationJson = specificationJson; }
    public String getChangeReason() { return changeReason; }
    public void setChangeReason(String changeReason) { this.changeReason = changeReason; }
    public String getImpactAnalysisJson() { return impactAnalysisJson; }
    public void setImpactAnalysisJson(String impactAnalysisJson) { this.impactAnalysisJson = impactAnalysisJson; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public Instant getCreatedAt() { return createdAt; }
    public String getApprovedBy() { return approvedBy; }
    public void setApprovedBy(String approvedBy) { this.approvedBy = approvedBy; }
    public Instant getApprovedAt() { return approvedAt; }
    public void setApprovedAt(Instant approvedAt) { this.approvedAt = approvedAt; }
}
