package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.ShiftCalendarEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ShiftCalendarRepository extends JpaRepository<ShiftCalendarEntity, UUID> {
    List<ShiftCalendarEntity> findByTenantIdAndActiveTrueOrderByStartTimeAsc(UUID tenantId);
    List<ShiftCalendarEntity> findByTenantIdAndWorkCenterIdAndActiveTrueOrderByStartTimeAsc(UUID tenantId, UUID workCenterId);
    Optional<ShiftCalendarEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
