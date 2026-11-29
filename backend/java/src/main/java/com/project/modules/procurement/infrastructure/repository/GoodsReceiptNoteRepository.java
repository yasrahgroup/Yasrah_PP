package com.project.modules.procurement.infrastructure.repository;

import com.project.modules.procurement.domain.model.GoodsReceiptNoteEntity;
import com.project.modules.procurement.domain.model.GRNStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface GoodsReceiptNoteRepository extends JpaRepository<GoodsReceiptNoteEntity, UUID> {

    Optional<GoodsReceiptNoteEntity> findByIdAndTenantId(UUID id, UUID tenantId);

    boolean existsByTenantIdAndGrnNumber(UUID tenantId, String grnNumber);

    List<GoodsReceiptNoteEntity> findAllByTenantIdOrderByReceivedAtDesc(UUID tenantId);

    List<GoodsReceiptNoteEntity> findByTenantIdAndStatusIn(UUID tenantId, List<GRNStatus> statuses);

    List<GoodsReceiptNoteEntity> findByPurchaseOrderId(UUID purchaseOrderId);
}
