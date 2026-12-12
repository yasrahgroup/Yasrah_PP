package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.MachineTelemetryEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface MachineTelemetryRepository extends JpaRepository<MachineTelemetryEntity, UUID> {
    List<MachineTelemetryEntity> findByTenantIdAndMachineIdOrderByRecordedAtDesc(UUID tenantId, UUID machineId);
}
