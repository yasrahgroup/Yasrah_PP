package com.project.modules.procurement.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
    name = "incoming_inspections",
    uniqueConstraints = @UniqueConstraint(name = "uq_incoming_inspections_tenant_number", columnNames = {"tenant_id", "inspection_number"})
)
public class IncomingInspectionEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "inspection_number", nullable = false, length = 40)
    private String inspectionNumber;

    @Column(name = "grn_id", nullable = false)
    private UUID grnId;

    @Column(name = "grn_item_id", nullable = false)
    private UUID grnItemId;

    @Column(name = "inspected_by", nullable = false)
    private UUID inspectedBy;

    @Column(name = "inspected_at", nullable = false)
    private Instant inspectedAt = Instant.now();

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InspectionStatus status = InspectionStatus.PENDING;

    @Column(name = "sampled_qty", nullable = false, precision = 12, scale = 3)
    private BigDecimal sampledQty;

    @Column(name = "passed_qty", nullable = false, precision = 12, scale = 3)
    private BigDecimal passedQty = BigDecimal.ZERO;

    @Column(name = "failed_qty", nullable = false, precision = 12, scale = 3)
    private BigDecimal failedQty = BigDecimal.ZERO;

    @Column(name = "defect_codes", columnDefinition = "TEXT")
    private String defectCodes;

    @Column(columnDefinition = "TEXT")
    private String remarks;

    @Column(name = "requires_rework", nullable = false)
    private Boolean requiresRework = false;

    @Version
    @Column(nullable = false)
    private Integer version = 1;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (tenantId == null) {
            tenantId = TenantContext.currentOrDefault();
        }
        Instant now = Instant.now();
        createdAt = now;
        updatedAt = now;
        if (inspectedAt == null) inspectedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public String getInspectionNumber() { return inspectionNumber; }
    public void setInspectionNumber(String inspectionNumber) { this.inspectionNumber = inspectionNumber; }
    public UUID getGrnId() { return grnId; }
    public void setGrnId(UUID grnId) { this.grnId = grnId; }
    public UUID getGrnItemId() { return grnItemId; }
    public void setGrnItemId(UUID grnItemId) { this.grnItemId = grnItemId; }
    public UUID getInspectedBy() { return inspectedBy; }
    public void setInspectedBy(UUID inspectedBy) { this.inspectedBy = inspectedBy; }
    public Instant getInspectedAt() { return inspectedAt; }
    public void setInspectedAt(Instant inspectedAt) { this.inspectedAt = inspectedAt; }
    public InspectionStatus getStatus() { return status; }
    public void setStatus(InspectionStatus status) { this.status = status; }
    public BigDecimal getSampledQty() { return sampledQty; }
    public void setSampledQty(BigDecimal sampledQty) { this.sampledQty = sampledQty; }
    public BigDecimal getPassedQty() { return passedQty; }
    public void setPassedQty(BigDecimal passedQty) { this.passedQty = passedQty; }
    public BigDecimal getFailedQty() { return failedQty; }
    public void setFailedQty(BigDecimal failedQty) { this.failedQty = failedQty; }
    public String getDefectCodes() { return defectCodes; }
    public void setDefectCodes(String defectCodes) { this.defectCodes = defectCodes; }
    public String getRemarks() { return remarks; }
    public void setRemarks(String remarks) { this.remarks = remarks; }
    public Boolean getRequiresRework() { return requiresRework; }
    public void setRequiresRework(Boolean requiresRework) { this.requiresRework = requiresRework; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
