package com.project.modules.platformsettings.infrastructure.repository;

import com.project.modules.platformsettings.domain.model.ApprovalStepEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ApprovalStepRepository extends JpaRepository<ApprovalStepEntity, UUID> {
    List<ApprovalStepEntity> findByTenantIdAndWorkflowIdOrderByStepOrderAsc(UUID tenantId, UUID workflowId);
}
