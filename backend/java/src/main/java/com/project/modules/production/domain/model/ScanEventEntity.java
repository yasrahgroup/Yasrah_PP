package com.project.modules.production.domain.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.*;

@Entity
@Table(name = "scan_events")
public class ScanEventEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "event_uuid", nullable = false, unique = true, columnDefinition = "uuid")
    private UUID eventUuid;

    @Column(name = "job_card_id", columnDefinition = "uuid")
    private UUID jobCardId;

    @Column(name = "routing_step_id", columnDefinition = "uuid")
    private UUID routingStepId;

    @Column(name = "work_center_id", columnDefinition = "uuid")
    private UUID workCenterId;

    @Column(name = "operator_id", columnDefinition = "uuid")
    private UUID operatorId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private ScanAction action;

    @Column(name = "scanned_at", nullable = false)
    private Instant scannedAt;

    @Column(nullable = false)
    private boolean accepted;

    @Column(columnDefinition = "TEXT")
    private String reason;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "metadata", nullable = false)
    private Map<String, Object> metadata = new HashMap<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "scan_metadata", nullable = false)
    private List<Object> scanMetadata = new ArrayList<>();

    @PrePersist
    void onCreate() {
        if (eventUuid == null) eventUuid = UUID.randomUUID();
        if (scannedAt == null) scannedAt = Instant.now();
        if (metadata == null) metadata = new HashMap<>();
        if (scanMetadata == null) scanMetadata = new ArrayList<>();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public UUID getEventUuid() { return eventUuid; }
    public void setEventUuid(UUID eventUuid) { this.eventUuid = eventUuid; }
    public UUID getJobCardId() { return jobCardId; }
    public void setJobCardId(UUID jobCardId) { this.jobCardId = jobCardId; }
    public UUID getRoutingStepId() { return routingStepId; }
    public void setRoutingStepId(UUID routingStepId) { this.routingStepId = routingStepId; }
    public UUID getWorkCenterId() { return workCenterId; }
    public void setWorkCenterId(UUID workCenterId) { this.workCenterId = workCenterId; }
    public UUID getOperatorId() { return operatorId; }
    public void setOperatorId(UUID operatorId) { this.operatorId = operatorId; }
    public ScanAction getAction() { return action; }
    public void setAction(ScanAction action) { this.action = action; }
    public Instant getScannedAt() { return scannedAt; }
    public void setScannedAt(Instant scannedAt) { this.scannedAt = scannedAt; }
    public boolean isAccepted() { return accepted; }
    public void setAccepted(boolean accepted) { this.accepted = accepted; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public Map<String, Object> getMetadata() { return metadata; }
    public void setMetadata(Map<String, Object> metadata) { this.metadata = metadata; }
    public List<Object> getScanMetadata() { return scanMetadata; }
    public void setScanMetadata(List<Object> scanMetadata) { this.scanMetadata = scanMetadata; }
}
