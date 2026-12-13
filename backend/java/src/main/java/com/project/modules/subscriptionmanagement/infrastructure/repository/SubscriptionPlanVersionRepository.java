package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionPlanVersionEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionPlanVersionRepository extends JpaRepository<SubscriptionPlanVersionEntity, UUID> {
    List<SubscriptionPlanVersionEntity> findByPlanCodeOrderByVersionNumberDesc(String planCode);
    Optional<SubscriptionPlanVersionEntity> findTopByPlanCodeOrderByVersionNumberDesc(String planCode);
    Optional<SubscriptionPlanVersionEntity> findByPlanCodeAndVersionNumber(String planCode, int versionNumber);
    List<SubscriptionPlanVersionEntity> findByPlanCodeAndStatusOrderByVersionNumberDesc(String planCode, String status);
}
