package com.project.modules.inventory.application.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public class PackingDtos {

    public record PackingBatchCreate(
            @NotNull UUID jobCardId,
            @NotBlank String stationCode,
            @NotBlank String rackNo,
            @NotNull @Min(1) Integer packedQty,
            String comments
    ) {}

    public record PackingBatchResponse(
            UUID id,
            UUID routingStepId,
            UUID operatorId,
            String rackNo,
            Integer packedQty,
            String comments,
            Instant packedAt
    ) {}

    public record PackingBalanceResponse(
            int qcApproved,
            int totalPacked,
            int packableBalance
    ) {}

    public record ProductionOrderSummary(
            UUID id,
            String orderNo,
            String customerName,
            String projectName,
            String productName,
            Integer quantity,
            double areaM2,
            LocalDate deliveryDate,
            String status,
            String jobCardNo,
            UUID jobCardId,
            double progressPct
    ) {}

    public record ProductionSummaryResponse(
            int totalOrders,
            int inProduction,
            int completed,
            int overdue,
            List<ProductionOrderSummary> orders
    ) {}
}
