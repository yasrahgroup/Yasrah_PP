package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.CuttingMachineExportEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface CuttingMachineExportRepository extends JpaRepository<CuttingMachineExportEntity, UUID> {
    List<CuttingMachineExportEntity> findByTenantIdAndRunIdOrderByExportedAtDesc(UUID tenantId, UUID runId);
}
