package com.project.modules.ai.infrastructure.repository;

import com.project.modules.ai.domain.model.AiDecisionAuditEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AiDecisionAuditRepository extends JpaRepository<AiDecisionAuditEntity, UUID> {
    List<AiDecisionAuditEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    Optional<AiDecisionAuditEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
