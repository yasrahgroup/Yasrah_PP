package com.project.modules.projects.infrastructure.repository;

import com.project.modules.projects.domain.model.ProjectEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ProjectRepository extends JpaRepository<ProjectEntity, UUID> {
    List<ProjectEntity> findByDeletedAtIsNullOrderByNameAsc();
    List<ProjectEntity> findByDeletedAtIsNullAndCustomerIdOrderByNameAsc(UUID customerId);
    List<ProjectEntity> findByDeletedAtIsNullAndNameContainingIgnoreCaseOrderByNameAsc(String name);
    List<ProjectEntity> findByDeletedAtIsNullAndCustomerIdAndNameContainingIgnoreCaseOrderByNameAsc(UUID customerId, String name);
}
