package com.project.modules.inventory.api;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface GlassRemnantPort {

    record RemnantMatchQuery(
            String glassType,
            BigDecimal thicknessMm,
            BigDecimal minWidthMm,
            BigDecimal minHeightMm
    ) {}

    record RemnantCreateCommand(
            UUID sourceMaterialId,
            UUID sourceRunId,
            String remnantCode,
            String glassType,
            BigDecimal thicknessMm,
            BigDecimal widthMm,
            BigDecimal heightMm,
            UUID rackId,
            String location,
            String notes
    ) {}

    record RemnantView(
            UUID id,
            String remnantCode,
            UUID sourceMaterialId,
            UUID sourceRunId,
            String glassType,
            BigDecimal thicknessMm,
            BigDecimal widthMm,
            BigDecimal heightMm,
            BigDecimal areaSqm,
            UUID rackId,
            String location,
            String status,
            UUID reservedForRunId,
            Long version
    ) {}

    List<RemnantView> findMatchingAvailable(RemnantMatchQuery query);

    RemnantView createRemnant(RemnantCreateCommand command);

    RemnantView reserveRemnant(UUID remnantId, UUID runId, Long expectedVersion);

    RemnantView consumeRemnant(UUID remnantId, UUID runId, Long expectedVersion);

    default void deductRawMaterialForCuttingRun(
            UUID materialId, UUID runId, String runName, BigDecimal sheetsUsed, UUID actorId) {}
}
