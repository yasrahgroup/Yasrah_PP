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
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.READ')")
    public Map<String, Object> summary() {
        return procurementService.getProcurementSummary();
    }

    @GetMapping("/suppliers")
    @Operation(summary = "List active suppliers for the current tenant")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.READ')")
    public List<SupplierResponse> listSuppliers(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listSuppliers(principal);
    }

    @PostMapping("/suppliers")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a tenant-scoped supplier")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public SupplierResponse createSupplier(
            @Valid @RequestBody SupplierCreateRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return procurementService.createSupplier(request, principal);
    }

    @GetMapping("/purchase-orders")
    @Operation(summary = "List purchase orders for the current tenant")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.READ')")
    public List<PurchaseOrderResponse> listPurchaseOrders(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listPurchaseOrders(principal);
    }

    @PostMapping("/purchase-orders")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a draft purchase order")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public PurchaseOrderResponse createPurchaseOrder(
            @Valid @RequestBody PurchaseOrderCreateRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return procurementService.createPurchaseOrder(request, principal);
    }

    @PostMapping("/purchase-orders/{purchaseOrderId}/submit")
    @Operation(summary = "Submit a draft purchase order for approval")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public PurchaseOrderResponse submitPurchaseOrder(
            @PathVariable UUID purchaseOrderId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return procurementService.submitPurchaseOrder(purchaseOrderId, principal);
    }

    @PostMapping("/purchase-orders/{purchaseOrderId}/approve")
    @Operation(summary = "Approve a submitted purchase order")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public PurchaseOrderResponse approvePurchaseOrder(
            @PathVariable UUID purchaseOrderId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return procurementService.approvePurchaseOrder(purchaseOrderId, principal);
    }

    @PostMapping("/purchase-orders/{purchaseOrderId}/receive")
    @Operation(summary = "Mark an approved purchase order as received")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public PurchaseOrderResponse receivePurchaseOrder(
            @PathVariable UUID purchaseOrderId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return procurementService.receivePurchaseOrder(purchaseOrderId, principal);
    }

    @PostMapping("/purchase-orders/{purchaseOrderId}/cancel")
    @Operation(summary = "Cancel a draft, submitted, or approved purchase order")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public PurchaseOrderResponse cancelPurchaseOrder(
            @PathVariable UUID purchaseOrderId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return procurementService.cancelPurchaseOrder(purchaseOrderId, principal);
    }

    // Purchase Requisitions
    @GetMapping("/requisitions")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.READ')")
    public List<PurchaseRequisitionResponse> listRequisitions(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listPurchaseRequisitions(principal);
    }

    @PostMapping("/requisitions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public PurchaseRequisitionResponse createRequisition(@Valid @RequestBody PurchaseRequisitionCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createPurchaseRequisition(req, principal);
    }

    @PostMapping("/requisitions/{id}/submit")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public PurchaseRequisitionResponse submitRequisition(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.submitPurchaseRequisition(id, principal);
    }

    @PostMapping("/requisitions/{id}/approve")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public PurchaseRequisitionResponse approveRequisition(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.approvePurchaseRequisition(id, principal);
    }

    @PostMapping("/requisitions/{id}/reject")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public PurchaseRequisitionResponse rejectRequisition(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.rejectPurchaseRequisition(id, principal);
    }

    @GetMapping("/requisitions/{id}/comparison")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.READ')")
    public Map<String, Object> compareRequisitionQuotations(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.compareQuotationsForRequisition(id, principal);
    }

    // Supplier Quotations
    @GetMapping("/quotations")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.READ')")
    public List<SupplierQuotationResponse> listQuotations(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listSupplierQuotations(principal);
    }

    @PostMapping("/quotations")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public SupplierQuotationResponse createQuotation(@Valid @RequestBody SupplierQuotationCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createSupplierQuotation(req, principal);
    }

    @PatchMapping("/quotations/{id}/status")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public SupplierQuotationResponse reviewQuotation(@PathVariable UUID id, @RequestParam SupplierQuotationStatus status, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.reviewSupplierQuotation(id, status, principal);
    }

    @PostMapping("/quotations/{id}/award")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public SupplierQuotationResponse awardQuotation(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.awardSupplierQuotation(id, principal);
    }

    // Goods Receipt Notes (GRN)
    @GetMapping("/grns")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.READ')")
    public List<GRNResponse> listGrns(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listGoodsReceiptNotes(principal);
    }

    @PostMapping("/grns")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public GRNResponse createGrn(@Valid @RequestBody GRNCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createGoodsReceiptNote(req, principal);
    }

    @PatchMapping("/grns/{id}/status")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public GRNResponse updateGrnStatus(@PathVariable UUID id, @RequestParam GRNStatus status, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.updateGrnStatus(id, status, principal);
    }

    // Incoming Inspections
    @GetMapping("/inspections")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.READ') or @authz.hasPermission(authentication, 'QUALITY.INSPECT')")
    public List<IncomingInspectionResponse> listInspections(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listIncomingInspections(principal);
    }

    @PostMapping("/inspections")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE') or @authz.hasPermission(authentication, 'QUALITY.INSPECTION.CREATE')")
    public IncomingInspectionResponse createInspection(@Valid @RequestBody IncomingInspectionCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createIncomingInspection(req, principal);
    }

    @PatchMapping("/inspections/{id}/complete")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE') or @authz.hasPermission(authentication, 'QUALITY.INSPECTION.APPROVE')")
    public IncomingInspectionResponse completeInspection(@PathVariable UUID id, @RequestParam InspectionStatus status, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.completeIncomingInspection(id, status, principal);
    }

    // Supplier Invoices
    @GetMapping("/invoices")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.READ')")
    public List<SupplierInvoiceResponse> listInvoices(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listSupplierInvoices(principal);
    }

    @PostMapping("/invoices")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public SupplierInvoiceResponse createInvoice(@Valid @RequestBody SupplierInvoiceCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createSupplierInvoice(req, principal);
    }

    @PatchMapping("/invoices/{id}/status")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public SupplierInvoiceResponse updateInvoiceStatus(@PathVariable UUID id, @RequestParam SupplierInvoiceStatus status, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.updateInvoiceStatus(id, status, principal);
    }

    @PostMapping("/invoices/{id}/approve")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public SupplierInvoiceResponse approveInvoice(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.updateInvoiceStatus(id, SupplierInvoiceStatus.APPROVED, principal);
    }

    // Purchase Returns
    @GetMapping("/returns")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.READ')")
    public List<PurchaseReturnResponse> listReturns(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listPurchaseReturns(principal);
    }

    @PostMapping("/returns")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public PurchaseReturnResponse createReturn(@Valid @RequestBody PurchaseReturnCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createPurchaseReturn(req, principal);
    }

    @PatchMapping("/returns/{id}/status")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public PurchaseReturnResponse updateReturnStatus(@PathVariable UUID id, @RequestParam ReturnStatus status, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.updateReturnStatus(id, status, principal);
    }

    // Warehouses
    @GetMapping("/warehouses")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.READ')")
    public List<WarehouseResponse> listWarehouses(@AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.listWarehouses(principal);
    }

    @PostMapping("/warehouses")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROCUREMENT.WRITE')")
    public WarehouseResponse createWarehouse(@Valid @RequestBody WarehouseCreateRequest req, @AuthenticationPrincipal UserPrincipal principal) {
        return procurementService.createWarehouse(req, principal);
    }
}
