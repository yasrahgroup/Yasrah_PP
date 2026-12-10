package com.project.modules.glassengineering.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class GlassConfigurationDtos {

    private GlassConfigurationDtos() {}

    public record GlassLayerRequest(
            @Min(1) Integer layerSequence,
            @NotBlank String layerType,
            UUID materialId,
            String glassType,
            @NotNull @DecimalMin("0") BigDecimal thicknessMm,
            String tint,
            String coating,
            String spacerMaterial,
            String gasFill,
            String interlayerType,
            String propertiesJson
    ) {}

    public record GlassLayerResponse(
            UUID id,
            Integer layerSequence,
            String layerType,
            UUID materialId,
            String glassType,
            BigDecimal thicknessMm,
            String tint,
            String coating,
            String spacerMaterial,
            String gasFill,
            String interlayerType,
            String propertiesJson
    ) {}

    public record GlassConfigurationCreateRequest(
            @NotBlank String code,
            @NotBlank String name,
            String description,
            @NotBlank String glazingType,
            String shape,
            @NotNull @DecimalMin("10") BigDecimal widthMm,
            @NotNull @DecimalMin("10") BigDecimal heightMm,
            Boolean temperingRequired,
            Boolean heatSoakRequired,
            String edgeProcessType,
            @Min(0) Integer drillingCount,
            @Min(0) Integer cutoutCount,
            String customPropertiesJson,
            @Valid List<GlassLayerRequest> layers
    ) {}

    public record GlassConfigurationUpdateRequest(
            String name,
            String description,
            String glazingType,
            String shape,
            @DecimalMin("10") BigDecimal widthMm,
            @DecimalMin("10") BigDecimal heightMm,
            Boolean temperingRequired,
            Boolean heatSoakRequired,
            String edgeProcessType,
            @Min(0) Integer drillingCount,
            @Min(0) Integer cutoutCount,
            String customPropertiesJson,
            @Valid List<GlassLayerRequest> layers,
            Long expectedVersion
    ) {}

    public record GlassConfigurationApproveRequest(
            String approvedBy,
            Long expectedVersion
    ) {}

    public record ValidationIssue(
            String code,
            String severity,
            String field,
            String message
    ) {}

    public record GlassValidationResult(
            boolean valid,
            String validationStatus,
            BigDecimal totalThicknessMm,
            BigDecimal estimatedUValueWm2k,
            BigDecimal estimatedAcousticDb,
            BigDecimal lightTransmissionPct,
            BigDecimal shgc,
            boolean temperingRequired,
            boolean heatSoakRequired,
            List<ValidationIssue> issues
    ) {}

    public record BomComponentDto(
            int lineNo,
            String componentType,
            String materialCode,
            String description,
            BigDecimal quantity,
            String unit,
            String notes
    ) {}

    public record RoutingStepDto(
            int sequence,
            String stage,
            String operationCode,
            String operationName,
            String workCenterCode,
            String qtyType,
            int setupMinutes,
            BigDecimal runMinutesPerUnit,
            BigDecimal estimatedMinutes,
            BigDecimal ratePerUnit
    ) {}

    public record BomAndRoutingResult(
            UUID configurationId,
            String glazingType,
            List<BomComponentDto> bom,
            List<RoutingStepDto> routing
    ) {}

    public record GlassConfigurationResponse(
            UUID id,
            UUID tenantId,
            String code,
            String name,
            String description,
            String glazingType,
            String shape,
            BigDecimal widthMm,
            BigDecimal heightMm,
            BigDecimal totalThicknessMm,
            BigDecimal uValueWm2k,
            BigDecimal acousticDb,
            BigDecimal lightTransmissionPct,
            BigDecimal shgc,
            boolean temperingRequired,
            boolean heatSoakRequired,
            String edgeProcessType,
            Integer drillingCount,
            Integer cutoutCount,
            String customPropertiesJson,
            String validationStatus,
            List<ValidationIssue> validationIssues,
            List<BomComponentDto> bom,
            List<RoutingStepDto> routing,
            String status,
            String approvedBy,
            Instant approvedAt,
            Long version,
            Instant createdAt,
            Instant updatedAt,
            List<GlassLayerResponse> layers
    ) {}

    public record OperationCatalogCreateRequest(
            @NotBlank String operationCode,
            @NotBlank String operationName,
            @NotBlank String stage,
            String defaultWorkCenterCode,
            String qtyType,
            @Min(0) Integer setupMinutes,
            @DecimalMin("0") BigDecimal runMinutesPerUnit,
            @DecimalMin("0") BigDecimal ratePerUnit,
            String applicableGlazingTypes,
            Boolean active
    ) {}

    public record OperationCatalogResponse(
            UUID id,
            String operationCode,
            String operationName,
            String stage,
            String defaultWorkCenterCode,
            String qtyType,
            Integer setupMinutes,
            BigDecimal runMinutesPerUnit,
            BigDecimal ratePerUnit,
            String applicableGlazingTypes,
            boolean active
    ) {}

    public record BomRoutingRuleCreateRequest(
            @NotBlank String ruleCode,
            @NotBlank String ruleName,
            String glazingType,
            @NotBlank String conditionAttribute,
            @NotBlank String conditionOperator,
            String conditionValue,
            String targetStage,
            String operationCode,
            String bomComponentType,
            String bomMaterialCode,
            @Min(1) Integer sequenceOrder,
            @NotBlank String qtyFormula,
            Boolean active
    ) {}

    public record BomRoutingRuleResponse(
            UUID id,
            String ruleCode,
            String ruleName,
            String glazingType,
            String conditionAttribute,
            String conditionOperator,
            String conditionValue,
            String targetStage,
            String operationCode,
            String bomComponentType,
            String bomMaterialCode,
            Integer sequenceOrder,
            String qtyFormula,
            boolean active
    ) {}
}
