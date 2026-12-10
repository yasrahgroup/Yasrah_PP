package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.FurnaceBatchProfileEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FurnaceBatchProfileRepository extends JpaRepository<FurnaceBatchProfileEntity, UUID> {
    List<FurnaceBatchProfileEntity> findByTenantIdAndActiveTrueOrderByThermalProfileCodeAsc(UUID tenantId);
    List<FurnaceBatchProfileEntity> findByTenantIdAndMachineIdAndActiveTrueOrderByGlassThicknessMmAsc(UUID tenantId, UUID machineId);
    Optional<FurnaceBatchProfileEntity> findByTenantIdAndMachineIdAndThermalProfileCode(UUID tenantId, UUID machineId, String thermalProfileCode);
    List<FurnaceBatchProfileEntity> findByTenantIdAndMachineIdAndGlassThicknessMmAndActiveTrue(UUID tenantId, UUID machineId, BigDecimal glassThicknessMm);
}
