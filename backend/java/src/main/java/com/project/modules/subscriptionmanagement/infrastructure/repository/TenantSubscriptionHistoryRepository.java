package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionHistoryEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TenantSubscriptionHistoryRepository
        extends JpaRepository<TenantSubscriptionHistoryEntity, UUID> {

    List<TenantSubscriptionHistoryEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
}
