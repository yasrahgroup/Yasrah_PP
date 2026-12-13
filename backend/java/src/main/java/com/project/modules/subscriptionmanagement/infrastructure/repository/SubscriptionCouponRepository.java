package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionCouponEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionCouponRepository extends JpaRepository<SubscriptionCouponEntity, UUID> {
    Optional<SubscriptionCouponEntity> findByCodeIgnoreCase(String code);
    List<SubscriptionCouponEntity> findAllByOrderByCreatedAtDesc();
}
