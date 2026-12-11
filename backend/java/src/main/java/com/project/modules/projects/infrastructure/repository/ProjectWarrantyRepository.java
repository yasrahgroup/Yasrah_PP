package com.project.modules.projects.infrastructure.repository;

import com.project.modules.projects.domain.model.ProjectWarrantyEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProjectWarrantyRepository extends JpaRepository<ProjectWarrantyEntity, UUID> {
    List<ProjectWarrantyEntity> findByTenantIdAndProjectIdOrderByCreatedAtDesc(UUID tenantId, UUID projectId);
    Optional<ProjectWarrantyEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
