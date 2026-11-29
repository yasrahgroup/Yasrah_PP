package com.project.modules.procurement.infrastructure.repository;

import com.project.modules.procurement.domain.model.PurchaseRequisitionEntity;
import com.project.modules.procurement.domain.model.PurchaseRequisitionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PurchaseRequisitionRepository extends JpaRepository<PurchaseRequisitionEntity, UUID> {

    Optional<PurchaseRequisitionEntity> findByIdAndTenantIdAndDeletedAtIsNull(UUID id, UUID tenantId);

    boolean existsByTenantIdAndPrNumberAndDeletedAtIsNull(UUID tenantId, String prNumber);

    List<PurchaseRequisitionEntity> findAllByTenantIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID tenantId);

    List<PurchaseRequisitionEntity> findByTenantIdAndStatusIn(UUID tenantId, List<PurchaseRequisitionStatus> statuses);

    @Query("SELECT COUNT(r) FROM PurchaseRequisitionEntity r WHERE r.tenantId = :tenantId AND r.deletedAt IS NULL AND r.status IN :statuses")
    long countByTenantIdAndStatusIn(@Param("tenantId") UUID tenantId, @Param("statuses") List<PurchaseRequisitionStatus> statuses);
}
