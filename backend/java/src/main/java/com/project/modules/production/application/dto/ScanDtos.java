package com.project.modules.production.application.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public class ScanDtos {

    public record ScanRequest(
            @NotNull(message = "QR token is required") UUID qrToken,
            @NotBlank(message = "Station code is required") String stationCode,
            @NotBlank(message = "Action is required")
            @Pattern(regexp = "^(START|CLOSE)$", message = "Action must be START or CLOSE")
            String action,
            @Min(0) Integer completedQty,
            @Min(0) Integer rejectedQty,
            @Min(0) Integer breakageQty,
            String batchNo,
            String comments
    ) {}

    public record ScanResponse(
            boolean accepted,
            String jobCardNo,
            String stage,
            String status,
            String serverTime,
            UUID routingStepId
    ) {}

    public record LookupStepInfo(
            UUID id,
            Integer sequence,
            String stage,
            String workCenterCode,
            String workCenterName,
            BigDecimal plannedQty,
            String qtyUnit,
            String status,
            boolean hasActiveStart,
            String startTime
    ) {}

    public record ScanLookupResponse(
            UUID jobCardId,
            String jobCardNo,
            UUID qrToken,
            String status,
            String suggestedAction,
            String orderNo,
            String customerName,
            String productName,
            String dimensions,
            Integer orderQuantity,
            double totalArea,
            LookupStepInfo currentStep
    ) {}

    public record ScanEventResponse(
            Long id,
            UUID eventUuid,
            UUID jobCardId,
            UUID routingStepId,
            UUID workCenterId,
            UUID operatorId,
            String action,
            Instant scannedAt,
            boolean accepted,
            String reason,
            String operatorName,
            String workCenterCode,
            String stage,
            String jobCardNo
    ) {}
}
