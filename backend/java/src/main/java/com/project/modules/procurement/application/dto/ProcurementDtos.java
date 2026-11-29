package com.project.modules.procurement.application.dto;

import com.project.modules.procurement.domain.model.GRNStatus;
import com.project.modules.procurement.domain.model.InvoiceMatchStatus;
import com.project.modules.procurement.domain.model.InspectionStatus;
import com.project.modules.procurement.domain.model.PurchaseOrderStatus;
import com.project.modules.procurement.domain.model.PurchaseRequisitionPriority;
import com.project.modules.procurement.domain.model.PurchaseRequisitionStatus;
import com.project.modules.procurement.domain.model.ReturnStatus;
import com.project.modules.procurement.domain.model.ReturnType;
import com.project.modules.procurement.domain.model.SupplierInvoiceStatus;
import com.project.modules.procurement.domain.model.SupplierQuotationStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class ProcurementDtos {

    private ProcurementDtos() {
    }

    // ============ SUPPLIER ============

    public record SupplierCreateRequest(
            @NotBlank @Size(max = 40) String code,
            @NotBlank @Size(max = 180) String name,
            @Email @Size(max = 160) String contactEmail,
            @Size(max = 40) String phone,
            @Size(max = 60) String paymentTerms
    ) {}

    public record SupplierResponse(
            UUID id,
            UUID tenantId,
            String code,
            String name,
            String contactEmail,
            String phone,
            String paymentTerms,
            boolean active,
            Integer version,
            Instant createdAt
    ) {}

    // ============ PURCHASE REQUISITION ============

    public record PurchaseRequisitionItemRequest(
            @NotBlank @Size(max = 60) String materialCode,
            @NotBlank @Size(max = 240) String description,
            @NotBlank @Size(max = 20) String unitOfMeasure,
            @NotNull @DecimalMin(value = "0.001") BigDecimal requestedQty,
            @DecimalMin(value = "0.00") BigDecimal estimatedUnitPrice,
            @Size(max = 2000) String notes
    ) {}

    public record PurchaseRequisitionCreateRequest(
            @NotNull UUID requestedBy,
            @Size(max = 80) String department,
            @NotNull PurchaseRequisitionPriority priority,
            LocalDate requiredDate,
            @Size(max = 2000) String notes,
            @NotEmpty @Valid List<PurchaseRequisitionItemRequest> items
    ) {}

    public record PurchaseRequisitionItemResponse(
            UUID id,
            String materialCode,
            String description,
            String unitOfMeasure,
            BigDecimal requestedQty,
            BigDecimal estimatedUnitPrice,
            String notes,
            Integer lineNumber
    ) {}

    public record PurchaseRequisitionResponse(
            UUID id,
            UUID tenantId,
            String prNumber,
            UUID requestedBy,
            String department,
            PurchaseRequisitionStatus status,
            PurchaseRequisitionPriority priority,
            LocalDate requiredDate,
            String notes,
            UUID approvedBy,
            Integer version,
            Instant createdAt,
            List<PurchaseRequisitionItemResponse> items
    ) {}

    // ============ SUPPLIER QUOTATION ============

    public record SupplierQuotationItemRequest(
            @NotBlank @Size(max = 60) String materialCode,
            @NotBlank @Size(max = 240) String description,
            @NotBlank @Size(max = 20) String unitOfMeasure,
            @NotNull @DecimalMin(value = "0.001") BigDecimal quotedQty,
            @NotNull @DecimalMin(value = "0.00") BigDecimal unitPrice,
            Integer leadTimeDays
    ) {}

    public record SupplierQuotationCreateRequest(
            @NotNull UUID supplierId,
            UUID requisitionId,
            @NotBlank @Size(max = 10) String currencyCode,
            @NotNull LocalDate validUntil,
            @Size(max = 2000) String termsConditions,
            @NotEmpty @Valid List<SupplierQuotationItemRequest> items
    ) {}

    public record SupplierQuotationItemResponse(
            UUID id,
            String materialCode,
            String description,
            String unitOfMeasure,
            BigDecimal quotedQty,
            BigDecimal unitPrice,
            Integer leadTimeDays,
            Integer lineNumber
    ) {}

    public record SupplierQuotationResponse(
            UUID id,
            UUID tenantId,
            String quotationNumber,
            UUID supplierId,
            UUID requisitionId,
            SupplierQuotationStatus status,
            String currencyCode,
            BigDecimal totalAmount,
            LocalDate validUntil,
            String termsConditions,
            Instant receivedAt,
            UUID reviewedBy,
            Instant reviewedAt,
            Integer version,
            Instant createdAt,
            List<SupplierQuotationItemResponse> items
    ) {}

    // ============ PURCHASE ORDER (existing) ============

    public record PurchaseOrderItemRequest(
            @NotBlank @Size(max = 60) String materialCode,
            @NotBlank @Size(max = 240) String description,
            @NotBlank @Size(max = 20) String unitOfMeasure,
            @NotNull @DecimalMin(value = "0.001") BigDecimal orderedQty,
            @NotNull @DecimalMin(value = "0.00") BigDecimal unitPrice
    ) {}

    public record PurchaseOrderCreateRequest(
            @NotNull UUID supplierId,
            @Size(max = 40) String branchCode,
            @Size(max = 10) String currencyCode,
            LocalDate expectedDeliveryDate,
            @Size(max = 2000) String notes,
            @NotEmpty @Valid List<PurchaseOrderItemRequest> items
    ) {}

    public record PurchaseOrderItemResponse(
            UUID id,
            String materialCode,
            String description,
            String unitOfMeasure,
            BigDecimal orderedQty,
            BigDecimal receivedQty,
            BigDecimal unitPrice
    ) {}

    public record PurchaseOrderResponse(
            UUID id,
            UUID tenantId,
            String poNumber,
            UUID supplierId,
            String branchCode,
            PurchaseOrderStatus status,
            String currencyCode,
            BigDecimal totalAmount,
            LocalDate expectedDeliveryDate,
            String notes,
            UUID createdBy,
            UUID approvedBy,
            Integer version,
            Instant createdAt,
            List<PurchaseOrderItemResponse> items
    ) {}

    // ============ GOODS RECEIPT NOTE ============

    public record GRNItemRequest(
            @NotNull UUID purchaseOrderItemId,
            @NotBlank @Size(max = 60) String materialCode,
            @NotNull @DecimalMin(value = "0.001") BigDecimal receivedQty,
            @DecimalMin(value = "0.00") BigDecimal acceptedQty,
            @DecimalMin(value = "0.00") BigDecimal rejectedQty,
            @NotBlank @Size(max = 20) String unitOfMeasure,
            @Size(max = 40) String batchNo,
            @Size(max = 2000) String notes
    ) {}

    public record GRNCreateRequest(
            @NotNull UUID purchaseOrderId,
            @NotNull UUID supplierId,
            UUID warehouseId,
            @NotNull UUID receivedBy,
            @Size(max = 80) String carrier,
            @Size(max = 80) String deliveryNoteRef,
            @Size(max = 2000) String notes,
            @NotEmpty @Valid List<GRNItemRequest> items
    ) {}

    public record GRNItemResponse(
            UUID id,
            UUID purchaseOrderItemId,
            String materialCode,
            BigDecimal receivedQty,
            BigDecimal acceptedQty,
            BigDecimal rejectedQty,
            String unitOfMeasure,
            String batchNo,
            String notes
    ) {}

    public record GRNResponse(
            UUID id,
            UUID tenantId,
            String grnNumber,
            UUID purchaseOrderId,
            UUID supplierId,
            UUID warehouseId,
            UUID receivedBy,
            Instant receivedAt,
            GRNStatus status,
            String carrier,
            String deliveryNoteRef,
            String notes,
            Integer version,
            Instant createdAt,
            List<GRNItemResponse> items
    ) {}

    // ============ INCOMING INSPECTION ============

    public record IncomingInspectionCreateRequest(
            @NotNull UUID grnId,
            @NotNull UUID grnItemId,
            @NotNull UUID inspectedBy,
            @NotNull @DecimalMin(value = "0.001") BigDecimal sampledQty,
            @DecimalMin(value = "0.00") BigDecimal passedQty,
            @DecimalMin(value = "0.00") BigDecimal failedQty,
            @Size(max = 2000) String defectCodes,
            @Size(max = 2000) String remarks,
            Boolean requiresRework
    ) {}

    public record IncomingInspectionResponse(
            UUID id,
            UUID tenantId,
            String inspectionNumber,
            UUID grnId,
            UUID grnItemId,
            UUID inspectedBy,
            Instant inspectedAt,
            InspectionStatus status,
            BigDecimal sampledQty,
            BigDecimal passedQty,
            BigDecimal failedQty,
            String defectCodes,
            String remarks,
            Boolean requiresRework,
            Integer version,
            Instant createdAt
    ) {}

    // ============ SUPPLIER INVOICE ============

    public record SupplierInvoiceCreateRequest(
            @NotBlank @Size(max = 40) String invoiceNumber,
            @NotNull UUID supplierId,
            UUID purchaseOrderId,
            UUID grnId,
            @NotNull LocalDate invoiceDate,
            LocalDate dueDate,
            @NotBlank @Size(max = 10) String currencyCode,
            @NotNull @DecimalMin(value = "0.00") BigDecimal totalAmount,
            @DecimalMin(value = "0.00") BigDecimal taxAmount,
            @Size(max = 2000) String notes
    ) {}

    public record SupplierInvoiceResponse(
            UUID id,
            UUID tenantId,
            String invoiceNumber,
            UUID supplierId,
            UUID purchaseOrderId,
            UUID grnId,
            LocalDate invoiceDate,
            LocalDate dueDate,
            String currencyCode,
            BigDecimal totalAmount,
            BigDecimal taxAmount,
            SupplierInvoiceStatus status,
            InvoiceMatchStatus matchStatus,
            String notes,
            Integer version,
            Instant createdAt
    ) {}

    // ============ PURCHASE RETURN ============

    public record PurchaseReturnItemRequest(
            UUID grnItemId,
            UUID poItemId,
            @NotBlank @Size(max = 60) String materialCode,
            @NotBlank @Size(max = 240) String description,
            @NotBlank @Size(max = 20) String unitOfMeasure,
            @NotNull @DecimalMin(value = "0.001") BigDecimal returnQty,
            @NotNull @DecimalMin(value = "0.00") BigDecimal unitPrice,
            @Size(max = 40) String reasonCode,
            @Size(max = 2000) String reasonDescription
    ) {}

    public record PurchaseReturnCreateRequest(
            @NotNull UUID supplierId,
            UUID grnId,
            UUID purchaseOrderId,
            @NotNull ReturnType returnType,
            @NotNull LocalDate returnDate,
            @DecimalMin(value = "0.00") BigDecimal expectedCreditAmount,
            @Size(max = 80) String carrier,
            @Size(max = 80) String trackingNumber,
            @Size(max = 2000) String notes,
            @NotNull UUID createdBy,
            @NotEmpty @Valid List<PurchaseReturnItemRequest> items
    ) {}

    public record PurchaseReturnItemResponse(
            UUID id,
            UUID grnItemId,
            UUID poItemId,
            String materialCode,
            String description,
            String unitOfMeasure,
            BigDecimal returnQty,
            BigDecimal unitPrice,
            String reasonCode,
            String reasonDescription,
            Integer lineNumber
    ) {}

    public record PurchaseReturnResponse(
            UUID id,
            UUID tenantId,
            String returnNumber,
            UUID supplierId,
            UUID grnId,
            UUID purchaseOrderId,
            ReturnType returnType,
            ReturnStatus status,
            LocalDate returnDate,
            BigDecimal expectedCreditAmount,
            BigDecimal actualCreditAmount,
            String carrier,
            String trackingNumber,
            String notes,
            UUID createdBy,
            UUID approvedBy,
            Integer version,
            Instant createdAt,
            List<PurchaseReturnItemResponse> items
    ) {}

    // ============ WAREHOUSE ============

    public record WarehouseCreateRequest(
            @NotBlank @Size(max = 40) String code,
            @NotBlank @Size(max = 180) String name,
            @Size(max = 500) String address,
            @Size(max = 120) String contactPerson,
            @Size(max = 40) String contactPhone,
            Boolean isDefault
    ) {}

    public record WarehouseResponse(
            UUID id,
            UUID tenantId,
            String code,
            String name,
            String address,
            String contactPerson,
            String contactPhone,
            Boolean isDefault,
            Boolean active,
            Integer version,
            Instant createdAt
    ) {}
}
