package com.project.modules.reporting.application.service;

import com.project.modules.reporting.domain.model.IntegrationOutboxEventEntity;
import com.project.modules.reporting.infrastructure.repository.IntegrationOutboxEventRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class IntegrationOutboxService {
    public record OutboxPublishRequest(
            UUID eventId, String eventType, String aggregateType, UUID aggregateId,
            String correlationId, String payload
    ) {}

    public record OutboxStatusRequest(String status, String lastError) {}

    private final IntegrationOutboxEventRepository repository;

    public IntegrationOutboxService(IntegrationOutboxEventRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public IntegrationOutboxEventEntity publish(OutboxPublishRequest request) {
        if (request.eventType() == null || request.eventType().isBlank()) {
            throw new IllegalArgumentException("eventType is required");
        }
        if (request.aggregateType() == null || request.aggregateType().isBlank()) {
            throw new IllegalArgumentException("aggregateType is required");
        }
        if (request.aggregateId() == null) {
            throw new IllegalArgumentException("aggregateId is required");
        }
        if (request.payload() == null || request.payload().isBlank()) {
            throw new IllegalArgumentException("payload is required");
        }

        UUID tenantId = TenantContext.currentOrDefault();
        UUID eventId = request.eventId() != null ? request.eventId() : UUID.randomUUID();
        return repository.findByTenantIdAndEventId(tenantId, eventId).orElseGet(() -> {
            IntegrationOutboxEventEntity event = new IntegrationOutboxEventEntity();
            event.setTenantId(tenantId);
            event.setEventId(eventId);
            event.setEventType(request.eventType());
            event.setAggregateType(request.aggregateType());
            event.setAggregateId(request.aggregateId());
            event.setCorrelationId(request.correlationId());
            event.setPayload(request.payload());
            event.setStatus("PENDING");
            event.setAttempts(0);
            event.setNextAttemptAt(Instant.now());
            return repository.save(event);
        });
    }

    public List<IntegrationOutboxEventEntity> list() {
        return repository.findByTenantIdOrderByCreatedAtDesc(TenantContext.currentOrDefault());
    }

    @Transactional
    public IntegrationOutboxEventEntity updateStatus(UUID eventId, OutboxStatusRequest request) {
        UUID tenantId = TenantContext.currentOrDefault();
        IntegrationOutboxEventEntity event = repository.findByTenantIdAndEventId(tenantId, eventId)
                .orElseThrow(() -> new com.project.modules.platformsettings.domain.exception.ResourceNotFoundException("Outbox event not found"));
        String status = request.status();
        if (!List.of("PENDING", "PROCESSING", "PUBLISHED", "FAILED", "DEAD_LETTER").contains(status)) {
            throw new IllegalArgumentException("Invalid outbox status");
        }
        event.setStatus(status);
        event.setAttempts(event.getAttempts() + 1);
        event.setLastError(request.lastError());
        if ("PUBLISHED".equals(status)) {
            event.setPublishedAt(Instant.now());
        }
        return repository.save(event);
    }
}
