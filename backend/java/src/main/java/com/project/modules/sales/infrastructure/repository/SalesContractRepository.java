package com.project.modules.sales.infrastructure.repository;

import com.project.modules.sales.domain.model.SalesContractEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SalesContractRepository extends JpaRepository<SalesContractEntity, UUID> {
    List<SalesContractEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    Optional<SalesContractEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
