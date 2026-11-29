package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.RoutingStepEntity;
import com.project.modules.organization.domain.model.StageEnum;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RoutingStepRepository extends JpaRepository<RoutingStepEntity, UUID> {
    List<RoutingStepEntity> findByJobCardIdOrderBySequenceAsc(UUID jobCardId);
    List<RoutingStepEntity> findByJobCardIdInOrderBySequenceAsc(Collection<UUID> jobCardIds);
    Optional<RoutingStepEntity> findByJobCardIdAndSequence(UUID jobCardId, Integer sequence);
    Optional<RoutingStepEntity> findByJobCardIdAndStage(UUID jobCardId, StageEnum stage);
    List<RoutingStepEntity> findByJobCardIdAndStageOrderBySequenceAsc(UUID jobCardId, StageEnum stage);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT rs FROM RoutingStepEntity rs WHERE rs.jobCardId = :jobCardId AND rs.workCenterId = :workCenterId")
    Optional<RoutingStepEntity> findByJobCardIdAndWorkCenterIdForUpdate(
            @Param("jobCardId") UUID jobCardId,
            @Param("workCenterId") UUID workCenterId
    );
}
