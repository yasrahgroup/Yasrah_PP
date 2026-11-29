package com.project.modules.procurement.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "supplier_quotation_items")
public class SupplierQuotationItemEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "quotation_id", nullable = false)
    private SupplierQuotationEntity quotation;

    @Column(name = "material_code", nullable = false, length = 60)
    private String materialCode;

    @Column(nullable = false, length = 240)
    private String description;

    @Column(name = "unit_of_measure", nullable = false, length = 20)
    private String unitOfMeasure = "SQM";

    @Column(name = "quoted_qty", nullable = false, precision = 12, scale = 3)
    private BigDecimal quotedQty;

    @Column(name = "unit_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal unitPrice;

    @Column(name = "lead_time_days")
    private Integer leadTimeDays;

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
    public SupplierQuotationEntity getQuotation() { return quotation; }
    public void setQuotation(SupplierQuotationEntity quotation) { this.quotation = quotation; }
    public String getMaterialCode() { return materialCode; }
    public void setMaterialCode(String materialCode) { this.materialCode = materialCode; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getUnitOfMeasure() { return unitOfMeasure; }
    public void setUnitOfMeasure(String unitOfMeasure) { this.unitOfMeasure = unitOfMeasure; }
    public BigDecimal getQuotedQty() { return quotedQty; }
    public void setQuotedQty(BigDecimal quotedQty) { this.quotedQty = quotedQty; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public void setUnitPrice(BigDecimal unitPrice) { this.unitPrice = unitPrice; }
    public Integer getLeadTimeDays() { return leadTimeDays; }
    public void setLeadTimeDays(Integer leadTimeDays) { this.leadTimeDays = leadTimeDays; }
    public Integer getLineNumber() { return lineNumber; }
    public void setLineNumber(Integer lineNumber) { this.lineNumber = lineNumber; }
}
