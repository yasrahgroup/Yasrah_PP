package com.project.modules.qualitymanagement.web.controller;

import com.project.modules.qualitymanagement.application.dto.QualityIntelligenceDtos.*;
import com.project.modules.qualitymanagement.application.service.QualityIntelligenceService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/qc/analytics")
public class QualityAnalyticsController {

    private final QualityIntelligenceService qualityIntelligenceService;

    public QualityAnalyticsController(QualityIntelligenceService qualityIntelligenceService) {
        this.qualityIntelligenceService = qualityIntelligenceService;
    }

    @GetMapping("/pareto")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY_INTELLIGENCE')")
    public DefectParetoResponse getDefectPareto(
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to
    ) {
        return qualityIntelligenceService.computeDefectPareto(from, to);
    }

    @GetMapping("/spc")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY_INTELLIGENCE')")
    public SpcReportResponse getSpcMetrics(
            @RequestParam String parameterName,
            @RequestParam(required = false) UUID jobCardId,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to
    ) {
        return qualityIntelligenceService.computeSpcMetrics(parameterName, jobCardId, from, to);
    }

    @GetMapping("/measurements")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY_INTELLIGENCE')")
    public List<InspectionMeasurementResponse> listMeasurements(
            @RequestParam(required = false) UUID jobCardId,
            @RequestParam(required = false) String parameterName
    ) {
        return qualityIntelligenceService.listMeasurements(jobCardId, parameterName);
    }

    @PostMapping("/measurements")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY_INTELLIGENCE')")
    public InspectionMeasurementResponse recordMeasurement(
            @Valid @RequestBody InspectionMeasurementCreateRequest req
    ) {
        return qualityIntelligenceService.recordMeasurement(req);
    }

    @GetMapping("/release-readiness/{jobCardId}")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY_INTELLIGENCE')")
    public ReleaseReadinessResponse getReleaseReadiness(@PathVariable UUID jobCardId) {
        return qualityIntelligenceService.evaluateReleaseReadiness(jobCardId);
    }
}
