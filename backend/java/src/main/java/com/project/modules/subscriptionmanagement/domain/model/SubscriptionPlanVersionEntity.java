package com.project.modules.subscriptionmanagement.domain.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "subscription_plan_versions")
public class SubscriptionPlanVersionEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "plan_id", nullable = false, columnDefinition = "uuid")
    private UUID planId;

    @Column(name = "version_number", nullable = false)
    private int versionNumber;

    @Column(nullable = false, length = 20)
    private String status = "PUBLISHED";

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "display_name", length = 160)
    private String displayName;

    @Column(name = "billing_cycle", nullable = false, length = 20)
    private String billingCycle = "MONTHLY";

    @Column(name = "billing_interval_count", nullable = false)
    private int billingIntervalCount = 1;

    @Column(nullable = false, length = 10)
    private String currency = "AED";

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal price = BigDecimal.ZERO;

    @Column(name = "setup_fee", nullable = false, precision = 12, scale = 2)
    private BigDecimal setupFee = BigDecimal.ZERO;

    @Column(name = "introductory_price", precision = 12, scale = 2)
    private BigDecimal introductoryPrice;

    @Column(name = "introductory_cycles", nullable = false)
    private int introductoryCycles = 0;

    @Column(name = "pricing_model", nullable = false, length = 30)
    private String pricingModel = "FIXED";

    @Column(name = "trial_eligible", nullable = false)
    private boolean trialEligible = false;

    @Column(name = "trial_days", nullable = false)
    private int trialDays = 0;

    @Column(name = "features_snapshot_json", nullable = false, columnDefinition = "TEXT")
    private String featuresSnapshotJson = "[]";

    @Column(name = "quotas_snapshot_json", nullable = false, columnDefinition = "TEXT")
    private String quotasSnapshotJson = "[]";

    @Column(name = "change_summary", length = 500)
    private String changeSummary;

    @Column(name = "published_by", columnDefinition = "uuid")
    private UUID publishedBy;

    @Column(name = "published_by_username", length = 120)
    private String publishedByUsername;

    @Column(name = "published_at")
    private Instant publishedAt;

    @Column(name = "effective_from", nullable = false)
    private Instant effectiveFrom;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (effectiveFrom == null) effectiveFrom = now;
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getPlanId() { return planId; }
    public void setPlanId(UUID planId) { this.planId = planId; }
    public int getVersionNumber() { return versionNumber; }
    public void setVersionNumber(int versionNumber) { this.versionNumber = versionNumber; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDisplayName() { return displayName; }
    public void setDisplayName(String displayName) { this.displayName = displayName; }
    public String getBillingCycle() { return billingCycle; }
    public void setBillingCycle(String billingCycle) { this.billingCycle = billingCycle; }
    public int getBillingIntervalCount() { return billingIntervalCount; }
    public void setBillingIntervalCount(int billingIntervalCount) { this.billingIntervalCount = billingIntervalCount; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public BigDecimal getPrice() { return price; }
    public void setPrice(BigDecimal price) { this.price = price; }
    public BigDecimal getSetupFee() { return setupFee; }
    public void setSetupFee(BigDecimal setupFee) { this.setupFee = setupFee; }
    public BigDecimal getIntroductoryPrice() { return introductoryPrice; }
    public void setIntroductoryPrice(BigDecimal introductoryPrice) { this.introductoryPrice = introductoryPrice; }
    public int getIntroductoryCycles() { return introductoryCycles; }
    public void setIntroductoryCycles(int introductoryCycles) { this.introductoryCycles = introductoryCycles; }
    public String getPricingModel() { return pricingModel; }
    public void setPricingModel(String pricingModel) { this.pricingModel = pricingModel; }
    public boolean isTrialEligible() { return trialEligible; }
    public void setTrialEligible(boolean trialEligible) { this.trialEligible = trialEligible; }
    public int getTrialDays() { return trialDays; }
    public void setTrialDays(int trialDays) { this.trialDays = trialDays; }
    public String getFeaturesSnapshotJson() { return featuresSnapshotJson; }
    public void setFeaturesSnapshotJson(String featuresSnapshotJson) { this.featuresSnapshotJson = featuresSnapshotJson; }
    public String getQuotasSnapshotJson() { return quotasSnapshotJson; }
    public void setQuotasSnapshotJson(String quotasSnapshotJson) { this.quotasSnapshotJson = quotasSnapshotJson; }
    public String getChangeSummary() { return changeSummary; }
    public void setChangeSummary(String changeSummary) { this.changeSummary = changeSummary; }
    public UUID getPublishedBy() { return publishedBy; }
    public void setPublishedBy(UUID publishedBy) { this.publishedBy = publishedBy; }
    public String getPublishedByUsername() { return publishedByUsername; }
    public void setPublishedByUsername(String publishedByUsername) { this.publishedByUsername = publishedByUsername; }
    public Instant getPublishedAt() { return publishedAt; }
    public void setPublishedAt(Instant publishedAt) { this.publishedAt = publishedAt; }
    public Instant getEffectiveFrom() { return effectiveFrom; }
    public void setEffectiveFrom(Instant effectiveFrom) { this.effectiveFrom = effectiveFrom; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
