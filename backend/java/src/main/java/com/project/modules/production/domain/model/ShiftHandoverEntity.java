package com.project.modules.production.domain.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "shift_handovers")
public class ShiftHandoverEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "shift_date", nullable = false)
    private LocalDate shiftDate;

    @Column(name = "shift_name", nullable = false, length = 80)
    private String shiftName;

    @Column(name = "from_shift", nullable = false, length = 80)
    private String fromShift;

    @Column(name = "to_shift", nullable = false, length = 80)
    private String toShift;

    @Column(name = "work_center_id", columnDefinition = "uuid")
    private UUID workCenterId;

    @Column(name = "outgoing_notes", nullable = false, columnDefinition = "TEXT")
    private String outgoingNotes;

    @Column(name = "incoming_notes", nullable = false, columnDefinition = "TEXT")
    private String incomingNotes;

    @Column(name = "open_issues", nullable = false, columnDefinition = "TEXT")
    private String openIssues;

    @Column(name = "safety_notes", nullable = false, columnDefinition = "TEXT")
    private String safetyNotes;

    @Column(name = "handed_over_by", nullable = false, length = 80)
    private String handedOverBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (createdAt == null) createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public LocalDate getShiftDate() { return shiftDate; }
    public void setShiftDate(LocalDate shiftDate) { this.shiftDate = shiftDate; }
    public String getShiftName() { return shiftName; }
    public void setShiftName(String shiftName) { this.shiftName = shiftName; }
    public String getFromShift() { return fromShift; }
    public void setFromShift(String fromShift) { this.fromShift = fromShift; }
    public String getToShift() { return toShift; }
    public void setToShift(String toShift) { this.toShift = toShift; }
    public UUID getWorkCenterId() { return workCenterId; }
    public void setWorkCenterId(UUID workCenterId) { this.workCenterId = workCenterId; }
    public String getOutgoingNotes() { return outgoingNotes; }
    public void setOutgoingNotes(String outgoingNotes) { this.outgoingNotes = outgoingNotes; }
    public String getIncomingNotes() { return incomingNotes; }
    public void setIncomingNotes(String incomingNotes) { this.incomingNotes = incomingNotes; }
    public String getOpenIssues() { return openIssues; }
    public void setOpenIssues(String openIssues) { this.openIssues = openIssues; }
    public String getSafetyNotes() { return safetyNotes; }
    public void setSafetyNotes(String safetyNotes) { this.safetyNotes = safetyNotes; }
    public String getHandedOverBy() { return handedOverBy; }
    public void setHandedOverBy(String handedOverBy) { this.handedOverBy = handedOverBy; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
