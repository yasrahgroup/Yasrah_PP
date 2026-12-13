package com.project.modules.subscriptionmanagement.domain.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "tenant_subscriptions")
public class TenantSubscriptionEntity {

    @Id
    @Column(name = "tenant_id", columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "plan_code", nullable = false, length = 40)
    private String planCode;

    @Column(nullable = false, length = 30)
    private String status;

    @Column(name = "max_users", nullable = false)
    private Integer maxUsers;

    @Column(name = "valid_until")
    private Instant validUntil;

    @Column(name = "billing_cycle", nullable = false, length = 20)
    private String billingCycle;

    @Column(name = "monthly_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal monthlyPrice = BigDecimal.ZERO;

    @Column(nullable = false, length = 10)
    private String currency;

    @Column(name = "auto_renew", nullable = false)
    private boolean autoRenew;

    @Column(name = "plan_id", columnDefinition = "uuid")
    private UUID planId;

    @Column(name = "start_date")
    private Instant startDate;

    @Column(name = "trial_end")
    private Instant trialEnd;

    @Column(name = "billing_period_start")
    private Instant billingPeriodStart;

    @Column(name = "billing_period_end")
    private Instant billingPeriodEnd;

    @Column(name = "renewal_date")
    private Instant renewalDate;

    @Column(name = "cancelled_at")
    private Instant cancelledAt;

    @Column(name = "price_amount", precision = 12, scale = 2)
    private BigDecimal priceAmount;

    @Column(name = "changed_by", columnDefinition = "uuid")
    private UUID changedBy;

    @Column(name = "change_reason", length = 500)
    private String changeReason;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "plan_version_id", columnDefinition = "uuid")
    private UUID planVersionId;

    @Column(name = "plan_version_number", nullable = false)
    private int planVersionNumber = 1;

    @Column(name = "billing_interval_count", nullable = false)
    private int billingIntervalCount = 1;

    @Column(name = "cancel_at_period_end", nullable = false)
    private boolean cancelAtPeriodEnd = false;

    @Column(name = "scheduled_plan_code", length = 40)
    private String scheduledPlanCode;

    @Column(name = "scheduled_plan_version_id", columnDefinition = "uuid")
    private UUID scheduledPlanVersionId;

    @Column(name = "scheduled_plan_effective_at")
    private Instant scheduledPlanEffectiveAt;

    @Column(name = "grace_period_ends_at")
    private Instant gracePeriodEndsAt;

    @Column(name = "applied_coupon_code", length = 60)
    private String appliedCouponCode;

    @Column(name = "discount_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal discountAmount = BigDecimal.ZERO;

    @Column(name = "tax_rate_pct", nullable = false, precision = 6, scale = 3)
    private BigDecimal taxRatePct = BigDecimal.ZERO;

    @Column(name = "tax_inclusive", nullable = false)
    private boolean taxInclusive = false;

    @Column(name = "access_termination_policy", nullable = false, length = 30)
    private String accessTerminationPolicy = "END_OF_PERIOD";

    @Column(name = "data_retention_days", nullable = false)
    private int dataRetentionDays = 90;

    @Column(name = "trial_extension_count", nullable = false)
    private int trialExtensionCount = 0;

    @Column(name = "last_billed_period_key", length = 64)
    private String lastBilledPeriodKey;

    @Version
    @Column(name = "version_lock", nullable = false)
    private long versionLock = 0L;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public String getPlanCode() { return planCode; }
    public void setPlanCode(String planCode) { this.planCode = planCode; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Integer getMaxUsers() { return maxUsers; }
    public void setMaxUsers(Integer maxUsers) { this.maxUsers = maxUsers; }
    public Instant getValidUntil() { return validUntil; }
    public void setValidUntil(Instant validUntil) { this.validUntil = validUntil; }
    public String getBillingCycle() { return billingCycle; }
    public void setBillingCycle(String billingCycle) { this.billingCycle = billingCycle; }
    public BigDecimal getMonthlyPrice() { return monthlyPrice; }
    public void setMonthlyPrice(BigDecimal monthlyPrice) { this.monthlyPrice = monthlyPrice; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public boolean isAutoRenew() { return autoRenew; }
    public void setAutoRenew(boolean autoRenew) { this.autoRenew = autoRenew; }
    public UUID getPlanId() { return planId; }
    public void setPlanId(UUID planId) { this.planId = planId; }
    public Instant getStartDate() { return startDate; }
    public void setStartDate(Instant startDate) { this.startDate = startDate; }
    public Instant getTrialEnd() { return trialEnd; }
    public void setTrialEnd(Instant trialEnd) { this.trialEnd = trialEnd; }
    public Instant getBillingPeriodStart() { return billingPeriodStart; }
    public void setBillingPeriodStart(Instant billingPeriodStart) { this.billingPeriodStart = billingPeriodStart; }
    public Instant getBillingPeriodEnd() { return billingPeriodEnd; }
    public void setBillingPeriodEnd(Instant billingPeriodEnd) { this.billingPeriodEnd = billingPeriodEnd; }
    public Instant getRenewalDate() { return renewalDate; }
    public void setRenewalDate(Instant renewalDate) { this.renewalDate = renewalDate; }
    public Instant getCancelledAt() { return cancelledAt; }
    public void setCancelledAt(Instant cancelledAt) { this.cancelledAt = cancelledAt; }
    public BigDecimal getPriceAmount() { return priceAmount; }
    public void setPriceAmount(BigDecimal priceAmount) { this.priceAmount = priceAmount; }
    public UUID getChangedBy() { return changedBy; }
    public void setChangedBy(UUID changedBy) { this.changedBy = changedBy; }
    public String getChangeReason() { return changeReason; }
    public void setChangeReason(String changeReason) { this.changeReason = changeReason; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public UUID getPlanVersionId() { return planVersionId; }
    public void setPlanVersionId(UUID planVersionId) { this.planVersionId = planVersionId; }
    public int getPlanVersionNumber() { return planVersionNumber; }
    public void setPlanVersionNumber(int planVersionNumber) { this.planVersionNumber = planVersionNumber; }
    public int getBillingIntervalCount() { return billingIntervalCount; }
    public void setBillingIntervalCount(int billingIntervalCount) { this.billingIntervalCount = billingIntervalCount; }
    public boolean isCancelAtPeriodEnd() { return cancelAtPeriodEnd; }
    public void setCancelAtPeriodEnd(boolean cancelAtPeriodEnd) { this.cancelAtPeriodEnd = cancelAtPeriodEnd; }
    public String getScheduledPlanCode() { return scheduledPlanCode; }
    public void setScheduledPlanCode(String scheduledPlanCode) { this.scheduledPlanCode = scheduledPlanCode; }
    public UUID getScheduledPlanVersionId() { return scheduledPlanVersionId; }
    public void setScheduledPlanVersionId(UUID scheduledPlanVersionId) { this.scheduledPlanVersionId = scheduledPlanVersionId; }
    public Instant getScheduledPlanEffectiveAt() { return scheduledPlanEffectiveAt; }
    public void setScheduledPlanEffectiveAt(Instant scheduledPlanEffectiveAt) { this.scheduledPlanEffectiveAt = scheduledPlanEffectiveAt; }
    public Instant getGracePeriodEndsAt() { return gracePeriodEndsAt; }
    public void setGracePeriodEndsAt(Instant gracePeriodEndsAt) { this.gracePeriodEndsAt = gracePeriodEndsAt; }
    public String getAppliedCouponCode() { return appliedCouponCode; }
    public void setAppliedCouponCode(String appliedCouponCode) { this.appliedCouponCode = appliedCouponCode; }
    public BigDecimal getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(BigDecimal discountAmount) { this.discountAmount = discountAmount; }
    public BigDecimal getTaxRatePct() { return taxRatePct; }
    public void setTaxRatePct(BigDecimal taxRatePct) { this.taxRatePct = taxRatePct; }
    public boolean isTaxInclusive() { return taxInclusive; }
    public void setTaxInclusive(boolean taxInclusive) { this.taxInclusive = taxInclusive; }
    public String getAccessTerminationPolicy() { return accessTerminationPolicy; }
    public void setAccessTerminationPolicy(String accessTerminationPolicy) { this.accessTerminationPolicy = accessTerminationPolicy; }
    public int getDataRetentionDays() { return dataRetentionDays; }
    public void setDataRetentionDays(int dataRetentionDays) { this.dataRetentionDays = dataRetentionDays; }
    public int getTrialExtensionCount() { return trialExtensionCount; }
    public void setTrialExtensionCount(int trialExtensionCount) { this.trialExtensionCount = trialExtensionCount; }
    public String getLastBilledPeriodKey() { return lastBilledPeriodKey; }
    public void setLastBilledPeriodKey(String lastBilledPeriodKey) { this.lastBilledPeriodKey = lastBilledPeriodKey; }
    public long getVersionLock() { return versionLock; }
    public void setVersionLock(long versionLock) { this.versionLock = versionLock; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
