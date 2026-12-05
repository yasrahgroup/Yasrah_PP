package com.project.modules.projects.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "project_warranties")
public class ProjectWarrantyEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;
    @Column(name = "warranty_no", nullable = false, length = 40)
    private String warrantyNo;
    @Column(name = "project_id", nullable = false, columnDefinition = "uuid")
    private UUID projectId;
    @Column(name = "customer_id", nullable = false, columnDefinition = "uuid")
    private UUID customerId;
    @Column(name = "warranty_type", nullable = false, length = 60)
    private String warrantyType = "STANDARD";
    @Column(nullable = false, length = 30)
    private String status = "PENDING";
    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;
    @Column(name = "end_date", nullable = false)
    private LocalDate endDate;
    @Column(columnDefinition = "TEXT")
    private String terms;
    @Column(name = "activated_by", length = 160)
    private String activatedBy;
    @Column(name = "activated_at")
    private Instant activatedAt;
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
    public String getWarrantyNo() { return warrantyNo; }
    public void setWarrantyNo(String warrantyNo) { this.warrantyNo = warrantyNo; }
    public UUID getProjectId() { return projectId; }
    public void setProjectId(UUID projectId) { this.projectId = projectId; }
    public UUID getCustomerId() { return customerId; }
    public void setCustomerId(UUID customerId) { this.customerId = customerId; }
    public String getWarrantyType() { return warrantyType; }
    public void setWarrantyType(String warrantyType) { this.warrantyType = warrantyType; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public LocalDate getStartDate() { return startDate; }
    public void setStartDate(LocalDate startDate) { this.startDate = startDate; }
    public LocalDate getEndDate() { return endDate; }
    public void setEndDate(LocalDate endDate) { this.endDate = endDate; }
    public String getTerms() { return terms; }
    public void setTerms(String terms) { this.terms = terms; }
    public String getActivatedBy() { return activatedBy; }
    public void setActivatedBy(String activatedBy) { this.activatedBy = activatedBy; }
    public Instant getActivatedAt() { return activatedAt; }
    public void setActivatedAt(Instant activatedAt) { this.activatedAt = activatedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
