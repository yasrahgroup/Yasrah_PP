package com.project.modules.reporting.infrastructure.repository;

import com.project.modules.reporting.domain.model.SyncOperationEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SyncOperationRepository extends JpaRepository<SyncOperationEntity, UUID> {
    Optional<SyncOperationEntity> findByUserIdAndOperationId(UUID userId, String operationId);
    List<SyncOperationEntity> findTop50ByUserIdOrderByCreatedAtDesc(UUID userId);
}
