package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionPlanQuotaEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SubscriptionPlanQuotaRepository extends JpaRepository<SubscriptionPlanQuotaEntity, UUID> {

    List<SubscriptionPlanQuotaEntity> findByPlanId(UUID planId);
}
