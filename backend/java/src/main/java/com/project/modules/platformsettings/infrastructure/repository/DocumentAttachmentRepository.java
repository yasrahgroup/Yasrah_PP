package com.project.modules.platformsettings.infrastructure.repository;

import com.project.modules.platformsettings.domain.model.DocumentAttachmentEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DocumentAttachmentRepository extends JpaRepository<DocumentAttachmentEntity, UUID> {
    Optional<DocumentAttachmentEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    List<DocumentAttachmentEntity> findByTenantIdAndEntityTypeAndEntityIdOrderByCreatedAtDesc(UUID tenantId, String entityType, UUID entityId);
}
