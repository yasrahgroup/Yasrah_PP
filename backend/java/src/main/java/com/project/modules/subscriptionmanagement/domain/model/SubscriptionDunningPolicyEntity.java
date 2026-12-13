package com.project.modules.subscriptionmanagement.domain.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "subscription_dunning_policies")
public class SubscriptionDunningPolicyEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "policy_code", nullable = false, unique = true, length = 40)
    private String policyCode = "DEFAULT";

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "retry_intervals_days_json", nullable = false, columnDefinition = "TEXT")
    private String retryIntervalsDaysJson = "[1,3,7]";

    @Column(name = "max_retries", nullable = false)
    private int maxRetries = 3;

    @Column(name = "grace_period_days", nullable = false)
    private int gracePeriodDays = 7;

    @Column(name = "final_action", nullable = false, length = 30)
    private String finalAction = "SUSPEND";

    @Column(name = "stop_on_permanent_failure", nullable = false)
    private boolean stopOnPermanentFailure = true;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        updatedAt = Instant.now();
    }

    @PreUpdate
    void onUpdate() { updatedAt = Instant.now(); }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getPolicyCode() { return policyCode; }
    public void setPolicyCode(String policyCode) { this.policyCode = policyCode; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getRetryIntervalsDaysJson() { return retryIntervalsDaysJson; }
    public void setRetryIntervalsDaysJson(String retryIntervalsDaysJson) { this.retryIntervalsDaysJson = retryIntervalsDaysJson; }
    public int getMaxRetries() { return maxRetries; }
    public void setMaxRetries(int maxRetries) { this.maxRetries = maxRetries; }
    public int getGracePeriodDays() { return gracePeriodDays; }
    public void setGracePeriodDays(int gracePeriodDays) { this.gracePeriodDays = gracePeriodDays; }
    public String getFinalAction() { return finalAction; }
    public void setFinalAction(String finalAction) { this.finalAction = finalAction; }
    public boolean isStopOnPermanentFailure() { return stopOnPermanentFailure; }
    public void setStopOnPermanentFailure(boolean stopOnPermanentFailure) { this.stopOnPermanentFailure = stopOnPermanentFailure; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Instant getUpdatedAt() { return updatedAt; }
}
