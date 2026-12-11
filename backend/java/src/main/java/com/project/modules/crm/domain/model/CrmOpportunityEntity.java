package com.project.modules.crm.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "crm_opportunities")
public class CrmOpportunityEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;
    @Column(name = "opportunity_no", nullable = false, length = 40)
    private String opportunityNo;
    @Column(name = "customer_id", columnDefinition = "uuid")
    private UUID customerId;
    @Column(name = "lead_id", columnDefinition = "uuid")
    private UUID leadId;
    @Column(nullable = false, length = 220)
    private String name;
    @Column(nullable = false, length = 30)
    private String stage = "QUALIFICATION";
    @Column(nullable = false, precision = 5, scale = 2)
    private BigDecimal probability = BigDecimal.ZERO;
    @Column(name = "expected_value", nullable = false, precision = 14, scale = 2)
    private BigDecimal expectedValue = BigDecimal.ZERO;
    @Column(name = "expected_close_date")
    private LocalDate expectedCloseDate;
    @Column(name = "owner_name", length = 160)
    private String ownerName;
    @Column(name = "project_id", columnDefinition = "uuid")
    private UUID projectId;
    @Column(name = "converted_sales_order_id", columnDefinition = "uuid")
    private UUID convertedSalesOrderId;
    @Column(name = "lost_reason", columnDefinition = "TEXT")
    private String lostReason;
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
    public String getOpportunityNo() { return opportunityNo; }
    public void setOpportunityNo(String opportunityNo) { this.opportunityNo = opportunityNo; }
    public UUID getCustomerId() { return customerId; }
    public void setCustomerId(UUID customerId) { this.customerId = customerId; }
    public UUID getLeadId() { return leadId; }
    public void setLeadId(UUID leadId) { this.leadId = leadId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getStage() { return stage; }
    public void setStage(String stage) { this.stage = stage; }
    public BigDecimal getProbability() { return probability; }
    public void setProbability(BigDecimal probability) { this.probability = probability; }
    public BigDecimal getExpectedValue() { return expectedValue; }
    public void setExpectedValue(BigDecimal expectedValue) { this.expectedValue = expectedValue; }
    public LocalDate getExpectedCloseDate() { return expectedCloseDate; }
    public void setExpectedCloseDate(LocalDate expectedCloseDate) { this.expectedCloseDate = expectedCloseDate; }
    public String getOwnerName() { return ownerName; }
    public void setOwnerName(String ownerName) { this.ownerName = ownerName; }
    public UUID getProjectId() { return projectId; }
    public void setProjectId(UUID projectId) { this.projectId = projectId; }
    public UUID getConvertedSalesOrderId() { return convertedSalesOrderId; }
    public void setConvertedSalesOrderId(UUID convertedSalesOrderId) { this.convertedSalesOrderId = convertedSalesOrderId; }
    public String getLostReason() { return lostReason; }
    public void setLostReason(String lostReason) { this.lostReason = lostReason; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
