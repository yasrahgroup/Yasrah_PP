package com.project.modules.qualitymanagement.application.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class QualityIntelligenceDtos {

    private QualityIntelligenceDtos() {}

    // --- QC Extension DTOs ---

    public record TemplateCreateRequest(
            @NotBlank String name,
            String inspectionType,
            String stage,
            String checklistJson
    ) {}

    public record TemplateResponse(
            UUID id,
            UUID tenantId,
            String name,
            String inspectionType,
            String stage,
            String checklistJson,
            boolean active,
            Instant createdAt
    ) {}

    public record DefectCategoryCreateRequest(
            @NotBlank String code,
            @NotBlank String name,
            String severity
    ) {}

    public record DefectCategoryResponse(
            UUID id,
            UUID tenantId,
            String code,
            String name,
            String severity,
            boolean active,
            Instant createdAt
    ) {}

    public record QcSummaryResponse(
            long totalInspections,
            long totalChecked,
            long totalApproved,
            long totalHold
    ) {}

    // --- NCR DTOs ---

    public record NcrCreateRequest(
            String ncrNumber,
            @NotNull UUID jobCardId,
            UUID passportId,
            UUID defectCategoryId,
            String severity,
            String rootCause,
            String containmentAction,
            String disposition,
            @DecimalMin("0.0") BigDecimal scrapQuantitySqm,
            UUID assignedToUserId
    ) {}

    public record NcrDispositionUpdateRequest(
            @NotBlank String disposition,
            @DecimalMin("0.0") BigDecimal scrapQuantitySqm,
            String rootCause,
            String containmentAction,
            String status,
            Long expectedVersion
    ) {}

    public record NcrCloseRequest(
            String rootCause,
            String containmentAction,
            Long expectedVersion
    ) {}

    public record NcrResponse(
            UUID id,
            UUID tenantId,
            String ncrNumber,
            UUID jobCardId,
            UUID passportId,
            UUID defectCategoryId,
            String severity,
            String rootCause,
            String containmentAction,
            String disposition,
            BigDecimal scrapQuantitySqm,
            String status,
            UUID assignedToUserId,
            Instant closedAt,
            Long version,
            Instant createdAt,
            Instant updatedAt
    ) {}

    // --- Inspection Measurements & SPC DTOs ---

    public record InspectionMeasurementCreateRequest(
            UUID inspectionId,
            UUID templateId,
            @NotNull UUID jobCardId,
            UUID passportId,
            @NotBlank String parameterName,
            @NotNull BigDecimal measuredValue,
            BigDecimal lowerSpecLimit,
            BigDecimal upperSpecLimit,
            Boolean passed
    ) {}

    public record InspectionMeasurementResponse(
            UUID id,
            UUID tenantId,
            UUID inspectionId,
            UUID templateId,
            UUID jobCardId,
            UUID passportId,
            String parameterName,
            BigDecimal measuredValue,
            BigDecimal lowerSpecLimit,
            BigDecimal upperSpecLimit,
            boolean passed,
            Instant inspectedAt
    ) {}

    public record DefectParetoItem(
            UUID defectCategoryId,
            String defectCode,
            String defectName,
            String severity,
            long count,
            double percentage,
            double cumulativePercentage,
            BigDecimal totalScrapSqm
    ) {}

    public record DefectParetoResponse(
            long totalNcrs,
            List<DefectParetoItem> items
    ) {}

    public record SpcMeasurementPoint(
            UUID id,
            UUID jobCardId,
            BigDecimal measuredValue,
            boolean passed,
            boolean outOfControl,
            Instant inspectedAt
    ) {}

    public record SpcReportResponse(
            String parameterName,
            int sampleCount,
            BigDecimal mean,
            BigDecimal sigma,
            BigDecimal ucl,
            BigDecimal lcl,
            BigDecimal lowerSpecLimit,
            BigDecimal upperSpecLimit,
            BigDecimal cp,
            BigDecimal cpk,
            int outOfControlCount,
            List<SpcMeasurementPoint> points
    ) {}

    public record ReleaseReadinessResponse(
            UUID jobCardId,
            boolean ready,
            int openNcrCount,
            int blockingNcrCount,
            int failedMeasurementCount,
            int totalMeasurementCount,
            List<String> blockingReasons
    ) {}
}
