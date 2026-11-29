package com.project.modules.estimation.infrastructure.repository;

import com.project.modules.estimation.domain.model.EstimationRecordEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EstimationRecordRepository extends JpaRepository<EstimationRecordEntity, UUID> {
    List<EstimationRecordEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    Optional<EstimationRecordEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
