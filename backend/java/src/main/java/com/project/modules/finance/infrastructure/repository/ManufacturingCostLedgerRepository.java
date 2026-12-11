package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.ManufacturingCostLedgerEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ManufacturingCostLedgerRepository extends JpaRepository<ManufacturingCostLedgerEntity, UUID> {
    Optional<ManufacturingCostLedgerEntity> findByTenantIdAndProductionOrderId(UUID tenantId, UUID productionOrderId);
    List<ManufacturingCostLedgerEntity> findByTenantIdOrderByUpdatedAtDesc(UUID tenantId);
    List<ManufacturingCostLedgerEntity> findByTenantIdAndStatusOrderByUpdatedAtDesc(UUID tenantId, String status);
}
