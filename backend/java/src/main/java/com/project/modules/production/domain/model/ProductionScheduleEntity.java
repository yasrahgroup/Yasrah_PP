package com.project.modules.production.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "production_schedules")
public class ProductionScheduleEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;
    @Column(name = "production_order_id", columnDefinition = "uuid")
    private UUID productionOrderId;
    @Column(name = "job_card_id", columnDefinition = "uuid")
    private UUID jobCardId;
    @Column(name = "work_center_id", columnDefinition = "uuid")
    private UUID workCenterId;
    @Column(name = "machine_id", columnDefinition = "uuid")
    private UUID machineId;
    @Column(name = "scheduled_start", nullable = false)
    private Instant scheduledStart;
    @Column(name = "scheduled_end", nullable = false)
    private Instant scheduledEnd;
    @Column(nullable = false, length = 20)
    private String priority = "NORMAL";
    @Column(nullable = false, length = 30)
    private String status = "SCHEDULED";
    @Column(columnDefinition = "TEXT")
    private String notes;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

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
    public UUID getProductionOrderId() { return productionOrderId; }
    public void setProductionOrderId(UUID productionOrderId) { this.productionOrderId = productionOrderId; }
    public UUID getJobCardId() { return jobCardId; }
    public void setJobCardId(UUID jobCardId) { this.jobCardId = jobCardId; }
    public UUID getWorkCenterId() { return workCenterId; }
    public void setWorkCenterId(UUID workCenterId) { this.workCenterId = workCenterId; }
    public UUID getMachineId() { return machineId; }
    public void setMachineId(UUID machineId) { this.machineId = machineId; }
    public Instant getScheduledStart() { return scheduledStart; }
    public void setScheduledStart(Instant scheduledStart) { this.scheduledStart = scheduledStart; }
    public Instant getScheduledEnd() { return scheduledEnd; }
    public void setScheduledEnd(Instant scheduledEnd) { this.scheduledEnd = scheduledEnd; }
    public String getPriority() { return priority; }
    public void setPriority(String priority) { this.priority = priority; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Instant getCreatedAt() { return createdAt; }
}
