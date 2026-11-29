package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.ShiftHandoverEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ShiftHandoverRepository extends JpaRepository<ShiftHandoverEntity, UUID> {
    List<ShiftHandoverEntity> findTop100ByOrderByShiftDateDescCreatedAtDesc();
}
