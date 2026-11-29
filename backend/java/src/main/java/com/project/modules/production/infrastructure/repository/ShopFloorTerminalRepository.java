package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.ShopFloorTerminalEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface ShopFloorTerminalRepository extends JpaRepository<ShopFloorTerminalEntity, UUID> {
    List<ShopFloorTerminalEntity> findByTenantIdOrderByTerminalCodeAsc(UUID tenantId);
}
