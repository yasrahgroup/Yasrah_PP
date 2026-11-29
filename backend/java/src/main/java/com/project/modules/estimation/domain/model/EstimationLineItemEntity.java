package com.project.modules.estimation.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "estimation_line_items")
public class EstimationLineItemEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "estimation_id", nullable = false)
    private EstimationEntity estimation;

    @Column(name = "line_number", nullable = false)
    private Integer lineNumber = 0;

    @Column(nullable = false, length = 240)
    private String description;

    @Column(name = "product_variant", length = 80)
    private String productVariant;

    @Column(name = "quantity", nullable = false)
    private Integer quantity = 1;

    @Column(name = "width_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal widthMm = BigDecimal.ZERO;

    @Column(name = "height_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal heightMm = BigDecimal.ZERO;

    @Column(name = "thickness_mm", precision = 6, scale = 2)
    private BigDecimal thicknessMm;

    @Column(name = "glass_type", length = 40)
    private String glassType;

    @Enumerated(EnumType.STRING)
    @Column(name = "unit", nullable = false)
    private EstimationUnit unit = EstimationUnit.UNIT;

    @Column(name = "unit_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal unitPrice = BigDecimal.ZERO;

    @Column(name = "area_m2", nullable = false, precision = 12, scale = 3)
    private BigDecimal areaM2 = BigDecimal.ZERO;

    @Column(name = "waste_factor", precision = 5, scale = 2)
    private BigDecimal wasteFactor = BigDecimal.valueOf(0.05);

    @Column(name = "waste_qty", precision = 12, scale = 3)
    private BigDecimal wasteQty = BigDecimal.ZERO;

    @Column(name = "labor_cost", precision = 12, scale = 2)
    private BigDecimal laborCost = BigDecimal.ZERO;

    @Column(name = "processing_cost", precision = 12, scale = 2)
    private BigDecimal processingCost = BigDecimal.ZERO;

    @Column(name = "tempering_cost", precision = 12, scale = 2)
    private BigDecimal temperingCost = BigDecimal.ZERO;

    @Column(name = "lamination_cost", precision = 12, scale = 2)
    private BigDecimal laminationCost = BigDecimal.ZERO;

    @Column(name = "igu_cost", precision = 12, scale = 2)
    private BigDecimal iguCost = BigDecimal.ZERO;

    @Column(name = "packing_cost", precision = 12, scale = 2)
    private BigDecimal packingCost = BigDecimal.ZERO;

    @Column(name = "transport_cost", precision = 12, scale = 2)
    private BigDecimal transportCost = BigDecimal.ZERO;

    @Column(name = "installation_cost", precision = 12, scale = 2)
    private BigDecimal installationCost = BigDecimal.ZERO;

    @Column(name = "overhead", precision = 12, scale = 2)
    private BigDecimal overhead = BigDecimal.ZERO;

    @Column(name = "discount_percent", precision = 5, scale = 2)
    private BigDecimal discountPercent = BigDecimal.ZERO;

    @Column(name = "discount_amount", precision = 12, scale = 2)
    private BigDecimal discountAmount = BigDecimal.ZERO;

    @Column(name = "subtotal", precision = 12, scale = 2)
    private BigDecimal subtotal = BigDecimal.ZERO;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PrePersist
    void onCreate() {
        if (tenantId == null) {
            tenantId = TenantContext.currentOrDefault();
        }
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    // Calculated methods
    public BigDecimal calculateArea() {
        if (widthMm != null && heightMm != null && quantity != null) {
            return widthMm.multiply(heightMm).multiply(BigDecimal.valueOf(quantity))
                    .divide(BigDecimal.valueOf(1_000_000), 3, RoundingMode.HALF_UP);
        }
        return areaM2;
    }

    public BigDecimal calculateWasteQty() {
        if (areaM2 != null && wasteFactor != null) {
            return areaM2.multiply(wasteFactor);
        }
        if (calculateArea() != null && wasteFactor != null) {
            return calculateArea().multiply(wasteFactor);
        }
        return wasteQty;
    }

    public BigDecimal calculateSubtotal() {
        BigDecimal base = unitPrice != null ? unitPrice.multiply(BigDecimal.valueOf(quantity != null ? quantity : 1)) : BigDecimal.ZERO;
        BigDecimal labor = laborCost != null ? laborCost : BigDecimal.ZERO;
        BigDecimal processing = processingCost != null ? processingCost : BigDecimal.ZERO;
        BigDecimal tempering = temperingCost != null ? temperingCost : BigDecimal.ZERO;
        BigDecimal lamination = laminationCost != null ? laminationCost : BigDecimal.ZERO;
        BigDecimal igu = iguCost != null ? iguCost : BigDecimal.ZERO;
        BigDecimal packing = packingCost != null ? packingCost : BigDecimal.ZERO;
        BigDecimal transport = transportCost != null ? transportCost : BigDecimal.ZERO;
        BigDecimal installation = installationCost != null ? installationCost : BigDecimal.ZERO;
        BigDecimal overheadVal = overhead != null ? overhead : BigDecimal.ZERO;

        BigDecimal subtotal = base.add(labor).add(processing).add(tempering)
                .add(lamination).add(igu).add(packing).add(transport).add(installation).add(overheadVal);

        this.subtotal = subtotal;
        return subtotal;
    }

    public BigDecimal calculateDiscountAmount() {
        if (discountPercent != null && discountPercent.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal subtotalVal = (subtotal != null ? subtotal : calculateSubtotal());
            return subtotalVal.multiply(discountPercent.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP));
        }
        return discountAmount != null && discountAmount.compareTo(BigDecimal.ZERO) > 0 ? discountAmount : BigDecimal.ZERO;
    }

    public BigDecimal calculateTaxAmount(BigDecimal taxPercent) {
        BigDecimal subtotalVal = (subtotal != null ? subtotal : calculateSubtotal());
        BigDecimal taxRate = taxPercent != null ? taxPercent : BigDecimal.ZERO;
        return subtotalVal.multiply(taxRate.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP));
    }

    public BigDecimal calculateFinalAmount(BigDecimal taxPercent) {
        BigDecimal subtotalVal = (subtotal != null ? subtotal : calculateSubtotal());
        BigDecimal discount = calculateDiscountAmount();
        BigDecimal afterDiscount = subtotalVal.subtract(discount);
        BigDecimal tax = calculateTaxAmount(taxPercent);
        return afterDiscount.add(tax);
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public EstimationEntity getEstimation() { return estimation; }
    public void setEstimation(EstimationEntity estimation) { this.estimation = estimation; }
    public Integer getLineNumber() { return lineNumber; }
    public void setLineNumber(Integer lineNumber) { this.lineNumber = lineNumber; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getProductVariant() { return productVariant; }
    public void setProductVariant(String productVariant) { this.productVariant = productVariant; }
    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public BigDecimal getWidthMm() { return widthMm; }
    public void setWidthMm(BigDecimal widthMm) { this.widthMm = widthMm; }
    public BigDecimal getHeightMm() { return heightMm; }
    public void setHeightMm(BigDecimal heightMm) { this.heightMm = heightMm; }
    public BigDecimal getThicknessMm() { return thicknessMm; }
    public void setThicknessMm(BigDecimal thicknessMm) { this.thicknessMm = thicknessMm; }
    public String getGlassType() { return glassType; }
    public void setGlassType(String glassType) { this.glassType = glassType; }
    public EstimationUnit getUnit() { return unit; }
    public void setUnit(EstimationUnit unit) { this.unit = unit; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public void setUnitPrice(BigDecimal unitPrice) { this.unitPrice = unitPrice; }
    public BigDecimal getAreaM2() { return areaM2; }
    public void setAreaM2(BigDecimal areaM2) { this.areaM2 = areaM2; }
    public BigDecimal getWasteFactor() { return wasteFactor; }
    public void setWasteFactor(BigDecimal wasteFactor) { this.wasteFactor = wasteFactor; }
    public BigDecimal getWasteQty() { return wasteQty; }
    public void setWasteQty(BigDecimal wasteQty) { this.wasteQty = wasteQty; }
    public BigDecimal getLaborCost() { return laborCost; }
    public void setLaborCost(BigDecimal laborCost) { this.laborCost = laborCost; }
    public BigDecimal getProcessingCost() { return processingCost; }
    public void setProcessingCost(BigDecimal processingCost) { this.processingCost = processingCost; }
    public BigDecimal getTemperingCost() { return temperingCost; }
    public void setTemperingCost(BigDecimal temperingCost) { this.temperingCost = temperingCost; }
    public BigDecimal getLaminationCost() { return laminationCost; }
    public void setLaminationCost(BigDecimal laminationCost) { this.laminationCost = laminationCost; }
    public BigDecimal getIguCost() { return iguCost; }
    public void setIguCost(BigDecimal iguCost) { this.iguCost = iguCost; }
    public BigDecimal getPackingCost() { return packingCost; }
    public void setPackingCost(BigDecimal packingCost) { this.packingCost = packingCost; }
    public BigDecimal getTransportCost() { return transportCost; }
    public void setTransportCost(BigDecimal transportCost) { this.transportCost = transportCost; }
    public BigDecimal getInstallationCost() { return installationCost; }
    public void setInstallationCost(BigDecimal installationCost) { this.installationCost = installationCost; }
    public BigDecimal getOverhead() { return overhead; }
    public void setOverhead(BigDecimal overhead) { this.overhead = overhead; }
    public BigDecimal getDiscountPercent() { return discountPercent; }
    public void setDiscountPercent(BigDecimal discountPercent) { this.discountPercent = discountPercent; }
    public BigDecimal getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(BigDecimal discountAmount) { this.discountAmount = discountAmount; }
    public BigDecimal getSubtotal() { return subtotal; }
    public void setSubtotal(BigDecimal subtotal) { this.subtotal = subtotal; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
