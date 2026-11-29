package com.project.modules.inventory.infrastructure.repository;

import com.project.modules.inventory.domain.model.DispatchNoteEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DispatchNoteRepository extends JpaRepository<DispatchNoteEntity, UUID> {
    List<DispatchNoteEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<DispatchNoteEntity> findByTenantIdAndStatusOrderByCreatedAtDesc(UUID tenantId, String status);
    Optional<DispatchNoteEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    long countByTenantIdAndStatus(UUID tenantId, String status);
}
