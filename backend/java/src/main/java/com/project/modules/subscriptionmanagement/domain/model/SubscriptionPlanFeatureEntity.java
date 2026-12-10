package com.project.modules.subscriptionmanagement.domain.model;

import jakarta.persistence.*;
import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "subscription_plan_features")
@IdClass(SubscriptionPlanFeatureEntity.PlanFeatureId.class)
public class SubscriptionPlanFeatureEntity {

    public static class PlanFeatureId implements Serializable {
        private UUID planId;
        private String featureKey;

        public PlanFeatureId() {}
        public PlanFeatureId(UUID planId, String featureKey) {
            this.planId = planId;
            this.featureKey = featureKey;
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof PlanFeatureId other)) return false;
            return Objects.equals(planId, other.planId) && Objects.equals(featureKey, other.featureKey);
        }

        @Override
        public int hashCode() {
            return Objects.hash(planId, featureKey);
        }
    }

    @Id
    @Column(name = "plan_id", nullable = false, columnDefinition = "uuid")
    private UUID planId;

    @Id
    @Column(name = "feature_key", nullable = false, length = 120)
    private String featureKey;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public UUID getPlanId() { return planId; }
    public void setPlanId(UUID planId) { this.planId = planId; }
    public String getFeatureKey() { return featureKey; }
    public void setFeatureKey(String featureKey) { this.featureKey = featureKey; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
