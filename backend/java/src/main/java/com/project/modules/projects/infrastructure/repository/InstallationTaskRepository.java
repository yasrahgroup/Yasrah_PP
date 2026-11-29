package com.project.modules.projects.infrastructure.repository;

import com.project.modules.projects.domain.model.InstallationTaskEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InstallationTaskRepository extends JpaRepository<InstallationTaskEntity, UUID> {
    List<InstallationTaskEntity> findByTenantIdAndProjectIdOrderByCreatedAtAsc(UUID tenantId, UUID projectId);
    Optional<InstallationTaskEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    long countByTenantIdAndStatus(UUID tenantId, String status);
    long countByTenantId(UUID tenantId);
}
