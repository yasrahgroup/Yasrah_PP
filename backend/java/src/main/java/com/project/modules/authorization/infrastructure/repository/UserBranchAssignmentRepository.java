package com.project.modules.authorization.infrastructure.repository;

import com.project.modules.authorization.domain.model.UserBranchAssignmentEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface UserBranchAssignmentRepository extends JpaRepository<UserBranchAssignmentEntity, UUID> {
    List<UserBranchAssignmentEntity> findByUserIdAndActiveTrue(UUID userId);
    List<UserBranchAssignmentEntity> findByBranchIdAndActiveTrue(UUID branchId);
    List<UserBranchAssignmentEntity> findByTenantIdAndActiveTrue(UUID tenantId);
}
