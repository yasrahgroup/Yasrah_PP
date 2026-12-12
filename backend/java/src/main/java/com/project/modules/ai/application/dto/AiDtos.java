package com.project.modules.ai.application.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class AiDtos {
    private AiDtos() {}

    public record QuotationAssistRequest(
            String glassType,
            BigDecimal thicknessMm,
            BigDecimal totalAreaM2,
            BigDecimal currentUnitPrice,
            BigDecimal targetMarginPercent
    ) {}

    public record QuotationAssistResponse(
            UUID decisionId,
            BigDecimal recommendedUnitPrice,
            BigDecimal recommendedDiscountCapPercent,
            List<String> suggestedAddOns,
            String rationale,
            BigDecimal confidenceScore,
            boolean fallbackUsed
    ) {}

    public record DocumentExtractRequest(
            String documentType,
            String rawText
    ) {}

    public record DocumentExtractResponse(
            UUID decisionId,
            String documentType,
            String extractedReferenceNo,
            String extractedDate,
            String extractedCurrency,
            BigDecimal extractedTotalAmount,
            List<String> extractedLineHints,
            BigDecimal confidenceScore,
            boolean fallbackUsed
    ) {}

    public record DemandForecastRequest(
            List<BigDecimal> historicalMonthlyVolumes,
            int horizonMonths
    ) {}

    public record DemandForecastResponse(
            UUID decisionId,
            List<BigDecimal> forecastedVolumes,
            BigDecimal averageMonthlyDemand,
            String trendDirection,
            BigDecimal confidenceScore,
            boolean fallbackUsed
    ) {}

    public record ProductionOptimizeRequest(
            int pendingJobCards,
            int availableMachines,
            BigDecimal averageSetupMinutes,
            List<String> bottleneckStages
    ) {}

    public record ProductionOptimizeResponse(
            UUID decisionId,
            int recommendedBatchSize,
            BigDecimal estimatedThroughputGainPercent,
            List<String> schedulingActions,
            BigDecimal confidenceScore,
            boolean fallbackUsed
    ) {}

    public record MaterialOptimizeRequest(
            BigDecimal totalRequiredAreaM2,
            BigDecimal standardSheetAreaM2,
            BigDecimal availableRemnantAreaM2
    ) {}

    public record MaterialOptimizeResponse(
            UUID decisionId,
            int recommendedFullSheets,
            BigDecimal remnantUtilizationAreaM2,
            BigDecimal projectedWastePercent,
            List<String> recommendations,
            BigDecimal confidenceScore,
            boolean fallbackUsed
    ) {}

    public record AnomalyDetectRequest(
            String metricName,
            List<Double> observations
    ) {}

    public record AnomalyPoint(int index, double value, double zScore) {}

    public record AnomalyDetectResponse(
            UUID decisionId,
            String metricName,
            double mean,
            double stdDev,
            List<AnomalyPoint> anomalies,
            BigDecimal confidenceScore,
            boolean fallbackUsed
    ) {}

    public record ExecutiveInsightsResponse(
            UUID decisionId,
            BigDecimal projectedRevenueGrowthPct,
            BigDecimal projectedYieldPct,
            List<String> executiveAlerts,
            List<String> topRecommendations
    ) {}

    public record CrossModuleRecommendationResponse(
            UUID decisionId,
            String module,
            List<String> recommendations,
            BigDecimal confidenceScore
    ) {}

    public record HumanOverrideRequest(String reason) {}

    public record AiDecisionAuditResponse(
            UUID id,
            String featureCode,
            String moduleName,
            String actorUsername,
            String inputSummary,
            String outputSummary,
            BigDecimal confidenceScore,
            boolean fallbackUsed,
            boolean humanOverride,
            String overrideReason,
            String overrideBy,
            Instant overrideAt,
            Instant createdAt
    ) {}
}
