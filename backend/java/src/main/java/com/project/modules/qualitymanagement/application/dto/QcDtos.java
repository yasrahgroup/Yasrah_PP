package com.project.modules.qualitymanagement.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public class QcDtos {

    public record HoldItemCreate(
            @NotBlank String referenceNo,
            @NotNull @Min(1) Integer quantity,
            @NotBlank String reason
    ) {}

    public record QcInspectionCreate(
            @NotNull UUID jobCardId,
            @NotNull @Min(1) Integer checkedQty,
            @NotNull @Min(0) Integer approvedQty,
            @NotNull @Min(0) Integer holdQty,
            String comments,
            @Valid List<HoldItemCreate> holds
    ) {}

    public record QcInspectionResponse(
            UUID id,
            UUID routingStepId,
            UUID inspectorId,
            Integer checkedQty,
            Integer approvedQty,
            Integer holdQty,
            String comments,
            Instant inspectedAt,
            int packableBalance
    ) {}

    public record ReworkItemResponse(
            UUID id,
            UUID qcInspectionId,
            String referenceNo,
            Integer quantity,
            String reason,
            String disposition,
            String correctiveAction,
            UUID reinspectedBy,
            String decision,
            String comments,
            Instant releasedAt,
            Integer version
    ) {}

    public record ReworkResolution(
            @NotBlank(message = "Corrective action is required") String correctiveAction,
            @NotBlank @Pattern(regexp = "^(RELEASED|REJECTED)$", message = "Decision must be RELEASED or REJECTED")
            String decision,
            String comments,
            Integer expectedVersion
    ) {}
}
