package com.project.modules.production.api;

import java.time.Instant;
import java.util.UUID;

public record ScheduleRescheduledEvent(
        UUID tenantId,
        UUID allocationId,
        UUID jobCardId,
        UUID routingStepId,
        UUID workCenterId,
        UUID machineId,
        Instant previousStart,
        Instant previousEnd,
        Instant scheduledStart,
        Instant scheduledEnd,
        String reason,
        Instant occurredAt
) {}
