package com.project.modules.finance.api;

import com.project.modules.finance.api.ManufacturingCostDtos.*;

import java.util.UUID;

public interface ManufacturingCostPort {
    ManufacturingCostLedgerDto getOrderCostLedger(UUID orderId);
    ManufacturingCostLedgerDto recalculateOrderCosts(UUID orderId, ManufacturingCostRecalculateRequest request);
    CostVarianceSummaryDto getVarianceSummary(String status);
}
