package com.project.modules.authorization.infrastructure.repository;

import com.project.modules.authorization.domain.model.BranchEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BranchRepository extends JpaRepository<BranchEntity, UUID> {
    List<BranchEntity> findByTenantIdAndActiveTrueOrderByNameAsc(UUID tenantId);
    Optional<BranchEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    Optional<BranchEntity> findByTenantIdAndCode(UUID tenantId, String code);
}
