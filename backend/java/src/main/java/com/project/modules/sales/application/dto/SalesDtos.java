package com.project.modules.sales.application.dto;

import com.project.modules.sales.domain.model.QuotationEntity;
import com.project.modules.sales.domain.model.QuotationItemEntity;
import com.project.modules.sales.domain.model.SalesOrderAmendmentEntity;
import com.project.modules.sales.domain.model.SalesOrderEntity;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class SalesDtos {
    private SalesDtos() {}

    public record SalesEnquiryCreateRequest(
            @NotNull UUID customerId, UUID projectId, UUID crmEnquiryId,
            LocalDate requiredByDate, String productRequirements, String notes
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

    public record QuotationDetailResponse(QuotationEntity quotation, List<QuotationItemEntity> items) {}

    public record AcceptQuotationRequest(String customerPoNumber, LocalDate customerPoDate) {}

    public record SalesOrderAmendRequest(@NotBlank String reason, @NotNull BigDecimal newTotal, LocalDate deliveryDate) {}

    public record SalesOrderDetailResponse(SalesOrderEntity order, List<SalesOrderAmendmentEntity> amendments) {}

    public record PipelineSummaryResponse(
            long enquiryCount, long quotationDraftCount, long quotationPendingApprovalCount,
            long quotationSentCount, long quotationAcceptedCount, long salesOrderCount,
            BigDecimal pipelineValue, BigDecimal wonValue
    ) {}
}
