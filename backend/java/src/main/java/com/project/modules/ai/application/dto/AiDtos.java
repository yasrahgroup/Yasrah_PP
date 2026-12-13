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

    // AI-009: Lead Scoring
    public record LeadScoreRequest(
            String companyName,
            String classification,
            BigDecimal estimatedValue,
            String status,
            int interactionCount
    ) {}

    public record LeadScoreResponse(
            UUID decisionId,
            int score,
            String tier,
            List<String> factors,
            String nextBestAction,
            BigDecimal confidenceScore
    ) {}

    // AI-012: Predictive Production Delay Forecasting
    public record DelayForecastRequest(
            String jobCardNo,
            int pendingSteps,
            BigDecimal furnaceUtilizationPct,
            int openReworkCount,
            int daysUntilDue
    ) {}

    public record DelayForecastResponse(
            UUID decisionId,
            BigDecimal delayProbabilityPct,
            BigDecimal estimatedDelayHours,
            String riskLevel,
            List<String> mitigationSteps,
            BigDecimal confidenceScore
    ) {}

    // AI-013: Quality Defect Predictive Modeling
    public record DefectPredictionRequest(
            String glassType,
            BigDecimal thicknessMm,
            BigDecimal furnaceTempC,
            BigDecimal historicalDefectRatePct
    ) {}

    public record DefectPredictionResponse(
            UUID decisionId,
            BigDecimal predictedDefectRatePct,
            String riskBand,
            List<String> primaryDefectDrivers,
            List<String> preventiveControls,
            BigDecimal confidenceScore
    ) {}

    // AI-014: Customer Churn Risk Scoring
    public record ChurnRiskRequest(
            String customerName,
            int daysSinceLastOrder,
            int openSupportTickets,
            BigDecimal overdueBalanceAed,
            int orderCountLast12Months
    ) {}

    public record ChurnRiskResponse(
            UUID decisionId,
            int churnRiskScore,
            String riskTier,
            List<String> riskSignals,
            List<String> retentionPlaybook,
            BigDecimal confidenceScore
    ) {}

    // AI-015: Optimal Pricing Optimization
    public record OptimalPricingRequest(
            String glassType,
            BigDecimal areaM2,
            BigDecimal baseCostPerM2,
            BigDecimal competitorAvgPricePerM2,
            BigDecimal demandIndex
    ) {}

    public record OptimalPricingResponse(
            UUID decisionId,
            BigDecimal optimalUnitPrice,
            BigDecimal expectedMarginPct,
            BigDecimal projectedWinRatePct,
            String pricingStrategy,
            BigDecimal confidenceScore
    ) {}

    // AI-016: AI Operations Copilot / Virtual Assistant
    public record AssistantQueryRequest(
            String message,
            String activeModule
    ) {}

    public record AssistantQueryResponse(
            UUID decisionId,
            String reply,
            List<String> suggestedActions,
            List<String> relatedRoutes,
            BigDecimal confidenceScore
    ) {}

    // AI-017: Cross-Sell / Up-Sell Recommendations
    public record CrossSellRequest(
            String customerClassification,
            String currentGlassType,
            BigDecimal orderValueAed
    ) {}

    public record CrossSellOffer(
            String productName,
            String rationale,
            BigDecimal estimatedUpliftPct
    ) {}

    public record CrossSellResponse(
            UUID decisionId,
            List<CrossSellOffer> offers,
            BigDecimal totalPotentialUpliftAed,
            BigDecimal confidenceScore
    ) {}

    // AI-018: Natural Language Dashboard Querying
    public record NaturalLanguageQueryRequest(String query) {}

    public record NaturalLanguageQueryResponse(
            UUID decisionId,
            String interpretedIntent,
            String answerSummary,
            List<java.util.Map<String, Object>> rows,
            BigDecimal confidenceScore
    ) {}

    // AI-019: Resource Optimization Scheduling
    public record ResourceScheduleRequest(
            int totalShifts,
            int activeOperators,
            int pendingOrders,
            BigDecimal targetOeePct
    ) {}

    public record ResourceScheduleResponse(
            UUID decisionId,
            BigDecimal projectedOeePct,
            int recommendedShiftAllocations,
            List<String> scheduleRecommendations,
            BigDecimal confidenceScore
    ) {}

    // AI-020: Supply Chain Disruption Prediction
    public record SupplyChainRiskRequest(
            String supplierName,
            BigDecimal onTimeDeliveryPct,
            int avgLeadTimeDays,
            BigDecimal currentStockDaysCover
    ) {}

    public record SupplyChainRiskResponse(
            UUID decisionId,
            int disruptionRiskScore,
            String riskLevel,
            int recommendedSafetyStockDays,
            List<String> contingencyActions,
            BigDecimal confidenceScore
    ) {}
}
