package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionPlanFeatureEntity;
import com.project.modules.subscriptionmanagement.domain.model.SubscriptionPlanFeatureEntity.PlanFeatureId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface SubscriptionPlanFeatureRepository
        extends JpaRepository<SubscriptionPlanFeatureEntity, PlanFeatureId> {

    List<SubscriptionPlanFeatureEntity> findByPlanId(UUID planId);

    @Query("select f.featureKey from SubscriptionPlanFeatureEntity f where f.planId = :planId")
    List<String> findFeatureKeysByPlanId(@Param("planId") UUID planId);

    boolean existsByPlanIdAndFeatureKey(UUID planId, String featureKey);
}
