package com.project.modules.sitesurvey.web.controller;

import com.project.modules.sitesurvey.application.service.SiteSurveyService;
import com.project.modules.sitesurvey.application.service.SiteSurveyService.SurveyDetail;
import com.project.modules.sitesurvey.domain.model.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/surveys")
public class SiteSurveyController {

    private final SiteSurveyService surveyService;

    public SiteSurveyController(SiteSurveyService surveyService) {
        this.surveyService = surveyService;
    }

    public record SurveyCreateRequest(
            @NotNull UUID customerId, UUID projectId, @NotBlank String siteName,
            String siteAddress, String siteContactName, String siteContactPhone,
            Instant scheduledDate, String assignedTo, String notes
    ) {}

    public record OpeningCreateRequest(
            @NotBlank String openingCode, String floorLocation,
            @NotNull BigDecimal width, @NotNull BigDecimal height,
            String unit, BigDecimal thicknessMm, String glassType,
            String glassSpec, int quantity, String drawingUrl, String notes
    ) {}

    public record AttachmentCreateRequest(@NotBlank String title, String fileType, @NotBlank String fileUrl) {}

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'SALES.READ', 'PRODUCTION.ORDER.VIEW')")
    public List<SiteSurveyEntity> list() {
        return surveyService.listSurveys();
    }

    @GetMapping("/{id}")
    @PreAuthorize("@authz.allow(authentication, 'SALES.READ', 'PRODUCTION.ORDER.VIEW')")
    public SurveyDetail get(@PathVariable UUID id) {
        return surveyService.getSurvey(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'PRODUCTION.ORDER.CREATE')")
    public SiteSurveyEntity create(@Valid @RequestBody SurveyCreateRequest req) {
        return surveyService.createSurvey(
                req.customerId(), req.projectId(), req.siteName(), req.siteAddress(),
                req.siteContactName(), req.siteContactPhone(), req.scheduledDate(), req.assignedTo(), req.notes()
        );
    }

    @PostMapping("/{id}/openings")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'PRODUCTION.ORDER.CREATE')")
    public SiteSurveyOpeningEntity addOpening(@PathVariable UUID id, @Valid @RequestBody OpeningCreateRequest req) {
        return surveyService.addOpening(
                id, req.openingCode(), req.floorLocation(), req.width(), req.height(),
                req.unit(), req.thicknessMm(), req.glassType(), req.glassSpec(),
                req.quantity(), req.drawingUrl(), req.notes()
        );
    }

    @PostMapping("/{id}/attachments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'PRODUCTION.ORDER.CREATE')")
    public SiteSurveyAttachmentEntity addAttachment(@PathVariable UUID id, @Valid @RequestBody AttachmentCreateRequest req) {
        return surveyService.addAttachment(id, req.title(), req.fileType(), req.fileUrl());
    }

    @PostMapping("/{id}/revise")
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'PRODUCTION.ORDER.UPDATE')")
    public SiteSurveyEntity revise(@PathVariable UUID id) {
        return surveyService.createNewRevision(id);
    }

    @PostMapping("/{id}/submit")
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'PRODUCTION.ORDER.UPDATE')")
    public SiteSurveyEntity submit(@PathVariable UUID id) {
        return surveyService.submitSurvey(id);
    }

    @PostMapping("/{id}/verify")
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'QUALITY.INSPECT')")
    public SiteSurveyEntity verify(@PathVariable UUID id) {
        return surveyService.verifySurvey(id);
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.APPROVE', 'SALES.WRITE')")
    public SiteSurveyEntity approve(@PathVariable UUID id) {
        return surveyService.approveSurvey(id);
    }
}
