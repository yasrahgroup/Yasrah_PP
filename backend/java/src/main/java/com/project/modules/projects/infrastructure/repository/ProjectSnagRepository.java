package com.project.modules.projects.infrastructure.repository;

import com.project.modules.projects.domain.model.ProjectSnagEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProjectSnagRepository extends JpaRepository<ProjectSnagEntity, UUID> {
    List<ProjectSnagEntity> findByTenantIdAndProjectIdOrderByCreatedAtDesc(UUID tenantId, UUID projectId);
    Optional<ProjectSnagEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    long countByTenantIdAndStatus(UUID tenantId, String status);
}
