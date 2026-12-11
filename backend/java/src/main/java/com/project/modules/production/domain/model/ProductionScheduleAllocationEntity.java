package com.project.modules.production.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "production_schedule_allocations")
public class ProductionScheduleAllocationEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "job_card_id", nullable = false, columnDefinition = "uuid")
    private UUID jobCardId;

    @Column(name = "routing_step_id", columnDefinition = "uuid")
    private UUID routingStepId;

    @Column(name = "machine_id", columnDefinition = "uuid")
    private UUID machineId;

    @Column(name = "work_center_id", columnDefinition = "uuid")
    private UUID workCenterId;

    @Column(name = "shift_calendar_id", columnDefinition = "uuid")
    private UUID shiftCalendarId;

    @Column(name = "furnace_batch_id", columnDefinition = "uuid")
    private UUID furnaceBatchId;

    @Column(name = "scheduled_start", nullable = false)
    private Instant scheduledStart;

    @Column(name = "scheduled_end", nullable = false)
    private Instant scheduledEnd;

    @Column(name = "estimated_minutes", nullable = false)
    private Integer estimatedMinutes = 60;

    @Column(name = "priority_score", nullable = false)
    private Integer priorityScore = 50;

    @Column(nullable = false, length = 30)
    private String status = "ALLOCATED";

    @Column(name = "bottleneck_flagged", nullable = false)
    private boolean bottleneckFlagged = false;

    @Column(name = "allocated_operator_id", columnDefinition = "uuid")
    private UUID allocatedOperatorId;

    @Column(name = "allocated_area_sqm", nullable = false, precision = 12, scale = 3)
    private BigDecimal allocatedAreaSqm = BigDecimal.ZERO;

    @Column(name = "reschedule_reason", columnDefinition = "TEXT")
    private String rescheduleReason;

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
    public UUID getJobCardId() { return jobCardId; }
    public void setJobCardId(UUID jobCardId) { this.jobCardId = jobCardId; }
    public UUID getRoutingStepId() { return routingStepId; }
    public void setRoutingStepId(UUID routingStepId) { this.routingStepId = routingStepId; }
    public UUID getMachineId() { return machineId; }
    public void setMachineId(UUID machineId) { this.machineId = machineId; }
    public UUID getWorkCenterId() { return workCenterId; }
    public void setWorkCenterId(UUID workCenterId) { this.workCenterId = workCenterId; }
    public UUID getShiftCalendarId() { return shiftCalendarId; }
    public void setShiftCalendarId(UUID shiftCalendarId) { this.shiftCalendarId = shiftCalendarId; }
    public UUID getFurnaceBatchId() { return furnaceBatchId; }
    public void setFurnaceBatchId(UUID furnaceBatchId) { this.furnaceBatchId = furnaceBatchId; }
    public Instant getScheduledStart() { return scheduledStart; }
    public void setScheduledStart(Instant scheduledStart) { this.scheduledStart = scheduledStart; }
    public Instant getScheduledEnd() { return scheduledEnd; }
    public void setScheduledEnd(Instant scheduledEnd) { this.scheduledEnd = scheduledEnd; }
    public Integer getEstimatedMinutes() { return estimatedMinutes; }
    public void setEstimatedMinutes(Integer estimatedMinutes) { this.estimatedMinutes = estimatedMinutes; }
    public Integer getPriorityScore() { return priorityScore; }
    public void setPriorityScore(Integer priorityScore) { this.priorityScore = priorityScore; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public boolean isBottleneckFlagged() { return bottleneckFlagged; }
    public void setBottleneckFlagged(boolean bottleneckFlagged) { this.bottleneckFlagged = bottleneckFlagged; }
    public UUID getAllocatedOperatorId() { return allocatedOperatorId; }
    public void setAllocatedOperatorId(UUID allocatedOperatorId) { this.allocatedOperatorId = allocatedOperatorId; }
    public BigDecimal getAllocatedAreaSqm() { return allocatedAreaSqm; }
    public void setAllocatedAreaSqm(BigDecimal allocatedAreaSqm) { this.allocatedAreaSqm = allocatedAreaSqm; }
    public String getRescheduleReason() { return rescheduleReason; }
    public void setRescheduleReason(String rescheduleReason) { this.rescheduleReason = rescheduleReason; }
    public Long getVersion() { return version; }
    public void setVersion(Long version) { this.version = version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
