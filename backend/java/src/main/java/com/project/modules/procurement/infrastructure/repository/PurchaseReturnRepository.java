package com.project.modules.procurement.infrastructure.repository;

import com.project.modules.procurement.domain.model.PurchaseReturnEntity;
import com.project.modules.procurement.domain.model.ReturnStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PurchaseReturnRepository extends JpaRepository<PurchaseReturnEntity, UUID> {

    Optional<PurchaseReturnEntity> findByIdAndTenantId(UUID id, UUID tenantId);

    boolean existsByTenantIdAndReturnNumber(UUID tenantId, String returnNumber);

    List<PurchaseReturnEntity> findAllByTenantIdOrderByCreatedAtDesc(UUID tenantId);

    List<PurchaseReturnEntity> findByTenantIdAndStatusIn(UUID tenantId, List<ReturnStatus> statuses);

    List<PurchaseReturnEntity> findBySupplierId(UUID supplierId);
}
