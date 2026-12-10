package com.project.modules.reporting.api;

import java.util.UUID;

public interface OutboxPublisher {
    UUID publish(UUID eventId, String eventType, String aggregateType, UUID aggregateId, String correlationId, String payload);
}
