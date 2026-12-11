package com.project.modules.sales.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class SalesDtos {
    private SalesDtos() {}

    public record SalesEnquiryCreateRequest(
            @NotNull UUID customerId, UUID projectId, UUID crmEnquiryId,
            LocalDate requiredByDate, String productRequirements, String notes
    ) {}

    public record SalesEnquiryResponse(
            UUID id,
            UUID tenantId,
            String enquiryNo,
            UUID customerId,
            UUID projectId,
            UUID crmEnquiryId,
            String status,
            LocalDate requiredByDate,
            String productRequirements,
            String notes,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record QuotationItemInput(
            @NotBlank String description, String glassType, BigDecimal thicknessMm,
            BigDecimal widthMm, BigDecimal heightMm, int quantity, @NotNull BigDecimal unitPrice,
            UUID glass3dConfigurationId, UUID glass3dModelId
    ) {}

    public record QuotationCreateRequest(
            @NotNull UUID customerId, UUID projectId, UUID salesEnquiryId, UUID estimationId,
            String currencyCode, BigDecimal discountAmount, BigDecimal taxPercent,
            LocalDate validUntil, String notes, List<QuotationItemInput> items
    ) {}

    public record QuotationResponse(
            UUID id,
            UUID tenantId,
            String quotationNo,
            UUID customerId,
            UUID projectId,
            UUID salesEnquiryId,
            UUID estimationId,
            Integer revisionNo,
            String status,
            String currencyCode,
            BigDecimal subtotal,
            BigDecimal discountAmount,
            BigDecimal taxPercent,
            BigDecimal taxAmount,
            BigDecimal totalAmount,
            LocalDate validUntil,
            String customerPoNumber,
            LocalDate customerPoDate,
            String approvedBy,
            Instant approvedAt,
            String notes,
            String createdBy,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record QuotationItemResponse(
            UUID id,
            UUID tenantId,
            UUID quotationId,
            Integer revisionNo,
            Integer lineNo,
            String description,
            String glassType,
            BigDecimal thicknessMm,
            BigDecimal widthMm,
            BigDecimal heightMm,
            BigDecimal areaM2,
            Integer quantity,
            BigDecimal unitPrice,
            BigDecimal lineTotal,
            UUID glass3dConfigurationId,
            UUID glass3dModelId
    ) {}

    public record QuotationDetailResponse(QuotationResponse quotation, List<QuotationItemResponse> items) {}

    public record AcceptQuotationRequest(String customerPoNumber, LocalDate customerPoDate) {}

    public record SalesOrderAmendRequest(@NotBlank String reason, @NotNull BigDecimal newTotal, LocalDate deliveryDate) {}

    public record SalesOrderResponse(
            UUID id,
            UUID tenantId,
            String salesOrderNo,
            UUID customerId,
            UUID projectId,
            UUID quotationId,
            String customerPoNumber,
            String status,
            String currencyCode,
            BigDecimal subtotal,
            BigDecimal discountAmount,
            BigDecimal taxPercent,
            BigDecimal taxAmount,
            BigDecimal totalAmount,
            LocalDate deliveryDate,
            Integer amendmentCount,
            UUID productionOrderId,
            String notes,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record SalesOrderAmendmentResponse(
            UUID id,
            UUID tenantId,
            UUID salesOrderId,
            Integer amendmentNo,
            String reason,
            BigDecimal previousTotal,
            BigDecimal newTotal,
            String amendedBy,
            Instant amendedAt
    ) {}

    public record SalesOrderDetailResponse(SalesOrderResponse order, List<SalesOrderAmendmentResponse> amendments) {}

    public record SalesOrderImpactRequest(
            BigDecimal newSubtotal,
            BigDecimal discountAmount,
            BigDecimal taxPercent,
            BigDecimal estimatedCost,
            String reason
    ) {}

    public record SalesOrderImpactResponse(
            UUID salesOrderId,
            String salesOrderNo,
            BigDecimal previousTotal,
            BigDecimal newSubtotal,
            BigDecimal discountAmount,
            BigDecimal taxAmount,
            BigDecimal newTotal,
            BigDecimal deltaAmount,
            BigDecimal totalAreaM2,
            BigDecimal estimatedCost,
            BigDecimal estimatedMarginAmount,
            BigDecimal estimatedMarginPercent,
            Integer amendmentCount,
            Instant recalculatedAt
    ) {}

    public record PipelineSummaryResponse(
            long enquiryCount, long quotationDraftCount, long quotationPendingApprovalCount,
            long quotationSentCount, long quotationAcceptedCount, long salesOrderCount,
            BigDecimal pipelineValue, BigDecimal wonValue
    ) {}
}
