package com.project.modules.inventory.application.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public final class GlassRemnantDtos {

    private GlassRemnantDtos() {}

    public record GlassRemnantCreateRequest(
            UUID sourceMaterialId,
            UUID sourceRunId,
            String remnantCode,
            @NotBlank String glassType,
            @NotNull @DecimalMin("0.5") BigDecimal thicknessMm,
            @NotNull @DecimalMin("1.0") BigDecimal widthMm,
            @NotNull @DecimalMin("1.0") BigDecimal heightMm,
            UUID rackId,
            String location,
            String notes
    ) {}

    public record GlassRemnantActionRequest(
            UUID runId,
            Long expectedVersion,
            String notes
    ) {}

    public record GlassRemnantResponse(
            UUID id,
            UUID tenantId,
            UUID sourceMaterialId,
            UUID sourceRunId,
            String remnantCode,
            String glassType,
            BigDecimal thicknessMm,
            BigDecimal widthMm,
            BigDecimal heightMm,
            BigDecimal areaSqm,
            UUID rackId,
            String location,
            String status,
            UUID reservedForRunId,
            Instant consumedAt,
            String notes,
            Long version,
            Instant createdAt,
            Instant updatedAt
    ) {}
}
