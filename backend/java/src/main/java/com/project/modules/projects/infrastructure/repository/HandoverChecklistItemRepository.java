package com.project.modules.projects.infrastructure.repository;

import com.project.modules.projects.domain.model.HandoverChecklistItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface HandoverChecklistItemRepository extends JpaRepository<HandoverChecklistItemEntity, UUID> {
    List<HandoverChecklistItemEntity> findByTenantIdAndChecklistIdOrderBySortOrderAscCreatedAtAsc(UUID tenantId, UUID checklistId);
    Optional<HandoverChecklistItemEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
