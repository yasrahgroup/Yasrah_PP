package com.project.modules.procurement.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "purchase_requisition_items")
public class PurchaseRequisitionItemEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "requisition_id", nullable = false)
    private PurchaseRequisitionEntity requisition;

    @Column(name = "material_code", nullable = false, length = 60)
    private String materialCode;

    @Column(nullable = false, length = 240)
    private String description;

    @Column(name = "unit_of_measure", nullable = false, length = 20)
    private String unitOfMeasure = "SQM";

    @Column(name = "requested_qty", nullable = false, precision = 12, scale = 3)
    private BigDecimal requestedQty;

    @Column(name = "estimated_unit_price", precision = 12, scale = 2)
    private BigDecimal estimatedUnitPrice;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "line_number", nullable = false)
    private Integer lineNumber = 0;

    @PrePersist
    void onCreate() {
        if (tenantId == null) {
            tenantId = TenantContext.currentOrDefault();
        }
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public PurchaseRequisitionEntity getRequisition() { return requisition; }
    public void setRequisition(PurchaseRequisitionEntity requisition) { this.requisition = requisition; }
    public String getMaterialCode() { return materialCode; }
    public void setMaterialCode(String materialCode) { this.materialCode = materialCode; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getUnitOfMeasure() { return unitOfMeasure; }
    public void setUnitOfMeasure(String unitOfMeasure) { this.unitOfMeasure = unitOfMeasure; }
    public BigDecimal getRequestedQty() { return requestedQty; }
    public void setRequestedQty(BigDecimal requestedQty) { this.requestedQty = requestedQty; }
    public BigDecimal getEstimatedUnitPrice() { return estimatedUnitPrice; }
    public void setEstimatedUnitPrice(BigDecimal estimatedUnitPrice) { this.estimatedUnitPrice = estimatedUnitPrice; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Integer getLineNumber() { return lineNumber; }
    public void setLineNumber(Integer lineNumber) { this.lineNumber = lineNumber; }
}
