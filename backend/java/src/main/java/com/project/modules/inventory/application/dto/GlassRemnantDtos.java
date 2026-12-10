package com.project.modules.inventory.application.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class GlassRemnantDtos {

    private GlassRemnantDtos() {}

    public record CreateRemnantRequest(
            UUID parentMaterialId,
            @NotBlank String glassType,
            @NotNull @DecimalMin("1.0") BigDecimal thicknessMm,
            @NotNull @DecimalMin("50.0") BigDecimal widthMm,
            @NotNull @DecimalMin("50.0") BigDecimal heightMm,
            UUID sourcePatternId,
            UUID sourceJobCardId,
            Integer sourceSheetIndex,
            UUID warehouseId,
            String rackCode,
            String location,
            String batchNo,
            BigDecimal unitCostPerM2,
            String notes,
            boolean autoRegister
    ) {}

    public record BatchCreateRemnantsRequest(
            UUID sourcePatternId,
            UUID sourceJobCardId,
            UUID parentMaterialId,
            @NotBlank String glassType,
            @NotNull @DecimalMin("1.0") BigDecimal thicknessMm,
            BigDecimal unitCostPerM2,
            String rackCode,
            String location,
            boolean autoRegister,
            @NotNull List<RemnantDimensionInput> offcuts
    ) {}

    public record RemnantDimensionInput(
            @NotNull @DecimalMin("50.0") BigDecimal widthMm,
            @NotNull @DecimalMin("50.0") BigDecimal heightMm,
            Integer sourceSheetIndex,
            String notes
    ) {}

    public record RegisterRemnantRequest(
            UUID warehouseId,
            @NotBlank String rackCode,
            String location,
            String batchNo,
            String notes
    ) {}

    public record ReserveRemnantRequest(
            UUID orderId,
            UUID jobCardId,
            String notes
    ) {}

    public record ReuseRemnantRequest(
            UUID orderId,
            UUID jobCardId,
            BigDecimal usedAreaM2,
            String notes
    ) {}

    public record ScrapRemnantRequest(
            @NotBlank String reason
    ) {}

    public record MatchRemnantRequest(
            String glassType,
            BigDecimal thicknessMm,
            @NotNull @DecimalMin("1.0") BigDecimal requiredWidthMm,
            @NotNull @DecimalMin("1.0") BigDecimal requiredHeightMm,
            boolean allowRotation
    ) {}

    public record RemnantResponse(
            UUID id,
            String remnantCode,
            String qrPayload,
            UUID parentMaterialId,
            String glassType,
            BigDecimal thicknessMm,
            BigDecimal widthMm,
            BigDecimal heightMm,
            BigDecimal areaM2,
            String status,
            UUID sourcePatternId,
            UUID sourceJobCardId,
            Integer sourceSheetIndex,
            UUID warehouseId,
            String rackCode,
            String location,
            String batchNo,
            UUID reservedForOrderId,
            UUID reservedForJobId,
            String reservedBy,
            Instant reservedAt,
            UUID reusedInOrderId,
            UUID reusedInJobId,
            BigDecimal reusedAreaM2,
            Instant reusedAt,
            String scrappedReason,
            BigDecimal unitCostPerM2,
            BigDecimal estimatedValue,
            String notes,
            String createdBy,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record RemnantMatchResult(
            RemnantResponse remnant,
            boolean rotated,
            BigDecimal wasteAreaM2,
            BigDecimal fitUtilizationPct
    ) {}

    public record SpecYieldBreakdown(
            String glassType,
            BigDecimal thicknessMm,
            long totalCount,
            long availableCount,
            long reservedCount,
            long reusedCount,
            long scrappedCount,
            BigDecimal totalAreaM2,
            BigDecimal reusedAreaM2,
            BigDecimal availableAreaM2,
            BigDecimal reuseRatePct,
            BigDecimal recoveredValue
    ) {}

    public record RemnantYieldReport(
            long totalRemnants,
            long identifiedCount,
            long registeredCount,
            long reservedCount,
            long reusedCount,
            long scrappedCount,
            BigDecimal totalCapturedAreaM2,
            BigDecimal availableAreaM2,
            BigDecimal reservedAreaM2,
            BigDecimal reusedAreaM2,
            BigDecimal scrappedAreaM2,
            BigDecimal reuseYieldPct,
            BigDecimal availableStockValue,
            BigDecimal recoveredValue,
            List<SpecYieldBreakdown> byGlassSpec
    ) {}
}
