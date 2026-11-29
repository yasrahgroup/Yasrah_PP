package com.project.modules.production.application.dto;

import com.project.modules.sales.application.dto.OrderDtos;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public class JobCardDtos {

    public record RoutingStepSummary(
            UUID id,
            Integer sequence,
            String stage,
            UUID workCenterId,
            String workCenterCode,
            String workCenterName,
            BigDecimal plannedQty,
            String qtyUnit,
            String status,
            Integer completedQty,
            Instant startAt,
            Instant endAt,
            String operatorName,
            Integer version
    ) {}

    public record JobCardResponse(
            UUID id,
            String jobCardNo,
            UUID productionOrderId,
            UUID qrToken,
            String status,
            Instant createdAt,
            Instant closedAt,
            Instant qrExpiresAt,
            Integer version
    ) {}

    public record JobCardDetailResponse(
            UUID id,
            String jobCardNo,
            UUID productionOrderId,
            UUID qrToken,
            String status,
            Instant createdAt,
            Instant closedAt,
            Instant qrExpiresAt,
            Integer version,
            OrderDtos.ProductionOrderResponse productionOrder,
            String customerName,
            String projectName,
            String productName,
            String productCode,
            Integer litesPerUnit,
            List<RoutingStepSummary> routingSteps
    ) {}

    public record QrResponse(
            String qrUrl,
            UUID qrToken,
            String jobCardNo,
            Instant qrExpiresAt
    ) {}

    public record JobCardCloseResponse(
            boolean success,
            String message,
            String jobCardNo,
            List<String> incompleteSteps
    ) {}
}
