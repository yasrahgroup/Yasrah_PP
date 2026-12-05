package com.project.modules.projects.infrastructure.repository;

import com.project.modules.projects.domain.model.ProjectLifecycleReferenceEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProjectLifecycleReferenceRepository extends JpaRepository<ProjectLifecycleReferenceEntity, UUID> {
    List<ProjectLifecycleReferenceEntity> findByTenantIdAndProjectIdOrderByOccurredAtDesc(UUID tenantId, UUID projectId);
    Optional<ProjectLifecycleReferenceEntity> findByTenantIdAndProjectIdAndReferenceTypeAndReferenceId(
            UUID tenantId, UUID projectId, String referenceType, UUID referenceId
    );
}
