package com.project.modules.estimation.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "estimation_records")
public class EstimationRecordEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;
    @Column(name = "estimation_no", nullable = false, length = 40)
    private String estimationNo;
    @Column(name = "customer_id", nullable = false, columnDefinition = "uuid")
    private UUID customerId;
    @Column(name = "project_id", columnDefinition = "uuid")
    private UUID projectId;
    @Column(name = "survey_id", columnDefinition = "uuid")
    private UUID surveyId;
    @Column(nullable = false, length = 30)
    private String status = "DRAFT";
    @Column(name = "currency_code", nullable = false, length = 10)
    private String currencyCode = "AED";
    @Column(name = "total_area_m2", nullable = false, precision = 12, scale = 4)
    private BigDecimal totalAreaM2 = BigDecimal.ZERO;
    @Column(name = "total_area_sqft", nullable = false, precision = 12, scale = 4)
    private BigDecimal totalAreaSqft = BigDecimal.ZERO;
    @Column(name = "sheet_width_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal sheetWidthMm = new BigDecimal("3210");
    @Column(name = "sheet_height_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal sheetHeightMm = new BigDecimal("2250");
    @Column(name = "wastage_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal wastagePercent = new BigDecimal("8.00");
    @Column(name = "yield_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal yieldPercent = new BigDecimal("92.00");
    @Column(name = "material_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal materialCost = BigDecimal.ZERO;
    @Column(name = "labor_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal laborCost = BigDecimal.ZERO;
    @Column(name = "processing_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal processingCost = BigDecimal.ZERO;
    @Column(name = "tempering_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal temperingCost = BigDecimal.ZERO;
    @Column(name = "lamination_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal laminationCost = BigDecimal.ZERO;
    @Column(name = "igu_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal iguCost = BigDecimal.ZERO;
    @Column(name = "packing_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal packingCost = BigDecimal.ZERO;
    @Column(name = "transport_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal transportCost = BigDecimal.ZERO;
    @Column(name = "installation_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal installationCost = BigDecimal.ZERO;
    @Column(name = "overhead_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal overheadCost = BigDecimal.ZERO;
    @Column(name = "margin_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal marginPercent = new BigDecimal("20.00");
    @Column(name = "discount_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal discountPercent = BigDecimal.ZERO;
    @Column(name = "tax_code", nullable = false, length = 40)
    private String taxCode = "VAT_5";
    @Column(name = "tax_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal taxPercent = new BigDecimal("5.00");
    @Column(name = "tax_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal taxAmount = BigDecimal.ZERO;
    @Column(name = "final_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal finalAmount = BigDecimal.ZERO;
    @Column(name = "formula_config_json", columnDefinition = "TEXT")
    private String formulaConfigJson;
    @Column(columnDefinition = "TEXT")
    private String notes;
    @Column(name = "created_by", length = 160)
    private String createdBy;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (id == null)
            id = UUID.randomUUID();
        if (tenantId == null)
            tenantId = TenantContext.currentOrDefault();
        Instant now = Instant.now();
        if (createdAt == null)
            createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public UUID getTenantId() {
        return tenantId;
    }

    public void setTenantId(UUID tenantId) {
        this.tenantId = tenantId;
    }

    public String getEstimationNo() {
        return estimationNo;
    }

    public void setEstimationNo(String estimationNo) {
        this.estimationNo = estimationNo;
    }

    public UUID getCustomerId() {
        return customerId;
    }

    public void setCustomerId(UUID customerId) {
        this.customerId = customerId;
    }

    public UUID getProjectId() {
        return projectId;
    }

    public void setProjectId(UUID projectId) {
        this.projectId = projectId;
    }

    public UUID getSurveyId() {
        return surveyId;
    }

    public void setSurveyId(UUID surveyId) {
        this.surveyId = surveyId;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getCurrencyCode() {
        return currencyCode;
    }

    public void setCurrencyCode(String currencyCode) {
        this.currencyCode = currencyCode;
    }

    public BigDecimal getTotalAreaM2() {
        return totalAreaM2;
    }

    public void setTotalAreaM2(BigDecimal totalAreaM2) {
        this.totalAreaM2 = totalAreaM2;
    }

    public BigDecimal getTotalAreaSqft() {
        return totalAreaSqft;
    }

    public void setTotalAreaSqft(BigDecimal totalAreaSqft) {
        this.totalAreaSqft = totalAreaSqft;
    }

    public BigDecimal getSheetWidthMm() {
        return sheetWidthMm;
    }

    public void setSheetWidthMm(BigDecimal sheetWidthMm) {
        this.sheetWidthMm = sheetWidthMm;
    }

    public BigDecimal getSheetHeightMm() {
        return sheetHeightMm;
    }

    public void setSheetHeightMm(BigDecimal sheetHeightMm) {
        this.sheetHeightMm = sheetHeightMm;
    }

    public BigDecimal getWastagePercent() {
        return wastagePercent;
    }

    public void setWastagePercent(BigDecimal wastagePercent) {
        this.wastagePercent = wastagePercent;
    }

    public BigDecimal getYieldPercent() {
        return yieldPercent;
    }

    public void setYieldPercent(BigDecimal yieldPercent) {
        this.yieldPercent = yieldPercent;
    }

    public BigDecimal getMaterialCost() {
        return materialCost;
    }

    public void setMaterialCost(BigDecimal materialCost) {
        this.materialCost = materialCost;
    }

    public BigDecimal getLaborCost() {
        return laborCost;
    }

    public void setLaborCost(BigDecimal laborCost) {
        this.laborCost = laborCost;
    }

    public BigDecimal getProcessingCost() {
        return processingCost;
    }

    public void setProcessingCost(BigDecimal processingCost) {
        this.processingCost = processingCost;
    }

    public BigDecimal getTemperingCost() {
        return temperingCost;
    }

    public void setTemperingCost(BigDecimal temperingCost) {
        this.temperingCost = temperingCost;
    }

    public BigDecimal getLaminationCost() {
        return laminationCost;
    }

    public void setLaminationCost(BigDecimal laminationCost) {
        this.laminationCost = laminationCost;
    }

    public BigDecimal getIguCost() {
        return iguCost;
    }

    public void setIguCost(BigDecimal iguCost) {
        this.iguCost = iguCost;
    }

    public BigDecimal getPackingCost() {
        return packingCost;
    }

    public void setPackingCost(BigDecimal packingCost) {
        this.packingCost = packingCost;
    }

    public BigDecimal getTransportCost() {
        return transportCost;
    }

    public void setTransportCost(BigDecimal transportCost) {
        this.transportCost = transportCost;
    }

    public BigDecimal getInstallationCost() {
        return installationCost;
    }

    public void setInstallationCost(BigDecimal installationCost) {
        this.installationCost = installationCost;
    }

    public BigDecimal getOverheadCost() {
        return overheadCost;
    }

    public void setOverheadCost(BigDecimal overheadCost) {
        this.overheadCost = overheadCost;
    }

    public BigDecimal getMarginPercent() {
        return marginPercent;
    }

    public void setMarginPercent(BigDecimal marginPercent) {
        this.marginPercent = marginPercent;
    }

    public BigDecimal getDiscountPercent() {
        return discountPercent;
    }

    public void setDiscountPercent(BigDecimal discountPercent) {
        this.discountPercent = discountPercent;
    }

    public String getTaxCode() {
        return taxCode;
    }

    public void setTaxCode(String taxCode) {
        this.taxCode = taxCode;
    }

    public BigDecimal getTaxPercent() {
        return taxPercent;
    }

    public void setTaxPercent(BigDecimal taxPercent) {
        this.taxPercent = taxPercent;
    }

    public BigDecimal getTaxAmount() {
        return taxAmount;
    }

    public void setTaxAmount(BigDecimal taxAmount) {
        this.taxAmount = taxAmount;
    }

    public BigDecimal getFinalAmount() {
        return finalAmount;
    }

    public void setFinalAmount(BigDecimal finalAmount) {
        this.finalAmount = finalAmount;
    }

    public String getFormulaConfigJson() {
        return formulaConfigJson;
    }

    public void setFormulaConfigJson(String formulaConfigJson) {
        this.formulaConfigJson = formulaConfigJson;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public String getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(String createdBy) {
        this.createdBy = createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
