package com.project.modules.glassengineering.application.service;

import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.OptimizedSheetPlanDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.OrderPartDemand;
import com.project.modules.inventory.api.GlassRemnantPort.RemnantView;

import java.math.BigDecimal;
import java.util.List;

/**
 * Replaceable Spring SPI for 2D glass cutting & multi-order nesting optimization engines.
 */
public interface CuttingOptimizationEngine {

    record OptimizationPlanInput(
            BigDecimal stockSheetWidthMm,
            BigDecimal stockSheetHeightMm,
            BigDecimal kerfMm,
            BigDecimal trimMarginMm,
            boolean allowRotation,
            BigDecimal minRemnantWidthMm,
            BigDecimal minRemnantHeightMm,
            List<OrderPartDemand> demands,
            List<RemnantView> availableRemnants
    ) {}

    record OptimizationPlanResult(
            String engineCode,
            String algorithmVersion,
            List<OptimizedSheetPlanDto> sheets,
            List<OrderPartDemand> unplacedParts,
            BigDecimal totalUsedAreaSqm,
            BigDecimal totalWasteAreaSqm,
            BigDecimal wastePercent,
            BigDecimal optimizationScore
    ) {}

    String engineCode();

    String algorithmVersion();

    OptimizationPlanResult optimize(OptimizationPlanInput input);
}
