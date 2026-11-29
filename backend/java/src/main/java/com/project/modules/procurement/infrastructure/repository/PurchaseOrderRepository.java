package com.project.modules.procurement.infrastructure.repository;

import com.project.modules.procurement.domain.model.PurchaseOrderEntity;
import com.project.modules.procurement.domain.model.PurchaseOrderStatus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrderEntity, UUID> {

    @EntityGraph(attributePaths = "items")
    List<PurchaseOrderEntity> findAllByTenantIdOrderByCreatedAtDesc(UUID tenantId);

    @EntityGraph(attributePaths = "items")
    Optional<PurchaseOrderEntity> findByIdAndTenantId(UUID id, UUID tenantId);

    long countByTenantIdAndStatusIn(UUID tenantId, List<PurchaseOrderStatus> statuses);
}
