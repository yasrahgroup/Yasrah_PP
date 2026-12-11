package com.project.modules.inventory.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public class RawMaterialDtos {

    public record RawMaterialCreate(
            @NotBlank @Size(max = 40) String code,
            @NotBlank @Size(max = 160) String name,
            @NotBlank String materialType,
            @NotBlank String unitOfMeasure,
            @DecimalMin("0") BigDecimal thicknessMm,
            @DecimalMin("0") BigDecimal widthMm,
            @DecimalMin("0") BigDecimal heightMm,
            @Size(max = 40) String color,
            String specification,
            @DecimalMin("0") BigDecimal minStockLevel,
            @DecimalMin("0") BigDecimal reorderLevel,
            @DecimalMin("0") BigDecimal reorderQuantity,
            @DecimalMin("0") BigDecimal unitCost,
            @Size(min = 3, max = 3) String currency,
            Boolean active
    ) {}

    public record RawMaterialUpdate(
            @Size(min = 1, max = 160) String name,
            @DecimalMin("0") BigDecimal thicknessMm,
            @DecimalMin("0") BigDecimal widthMm,
            @DecimalMin("0") BigDecimal heightMm,
            @Size(max = 40) String color,
            String specification,
            @DecimalMin("0") BigDecimal minStockLevel,
            @DecimalMin("0") BigDecimal reorderLevel,
            @DecimalMin("0") BigDecimal reorderQuantity,
            @DecimalMin("0") BigDecimal unitCost,
            @Size(min = 3, max = 3) String currency,
            Boolean active
    ) {}

    public record RawMaterialResponse(
            UUID id,
            String code,
            String name,
            String materialType,
            String unitOfMeasure,
            BigDecimal thicknessMm,
            BigDecimal widthMm,
            BigDecimal heightMm,
            String color,
            String specification,
            BigDecimal minStockLevel,
            BigDecimal reorderLevel,
            BigDecimal reorderQuantity,
            BigDecimal unitCost,
            String currency,
            boolean active,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record RawMaterialStockCreate(
            UUID materialId,
            String location,
            String batchNo,
            @DecimalMin("0") BigDecimal quantityOnHand,
            @DecimalMin("0") BigDecimal quantityReserved,
            @DecimalMin("0") BigDecimal unitCost,
            Instant expiryDate
    ) {}

    public record RawMaterialStockUpdate(
            @DecimalMin("0") BigDecimal quantityOnHand,
            @DecimalMin("0") BigDecimal quantityReserved,
            @DecimalMin("0") BigDecimal unitCost,
            Instant expiryDate,
            Integer expectedVersion
    ) {
        public RawMaterialStockUpdate(
                BigDecimal quantityOnHand,
                BigDecimal quantityReserved,
                BigDecimal unitCost,
                Instant expiryDate
        ) {
            this(quantityOnHand, quantityReserved, unitCost, expiryDate, null);
        }
    }

    public record RawMaterialStockResponse(
            UUID id,
            UUID materialId,
            String location,
            String batchNo,
            BigDecimal quantityOnHand,
            BigDecimal quantityReserved,
            BigDecimal quantityAvailable,
            BigDecimal unitCost,
            Instant receivedAt,
            Instant expiryDate,
            String materialCode,
            String materialName
    ) {}

    public record RawMaterialMovementCreate(
            @NotNull UUID materialId,
            UUID stockEntryId,
            @NotBlank String movementType,
            @NotNull BigDecimal quantity,
            BigDecimal unitCost,
            String referenceType,
            UUID referenceId,
            String referenceNo,
            String fromLocation,
            String toLocation,
            String batchNo,
            String notes
    ) {}

    public record RawMaterialMovementResponse(
            UUID id,
            UUID materialId,
            UUID stockEntryId,
            String movementType,
            BigDecimal quantity,
            BigDecimal unitCost,
            String referenceType,
            UUID referenceId,
            String referenceNo,
            String fromLocation,
            String toLocation,
            UUID performedBy,
            String performerName,
            Instant createdAt,
            String materialCode,
            String notes
    ) {}

    public record StockAvailabilityResponse(
            UUID materialId,
            String materialCode,
            String materialName,
            BigDecimal totalOnHand,
            BigDecimal totalReserved,
            BigDecimal totalAvailable,
            String unitOfMeasure,
            boolean lowStock,
            boolean reorderNeeded,
            List<RawMaterialStockResponse> stockEntries
    ) {}

    public record CuttingPatternPartCreate(
            @NotBlank String partName,
            @NotNull @DecimalMin("0.01") BigDecimal widthMm,
            @NotNull @DecimalMin("0.01") BigDecimal heightMm,
            @Min(1) Integer quantityPerPattern,
            UUID materialId,
            Integer sequence
    ) {}

    public record CuttingPatternPartResponse(
            UUID id,
            UUID patternId,
            String partName,
            BigDecimal widthMm,
            BigDecimal heightMm,
            Integer quantityPerPattern,
            UUID materialId,
            Integer sequence
    ) {}

    public record CuttingPatternCreate(
            @NotBlank String name,
            String description,
            @NotNull @DecimalMin("0.01") BigDecimal sheetWidthMm,
            @NotNull @DecimalMin("0.01") BigDecimal sheetHeightMm,
            @NotNull @DecimalMin("0.01") BigDecimal sheetThicknessMm,
            @NotBlank String glassSpec,
            @Valid List<CuttingPatternPartCreate> parts
    ) {}

    public record CuttingPatternUpdate(
            String name,
            String description,
            @DecimalMin("0.01") BigDecimal sheetWidthMm,
            @DecimalMin("0.01") BigDecimal sheetHeightMm,
            @DecimalMin("0.01") BigDecimal sheetThicknessMm,
            String glassSpec
    ) {}

    public record CuttingPatternResponse(
            UUID id,
            String name,
            String description,
            BigDecimal sheetWidthMm,
            BigDecimal sheetHeightMm,
            BigDecimal sheetThicknessMm,
            String glassSpec,
            UUID createdBy,
            Instant createdAt,
            Instant updatedAt,
            List<CuttingPatternPartResponse> parts
    ) {}
}
