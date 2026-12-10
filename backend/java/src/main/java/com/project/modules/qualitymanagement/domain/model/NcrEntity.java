package com.project.modules.qualitymanagement.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "ncr_reports")
public class NcrEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "ncr_number", nullable = false, length = 60)
    private String ncrNumber;

    @Column(name = "job_card_id", nullable = false, columnDefinition = "uuid")
    private UUID jobCardId;

    @Column(name = "passport_id", columnDefinition = "uuid")
    private UUID passportId;

    @Column(name = "defect_category_id", columnDefinition = "uuid")
    private UUID defectCategoryId;

    @Column(nullable = false, length = 20)
    private String severity = "MAJOR";

    @Column(name = "root_cause", columnDefinition = "TEXT")
    private String rootCause;

    @Column(name = "containment_action", columnDefinition = "TEXT")
    private String containmentAction;

    @Column(nullable = false, length = 20)
    private String disposition = "REWORK";

    @Column(name = "scrap_quantity_sqm", nullable = false, precision = 12, scale = 3)
    private BigDecimal scrapQuantitySqm = BigDecimal.ZERO;

    @Column(nullable = false, length = 20)
    private String status = "OPEN";

    @Column(name = "assigned_to_user_id", columnDefinition = "uuid")
    private UUID assignedToUserId;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (tenantId == null) tenantId = TenantContext.currentOrDefault();
        if (scrapQuantitySqm == null) scrapQuantitySqm = BigDecimal.ZERO;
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
    public String getNcrNumber() { return ncrNumber; }
    public void setNcrNumber(String ncrNumber) { this.ncrNumber = ncrNumber; }
    public UUID getJobCardId() { return jobCardId; }
    public void setJobCardId(UUID jobCardId) { this.jobCardId = jobCardId; }
    public UUID getPassportId() { return passportId; }
    public void setPassportId(UUID passportId) { this.passportId = passportId; }
    public UUID getDefectCategoryId() { return defectCategoryId; }
    public void setDefectCategoryId(UUID defectCategoryId) { this.defectCategoryId = defectCategoryId; }
    public String getSeverity() { return severity; }
    public void setSeverity(String severity) { this.severity = severity; }
    public String getRootCause() { return rootCause; }
    public void setRootCause(String rootCause) { this.rootCause = rootCause; }
    public String getContainmentAction() { return containmentAction; }
    public void setContainmentAction(String containmentAction) { this.containmentAction = containmentAction; }
    public String getDisposition() { return disposition; }
    public void setDisposition(String disposition) { this.disposition = disposition; }
    public BigDecimal getScrapQuantitySqm() { return scrapQuantitySqm; }
    public void setScrapQuantitySqm(BigDecimal scrapQuantitySqm) { this.scrapQuantitySqm = scrapQuantitySqm; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public UUID getAssignedToUserId() { return assignedToUserId; }
    public void setAssignedToUserId(UUID assignedToUserId) { this.assignedToUserId = assignedToUserId; }
    public Instant getClosedAt() { return closedAt; }
    public void setClosedAt(Instant closedAt) { this.closedAt = closedAt; }
    public Long getVersion() { return version; }
    public void setVersion(Long version) { this.version = version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
