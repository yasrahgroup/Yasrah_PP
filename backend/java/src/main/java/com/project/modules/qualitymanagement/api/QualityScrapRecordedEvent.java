package com.project.modules.qualitymanagement.api;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record QualityScrapRecordedEvent(
        UUID tenantId,
        UUID ncrId,
        UUID jobCardId,
        UUID passportId,
        BigDecimal scrapQuantitySqm,
        Instant occurredAt
) {}
