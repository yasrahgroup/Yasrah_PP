package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionDunningPolicyEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionDunningPolicyRepository extends JpaRepository<SubscriptionDunningPolicyEntity, UUID> {
    Optional<SubscriptionDunningPolicyEntity> findByPolicyCode(String policyCode);
    Optional<SubscriptionDunningPolicyEntity> findFirstByActiveTrue();
}
