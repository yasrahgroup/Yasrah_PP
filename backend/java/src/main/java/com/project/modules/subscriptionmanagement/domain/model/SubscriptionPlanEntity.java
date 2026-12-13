package com.project.modules.subscriptionmanagement.domain.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "subscription_plans")
public class SubscriptionPlanEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "plan_code", nullable = false, unique = true, length = 40)
    private String planCode;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(length = 500)
    private String description;

    @Column(name = "billing_cycle", nullable = false, length = 20)
    private String billingCycle = "MONTHLY";

    @Column(nullable = false, length = 10)
    private String currency = "AED";

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal price = BigDecimal.ZERO;

    @Column(name = "trial_eligible", nullable = false)
    private boolean trialEligible = false;

    @Column(name = "trial_days", nullable = false)
    private int trialDays = 0;

    @Column(nullable = false, length = 20)
    private String status = "ACTIVE";

    @Column(nullable = false)
    private int version = 1;

    @Column(name = "display_name", length = 160)
    private String displayName;

    @Column(nullable = false, length = 60)
    private String category = "STANDARD";

    @Column(nullable = false, length = 20)
    private String visibility = "PUBLIC";

    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 100;

    @Column(nullable = false)
    private boolean recommended = false;

    @Column(name = "effective_date")
    private Instant effectiveDate;

    @Column(name = "pricing_model", nullable = false, length = 30)
    private String pricingModel = "FIXED";

    @Column(name = "billing_interval_count", nullable = false)
    private int billingIntervalCount = 1;

    @Column(name = "setup_fee", nullable = false, precision = 12, scale = 2)
    private BigDecimal setupFee = BigDecimal.ZERO;

    @Column(name = "introductory_price", precision = 12, scale = 2)
    private BigDecimal introductoryPrice;

    @Column(name = "introductory_cycles")
    private Integer introductoryCycles = 0;

    @Column(name = "scheduled_price", precision = 12, scale = 2)
    private BigDecimal scheduledPrice;

    @Column(name = "scheduled_price_effective_at")
    private Instant scheduledPriceEffectiveAt;

    @Column(name = "published_at")
    private Instant publishedAt;

    @Column(name = "archived_at")
    private Instant archivedAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (displayName == null) displayName = name;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getPlanCode() { return planCode; }
    public void setPlanCode(String planCode) { this.planCode = planCode; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getBillingCycle() { return billingCycle; }
    public void setBillingCycle(String billingCycle) { this.billingCycle = billingCycle; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public BigDecimal getPrice() { return price; }
    public void setPrice(BigDecimal price) { this.price = price; }
    public boolean isTrialEligible() { return trialEligible; }
    public void setTrialEligible(boolean trialEligible) { this.trialEligible = trialEligible; }
    public int getTrialDays() { return trialDays; }
    public void setTrialDays(int trialDays) { this.trialDays = trialDays; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public int getVersion() { return version; }
    public void setVersion(int version) { this.version = version; }
    public String getDisplayName() { return displayName; }
    public void setDisplayName(String displayName) { this.displayName = displayName; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getVisibility() { return visibility; }
    public void setVisibility(String visibility) { this.visibility = visibility; }
    public int getSortOrder() { return sortOrder; }
    public void setSortOrder(int sortOrder) { this.sortOrder = sortOrder; }
    public boolean isRecommended() { return recommended; }
    public void setRecommended(boolean recommended) { this.recommended = recommended; }
    public Instant getEffectiveDate() { return effectiveDate; }
    public void setEffectiveDate(Instant effectiveDate) { this.effectiveDate = effectiveDate; }
    public String getPricingModel() { return pricingModel; }
    public void setPricingModel(String pricingModel) { this.pricingModel = pricingModel; }
    public int getBillingIntervalCount() { return billingIntervalCount; }
    public void setBillingIntervalCount(int billingIntervalCount) { this.billingIntervalCount = billingIntervalCount; }
    public BigDecimal getSetupFee() { return setupFee; }
    public void setSetupFee(BigDecimal setupFee) { this.setupFee = setupFee; }
    public BigDecimal getIntroductoryPrice() { return introductoryPrice; }
    public void setIntroductoryPrice(BigDecimal introductoryPrice) { this.introductoryPrice = introductoryPrice; }
    public Integer getIntroductoryCycles() { return introductoryCycles; }
    public void setIntroductoryCycles(Integer introductoryCycles) { this.introductoryCycles = introductoryCycles; }
    public BigDecimal getScheduledPrice() { return scheduledPrice; }
    public void setScheduledPrice(BigDecimal scheduledPrice) { this.scheduledPrice = scheduledPrice; }
    public Instant getScheduledPriceEffectiveAt() { return scheduledPriceEffectiveAt; }
    public void setScheduledPriceEffectiveAt(Instant scheduledPriceEffectiveAt) { this.scheduledPriceEffectiveAt = scheduledPriceEffectiveAt; }
    public Instant getPublishedAt() { return publishedAt; }
    public void setPublishedAt(Instant publishedAt) { this.publishedAt = publishedAt; }
    public Instant getArchivedAt() { return archivedAt; }
    public void setArchivedAt(Instant archivedAt) { this.archivedAt = archivedAt; }
    public Instant getDeletedAt() { return deletedAt; }
    public void setDeletedAt(Instant deletedAt) { this.deletedAt = deletedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
