package com.project.modules.subscriptionmanagement.domain.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "subscription_refunds")
public class SubscriptionRefundEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "payment_id", nullable = false, columnDefinition = "uuid")
    private UUID paymentId;

    @Column(name = "invoice_id", columnDefinition = "uuid")
    private UUID invoiceId;

    @Column(name = "refund_ref", nullable = false, unique = true, length = 80)
    private String refundRef;

    @Column(nullable = false, length = 40)
    private String gateway;

    @Column(name = "gateway_refund_ref", length = 160)
    private String gatewayRefundRef;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal amount;

    @Column(nullable = false, length = 10)
    private String currency = "AED";

    @Column(nullable = false, length = 25)
    private String status = "COMPLETED";

    @Column(length = 500)
    private String reason;

    @Column(name = "initiated_by", columnDefinition = "uuid")
    private UUID initiatedBy;

    @Column(name = "initiated_by_username", length = 120)
    private String initiatedByUsername;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (createdAt == null) createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getPaymentId() { return paymentId; }
    public void setPaymentId(UUID paymentId) { this.paymentId = paymentId; }
    public UUID getInvoiceId() { return invoiceId; }
    public void setInvoiceId(UUID invoiceId) { this.invoiceId = invoiceId; }
    public String getRefundRef() { return refundRef; }
    public void setRefundRef(String refundRef) { this.refundRef = refundRef; }
    public String getGateway() { return gateway; }
    public void setGateway(String gateway) { this.gateway = gateway; }
    public String getGatewayRefundRef() { return gatewayRefundRef; }
    public void setGatewayRefundRef(String gatewayRefundRef) { this.gatewayRefundRef = gatewayRefundRef; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public UUID getInitiatedBy() { return initiatedBy; }
    public void setInitiatedBy(UUID initiatedBy) { this.initiatedBy = initiatedBy; }
    public String getInitiatedByUsername() { return initiatedByUsername; }
    public void setInitiatedByUsername(String initiatedByUsername) { this.initiatedByUsername = initiatedByUsername; }
    public Instant getCreatedAt() { return createdAt; }
}
