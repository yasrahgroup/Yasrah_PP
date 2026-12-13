package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionAuditEventEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface SubscriptionAuditEventRepository extends JpaRepository<SubscriptionAuditEventEntity, UUID> {
    List<SubscriptionAuditEventEntity> findTop250ByOrderByCreatedAtDesc();
    List<SubscriptionAuditEventEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<SubscriptionAuditEventEntity> findByOperationOrderByCreatedAtDesc(String operation);
}
