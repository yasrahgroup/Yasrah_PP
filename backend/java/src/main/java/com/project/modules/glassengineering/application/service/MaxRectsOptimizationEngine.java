package com.project.modules.glassengineering.application.service;

import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.CandidateOffcutDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.GuillotineCutLineDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.OptimizedSheetPlanDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.OrderPartDemand;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.PlacedPartDto;
import com.project.modules.inventory.api.GlassRemnantPort.RemnantView;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Iterator;
import java.util.List;
import java.util.UUID;

/**
 * 2D MaxRects Best-Short-Side-Fit (BSSF) nesting engine with multi-order batching and remnant preference.
 */
@Component
public class MaxRectsOptimizationEngine implements CuttingOptimizationEngine {

    public static final String ENGINE_CODE = "MAXRECTS_BSSF";

    private record ExpandedPart(
            String partId,
            String orderRef,
            UUID productionOrderId,
            String partName,
            double width,
            double height,
            boolean allowRotation
    ) {}

    private record FreeRect(double x, double y, double width, double height) {
        boolean intersects(FreeRect other) {
            return x < other.x + other.width && x + width > other.x
                    && y < other.y + other.height && y + height > other.y;
        }

        boolean contains(FreeRect other) {
            return other.x >= x - 1e-6 && other.y >= y - 1e-6
                    && other.x + other.width <= x + width + 1e-6
                    && other.y + other.height <= y + height + 1e-6;
        }
    }

    @Override
    public String engineCode() {
        return ENGINE_CODE;
    }

    @Override
    public String algorithmVersion() {
        return "2.0.0";
    }

    @Override
    public OptimizationPlanResult optimize(OptimizationPlanInput input) {
        double stockW = input.stockSheetWidthMm().doubleValue();
        double stockH = input.stockSheetHeightMm().doubleValue();
        double kerf = input.kerfMm() != null ? Math.max(0.0, input.kerfMm().doubleValue()) : 0.0;
        double trim = input.trimMarginMm() != null ? Math.max(0.0, input.trimMarginMm().doubleValue()) : 0.0;
        double minRemW = input.minRemnantWidthMm() != null ? input.minRemnantWidthMm().doubleValue() : 300.0;
        double minRemH = input.minRemnantHeightMm() != null ? input.minRemnantHeightMm().doubleValue() : 300.0;

        List<ExpandedPart> remaining = expandAndSort(input.demands(), input.allowRotation());
        List<OptimizedSheetPlanDto> sheets = new ArrayList<>();
        int sheetIdx = 1;

        // 1. Prefer available remnants first (smallest area first)
        if (input.availableRemnants() != null && !input.availableRemnants().isEmpty()) {
            List<RemnantView> sortedRemnants = input.availableRemnants().stream()
                    .sorted(Comparator.comparing(RemnantView::areaSqm))
                    .toList();
            for (RemnantView remnant : sortedRemnants) {
                if (remaining.isEmpty()) break;
                double rw = remnant.widthMm().doubleValue();
                double rh = remnant.heightMm().doubleValue();
                OptimizedSheetPlanDto plan = packSingleBin(
                        sheetIdx, "REMNANT", remnant.id(), remnant.remnantCode(),
                        rw, rh, kerf, 0.0, minRemW, minRemH, remaining);
                if (plan != null && !plan.placements().isEmpty()) {
                    sheets.add(plan);
                    sheetIdx++;
                }
            }
        }

        // 2. Pack remaining parts onto new stock sheets
        int guard = 0;
        while (!remaining.isEmpty() && guard < 500) {
            guard++;
            OptimizedSheetPlanDto plan = packSingleBin(
                    sheetIdx, "NEW_SHEET", null, null,
                    stockW, stockH, kerf, trim, minRemW, minRemH, remaining);
            if (plan == null || plan.placements().isEmpty()) {
                break;
            }
            sheets.add(plan);
            sheetIdx++;
        }

        List<OrderPartDemand> unplaced = remaining.stream()
                .map(p -> new OrderPartDemand(
                        p.orderRef(), p.productionOrderId(), p.partName(),
                        bd(p.width()), bd(p.height()), 1, p.allowRotation()))
                .toList();

        double totalGrossSqm = sheets.stream().mapToDouble(s -> s.sheetWidthMm().doubleValue() * s.sheetHeightMm().doubleValue() / 1_000_000.0).sum();
        double totalUsedSqm = sheets.stream().mapToDouble(s -> s.usedAreaSqm().doubleValue()).sum();
        double totalWasteSqm = Math.max(0.0, totalGrossSqm - totalUsedSqm);
        double wastePct = totalGrossSqm > 0 ? (totalWasteSqm / totalGrossSqm) * 100.0 : 0.0;
        double utilPct = totalGrossSqm > 0 ? (totalUsedSqm / totalGrossSqm) * 100.0 : 0.0;
        double score = unplaced.isEmpty() ? utilPct : Math.max(0.0, utilPct - (unplaced.size() * 5.0));

        return new OptimizationPlanResult(
                engineCode(),
                algorithmVersion(),
                sheets,
                unplaced,
                bd4(totalUsedSqm),
                bd4(totalWasteSqm),
                bd2(wastePct),
                bd2(score)
        );
    }

    private OptimizedSheetPlanDto packSingleBin(
            int sheetIndex,
            String sourceType,
            UUID remnantId,
            String remnantCode,
            double sheetW,
            double sheetH,
            double kerf,
            double trim,
            double minRemW,
            double minRemH,
            List<ExpandedPart> remaining
    ) {
        double usableW = sheetW - (2.0 * trim);
        double usableH = sheetH - (2.0 * trim);
        if (usableW <= 0 || usableH <= 0) {
            return null;
        }

        List<FreeRect> freeRects = new ArrayList<>();
        freeRects.add(new FreeRect(trim, trim, usableW, usableH));
        List<PlacedPartDto> placements = new ArrayList<>();

        boolean placedAny = true;
        while (placedAny && !remaining.isEmpty()) {
            placedAny = false;
            int bestPartIdx = -1;
            FreeRect bestUsed = null;
            boolean bestRotated = false;
            double bestShortSide = Double.MAX_VALUE;
            double bestLongSide = Double.MAX_VALUE;

            for (int i = 0; i < remaining.size(); i++) {
                ExpandedPart part = remaining.get(i);
                for (FreeRect rect : freeRects) {
                    // Unrotated
                    double reqW = part.width() + kerf;
                    double reqH = part.height() + kerf;
                    if (reqW <= rect.width() + 1e-6 && reqH <= rect.height() + 1e-6) {
                        double leftW = rect.width() - reqW;
                        double leftH = rect.height() - reqH;
                        double shortSide = Math.min(leftW, leftH);
                        double longSide = Math.max(leftW, leftH);
                        if (shortSide < bestShortSide - 1e-6
                                || (Math.abs(shortSide - bestShortSide) < 1e-6 && longSide < bestLongSide)) {
                            bestShortSide = shortSide;
                            bestLongSide = longSide;
                            bestPartIdx = i;
                            bestRotated = false;
                            bestUsed = new FreeRect(rect.x(), rect.y(), Math.min(rect.width(), reqW), Math.min(rect.height(), reqH));
                        }
                    }

                    // Rotated 90 deg
                    if (part.allowRotation() && Math.abs(part.width() - part.height()) > 1e-6) {
                        double rotW = part.height() + kerf;
                        double rotH = part.width() + kerf;
                        if (rotW <= rect.width() + 1e-6 && rotH <= rect.height() + 1e-6) {
                            double leftW = rect.width() - rotW;
                            double leftH = rect.height() - rotH;
                            double shortSide = Math.min(leftW, leftH);
                            double longSide = Math.max(leftW, leftH);
                            if (shortSide < bestShortSide - 1e-6
                                    || (Math.abs(shortSide - bestShortSide) < 1e-6 && longSide < bestLongSide)) {
                                bestShortSide = shortSide;
                                bestLongSide = longSide;
                                bestPartIdx = i;
                                bestRotated = true;
                                bestUsed = new FreeRect(rect.x(), rect.y(), Math.min(rect.width(), rotW), Math.min(rect.height(), rotH));
                            }
                        }
                    }
                }
            }

            if (bestPartIdx >= 0 && bestUsed != null) {
                ExpandedPart chosen = remaining.remove(bestPartIdx);
                double placedW = bestRotated ? chosen.height() : chosen.width();
                double placedH = bestRotated ? chosen.width() : chosen.height();
                placements.add(new PlacedPartDto(
                        chosen.partId(),
                        chosen.orderRef(),
                        chosen.productionOrderId(),
                        chosen.partName(),
                        bd2(bestUsed.x()),
                        bd2(bestUsed.y()),
                        bd2(placedW),
                        bd2(placedH),
                        bestRotated
                ));
                freeRects = splitFreeRects(freeRects, bestUsed);
                placedAny = true;
            }
        }

        if (placements.isEmpty()) {
            return null;
        }

        List<CandidateOffcutDto> offcuts = freeRects.stream()
                .filter(r -> r.width() >= minRemW && r.height() >= minRemH)
                .sorted(Comparator.comparingDouble((FreeRect r) -> r.width() * r.height()).reversed())
                .limit(2)
                .map(r -> new CandidateOffcutDto(
                        bd2(r.x()), bd2(r.y()), bd2(r.width()), bd2(r.height()),
                        bd4((r.width() * r.height()) / 1_000_000.0)))
                .toList();

        double usedSqm = placements.stream()
                .mapToDouble(p -> p.widthMm().doubleValue() * p.heightMm().doubleValue() / 1_000_000.0)
                .sum();
        double grossSqm = (sheetW * sheetH) / 1_000_000.0;
        double wasteSqm = Math.max(0.0, grossSqm - usedSqm);
        double utilPct = grossSqm > 0 ? (usedSqm / grossSqm) * 100.0 : 0.0;

        return new OptimizedSheetPlanDto(
                sheetIndex,
                sourceType,
                remnantId,
                remnantCode,
                bd2(sheetW),
                bd2(sheetH),
                bd4(usedSqm),
                bd4(wasteSqm),
                bd2(utilPct),
                placements,
                List.<GuillotineCutLineDto>of(),
                offcuts
        );
    }

    private List<FreeRect> splitFreeRects(List<FreeRect> free, FreeRect used) {
        List<FreeRect> next = new ArrayList<>();
        for (FreeRect r : free) {
            if (!r.intersects(used)) {
                next.add(r);
                continue;
            }
            if (used.x() > r.x() + 1e-6 && used.x() < r.x() + r.width()) {
                next.add(new FreeRect(r.x(), r.y(), used.x() - r.x(), r.height()));
            }
            if (used.x() + used.width() < r.x() + r.width() - 1e-6) {
                next.add(new FreeRect(used.x() + used.width(), r.y(),
                        r.x() + r.width() - (used.x() + used.width()), r.height()));
            }
            if (used.y() > r.y() + 1e-6 && used.y() < r.y() + r.height()) {
                next.add(new FreeRect(r.x(), r.y(), r.width(), used.y() - r.y()));
            }
            if (used.y() + used.height() < r.y() + r.height() - 1e-6) {
                next.add(new FreeRect(r.x(), used.y() + used.height(),
                        r.width(), r.y() + r.height() - (used.y() + used.height())));
            }
        }

        List<FreeRect> pruned = next.stream()
                .filter(r -> r.width() > 1.0 && r.height() > 1.0)
                .toList();

        List<FreeRect> maximal = new ArrayList<>();
        for (int i = 0; i < pruned.size(); i++) {
            FreeRect cand = pruned.get(i);
            boolean dominated = false;
            for (int j = 0; j < pruned.size(); j++) {
                if (i != j && pruned.get(j).contains(cand)) {
                    dominated = true;
                    break;
                }
            }
            if (!dominated) {
                maximal.add(cand);
            }
        }
        return maximal;
    }

    private List<ExpandedPart> expandAndSort(List<OrderPartDemand> demands, boolean globalAllowRotation) {
        List<ExpandedPart> list = new ArrayList<>();
        int idx = 1;
        for (OrderPartDemand d : demands) {
            int qty = d.quantity() != null ? Math.max(1, d.quantity()) : 1;
            boolean rot = d.allowRotation() != null ? d.allowRotation() : globalAllowRotation;
            String ref = d.orderRef() != null && !d.orderRef().isBlank() ? d.orderRef() : "ORD-BATCH";
            for (int q = 0; q < qty; q++) {
                list.add(new ExpandedPart(
                        ref + "-" + idx++,
                        ref,
                        d.productionOrderId(),
                        d.partName(),
                        d.widthMm().doubleValue(),
                        d.heightMm().doubleValue(),
                        rot
                ));
            }
        }
        list.sort(Comparator.comparingDouble((ExpandedPart p) -> p.width() * p.height()).reversed()
                .thenComparingDouble(p -> Math.max(p.width(), p.height())).reversed());
        return list;
    }

    private BigDecimal bd(double v) { return BigDecimal.valueOf(v).setScale(2, RoundingMode.HALF_UP); }
    private BigDecimal bd2(double v) { return BigDecimal.valueOf(v).setScale(2, RoundingMode.HALF_UP); }
    private BigDecimal bd4(double v) { return BigDecimal.valueOf(v).setScale(4, RoundingMode.HALF_UP); }
}
