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

    @GetMapping("/rate-cards")
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'SALES.READ')")
    public RateCardResponse getRateCards() {
        return estimationService.getStandardRateCards();
    }

    @GetMapping("/tax-configs")
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'SALES.READ')")
    public List<TaxConfigurationResponse> listTaxConfigs() {
        return estimationService.listTaxConfigDtos();
    }

    @PostMapping("/tax-configs")
    @PreAuthorize("@authz.allow(authentication, 'COMPANY.ADMIN', 'GLASS_ENGINEERING.MANAGE')")
    public TaxConfigurationResponse upsertTaxConfig(@Valid @RequestBody TaxUpsertRequest req) {
        return estimationService.upsertTaxConfigDto(req.taxCode(), req.taxName(), req.countryCode(), req.ratePercent(), req.isDefault());
    }

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'SALES.READ')")
    public List<EstimationRecordResponse> list() {
        return estimationService.listEstimationDtos();
    }

    @GetMapping("/{id}")
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'SALES.READ')")
    public EstimationDetailResponse get(@PathVariable UUID id) {
        return estimationService.getEstimationDto(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'SALES.WRITE')")
    public EstimationDetailResponse create(@Valid @RequestBody EstimationCreateRequest req) {
        return estimationService.createEstimationDto(req);
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.APPROVE', 'GLASS_ENGINEERING.MANAGE')")
    public EstimationRecordResponse approve(@PathVariable UUID id) {
        return estimationService.approveEstimationDto(id);
    }

    @PostMapping("/{id}/convert-to-quotation")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.CREATE', 'GLASS_ENGINEERING.MANAGE')")
    public QuotationDetailResponse convertToQuotation(@PathVariable UUID id) {
        return estimationService.convertToQuotation(id);
    }
}
