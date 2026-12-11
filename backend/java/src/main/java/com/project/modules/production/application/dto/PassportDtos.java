package com.project.modules.production.application.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class PassportDtos {

    private PassportDtos() {}

    public record GlassPassportCreateRequest(
            String passportCode,
            UUID productionOrderId,
            UUID jobCardId,
            UUID customerId,
            UUID glassConfigurationId,
            String rawMaterialBatchRef,
            String furnaceBatchRef,
            String currentStage,
            @Min(1) Integer liteIndex
    ) {}

    public record GlassPassportEventCreateRequest(
            @NotBlank String eventType,
            @NotBlank String stage,
            UUID workCenterId,
            UUID machineId,
            String payloadJson,
            String qcStatus,
            String furnaceBatchRef,
            UUID dispatchNoteId,
            String installationRef
    ) {}

    public record GlassPassportEventResponse(
            UUID id,
            String eventType,
            String stage,
            UUID workCenterId,
            UUID machineId,
            UUID operatorUserId,
            String payloadJson,
            Instant recordedAt
    ) {}

    public record GlassPassportResponse(
            UUID id,
            UUID tenantId,
            String passportCode,
            UUID qrToken,
            String accessLevel,
            UUID productionOrderId,
            UUID jobCardId,
            UUID customerId,
            UUID glassConfigurationId,
            String rawMaterialBatchRef,
            String furnaceBatchRef,
            String currentStage,
            String qcStatus,
            UUID dispatchNoteId,
            String installationRef,
            Integer liteIndex,
            Long version,
            Instant createdAt,
            Instant updatedAt,
            List<GlassPassportEventResponse> events
    ) {}
}
