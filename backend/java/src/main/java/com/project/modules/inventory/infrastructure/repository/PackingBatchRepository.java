package com.project.modules.inventory.infrastructure.repository;

import com.project.modules.inventory.domain.model.PackingBatchEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface PackingBatchRepository extends JpaRepository<PackingBatchEntity, UUID> {
    List<PackingBatchEntity> findByRoutingStepIdOrderByPackedAtAsc(UUID routingStepId);

    @Query("SELECT COALESCE(SUM(p.packedQty), 0) FROM PackingBatchEntity p WHERE p.routingStepId = :routingStepId")
    int sumPackedQtyByRoutingStepId(@Param("routingStepId") UUID routingStepId);
}
