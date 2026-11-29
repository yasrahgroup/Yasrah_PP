package com.project.modules.sales.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "sales_order_amendments")
public class SalesOrderAmendmentEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;
    @Column(name = "sales_order_id", nullable = false, columnDefinition = "uuid")
    private UUID salesOrderId;
    @Column(name = "amendment_no", nullable = false)
    private Integer amendmentNo;
    @Column(nullable = false, columnDefinition = "TEXT")
    private String reason;
    @Column(name = "previous_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal previousTotal;
    @Column(name = "new_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal newTotal;
    @Column(name = "amended_by", length = 160)
    private String amendedBy;
    @Column(name = "amended_at", nullable = false)
    private Instant amendedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (tenantId == null) tenantId = TenantContext.currentOrDefault();
        if (amendedAt == null) amendedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getSalesOrderId() { return salesOrderId; }
    public void setSalesOrderId(UUID salesOrderId) { this.salesOrderId = salesOrderId; }
    public Integer getAmendmentNo() { return amendmentNo; }
    public void setAmendmentNo(Integer amendmentNo) { this.amendmentNo = amendmentNo; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public BigDecimal getPreviousTotal() { return previousTotal; }
    public void setPreviousTotal(BigDecimal previousTotal) { this.previousTotal = previousTotal; }
    public BigDecimal getNewTotal() { return newTotal; }
    public void setNewTotal(BigDecimal newTotal) { this.newTotal = newTotal; }
    public String getAmendedBy() { return amendedBy; }
    public void setAmendedBy(String amendedBy) { this.amendedBy = amendedBy; }
    public Instant getAmendedAt() { return amendedAt; }
}
