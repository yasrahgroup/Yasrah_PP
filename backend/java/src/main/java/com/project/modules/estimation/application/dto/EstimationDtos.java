package com.project.modules.estimation.application.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class EstimationDtos {
    private EstimationDtos() {}

    public record TaxConfigurationResponse(
            UUID id,
            UUID tenantId,
            String taxCode,
            String taxName,
            String countryCode,
            BigDecimal ratePercent,
            @JsonProperty("default") boolean isDefault,
            boolean active,
            Instant createdAt
    ) {}

    public record EstimationRecordResponse(
            UUID id,
            UUID tenantId,
            String estimationNo,
            UUID customerId,
            UUID projectId,
            UUID surveyId,
            String status,
            String currencyCode,
            BigDecimal totalAreaM2,
            BigDecimal totalAreaSqft,
            BigDecimal sheetWidthMm,
            BigDecimal sheetHeightMm,
            BigDecimal wastagePercent,
            BigDecimal yieldPercent,
            BigDecimal materialCost,
            BigDecimal laborCost,
            BigDecimal processingCost,
            BigDecimal temperingCost,
            BigDecimal laminationCost,
            BigDecimal iguCost,
            BigDecimal packingCost,
            BigDecimal transportCost,
            BigDecimal installationCost,
            BigDecimal overheadCost,
            BigDecimal marginPercent,
            BigDecimal discountPercent,
            String taxCode,
            BigDecimal taxPercent,
            BigDecimal taxAmount,
            BigDecimal finalAmount,
            String formulaConfigJson,
            String notes,
            String createdBy,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record EstimationRecordItemResponse(
            UUID id,
            UUID tenantId,
            UUID estimationId,
            Integer lineNo,
            String description,
            String glassType,
            BigDecimal thicknessMm,
            BigDecimal widthMm,
            BigDecimal heightMm,
            Integer quantity,
            BigDecimal areaM2,
            BigDecimal areaSqft,
            BigDecimal unitRatePerM2,
            BigDecimal temperingRatePerM2,
            BigDecimal laminationRatePerM2,
            BigDecimal iguRatePerM2,
            BigDecimal processingCost,
            BigDecimal laborCost,
            BigDecimal lineTotal
    ) {}

    public record EstimationDetailResponse(
            EstimationRecordResponse estimation,
            List<EstimationRecordItemResponse> items,
            int estimatedSheetsRequired
    ) {}

    public record BoqRecordResponse(
            UUID id,
            UUID tenantId,
            String boqNo,
            UUID projectId,
            UUID customerId,
            UUID estimationId,
            UUID quotationId,
            UUID designId,
            UUID designVersionId,
            Integer revisionNo,
            String status,
            BigDecimal totalAreaM2,
            BigDecimal totalAmount,
            String approvedBy,
            Instant approvedAt,
            UUID supersededBy,
            String notes,
            String createdBy,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record BoqItemResponse(
            UUID id,
            UUID tenantId,
            UUID boqId,
            Integer lineNo,
            String itemCode,
            String description,
            String glassType,
            BigDecimal thicknessMm,
            BigDecimal widthMm,
            BigDecimal heightMm,
            BigDecimal quantity,
            BigDecimal areaM2,
            BigDecimal wastagePercent,
            BigDecimal unitCost,
            BigDecimal lineTotal,
            Instant createdAt
    ) {}

    public record BoqDetailResponse(
            BoqRecordResponse boq,
            List<BoqItemResponse> items
    ) {}
}
