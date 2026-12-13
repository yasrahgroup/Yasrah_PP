package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionUsageEventEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionUsageEventRepository extends JpaRepository<SubscriptionUsageEventEntity, UUID> {
    Optional<SubscriptionUsageEventEntity> findByTenantIdAndIdempotencyKey(UUID tenantId, String idempotencyKey);
    List<SubscriptionUsageEventEntity> findByTenantIdAndPeriodKeyOrderByRecordedAtDesc(UUID tenantId, String periodKey);
    List<SubscriptionUsageEventEntity> findByTenantIdOrderByRecordedAtDesc(UUID tenantId);

    @Query("SELECT COALESCE(SUM(e.quantity), 0) FROM SubscriptionUsageEventEntity e WHERE e.tenantId = :tenantId AND e.quotaCode = :quotaCode AND e.periodKey = :periodKey")
    long sumUsageForPeriod(@Param("tenantId") UUID tenantId, @Param("quotaCode") String quotaCode, @Param("periodKey") String periodKey);
}
