package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.WorkCenterDowntimeEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface WorkCenterDowntimeRepository extends JpaRepository<WorkCenterDowntimeEntity, UUID> {
    List<WorkCenterDowntimeEntity> findTop100ByOrderByStartedAtDesc();
    List<WorkCenterDowntimeEntity> findTop100ByWorkCenterIdOrderByStartedAtDesc(UUID workCenterId);
    boolean existsByWorkCenterIdAndEndedAtIsNull(UUID workCenterId);
}
