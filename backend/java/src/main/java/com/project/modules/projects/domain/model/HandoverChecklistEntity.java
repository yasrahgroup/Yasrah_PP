package com.project.modules.projects.domain.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "project_handover_checklists")
public class HandoverChecklistEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "project_id", nullable = false, columnDefinition = "uuid")
    private UUID projectId;

    @Column(name = "checklist_no", nullable = false, length = 40)
    private String checklistNo;

    @Column(nullable = false, length = 180)
    private String title;

    @Column(nullable = false, length = 30)
    private String status = "DRAFT";

    @Column(name = "handover_date")
    private LocalDate handoverDate;

    @Column(name = "customer_signoff_name", length = 140)
    private String customerSignoffName;

    @Column(name = "customer_signoff_at")
    private Instant customerSignoffAt;

    @Column(name = "pm_signoff_name", length = 140)
    private String pmSignoffName;

    @Column(name = "pm_signoff_at")
    private Instant pmSignoffAt;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getProjectId() { return projectId; }
    public void setProjectId(UUID projectId) { this.projectId = projectId; }
    public String getChecklistNo() { return checklistNo; }
    public void setChecklistNo(String checklistNo) { this.checklistNo = checklistNo; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public LocalDate getHandoverDate() { return handoverDate; }
    public void setHandoverDate(LocalDate handoverDate) { this.handoverDate = handoverDate; }
    public String getCustomerSignoffName() { return customerSignoffName; }
    public void setCustomerSignoffName(String customerSignoffName) { this.customerSignoffName = customerSignoffName; }
    public Instant getCustomerSignoffAt() { return customerSignoffAt; }
    public void setCustomerSignoffAt(Instant customerSignoffAt) { this.customerSignoffAt = customerSignoffAt; }
    public String getPmSignoffName() { return pmSignoffName; }
    public void setPmSignoffName(String pmSignoffName) { this.pmSignoffName = pmSignoffName; }
    public Instant getPmSignoffAt() { return pmSignoffAt; }
    public void setPmSignoffAt(Instant pmSignoffAt) { this.pmSignoffAt = pmSignoffAt; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
