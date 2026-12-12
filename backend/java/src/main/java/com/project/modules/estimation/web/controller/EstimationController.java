package com.project.modules.estimation.web.controller;

import com.project.modules.estimation.application.dto.EstimationDtos.*;
import com.project.modules.estimation.application.service.EstimationService;
import com.project.modules.estimation.application.service.EstimationService.*;
import com.project.modules.sales.application.dto.SalesDtos.QuotationDetailResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/estimations")
public class EstimationController {

    private final EstimationService estimationService;

    public EstimationController(EstimationService estimationService) {
        this.estimationService = estimationService;
    }

    public record TaxUpsertRequest(@NotBlank String taxCode, @NotBlank String taxName, String countryCode, BigDecimal ratePercent, boolean isDefault) {}
    public record FromConfigurationRequest(UUID customerId, UUID projectId, String currencyCode, Integer quantity) {}

    @GetMapping("/rate-cards")
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'ESTIMATION')")
    public RateCardResponse getRateCards() {
        return estimationService.getStandardRateCards();
    }

    @GetMapping("/tax-configs")
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'ESTIMATION')")
    public List<TaxConfigurationResponse> listTaxConfigs() {
        return estimationService.listTaxConfigDtos();
    }

    @PostMapping("/tax-configs")
    @PreAuthorize("@authz.allow(authentication, 'COMPANY.ADMIN', 'ESTIMATION')")
    public TaxConfigurationResponse upsertTaxConfig(@Valid @RequestBody TaxUpsertRequest req) {
        return estimationService.upsertTaxConfigDto(req.taxCode(), req.taxName(), req.countryCode(), req.ratePercent(), req.isDefault());
    }

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'ESTIMATION')")
    public List<EstimationRecordResponse> list() {
        return estimationService.listEstimationDtos();
    }

    @GetMapping("/{id}")
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'ESTIMATION')")
    public EstimationDetailResponse get(@PathVariable UUID id) {
        return estimationService.getEstimationDto(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'ESTIMATION')")
    public EstimationDetailResponse create(@Valid @RequestBody EstimationCreateRequest req) {
        return estimationService.createEstimationDto(req);
    }

    @PostMapping("/from-configuration/{configurationId}")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'ESTIMATION')")
    public EstimationDetailResponse createFromConfiguration(
            @PathVariable UUID configurationId,
            @RequestBody(required = false) FromConfigurationRequest req) {
        return estimationService.createFromGlassConfiguration(
                configurationId,
                req != null ? req.customerId() : null,
                req != null ? req.projectId() : null,
                req != null ? req.currencyCode() : null,
                req != null ? req.quantity() : null);
    }

    @PostMapping("/from-3d-configuration/{config3dId}")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'ESTIMATION')")
    public EstimationDetailResponse createFrom3dConfiguration(
            @PathVariable UUID config3dId,
            @RequestBody(required = false) FromConfigurationRequest req) {
        return estimationService.createFromGlass3dConfiguration(
                config3dId,
                req != null ? req.customerId() : null,
                req != null ? req.projectId() : null,
                req != null ? req.currencyCode() : null,
                req != null ? req.quantity() : null);
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.APPROVE', 'ESTIMATION')")
    public EstimationRecordResponse approve(@PathVariable UUID id) {
        return estimationService.approveEstimationDto(id);
    }

    @PostMapping("/{id}/convert-to-quotation")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.CREATE', 'ESTIMATION')")
    public QuotationDetailResponse convertToQuotation(@PathVariable UUID id) {
        return estimationService.convertToQuotation(id);
    }

    public record AdvancedCostRequest(
            BigDecimal materialCost, BigDecimal hardwareCost, BigDecimal accessoriesCost,
            BigDecimal laborCost, String currencyCode) {}
    public record PricingRevisionRequest(BigDecimal marginPercent, BigDecimal discountPercent) {}

    @PostMapping("/advanced-cost")
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'ESTIMATION')")
    public java.util.Map<String, Object> calculateAdvancedCost(@RequestBody AdvancedCostRequest req) {
        return estimationService.calculateAdvancedCostBreakdown(
                req.materialCost(), req.hardwareCost(), req.accessoriesCost(), req.laborCost(), req.currencyCode());
    }

    @GetMapping("/wastage-analytics")
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'ESTIMATION')")
    public java.util.Map<String, Object> wastageAnalytics() {
        return estimationService.getWastageAnalytics();
    }

    @PostMapping("/{id}/pricing-revision")
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.CREATE', 'ESTIMATION')")
    public EstimationRecordResponse applyPricingRevision(
            @PathVariable UUID id, @RequestBody PricingRevisionRequest req) {
        return estimationService.applyPricingRevision(id, req.marginPercent(), req.discountPercent());
    }
}
