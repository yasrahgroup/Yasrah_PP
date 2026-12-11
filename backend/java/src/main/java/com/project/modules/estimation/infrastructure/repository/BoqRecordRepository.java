package com.project.modules.estimation.infrastructure.repository;

import com.project.modules.estimation.domain.model.BoqRecordEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BoqRecordRepository extends JpaRepository<BoqRecordEntity, UUID> {
    List<BoqRecordEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<BoqRecordEntity> findByTenantIdAndProjectIdOrderByRevisionNoDesc(UUID tenantId, UUID projectId);
    Optional<BoqRecordEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
