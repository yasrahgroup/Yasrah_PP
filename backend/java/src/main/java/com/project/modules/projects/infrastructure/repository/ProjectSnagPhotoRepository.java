package com.project.modules.projects.infrastructure.repository;

import com.project.modules.projects.domain.model.ProjectSnagPhotoEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ProjectSnagPhotoRepository extends JpaRepository<ProjectSnagPhotoEntity, UUID> {
    List<ProjectSnagPhotoEntity> findByTenantIdAndSnagIdOrderByCreatedAtAsc(UUID tenantId, UUID snagId);
}
