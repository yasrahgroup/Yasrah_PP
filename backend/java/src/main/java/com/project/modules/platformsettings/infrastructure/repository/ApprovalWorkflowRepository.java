package com.project.modules.platformsettings.infrastructure.repository;

import com.project.modules.platformsettings.domain.model.ApprovalWorkflowEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ApprovalWorkflowRepository extends JpaRepository<ApprovalWorkflowEntity, UUID> {
    Optional<ApprovalWorkflowEntity> findByTenantIdAndWorkflowCode(UUID tenantId, String workflowCode);
    Optional<ApprovalWorkflowEntity> findFirstByTenantIdAndEntityTypeAndActiveTrueOrderByCreatedAtDesc(UUID tenantId, String entityType);
    List<ApprovalWorkflowEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
}
