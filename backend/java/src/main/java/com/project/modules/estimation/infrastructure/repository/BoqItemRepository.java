package com.project.modules.estimation.infrastructure.repository;

import com.project.modules.estimation.domain.model.BoqItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface BoqItemRepository extends JpaRepository<BoqItemEntity, UUID> {
    List<BoqItemEntity> findByTenantIdAndBoqIdOrderByLineNoAsc(UUID tenantId, UUID boqId);
}
