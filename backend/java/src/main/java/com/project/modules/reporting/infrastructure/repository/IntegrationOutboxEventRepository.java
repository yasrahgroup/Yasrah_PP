package com.project.modules.reporting.infrastructure.repository;

import com.project.modules.reporting.domain.model.IntegrationOutboxEventEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface IntegrationOutboxEventRepository extends JpaRepository<IntegrationOutboxEventEntity, UUID> {
    Optional<IntegrationOutboxEventEntity> findByTenantIdAndEventId(UUID tenantId, UUID eventId);
    List<IntegrationOutboxEventEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<IntegrationOutboxEventEntity> findByTenantIdAndStatusOrderByUpdatedAtDesc(UUID tenantId, String status);
    long countByTenantIdAndStatus(UUID tenantId, String status);
    List<IntegrationOutboxEventEntity> findTop50ByTenantIdAndStatusInAndNextAttemptAtLessThanEqualOrderByCreatedAtAsc(
            UUID tenantId, Collection<String> statuses, Instant nextAttemptAt);
    List<IntegrationOutboxEventEntity> findTop50ByTenantIdAndStatusAndLockedUntilLessThanEqualOrderByCreatedAtAsc(
            UUID tenantId, String status, Instant lockedUntil);
    long deleteByTenantIdAndStatusAndPublishedAtBefore(UUID tenantId, String status, Instant cutoff);
}
