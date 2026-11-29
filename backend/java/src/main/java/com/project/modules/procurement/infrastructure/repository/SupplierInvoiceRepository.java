package com.project.modules.procurement.infrastructure.repository;

import com.project.modules.procurement.domain.model.InvoiceMatchStatus;
import com.project.modules.procurement.domain.model.SupplierInvoiceEntity;
import com.project.modules.procurement.domain.model.SupplierInvoiceStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface SupplierInvoiceRepository extends JpaRepository<SupplierInvoiceEntity, UUID> {

    Optional<SupplierInvoiceEntity> findByIdAndTenantId(UUID id, UUID tenantId);

    boolean existsByTenantIdAndInvoiceNumber(UUID tenantId, String invoiceNumber);

    List<SupplierInvoiceEntity> findAllByTenantIdOrderByInvoiceDateDesc(UUID tenantId);

    List<SupplierInvoiceEntity> findByTenantIdAndStatusIn(UUID tenantId, List<SupplierInvoiceStatus> statuses);

    List<SupplierInvoiceEntity> findByPurchaseOrderId(UUID purchaseOrderId);

    List<SupplierInvoiceEntity> findByGrnId(UUID grnId);

    @Query("SELECT COUNT(i) FROM SupplierInvoiceEntity i WHERE i.tenantId = :tenantId AND i.matchStatus = :matchStatus")
    long countByTenantIdAndMatchStatus(@Param("tenantId") UUID tenantId, @Param("matchStatus") InvoiceMatchStatus matchStatus);
}
