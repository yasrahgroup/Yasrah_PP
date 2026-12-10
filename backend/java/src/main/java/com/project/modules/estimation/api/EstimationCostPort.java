package com.project.modules.estimation.api;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

public interface EstimationCostPort {

    Optional<PlannedCostBreakdown> findPlannedCost(UUID estimationId);

    Optional<PlannedCostBreakdown> findLatestApprovedPlannedCostForCustomerOrProject(UUID customerId, UUID projectId);

    record PlannedCostBreakdown(
            UUID estimationId,
            String estimationNo,
            String currencyCode,
            BigDecimal plannedMaterialCost,
            BigDecimal plannedFurnaceCost,
            BigDecimal plannedLaborCost,
            BigDecimal plannedReworkScrapCost,
            BigDecimal plannedTotal
    ) {}
}
