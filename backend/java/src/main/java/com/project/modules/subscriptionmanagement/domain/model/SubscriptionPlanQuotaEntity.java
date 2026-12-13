package com.project.modules.subscriptionmanagement.domain.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "subscription_plan_quotas")
public class SubscriptionPlanQuotaEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "plan_id", nullable = false, columnDefinition = "uuid")
    private UUID planId;

    @Column(name = "quota_code", nullable = false, length = 60)
    private String quotaCode;

    /** NULL means the quota is configured but unlimited. */
    @Column(name = "quota_limit")
    private Long quotaLimit;

    @Column(length = 255)
    private String description;

    @Column(name = "warning_threshold_pct", nullable = false)
    private int warningThresholdPct = 80;

    @Column(name = "enforcement_policy", nullable = false, length = 20)
    private String enforcementPolicy = "HARD_BLOCK";

    @Column(name = "overage_unit_price", precision = 12, scale = 4)
    private BigDecimal overageUnitPrice;

    @Column(name = "reset_period", nullable = false, length = 20)
    private String resetPeriod = "NONE";

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (createdAt == null) createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getPlanId() { return planId; }
    public void setPlanId(UUID planId) { this.planId = planId; }
    public String getQuotaCode() { return quotaCode; }
    public void setQuotaCode(String quotaCode) { this.quotaCode = quotaCode; }
    public Long getQuotaLimit() { return quotaLimit; }
    public void setQuotaLimit(Long quotaLimit) { this.quotaLimit = quotaLimit; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public int getWarningThresholdPct() { return warningThresholdPct; }
    public void setWarningThresholdPct(int warningThresholdPct) { this.warningThresholdPct = warningThresholdPct; }
    public String getEnforcementPolicy() { return enforcementPolicy; }
    public void setEnforcementPolicy(String enforcementPolicy) { this.enforcementPolicy = enforcementPolicy; }
    public BigDecimal getOverageUnitPrice() { return overageUnitPrice; }
    public void setOverageUnitPrice(BigDecimal overageUnitPrice) { this.overageUnitPrice = overageUnitPrice; }
    public String getResetPeriod() { return resetPeriod; }
    public void setResetPeriod(String resetPeriod) { this.resetPeriod = resetPeriod; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
