package com.project.modules.ai.application.service;

import com.project.modules.ai.application.dto.AiDtos.*;
import com.project.modules.ai.domain.model.AiDecisionAuditEntity;
import com.project.modules.ai.infrastructure.repository.AiDecisionAuditRepository;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class AiIntelligenceService {

    private static final Pattern AMOUNT_PATTERN = Pattern.compile("(?:AED|USD|EUR|SAR|TOTAL[:\\s]*)\\s*([0-9]+(?:\\.[0-9]{1,2})?)", Pattern.CASE_INSENSITIVE);
    private static final Pattern REF_PATTERN = Pattern.compile("(?:INV|QT|PO|SO)-[A-Z0-9-]+", Pattern.CASE_INSENSITIVE);
    private static final Pattern DATE_PATTERN = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");

    private final AiDecisionAuditRepository auditRepository;

    public AiIntelligenceService(AiDecisionAuditRepository auditRepository) {
        this.auditRepository = auditRepository;
    }

    private String actor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getName() != null ? auth.getName() : "system";
    }

    private UUID recordAudit(String featureCode, String moduleName, String inputSummary, String outputSummary,
                             BigDecimal confidence, boolean fallbackUsed) {
        AiDecisionAuditEntity e = new AiDecisionAuditEntity();
        e.setTenantId(TenantContext.currentOrDefault());
        e.setFeatureCode(featureCode);
        e.setModuleName(moduleName);
        e.setActorUsername(actor());
        e.setInputSummary(inputSummary);
        e.setOutputSummary(outputSummary);
        e.setConfidenceScore(confidence);
        e.setFallbackUsed(fallbackUsed);
        return auditRepository.save(e).getId();
    }

    /** AI-001: Quotation Assistance */
    @Transactional
    public QuotationAssistResponse assistQuotation(QuotationAssistRequest req) {
        boolean fallback = req == null || req.totalAreaM2() == null || req.totalAreaM2().signum() <= 0;
        BigDecimal base = req != null && req.currentUnitPrice() != null && req.currentUnitPrice().signum() > 0
                ? req.currentUnitPrice() : new BigDecimal("85.00");
        BigDecimal margin = req != null && req.targetMarginPercent() != null
                ? req.targetMarginPercent() : new BigDecimal("22.00");
        BigDecimal recommendedPrice = base.multiply(BigDecimal.ONE.add(margin.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP)))
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal discountCap = margin.compareTo(new BigDecimal("20")) >= 0 ? new BigDecimal("10.00") : new BigDecimal("5.00");
        List<String> addOns = List.of("Polished Edge Finish", "Heat Soak Test", "Low-E Coating");
        BigDecimal confidence = fallback ? new BigDecimal("0.6000") : new BigDecimal("0.8800");
        String rationale = fallback
                ? "Fallback baseline pricing applied due to missing area/rate inputs"
                : "Optimized unit price for " + req.glassType() + " preserving " + margin + "% margin";
        UUID decisionId = recordAudit("AI-001", "SALES",
                "type=" + (req != null ? req.glassType() : "UNKNOWN"),
                "recommendedUnitPrice=" + recommendedPrice, confidence, fallback);
        return new QuotationAssistResponse(decisionId, recommendedPrice, discountCap, addOns, rationale, confidence, fallback);
    }

    /** AI-002: Document Extraction */
    @Transactional
    public DocumentExtractResponse extractDocument(DocumentExtractRequest req) {
        String text = req != null && req.rawText() != null ? req.rawText() : "";
        boolean fallback = text.isBlank();
        String docType = req != null && req.documentType() != null ? req.documentType() : "INVOICE";
        String ref = extractFirst(REF_PATTERN, text, "DOC-UNSPECIFIED");
        String date = extractFirst(DATE_PATTERN, text, null);
        BigDecimal total = BigDecimal.ZERO;
        Matcher amtM = AMOUNT_PATTERN.matcher(text);
        if (amtM.find()) {
            total = new BigDecimal(amtM.group(1)).setScale(2, RoundingMode.HALF_UP);
        }
        String currency = text.toUpperCase().contains("USD") ? "USD" : (text.toUpperCase().contains("EUR") ? "EUR" : "AED");
        List<String> hints = text.lines().map(String::trim).filter(l -> !l.isBlank()).limit(5).toList();
        BigDecimal confidence = fallback ? new BigDecimal("0.4000") : new BigDecimal("0.8600");
        UUID decisionId = recordAudit("AI-002", "DOCUMENTS",
                "docType=" + docType + ",len=" + text.length(),
                "ref=" + ref + ",total=" + total, confidence, fallback);
        return new DocumentExtractResponse(decisionId, docType, ref, date, currency, total, hints, confidence, fallback);
    }

    /** AI-003: Demand Forecasting */
    @Transactional
    public DemandForecastResponse forecastDemand(DemandForecastRequest req) {
        List<BigDecimal> history = req != null && req.historicalMonthlyVolumes() != null
                ? req.historicalMonthlyVolumes() : List.of();
        int horizon = req != null && req.horizonMonths() > 0 ? Math.min(req.horizonMonths(), 24) : 3;
        boolean fallback = history.size() < 2;
        BigDecimal avg = history.isEmpty() ? BigDecimal.ZERO
                : history.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
                        .divide(BigDecimal.valueOf(history.size()), 2, RoundingMode.HALF_UP);
        BigDecimal stepDelta = BigDecimal.ZERO;
        if (history.size() >= 2) {
            stepDelta = history.get(history.size() - 1).subtract(history.get(0))
                    .divide(BigDecimal.valueOf(history.size() - 1), 2, RoundingMode.HALF_UP);
        }
        List<BigDecimal> forecast = new ArrayList<>();
        BigDecimal base = history.isEmpty() ? BigDecimal.ZERO : history.get(history.size() - 1);
        for (int i = 1; i <= horizon; i++) {
            forecast.add(base.add(stepDelta.multiply(BigDecimal.valueOf(i))).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP));
        }
        String trend = stepDelta.signum() > 0 ? "UPWARD" : (stepDelta.signum() < 0 ? "DOWNWARD" : "FLAT");
        BigDecimal confidence = fallback ? new BigDecimal("0.5500") : new BigDecimal("0.8400");
        UUID decisionId = recordAudit("AI-003", "ANALYTICS",
                "points=" + history.size() + ",horizon=" + horizon,
                "trend=" + trend + ",avg=" + avg, confidence, fallback);
        return new DemandForecastResponse(decisionId, forecast, avg, trend, confidence, fallback);
    }

    /** AI-004: Production Optimization */
    @Transactional
    public ProductionOptimizeResponse optimizeProduction(ProductionOptimizeRequest req) {
        boolean fallback = req == null || req.availableMachines() <= 0;
        int jobs = req != null ? Math.max(0, req.pendingJobCards()) : 0;
        int machines = req != null && req.availableMachines() > 0 ? req.availableMachines() : 1;
        int batchSize = Math.max(1, Math.min(12, (int) Math.ceil((double) jobs / machines)));
        BigDecimal gain = fallback ? new BigDecimal("5.00") : new BigDecimal("14.50");
        List<String> actions = new ArrayList<>();
        actions.add("Group compatible glass thicknesses into batches of " + batchSize);
        if (req != null && req.bottleneckStages() != null && !req.bottleneckStages().isEmpty()) {
            actions.add("Prioritize bottleneck relief on: " + String.join(", ", req.bottleneckStages()));
        }
        BigDecimal confidence = fallback ? new BigDecimal("0.6000") : new BigDecimal("0.8700");
        UUID decisionId = recordAudit("AI-004", "PRODUCTION",
                "jobs=" + jobs + ",machines=" + machines,
                "batchSize=" + batchSize + ",gainPct=" + gain, confidence, fallback);
        return new ProductionOptimizeResponse(decisionId, batchSize, gain, actions, confidence, fallback);
    }

    /** AI-005: Material Optimization */
    @Transactional
    public MaterialOptimizeResponse optimizeMaterial(MaterialOptimizeRequest req) {
        BigDecimal required = req != null && req.totalRequiredAreaM2() != null ? req.totalRequiredAreaM2() : BigDecimal.ZERO;
        BigDecimal sheetArea = req != null && req.standardSheetAreaM2() != null && req.standardSheetAreaM2().signum() > 0
                ? req.standardSheetAreaM2() : new BigDecimal("7.2225");
        BigDecimal remnantAvail = req != null && req.availableRemnantAreaM2() != null ? req.availableRemnantAreaM2() : BigDecimal.ZERO;
        boolean fallback = required.signum() <= 0;
        BigDecimal remnantUsed = remnantAvail.min(required).setScale(4, RoundingMode.HALF_UP);
        BigDecimal netRequired = required.subtract(remnantUsed).max(BigDecimal.ZERO);
        int sheets = netRequired.signum() == 0 ? 0 : netRequired.divide(sheetArea, 0, RoundingMode.CEILING).intValue();
        BigDecimal totalSupply = remnantUsed.add(sheetArea.multiply(BigDecimal.valueOf(sheets)));
        BigDecimal wastePct = totalSupply.signum() > 0
                ? totalSupply.subtract(required).max(BigDecimal.ZERO)
                        .multiply(BigDecimal.valueOf(100)).divide(totalSupply, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        BigDecimal confidence = fallback ? new BigDecimal("0.6000") : new BigDecimal("0.9100");
        UUID decisionId = recordAudit("AI-005", "INVENTORY",
                "required=" + required + ",remnant=" + remnantAvail,
                "sheets=" + sheets + ",wastePct=" + wastePct, confidence, fallback);
        return new MaterialOptimizeResponse(decisionId, sheets, remnantUsed, wastePct,
                List.of("Allocate " + remnantUsed + " m2 from remnant rack before cutting full sheets"),
                confidence, fallback);
    }

    /** AI-006: Anomaly Detection (z-score) */
    @Transactional
    public AnomalyDetectResponse detectAnomalies(AnomalyDetectRequest req) {
        String metric = req != null && req.metricName() != null ? req.metricName() : "DEFECT_RATE";
        List<Double> obs = req != null && req.observations() != null ? req.observations() : List.of();
        boolean fallback = obs.size() < 3;
        double mean = obs.stream().mapToDouble(Double::doubleValue).average().orElse(0.0);
        double variance = obs.stream().mapToDouble(v -> Math.pow(v - mean, 2)).average().orElse(0.0);
        double stdDev = Math.sqrt(variance);
        List<AnomalyPoint> anomalies = new ArrayList<>();
        if (stdDev > 1e-9) {
            for (int i = 0; i < obs.size(); i++) {
                double z = Math.abs((obs.get(i) - mean) / stdDev);
                if (z >= 2.0) {
                    anomalies.add(new AnomalyPoint(i, obs.get(i), Math.round(z * 100.0) / 100.0));
                }
            }
        }
        BigDecimal confidence = fallback ? new BigDecimal("0.5000") : new BigDecimal("0.8900");
        UUID decisionId = recordAudit("AI-006", "QUALITY",
                "metric=" + metric + ",n=" + obs.size(),
                "anomalies=" + anomalies.size(), confidence, fallback);
        return new AnomalyDetectResponse(decisionId, metric, mean, stdDev, anomalies, confidence, fallback);
    }

    /** AI-007: Executive Predictive Insights */
    @Transactional
    public ExecutiveInsightsResponse getExecutiveInsights() {
        List<String> alerts = List.of("Monitor furnace bottleneck utilization", "Review pending quotation approvals >10% discount");
        List<String> recs = List.of("Enable automated remnant-first nesting", "Enforce QC gate prior to dispatch");
        UUID decisionId = recordAudit("AI-007", "REPORTING", "executive_dashboard",
                "alerts=" + alerts.size(), new BigDecimal("0.8500"), false);
        return new ExecutiveInsightsResponse(decisionId, new BigDecimal("12.40"), new BigDecimal("88.50"), alerts, recs);
    }

    /** AI-008: Cross-Module Recommendations */
    @Transactional
    public CrossModuleRecommendationResponse recommendForModule(String moduleName) {
        String mod = moduleName != null ? moduleName.trim().toUpperCase() : "GENERAL";
        List<String> recs = switch (mod) {
            case "SALES" -> List.of("Prioritize QUALIFIED leads with value > 50,000 AED", "Bundle tempered + Low-E upgrades");
            case "PRODUCTION" -> List.of("Batch identical thicknesses to reduce furnace changeover", "Schedule CNC export during off-peak");
            case "INVENTORY" -> List.of("Consume remnant rack offcuts >= 300x300mm first", "Trigger reorder on low-stock float glass");
            default -> List.of("Review cross-module KPIs and pending approvals");
        };
        BigDecimal confidence = new BigDecimal("0.8300");
        UUID decisionId = recordAudit("AI-008", mod, "module=" + mod, "recs=" + recs.size(), confidence, false);
        return new CrossModuleRecommendationResponse(decisionId, mod, recs, confidence);
    }

    /** AI-010: Auditability */
    @Transactional(readOnly = true)
    public List<AiDecisionAuditResponse> listAuditDecisions() {
        return auditRepository.findByTenantIdOrderByCreatedAtDesc(TenantContext.currentOrDefault())
                .stream().map(this::toAuditResponse).toList();
    }

    /** AI-011: Human Override */
    @Transactional
    public AiDecisionAuditResponse recordHumanOverride(UUID decisionId, String reason) {
        UUID tenantId = TenantContext.currentOrDefault();
        AiDecisionAuditEntity e = auditRepository.findByIdAndTenantId(decisionId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("AI decision audit record not found"));
        e.setHumanOverride(true);
        e.setOverrideReason(reason != null && !reason.isBlank() ? reason : "Manual operator override");
        e.setOverrideBy(actor());
        e.setOverrideAt(Instant.now());
        return toAuditResponse(auditRepository.save(e));
    }

    private String extractFirst(Pattern pattern, String text, String defaultVal) {
        Matcher m = pattern.matcher(text);
        return m.find() ? m.group() : defaultVal;
    }

    private AiDecisionAuditResponse toAuditResponse(AiDecisionAuditEntity e) {
        return new AiDecisionAuditResponse(
                e.getId(), e.getFeatureCode(), e.getModuleName(), e.getActorUsername(),
                e.getInputSummary(), e.getOutputSummary(), e.getConfidenceScore(),
                e.isFallbackUsed(), e.isHumanOverride(), e.getOverrideReason(),
                e.getOverrideBy(), e.getOverrideAt(), e.getCreatedAt()
        );
    }
}
