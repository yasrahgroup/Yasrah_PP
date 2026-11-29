package com.project.modules.estimation.infrastructure.repository;

import com.project.modules.estimation.domain.model.EstimationEntity;
import com.project.modules.estimation.domain.model.EstimationStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface EstimationRepository extends JpaRepository<EstimationEntity, UUID> {

    Optional<EstimationEntity> findByIdAndTenantIdAndDeletedAtIsNull(UUID id, UUID tenantId);

    boolean existsByTenantIdAndEstimationNumber(UUID tenantId, String estimationNumber);

    List<EstimationEntity> findAllByTenantIdOrderByCreatedAtDesc(UUID tenantId);

    List<EstimationEntity> findByTenantIdAndStatusIn(UUID tenantId, List<EstimationStatus> statuses);

    List<EstimationEntity> findByCustomerIdAndTenantId(UUID customerId, UUID tenantId);

    List<EstimationEntity> findByProductIdAndTenantId(UUID productId, UUID tenantId);

    @Query("SELECT COUNT(e) FROM EstimationEntity e WHERE e.tenantId = :tenantId AND e.status IN :statuses")
    long countByTenantIdAndStatusIn(@Param("tenantId") UUID tenantId, @Param("statuses") List<EstimationStatus> statuses);
}
