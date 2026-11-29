package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.OperationRunEntity;
import com.project.modules.production.domain.model.OperationRunStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OperationRunRepository extends JpaRepository<OperationRunEntity, UUID> {
    Optional<OperationRunEntity> findFirstByRoutingStepIdOrderByIdDesc(UUID routingStepId);
    Optional<OperationRunEntity> findFirstByRoutingStepIdAndStatus(UUID routingStepId, OperationRunStatus status);
    List<OperationRunEntity> findByRoutingStepIdOrderByStartAtAsc(UUID routingStepId);
}
