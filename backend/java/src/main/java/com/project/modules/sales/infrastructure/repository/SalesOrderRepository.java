package com.project.modules.sales.infrastructure.repository;

import com.project.modules.sales.domain.model.SalesOrderEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SalesOrderRepository extends JpaRepository<SalesOrderEntity, UUID> {
    List<SalesOrderEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    Optional<SalesOrderEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    long countByTenantId(java.util.UUID tenantId);

}
