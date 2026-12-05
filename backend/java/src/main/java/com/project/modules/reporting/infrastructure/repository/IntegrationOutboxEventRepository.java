package com.project.modules.reporting.infrastructure.repository;

import com.project.modules.reporting.domain.model.IntegrationOutboxEventEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface IntegrationOutboxEventRepository extends JpaRepository<IntegrationOutboxEventEntity, UUID> {
    Optional<IntegrationOutboxEventEntity> findByTenantIdAndEventId(UUID tenantId, UUID eventId);
    List<IntegrationOutboxEventEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
}
