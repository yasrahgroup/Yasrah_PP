package com.project.modules.finance.domain.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "vat_returns")
public class VatReturnEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "return_no", nullable = false, length = 50)
    private String returnNo;

    @Column(name = "period_from", nullable = false)
    private LocalDate periodFrom;

    @Column(name = "period_to", nullable = false)
    private LocalDate periodTo;

    @Column(name = "country_code", nullable = false, length = 10)
    private String countryCode = "AE";

    @Column(name = "tax_code", nullable = false, length = 40)
    private String taxCode = "VAT_5";

    @Column(name = "total_sales", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalSales = BigDecimal.ZERO;

    @Column(name = "output_vat", nullable = false, precision = 14, scale = 2)
    private BigDecimal outputVat = BigDecimal.ZERO;

    @Column(name = "total_purchases", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalPurchases = BigDecimal.ZERO;

    @Column(name = "input_vat", nullable = false, precision = 14, scale = 2)
    private BigDecimal inputVat = BigDecimal.ZERO;

    @Column(name = "net_vat_payable", nullable = false, precision = 14, scale = 2)
    private BigDecimal netVatPayable = BigDecimal.ZERO;

    @Column(nullable = false, length = 20)
    private String status = "FILED";

    @Column(name = "filed_at")
    private Instant filedAt;

    @Column(name = "created_by", columnDefinition = "uuid")
    private UUID createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (id == null)
            id = UUID.randomUUID();
        if (createdAt == null)
            createdAt = Instant.now();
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

    public String getReturnNo() {
        return returnNo;
    }

    public void setReturnNo(String returnNo) {
        this.returnNo = returnNo;
    }

    public LocalDate getPeriodFrom() {
        return periodFrom;
    }

    public void setPeriodFrom(LocalDate periodFrom) {
        this.periodFrom = periodFrom;
    }

    public LocalDate getPeriodTo() {
        return periodTo;
    }

    public void setPeriodTo(LocalDate periodTo) {
        this.periodTo = periodTo;
    }

    public String getCountryCode() {
        return countryCode;
    }

    public void setCountryCode(String countryCode) {
        this.countryCode = countryCode;
    }

    public String getTaxCode() {
        return taxCode;
    }

    public void setTaxCode(String taxCode) {
        this.taxCode = taxCode;
    }

    public BigDecimal getTotalSales() {
        return totalSales;
    }

    public void setTotalSales(BigDecimal totalSales) {
        this.totalSales = totalSales;
    }

    public BigDecimal getOutputVat() {
        return outputVat;
    }

    public void setOutputVat(BigDecimal outputVat) {
        this.outputVat = outputVat;
    }

    public BigDecimal getTotalPurchases() {
        return totalPurchases;
    }

    public void setTotalPurchases(BigDecimal totalPurchases) {
        this.totalPurchases = totalPurchases;
    }

    public BigDecimal getInputVat() {
        return inputVat;
    }

    public void setInputVat(BigDecimal inputVat) {
        this.inputVat = inputVat;
    }

    public BigDecimal getNetVatPayable() {
        return netVatPayable;
    }

    public void setNetVatPayable(BigDecimal netVatPayable) {
        this.netVatPayable = netVatPayable;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public Instant getFiledAt() {
        return filedAt;
    }

    public void setFiledAt(Instant filedAt) {
        this.filedAt = filedAt;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(UUID createdBy) {
        this.createdBy = createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }
}
