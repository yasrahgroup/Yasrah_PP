package com.project.modules.ai.web.controller;

import com.project.modules.ai.application.dto.AiDtos.*;
import com.project.modules.ai.application.service.AiIntelligenceService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/ai")
public class AiIntelligenceController {

    private final AiIntelligenceService aiService;

    public AiIntelligenceController(AiIntelligenceService aiService) {
        this.aiService = aiService;
    }

    @PostMapping("/quotation-assist")
    @PreAuthorize("@authz.allow(authentication, 'SALES.QUOTATION.VIEW', 'AI')")
    public QuotationAssistResponse assistQuotation(@RequestBody(required = false) QuotationAssistRequest req) {
        return aiService.assistQuotation(req);
    }

    @PostMapping("/document-extract")
    @PreAuthorize("@authz.allow(authentication, 'FINANCE.READ', 'AI')")
    public DocumentExtractResponse extractDocument(@RequestBody(required = false) DocumentExtractRequest req) {
        return aiService.extractDocument(req);
    }

    @PostMapping("/demand-forecast")
    @PreAuthorize("@authz.allow(authentication, 'REPORTING.VIEW', 'AI')")
    public DemandForecastResponse forecastDemand(@RequestBody(required = false) DemandForecastRequest req) {
        return aiService.forecastDemand(req);
    }

    @PostMapping("/production-optimize")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.READ', 'AI')")
    public ProductionOptimizeResponse optimizeProduction(@RequestBody(required = false) ProductionOptimizeRequest req) {
        return aiService.optimizeProduction(req);
    }

    @PostMapping("/material-optimize")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.READ', 'AI')")
    public MaterialOptimizeResponse optimizeMaterial(@RequestBody(required = false) MaterialOptimizeRequest req) {
        return aiService.optimizeMaterial(req);
    }

    @PostMapping("/anomaly-detect")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.READ', 'AI')")
    public AnomalyDetectResponse detectAnomalies(@RequestBody(required = false) AnomalyDetectRequest req) {
        return aiService.detectAnomalies(req);
    }

    @GetMapping("/executive-insights")
    @PreAuthorize("@authz.allow(authentication, 'REPORTING.VIEW', 'AI')")
    public ExecutiveInsightsResponse executiveInsights() {
        return aiService.getExecutiveInsights();
    }

    @GetMapping("/recommendations/{moduleName}")
    @PreAuthorize("isAuthenticated()")
    public CrossModuleRecommendationResponse recommend(@PathVariable String moduleName) {
        return aiService.recommendForModule(moduleName);
    }

    @GetMapping("/audit-decisions")
    @PreAuthorize("@authz.allow(authentication, 'AUDIT.VIEW', 'AI')")
    public List<AiDecisionAuditResponse> listAuditDecisions() {
        return aiService.listAuditDecisions();
    }

    @PostMapping("/audit-decisions/{id}/override")
    @PreAuthorize("isAuthenticated()")
    public AiDecisionAuditResponse overrideDecision(
            @PathVariable UUID id,
            @RequestBody(required = false) HumanOverrideRequest req
    ) {
        return aiService.recordHumanOverride(id, req != null ? req.reason() : null);
    }
}
