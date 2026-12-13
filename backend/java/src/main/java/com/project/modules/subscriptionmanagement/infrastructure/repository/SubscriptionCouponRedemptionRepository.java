package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionCouponRedemptionEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface SubscriptionCouponRedemptionRepository extends JpaRepository<SubscriptionCouponRedemptionEntity, UUID> {
    List<SubscriptionCouponRedemptionEntity> findByTenantIdOrderByRedeemedAtDesc(UUID tenantId);
    List<SubscriptionCouponRedemptionEntity> findByCouponIdOrderByRedeemedAtDesc(UUID couponId);
    boolean existsByTenantIdAndCouponIdAndInvoiceId(UUID tenantId, UUID couponId, UUID invoiceId);
    long countByTenantIdAndCouponId(UUID tenantId, UUID couponId);
}
