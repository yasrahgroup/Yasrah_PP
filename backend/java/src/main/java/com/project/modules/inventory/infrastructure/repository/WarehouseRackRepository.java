package com.project.modules.inventory.infrastructure.repository;

import com.project.modules.inventory.domain.model.WarehouseRackEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface WarehouseRackRepository extends JpaRepository<WarehouseRackEntity, UUID> {
    List<WarehouseRackEntity> findByTenantIdOrderByRackCodeAsc(UUID tenantId);
}
