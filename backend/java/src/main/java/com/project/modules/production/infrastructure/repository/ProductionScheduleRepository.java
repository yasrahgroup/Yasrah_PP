package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.ProductionScheduleEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface ProductionScheduleRepository extends JpaRepository<ProductionScheduleEntity, UUID> {
    List<ProductionScheduleEntity> findByTenantIdOrderByScheduledStartAsc(UUID tenantId);
}
