package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.ManufacturingCostLineEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ManufacturingCostLineRepository extends JpaRepository<ManufacturingCostLineEntity, UUID> {
    List<ManufacturingCostLineEntity> findByTenantIdAndLedgerIdOrderByOccurredAtAsc(UUID tenantId, UUID ledgerId);
    void deleteByTenantIdAndLedgerId(UUID tenantId, UUID ledgerId);
}
