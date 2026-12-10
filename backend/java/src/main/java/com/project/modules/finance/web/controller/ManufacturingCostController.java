package com.project.modules.finance.web.controller;

import com.project.modules.finance.api.ManufacturingCostDtos.*;
import com.project.modules.finance.api.ManufacturingCostPort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/finance/manufacturing-costs")
public class ManufacturingCostController {

    private final ManufacturingCostPort manufacturingCostPort;

    public ManufacturingCostController(ManufacturingCostPort manufacturingCostPort) {
        this.manufacturingCostPort = manufacturingCostPort;
    }

    @GetMapping("/orders/{orderId}")
    @PreAuthorize("@authz.allow(authentication, 'COST_INTELLIGENCE.VIEW', 'COST_INTELLIGENCE')")
    public ManufacturingCostLedgerDto getOrderCostLedger(@PathVariable UUID orderId) {
        return manufacturingCostPort.getOrderCostLedger(orderId);
    }

    @PostMapping("/orders/{orderId}/recalculate")
    @PreAuthorize("@authz.allow(authentication, 'COST_INTELLIGENCE.VIEW', 'COST_INTELLIGENCE')")
    public ManufacturingCostLedgerDto recalculateOrderCosts(
            @PathVariable UUID orderId,
            @RequestBody(required = false) ManufacturingCostRecalculateRequest request
    ) {
        return manufacturingCostPort.recalculateOrderCosts(orderId, request);
    }

    @GetMapping("/variance")
    @PreAuthorize("@authz.allow(authentication, 'COST_INTELLIGENCE.VIEW', 'COST_INTELLIGENCE')")
    public CostVarianceSummaryDto getVarianceSummary(@RequestParam(required = false) String status) {
        return manufacturingCostPort.getVarianceSummary(status);
    }
}
