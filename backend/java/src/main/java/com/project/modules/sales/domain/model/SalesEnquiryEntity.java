package com.project.modules.sales.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "sales_enquiries")
public class SalesEnquiryEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;
    @Column(name = "enquiry_no", nullable = false, length = 40)
    private String enquiryNo;
    @Column(name = "customer_id", nullable = false, columnDefinition = "uuid")
    private UUID customerId;
    @Column(name = "project_id", columnDefinition = "uuid")
    private UUID projectId;
    @Column(name = "crm_enquiry_id", columnDefinition = "uuid")
    private UUID crmEnquiryId;
    @Column(nullable = false, length = 30)
    private String status = "NEW";
    @Column(name = "required_by_date")
    private LocalDate requiredByDate;
    @Column(name = "product_requirements", columnDefinition = "TEXT")
    private String productRequirements;
    @Column(columnDefinition = "TEXT")
    private String notes;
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
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public String getEnquiryNo() { return enquiryNo; }
    public void setEnquiryNo(String enquiryNo) { this.enquiryNo = enquiryNo; }
    public UUID getCustomerId() { return customerId; }
    public void setCustomerId(UUID customerId) { this.customerId = customerId; }
    public UUID getProjectId() { return projectId; }
    public void setProjectId(UUID projectId) { this.projectId = projectId; }
    public UUID getCrmEnquiryId() { return crmEnquiryId; }
    public void setCrmEnquiryId(UUID crmEnquiryId) { this.crmEnquiryId = crmEnquiryId; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public LocalDate getRequiredByDate() { return requiredByDate; }
    public void setRequiredByDate(LocalDate requiredByDate) { this.requiredByDate = requiredByDate; }
    public String getProductRequirements() { return productRequirements; }
    public void setProductRequirements(String productRequirements) { this.productRequirements = productRequirements; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
