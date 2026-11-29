package com.project.modules.companymanagement.infrastructure.repository;

import com.project.modules.companymanagement.domain.model.CompanyRoleEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CompanyRoleRepository extends JpaRepository<CompanyRoleEntity, UUID> {
    List<CompanyRoleEntity> findByTenantIdOrderByNameAsc(UUID tenantId);
    Optional<CompanyRoleEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    boolean existsByTenantIdAndNameIgnoreCase(UUID tenantId, String name);
}
