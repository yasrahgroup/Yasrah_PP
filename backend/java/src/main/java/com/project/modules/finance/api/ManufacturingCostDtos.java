package com.project.modules.finance.api;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ManufacturingCostDtos {
    private ManufacturingCostDtos() {}

    public record ManufacturingCostRecalculateRequest(
            UUID estimationId,
            BigDecimal plannedMaterialOverride,
            BigDecimal plannedFurnaceOverride,
            BigDecimal plannedLaborOverride,
            BigDecimal plannedReworkScrapOverride,
            BigDecimal additionalMaterialCost,
            BigDecimal additionalFurnaceCost,
            BigDecimal additionalLaborCost,
            BigDecimal additionalReworkScrapCost,
            BigDecimal furnaceRatePerHour,
            BigDecimal laborRatePerHour,
            BigDecimal reworkUnitCost,
            BigDecimal scrapUnitCost,
            String status,
            String notes
    ) {}

    public record ManufacturingCostLineDto(
            UUID id,
            UUID ledgerId,
            String costCategory,
            String sourceType,
            UUID sourceId,
            String description,
            BigDecimal quantity,
            BigDecimal unitCost,
            BigDecimal plannedAmount,
            BigDecimal actualAmount,
            BigDecimal varianceAmount,
            Instant occurredAt,
            Instant createdAt
    ) {}

    public record ManufacturingCostLedgerDto(
            UUID id,
            UUID tenantId,
            UUID productionOrderId,
            UUID estimationId,
            String currencyCode,
            BigDecimal plannedMaterialCost,
            BigDecimal plannedFurnaceCost,
            BigDecimal plannedLaborCost,
            BigDecimal plannedReworkScrapCost,
            BigDecimal plannedTotal,
            BigDecimal actualMaterialCost,
            BigDecimal actualFurnaceCost,
            BigDecimal actualLaborCost,
            BigDecimal actualReworkScrapCost,
            BigDecimal actualTotal,
            BigDecimal varianceAmount,
            BigDecimal variancePercent,
            String status,
            String notes,
            Instant lastCalculatedAt,
            Long version,
            Instant createdAt,
            Instant updatedAt,
            List<ManufacturingCostLineDto> lines
    ) {}

    public record CostVarianceSummaryDto(
            long orderCount,
            BigDecimal totalPlannedCost,
            BigDecimal totalActualCost,
            BigDecimal totalVarianceAmount,
            BigDecimal averageVariancePercent,
            List<ManufacturingCostLedgerDto> orders
    ) {}
}
