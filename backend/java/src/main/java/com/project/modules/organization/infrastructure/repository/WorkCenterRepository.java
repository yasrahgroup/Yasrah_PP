package com.project.modules.organization.infrastructure.repository;

import com.project.modules.organization.domain.model.WorkCenterEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface WorkCenterRepository extends JpaRepository<WorkCenterEntity, UUID> {
    Optional<WorkCenterEntity> findByCode(String code);
    Optional<WorkCenterEntity> findByCodeAndActiveTrue(String code);
    List<WorkCenterEntity> findByDeletedAtIsNullOrderByStageAscCodeAsc();
    List<WorkCenterEntity> findByDeletedAtIsNullAndActiveOrderByStageAscCodeAsc(boolean active);
}
