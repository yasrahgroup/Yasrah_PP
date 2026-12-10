package com.project.modules.production.api;

import java.time.Instant;
import java.util.UUID;

public record GlassPassportRecordedEvent(
        UUID tenantId,
        UUID passportId,
        String passportCode,
        UUID productionOrderId,
        UUID jobCardId,
        String stage,
        String eventType,
        UUID operatorUserId,
        Instant occurredAt
) {}
