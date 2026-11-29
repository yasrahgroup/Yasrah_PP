package com.project.modules.authorization.infrastructure.repository;

import com.project.modules.authorization.domain.model.DepartmentEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DepartmentRepository extends JpaRepository<DepartmentEntity, UUID> {
    List<DepartmentEntity> findByTenantIdOrderByNameAsc(UUID tenantId);
    Optional<DepartmentEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    Optional<DepartmentEntity> findByTenantIdAndCode(UUID tenantId, String code);
}
