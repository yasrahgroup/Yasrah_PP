package com.project.modules.production.web.controller;

import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.production.application.dto.PassportDtos.*;
import com.project.modules.production.application.service.GlassPassportService;
import com.project.modules.production.domain.model.GlassPassportEntity;
import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.infrastructure.repository.GlassPassportRepository;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.tenancy.api.TenantContext;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/passports")
public class GlassPassportController {

    private final GlassPassportService passportService;
    private final GlassPassportRepository passportRepository;
    private final JobCardRepository jobCardRepository;
    private final ProductionOrderRepository productionOrderRepository;

    public GlassPassportController(
            GlassPassportService passportService,
            GlassPassportRepository passportRepository,
            JobCardRepository jobCardRepository,
            ProductionOrderRepository productionOrderRepository
    ) {
        this.passportService = passportService;
        this.passportRepository = passportRepository;
        this.jobCardRepository = jobCardRepository;
        this.productionOrderRepository = productionOrderRepository;
    }

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'PASSPORT.VIEW', 'DIGITAL_PASSPORT')")
    public List<GlassPassportResponse> listPassports(
            @RequestParam(required = false) UUID jobCardId,
            @RequestParam(required = false) UUID productionOrderId,
            @AuthenticationPrincipal UserPrincipal caller
    ) {
        return passportService.listPassports(jobCardId, productionOrderId, caller);
    }

    @GetMapping("/{id}")
    @PreAuthorize("@authz.allow(authentication, 'PASSPORT.VIEW', 'DIGITAL_PASSPORT')")
    public GlassPassportResponse getPassport(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal caller
    ) {
        return passportService.getPassport(id, caller);
    }

    @GetMapping("/by-code/{passportCode}")
    @PreAuthorize("@authz.allow(authentication, 'PASSPORT.VIEW', 'DIGITAL_PASSPORT')")
    public GlassPassportResponse getByCode(
            @PathVariable String passportCode,
            @AuthenticationPrincipal UserPrincipal caller
    ) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassPassportEntity entity = passportRepository.findByTenantIdAndPassportCode(tenantId, passportCode.trim())
                .orElseThrow(() -> new ResourceNotFoundException("Glass passport not found: " + passportCode));
        return passportService.getPassport(entity.getId(), caller);
    }

    @GetMapping("/qr/{qrToken}")
    @PreAuthorize("@authz.allow(authentication, 'PASSPORT.VIEW', 'DIGITAL_PASSPORT')")
    public GlassPassportResponse lookupByQrToken(
            @PathVariable UUID qrToken,
            @AuthenticationPrincipal UserPrincipal caller
    ) {
        return passportService.lookupByQrToken(qrToken, caller);
    }

    @PostMapping("/job-cards/{jobCardId}/generate")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'PASSPORT.TRACE', 'DIGITAL_PASSPORT')")
    public GlassPassportResponse generateForJobCard(
            @PathVariable UUID jobCardId,
            @Valid @RequestBody(required = false) GlassPassportCreateRequest req,
            @AuthenticationPrincipal UserPrincipal actor
    ) {
        UUID tenantId = TenantContext.currentOrDefault();
        JobCardEntity jobCard = jobCardRepository.findById(jobCardId)
                .orElseThrow(() -> new ResourceNotFoundException("Job card not found: " + jobCardId));
        ProductionOrderEntity order = productionOrderRepository.findById(jobCard.getProductionOrderId())
                .orElse(null);
        if (order != null && !tenantId.equals(order.getTenantId())) {
            throw new ResourceNotFoundException("Job card not found in tenant: " + jobCardId);
        }

        GlassPassportCreateRequest effectiveReq = new GlassPassportCreateRequest(
                req != null ? req.passportCode() : null,
                req != null && req.productionOrderId() != null ? req.productionOrderId() : jobCard.getProductionOrderId(),
                jobCard.getId(),
                req != null && req.customerId() != null ? req.customerId() : (order != null ? order.getCustomerId() : null),
                req != null ? req.glassConfigurationId() : null,
                req != null ? req.rawMaterialBatchRef() : null,
                req != null ? req.furnaceBatchRef() : null,
                req != null ? req.currentStage() : null,
                req != null ? req.liteIndex() : 1
        );
        return passportService.createPassport(effectiveReq, actor);
    }

    @PostMapping("/{id}/events")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'PASSPORT.TRACE', 'DIGITAL_PASSPORT')")
    public GlassPassportResponse recordEvent(
            @PathVariable UUID id,
            @Valid @RequestBody GlassPassportEventCreateRequest req,
            @AuthenticationPrincipal UserPrincipal actor
    ) {
        return passportService.recordEvent(id, req, actor);
    }

    @GetMapping("/{id}/timeline")
    @PreAuthorize("@authz.allow(authentication, 'PASSPORT.VIEW', 'DIGITAL_PASSPORT')")
    public List<GlassPassportEventResponse> getTimeline(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal caller
    ) {
        return passportService.getPassport(id, caller).events();
    }
}
