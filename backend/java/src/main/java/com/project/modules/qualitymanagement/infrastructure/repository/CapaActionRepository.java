package com.project.modules.qualitymanagement.infrastructure.repository;

import com.project.modules.qualitymanagement.domain.model.CapaActionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CapaActionRepository extends JpaRepository<CapaActionEntity, UUID> {
    List<CapaActionEntity> findByTenantIdAndNcrIdOrderByCreatedAtDesc(UUID tenantId, UUID ncrId);
    Optional<CapaActionEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
