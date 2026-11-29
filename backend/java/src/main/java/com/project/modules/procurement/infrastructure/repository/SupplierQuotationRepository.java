package com.project.modules.procurement.infrastructure.repository;

import com.project.modules.procurement.domain.model.SupplierQuotationEntity;
import com.project.modules.procurement.domain.model.SupplierQuotationStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface SupplierQuotationRepository extends JpaRepository<SupplierQuotationEntity, UUID> {

    Optional<SupplierQuotationEntity> findByIdAndTenantIdAndDeletedAtIsNull(UUID id, UUID tenantId);

    boolean existsByTenantIdAndQuotationNumberAndDeletedAtIsNull(UUID tenantId, String quotationNumber);

    List<SupplierQuotationEntity> findAllByTenantIdAndDeletedAtIsNullOrderByReceivedAtDesc(UUID tenantId);

    List<SupplierQuotationEntity> findByTenantIdAndSupplierIdAndDeletedAtIsNull(UUID tenantId, UUID supplierId);

    List<SupplierQuotationEntity> findByTenantIdAndStatusIn(UUID tenantId, List<SupplierQuotationStatus> statuses);

    List<SupplierQuotationEntity> findByRequisitionId(UUID requisitionId);
}
