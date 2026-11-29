package com.project.modules.inventory.infrastructure.repository;

import com.project.modules.inventory.domain.model.MovementType;
import com.project.modules.inventory.domain.model.RawMaterialMovementEntity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface RawMaterialMovementRepository extends JpaRepository<RawMaterialMovementEntity, UUID> {
    List<RawMaterialMovementEntity> findByMaterialIdOrderByCreatedAtDesc(UUID materialId, Pageable pageable);
    List<RawMaterialMovementEntity> findByMaterialIdAndMovementTypeOrderByCreatedAtDesc(UUID materialId, MovementType movementType, Pageable pageable);
    long countByMaterialId(UUID materialId);
}
