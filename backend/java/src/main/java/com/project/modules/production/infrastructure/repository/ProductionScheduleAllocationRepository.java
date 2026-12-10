package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.ProductionScheduleAllocationEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProductionScheduleAllocationRepository extends JpaRepository<ProductionScheduleAllocationEntity, UUID> {
    List<ProductionScheduleAllocationEntity> findByTenantIdOrderByScheduledStartAsc(UUID tenantId);
    List<ProductionScheduleAllocationEntity> findByTenantIdAndWorkCenterIdOrderByScheduledStartAsc(UUID tenantId, UUID workCenterId);
    List<ProductionScheduleAllocationEntity> findByTenantIdAndJobCardIdOrderByScheduledStartAsc(UUID tenantId, UUID jobCardId);
    List<ProductionScheduleAllocationEntity> findByTenantIdAndStatusInOrderByScheduledStartAsc(UUID tenantId, Collection<String> statuses);
    List<ProductionScheduleAllocationEntity> findByTenantIdAndWorkCenterIdAndStatusInAndScheduledEndAfterAndScheduledStartBeforeOrderByScheduledStartAsc(
            UUID tenantId, UUID workCenterId, Collection<String> statuses, Instant windowStart, Instant windowEnd
    );
    List<ProductionScheduleAllocationEntity> findByTenantIdAndFurnaceBatchIdAndStatusIn(
            UUID tenantId, UUID furnaceBatchId, Collection<String> statuses
    );
    Optional<ProductionScheduleAllocationEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
