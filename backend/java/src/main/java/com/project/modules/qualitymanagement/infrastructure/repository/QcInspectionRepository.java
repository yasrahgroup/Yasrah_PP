package com.project.modules.qualitymanagement.infrastructure.repository;

import com.project.modules.qualitymanagement.domain.model.QcInspectionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface QcInspectionRepository extends JpaRepository<QcInspectionEntity, UUID> {
    List<QcInspectionEntity> findByRoutingStepIdOrderByInspectedAtAsc(UUID routingStepId);
    List<QcInspectionEntity> findAllByOrderByInspectedAtDesc();
}
