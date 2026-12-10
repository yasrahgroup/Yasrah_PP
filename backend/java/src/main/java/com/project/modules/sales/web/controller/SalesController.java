package com.project.modules.sales.web.controller;

import com.project.modules.sales.application.dto.SalesDtos.*;
import com.project.modules.sales.application.service.SalesService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/sales")
public class SalesController {

    private final SalesService salesService;

    public SalesController(SalesService salesService) {
        this.salesService = salesService;
    }

    @GetMapping("/pipeline")
    @PreAuthorize("@authz.allow(authentication, 'SALES.READ', 'SALES.ENQUIRY_MANAGEMENT')")
    public PipelineSummaryResponse pipeline() {
        return salesService.getPipelineSummary();
    }

    @GetMapping("/enquiries")
    @PreAuthorize("@authz.allow(authentication, 'SALES.READ', 'SALES.ENQUIRY_MANAGEMENT')")
    public List<SalesEnquiryResponse> listEnquiries() {
        return salesService.listEnquiries();
    }

    @PostMapping("/enquiries")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'SALES.ENQUIRY_MANAGEMENT')")
    public SalesEnquiryResponse createEnquiry(@Valid @RequestBody SalesEnquiryCreateRequest req) {
        return salesService.createEnquiry(req);
    }

    @PatchMapping("/enquiries/{id}/status")
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'SALES.ENQUIRY_MANAGEMENT')")
    public SalesEnquiryResponse updateEnquiryStatus(@PathVariable UUID id, @RequestParam String status) {
        return salesService.updateEnquiryStatus(id, status);
    }

    @GetMapping("/quotations")
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.VIEW', 'SALES.QUOTATION')")
    public List<QuotationResponse> listQuotations() {
        return salesService.listQuotations();
    }

    @GetMapping("/quotations/{id}")
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.VIEW', 'SALES.QUOTATION')")
    public QuotationDetailResponse getQuotation(@PathVariable UUID id) {
        return salesService.getQuotation(id);
    }

    @PostMapping("/quotations")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.CREATE', 'SALES.QUOTATION')")
    public QuotationDetailResponse createQuotation(@Valid @RequestBody QuotationCreateRequest req) {
        return salesService.createQuotation(req);
    }

    @PostMapping("/quotations/{id}/revise")
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.CREATE', 'SALES.QUOTATION')")
    public QuotationDetailResponse reviseQuotation(@PathVariable UUID id, @Valid @RequestBody QuotationCreateRequest req) {
        return salesService.reviseQuotation(id, req);
    }

    @PostMapping("/quotations/{id}/submit")
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.CREATE', 'SALES.QUOTATION')")
    public QuotationResponse submit(@PathVariable UUID id) {
        return salesService.submitForApproval(id);
    }

    @PostMapping("/quotations/{id}/approve")
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.APPROVE', 'SALES.QUOTATION_APPROVAL')")
    public QuotationResponse approve(@PathVariable UUID id) {
        return salesService.approveQuotation(id);
    }

    @PostMapping("/quotations/{id}/send")
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.CREATE', 'SALES.QUOTATION')")
    public QuotationResponse send(@PathVariable UUID id) {
        return salesService.sendQuotation(id);
    }

    @PostMapping("/quotations/{id}/accept")
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'SALES.QUOTATION')")
    public QuotationResponse accept(@PathVariable UUID id, @RequestBody(required = false) AcceptQuotationRequest req) {
        return salesService.acceptQuotation(id, req);
    }

    @PostMapping("/quotations/{id}/convert-to-order")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'SALES.QUOTATION')")
    public SalesOrderResponse convertToOrder(@PathVariable UUID id) {
        return salesService.convertToSalesOrder(id);
    }

    @GetMapping("/sales-orders")
    @PreAuthorize("@authz.allow(authentication, 'SALES.READ', 'SALES.QUOTATION')")
    public List<SalesOrderResponse> listSalesOrders() {
        return salesService.listSalesOrders();
    }

    @GetMapping("/sales-orders/{id}")
    @PreAuthorize("@authz.allow(authentication, 'SALES.READ', 'SALES.QUOTATION')")
    public SalesOrderDetailResponse getSalesOrder(@PathVariable UUID id) {
        return salesService.getSalesOrder(id);
    }

    @PostMapping("/sales-orders/{id}/amend")
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'SALES.QUOTATION')")
    public SalesOrderResponse amendSalesOrder(@PathVariable UUID id, @Valid @RequestBody SalesOrderAmendRequest req) {
        return salesService.amendSalesOrder(id, req);
    }

    @PostMapping("/sales-orders/{id}/recalculate-impact")
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'SALES.QUOTATION')")
    public SalesOrderImpactResponse recalculateImpact(
            @PathVariable UUID id,
            @RequestBody(required = false) SalesOrderImpactRequest req
    ) {
        return salesService.recalculateImpact(id, req);
    }

    @PostMapping("/sales-orders/{id}/release-to-production")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'SALES.QUOTATION')")
    public java.util.Map<String, Object> releaseToProduction(@PathVariable UUID id) {
        return salesService.releaseToProduction(id);
    }
}
