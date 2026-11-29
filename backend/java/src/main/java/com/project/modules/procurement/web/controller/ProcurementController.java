package com.project.modules.procurement.web.controller;

import com.project.modules.procurement.application.dto.ProcurementDtos.*;
import com.project.modules.procurement.application.service.ProcurementService;
import com.project.modules.procurement.domain.model.*;
import com.project.modules.security.api.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/procurement")
@Tag(name = "Procurement", description = "Supplier management and purchase order lifecycle")
public class ProcurementController {

    private final ProcurementService procurementService;

    public ProcurementController(ProcurementService procurementService) {
        this.procurementService = procurementService;
    }

    @GetMapping("/summary")
    @Operation(summary = "Get tenant-scoped procurement summary")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR')")
    public Map<String, Object> summary() {
        return procurementService.getProcurementSummary();
    }

    @GetMapping("/suppliers")
    @Operation(summary = "List active suppliers for the current tenant")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR')")
    public List<SupplierResponse> listSuppliers(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listSuppliers(principal);
    }

    @PostMapping("/suppliers")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a tenant-scoped supplier")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public SupplierResponse createSupplier(
            @Valid @RequestBody SupplierCreateRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return procurementService.createSupplier(request, principal);
    }

    @GetMapping("/purchase-orders")
    @Operation(summary = "List purchase orders for the current tenant")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR')")
    public List<PurchaseOrderResponse> listPurchaseOrders(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listPurchaseOrders(principal);
    }

    @PostMapping("/purchase-orders")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a draft purchase order")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public PurchaseOrderResponse createPurchaseOrder(
            @Valid @RequestBody PurchaseOrderCreateRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return procurementService.createPurchaseOrder(request, principal);
    }

    @PostMapping("/purchase-orders/{purchaseOrderId}/submit")
    @Operation(summary = "Submit a draft purchase order for approval")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public PurchaseOrderResponse submitPurchaseOrder(
            @PathVariable UUID purchaseOrderId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return procurementService.submitPurchaseOrder(purchaseOrderId, principal);
    }

    @PostMapping("/purchase-orders/{purchaseOrderId}/approve")
    @Operation(summary = "Approve a submitted purchase order")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public PurchaseOrderResponse approvePurchaseOrder(
            @PathVariable UUID purchaseOrderId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return procurementService.approvePurchaseOrder(purchaseOrderId, principal);
    }

    @PostMapping("/purchase-orders/{purchaseOrderId}/receive")
    @Operation(summary = "Mark an approved purchase order as received")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public PurchaseOrderResponse receivePurchaseOrder(
            @PathVariable UUID purchaseOrderId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return procurementService.receivePurchaseOrder(purchaseOrderId, principal);
    }

    @PostMapping("/purchase-orders/{purchaseOrderId}/cancel")
    @Operation(summary = "Cancel a draft, submitted, or approved purchase order")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public PurchaseOrderResponse cancelPurchaseOrder(
            @PathVariable UUID purchaseOrderId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return procurementService.cancelPurchaseOrder(purchaseOrderId, principal);
    }

    // Purchase Requisitions
    @GetMapping("/requisitions")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR')")
    public List<PurchaseRequisitionResponse> listRequisitions(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listPurchaseRequisitions(principal);
    }

    @PostMapping("/requisitions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public PurchaseRequisitionResponse createRequisition(@Valid @RequestBody PurchaseRequisitionCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createPurchaseRequisition(req, principal);
    }

    @PostMapping("/requisitions/{id}/submit")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public PurchaseRequisitionResponse submitRequisition(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.submitPurchaseRequisition(id, principal);
    }

    @PostMapping("/requisitions/{id}/approve")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public PurchaseRequisitionResponse approveRequisition(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.approvePurchaseRequisition(id, principal);
    }

    @PostMapping("/requisitions/{id}/reject")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public PurchaseRequisitionResponse rejectRequisition(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.rejectPurchaseRequisition(id, principal);
    }

    // Supplier Quotations
    @GetMapping("/quotations")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR')")
    public List<SupplierQuotationResponse> listQuotations(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listSupplierQuotations(principal);
    }

    @PostMapping("/quotations")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public SupplierQuotationResponse createQuotation(@Valid @RequestBody SupplierQuotationCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createSupplierQuotation(req, principal);
    }

    @PatchMapping("/quotations/{id}/status")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public SupplierQuotationResponse reviewQuotation(@PathVariable UUID id, @RequestParam SupplierQuotationStatus status, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.reviewSupplierQuotation(id, status, principal);
    }

    // Goods Receipt Notes (GRN)
    @GetMapping("/grns")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR')")
    public List<GRNResponse> listGrns(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listGoodsReceiptNotes(principal);
    }

    @PostMapping("/grns")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public GRNResponse createGrn(@Valid @RequestBody GRNCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createGoodsReceiptNote(req, principal);
    }

    @PatchMapping("/grns/{id}/status")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public GRNResponse updateGrnStatus(@PathVariable UUID id, @RequestParam GRNStatus status, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.updateGrnStatus(id, status, principal);
    }

    // Incoming Inspections
    @GetMapping("/inspections")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','QC','AUDITOR')")
    public List<IncomingInspectionResponse> listInspections(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listIncomingInspections(principal);
    }

    @PostMapping("/inspections")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','QC')")
    public IncomingInspectionResponse createInspection(@Valid @RequestBody IncomingInspectionCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createIncomingInspection(req, principal);
    }

    @PatchMapping("/inspections/{id}/complete")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','QC')")
    public IncomingInspectionResponse completeInspection(@PathVariable UUID id, @RequestParam InspectionStatus status, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.completeIncomingInspection(id, status, principal);
    }

    // Supplier Invoices
    @GetMapping("/invoices")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR')")
    public List<SupplierInvoiceResponse> listInvoices(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listSupplierInvoices(principal);
    }

    @PostMapping("/invoices")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public SupplierInvoiceResponse createInvoice(@Valid @RequestBody SupplierInvoiceCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createSupplierInvoice(req, principal);
    }

    @PatchMapping("/invoices/{id}/status")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public SupplierInvoiceResponse updateInvoiceStatus(@PathVariable UUID id, @RequestParam SupplierInvoiceStatus status, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.updateInvoiceStatus(id, status, principal);
    }

    // Purchase Returns
    @GetMapping("/returns")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR')")
    public List<PurchaseReturnResponse> listReturns(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listPurchaseReturns(principal);
    }

    @PostMapping("/returns")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public PurchaseReturnResponse createReturn(@Valid @RequestBody PurchaseReturnCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createPurchaseReturn(req, principal);
    }

    @PatchMapping("/returns/{id}/status")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public PurchaseReturnResponse updateReturnStatus(@PathVariable UUID id, @RequestParam ReturnStatus status, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.updateReturnStatus(id, status, principal);
    }

    // Warehouses
    @GetMapping("/warehouses")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR')")
    public List<WarehouseResponse> listWarehouses(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listWarehouses(principal);
    }

    @PostMapping("/warehouses")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public WarehouseResponse createWarehouse(@Valid @RequestBody WarehouseCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createWarehouse(req, principal);
    }
}
