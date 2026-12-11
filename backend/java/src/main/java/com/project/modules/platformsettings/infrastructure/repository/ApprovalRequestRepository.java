package com.project.modules.platformsettings.infrastructure.repository;

import com.project.modules.platformsettings.domain.model.ApprovalRequestEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ApprovalRequestRepository extends JpaRepository<ApprovalRequestEntity, UUID> {
    Optional<ApprovalRequestEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    List<ApprovalRequestEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<ApprovalRequestEntity> findByTenantIdAndEntityTypeAndEntityIdOrderByCreatedAtDesc(UUID tenantId, String entityType, UUID entityId);
    List<ApprovalRequestEntity> findByTenantIdAndStatusOrderByCreatedAtDesc(UUID tenantId, String status);
}
