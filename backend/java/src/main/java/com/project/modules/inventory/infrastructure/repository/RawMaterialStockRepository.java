package com.project.modules.inventory.infrastructure.repository;

import com.project.modules.inventory.domain.model.RawMaterialStockEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RawMaterialStockRepository extends JpaRepository<RawMaterialStockEntity, UUID> {
    List<RawMaterialStockEntity> findByMaterialId(UUID materialId);
    List<RawMaterialStockEntity> findByMaterialIdAndLocation(UUID materialId, String location);
    Optional<RawMaterialStockEntity> findByMaterialIdAndLocationAndBatchNo(UUID materialId, String location, String batchNo);
    long countByMaterialId(UUID materialId);
}
