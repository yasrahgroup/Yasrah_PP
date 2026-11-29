package com.project.modules.qualitymanagement.infrastructure.repository;

import com.project.modules.qualitymanagement.domain.model.ReworkDecision;
import com.project.modules.qualitymanagement.domain.model.ReworkDisposition;
import com.project.modules.qualitymanagement.domain.model.ReworkItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ReworkItemRepository extends JpaRepository<ReworkItemEntity, UUID> {
    List<ReworkItemEntity> findByQcInspectionIdIn(Collection<UUID> qcInspectionIds);
    List<ReworkItemEntity> findByQcInspectionIdAndDecision(UUID qcInspectionId, ReworkDecision decision);
    List<ReworkItemEntity> findByQcInspectionIdInAndDecision(Collection<UUID> qcInspectionIds, ReworkDecision decision);
    List<ReworkItemEntity> findByQcInspectionIdAndDispositionIn(UUID qcInspectionId, Collection<ReworkDisposition> dispositions);
    Optional<ReworkItemEntity> findByReferenceNo(String referenceNo);
}
