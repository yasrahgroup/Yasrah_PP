package com.project.modules.inventory.infrastructure.repository;

import com.project.modules.inventory.domain.model.StockAdjustmentRequestEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface StockAdjustmentRequestRepository extends JpaRepository<StockAdjustmentRequestEntity, UUID> {
    List<StockAdjustmentRequestEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<StockAdjustmentRequestEntity> findByTenantIdAndStatusOrderByCreatedAtDesc(UUID tenantId, String status);
    Optional<StockAdjustmentRequestEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
