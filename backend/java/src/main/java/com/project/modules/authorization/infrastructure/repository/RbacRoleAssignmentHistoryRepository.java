package com.project.modules.authorization.infrastructure.repository;

import com.project.modules.authorization.domain.model.RbacRoleAssignmentHistoryEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface RbacRoleAssignmentHistoryRepository extends JpaRepository<RbacRoleAssignmentHistoryEntity, UUID> {
    List<RbacRoleAssignmentHistoryEntity> findTop100ByUserIdOrderByCreatedAtDesc(UUID userId);
    List<RbacRoleAssignmentHistoryEntity> findTop100ByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<RbacRoleAssignmentHistoryEntity> findTop200ByOrderByCreatedAtDesc();
}
