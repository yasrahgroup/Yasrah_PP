package com.project.modules.glassengineering.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class CuttingOptimizationDtos {

    private CuttingOptimizationDtos() {}

    public record OrderPartDemand(
            String orderRef,
            UUID productionOrderId,
            @NotBlank String partName,
            @NotNull @DecimalMin("10") BigDecimal widthMm,
            @NotNull @DecimalMin("10") BigDecimal heightMm,
            @Min(1) Integer quantity,
            Boolean allowRotation
    ) {}

    public record CuttingOptimizationRunCreateRequest(
            @NotBlank String name,
            String description,
            UUID estimationId,
            UUID materialId,
            String glassType,
            @NotBlank String glassSpec,
            @NotNull @DecimalMin("100") BigDecimal sheetWidthMm,
            @NotNull @DecimalMin("100") BigDecimal sheetHeightMm,
            @NotNull @DecimalMin("1") BigDecimal sheetThicknessMm,
            @DecimalMin("0") BigDecimal kerfMm,
            @DecimalMin("0") BigDecimal trimMarginMm,
            Boolean allowRotation,
            String engineCode,
            Boolean useRemnants,
            Boolean applyRemnants,
            Boolean createOffcutRemnants,
            @DecimalMin("50") BigDecimal minRemnantWidthMm,
            @DecimalMin("50") BigDecimal minRemnantHeightMm,
            @NotEmpty @Valid List<OrderPartDemand> parts
    ) {}

    public record PlacedPartDto(
            String partId,
            String orderRef,
            UUID productionOrderId,
            String partName,
            BigDecimal xMm,
            BigDecimal yMm,
            BigDecimal widthMm,
            BigDecimal heightMm,
            boolean rotated
    ) {}

    public record GuillotineCutLineDto(
            String orientation,
            BigDecimal coordinateMm,
            BigDecimal startMm,
            BigDecimal endMm
    ) {}

    public record CandidateOffcutDto(
            BigDecimal xMm,
            BigDecimal yMm,
            BigDecimal widthMm,
            BigDecimal heightMm,
            BigDecimal areaSqm
    ) {}

    public record OptimizedSheetPlanDto(
            int sheetIndex,
            String sourceType,
            UUID remnantId,
            String remnantCode,
            BigDecimal sheetWidthMm,
            BigDecimal sheetHeightMm,
            BigDecimal usedAreaSqm,
            BigDecimal wasteAreaSqm,
            BigDecimal utilizationPct,
            List<PlacedPartDto> placements,
            List<GuillotineCutLineDto> guillotineCuts,
            List<CandidateOffcutDto> offcuts
    ) {}

    public record CuttingOptimizationRunResponse(
            UUID id,
            UUID tenantId,
            UUID estimationId,
            String name,
            String description,
            String engineCode,
            String algorithmVersion,
            BigDecimal sheetWidthMm,
            BigDecimal sheetHeightMm,
            BigDecimal sheetThicknessMm,
            String glassSpec,
            Integer patternCount,
            Integer totalSheetsUsed,
            BigDecimal totalWasteQty,
            BigDecimal wastePercent,
            BigDecimal optimizationScore,
            Integer remnantsUsedCount,
            Integer remnantsCreatedCount,
            String status,
            Instant generatedAt,
            Instant completedAt,
            String notes,
            List<OptimizedSheetPlanDto> sheets,
            List<OrderPartDemand> unplacedParts,
            List<UUID> createdRemnantIds,
            Integer version,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record RemnantMatchRequest(
            Boolean apply,
            String glassType
    ) {}

    public record MatchedRemnantDto(
            UUID remnantId,
            String remnantCode,
            BigDecimal widthMm,
            BigDecimal heightMm,
            BigDecimal areaSqm,
            String status,
            Long version
    ) {}

    public record RemnantMatchResponse(
            UUID runId,
            boolean applied,
            List<MatchedRemnantDto> matchedRemnants,
            BigDecimal totalMatchedAreaSqm
    ) {}

    public record MachineExportResponse(
            UUID exportId,
            UUID runId,
            String format,
            String fileName,
            String contentType,
            String checksumSha256,
            String payload,
            Instant exportedAt
    ) {}
}
