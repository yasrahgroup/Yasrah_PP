package com.project.modules.projects.infrastructure.repository;

import com.project.modules.projects.domain.model.HandoverChecklistEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface HandoverChecklistRepository extends JpaRepository<HandoverChecklistEntity, UUID> {
    List<HandoverChecklistEntity> findByTenantIdAndProjectIdOrderByCreatedAtDesc(UUID tenantId, UUID projectId);
    Optional<HandoverChecklistEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
