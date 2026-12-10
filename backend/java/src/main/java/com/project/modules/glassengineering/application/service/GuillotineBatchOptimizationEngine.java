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
import java.util.List;
import java.util.UUID;

/**
 * Guillotine X/Y cut-tree nesting engine for CNC glass breaking tables (strict end-to-end shelf/strip cuts).
 */
@Component
public class GuillotineBatchOptimizationEngine implements CuttingOptimizationEngine {

    public static final String ENGINE_CODE = "GUILLOTINE_XY";

    private record ExpandedPart(
            String partId,
            String orderRef,
            UUID productionOrderId,
            String partName,
            double width,
            double height,
            boolean allowRotation
    ) {}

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

        // 1. Remnant-first pass
        if (input.availableRemnants() != null && !input.availableRemnants().isEmpty()) {
            List<RemnantView> sortedRemnants = input.availableRemnants().stream()
                    .sorted(Comparator.comparing(RemnantView::areaSqm))
                    .toList();
            for (RemnantView remnant : sortedRemnants) {
                if (remaining.isEmpty()) break;
                OptimizedSheetPlanDto plan = packGuillotineSheet(
                        sheetIdx, "REMNANT", remnant.id(), remnant.remnantCode(),
                        remnant.widthMm().doubleValue(), remnant.heightMm().doubleValue(),
                        kerf, 0.0, minRemW, minRemH, remaining);
                if (plan != null && !plan.placements().isEmpty()) {
                    sheets.add(plan);
                    sheetIdx++;
                }
            }
        }

        // 2. Stock sheet pass
        int guard = 0;
        while (!remaining.isEmpty() && guard < 500) {
            guard++;
            OptimizedSheetPlanDto plan = packGuillotineSheet(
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
                        bd2(p.width()), bd2(p.height()), 1, p.allowRotation()))
                .toList();

        double totalGrossSqm = sheets.stream()
                .mapToDouble(s -> s.sheetWidthMm().doubleValue() * s.sheetHeightMm().doubleValue() / 1_000_000.0).sum();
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

    private OptimizedSheetPlanDto packGuillotineSheet(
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
        double usableMaxX = sheetW - trim;
        double usableMaxY = sheetH - trim;
        if (usableMaxX <= trim || usableMaxY <= trim) {
            return null;
        }

        List<PlacedPartDto> placements = new ArrayList<>();
        List<GuillotineCutLineDto> cuts = new ArrayList<>();
        List<CandidateOffcutDto> offcuts = new ArrayList<>();

        double curY = trim;
        while (curY < usableMaxY - 1.0 && !remaining.isEmpty()) {
            double availH = usableMaxY - curY;
            double availW = usableMaxX - trim;

            // Pick first fitting part to establish horizontal guillotine shelf height
            int seedIdx = -1;
            boolean seedRotated = false;
            for (int i = 0; i < remaining.size(); i++) {
                ExpandedPart p = remaining.get(i);
                if (p.width() <= availW + 1e-6 && p.height() <= availH + 1e-6) {
                    seedIdx = i;
                    seedRotated = false;
                    break;
                }
                if (p.allowRotation() && p.height() <= availW + 1e-6 && p.width() <= availH + 1e-6) {
                    seedIdx = i;
                    seedRotated = true;
                    break;
                }
            }
            if (seedIdx < 0) {
                break;
            }

            ExpandedPart seed = remaining.remove(seedIdx);
            double seedW = seedRotated ? seed.height() : seed.width();
            double seedH = seedRotated ? seed.width() : seed.height();
            double shelfHeight = seedH;

            double curX = trim;
            placements.add(new PlacedPartDto(
                    seed.partId(), seed.orderRef(), seed.productionOrderId(), seed.partName(),
                    bd2(curX), bd2(curY), bd2(seedW), bd2(seedH), seedRotated));
            curX += seedW + kerf;
            if (curX < usableMaxX) {
                cuts.add(new GuillotineCutLineDto("V", bd2(curX - kerf / 2.0), bd2(curY), bd2(curY + shelfHeight)));
            }

            // Fill remaining width along the same guillotine strip
            boolean addedInShelf = true;
            while (addedInShelf && curX < usableMaxX - 1.0 && !remaining.isEmpty()) {
                addedInShelf = false;
                double stripRemW = usableMaxX - curX;
                for (int i = 0; i < remaining.size(); i++) {
                    ExpandedPart p = remaining.get(i);
                    boolean fitsNormal = p.width() <= stripRemW + 1e-6 && p.height() <= shelfHeight + 1e-6;
                    boolean fitsRot = p.allowRotation() && p.height() <= stripRemW + 1e-6 && p.width() <= shelfHeight + 1e-6;
                    if (fitsNormal || fitsRot) {
                        // Prefer orientation that utilizes shelf height better
                        boolean rot = !fitsNormal || (fitsRot && p.width() > p.height() && p.width() <= shelfHeight);
                        ExpandedPart chosen = remaining.remove(i);
                        double pw = rot ? chosen.height() : chosen.width();
                        double ph = rot ? chosen.width() : chosen.height();
                        placements.add(new PlacedPartDto(
                                chosen.partId(), chosen.orderRef(), chosen.productionOrderId(), chosen.partName(),
                                bd2(curX), bd2(curY), bd2(pw), bd2(ph), rot));
                        if (ph + kerf < shelfHeight) {
                            cuts.add(new GuillotineCutLineDto("H", bd2(curY + ph), bd2(curX), bd2(curX + pw)));
                        }
                        curX += pw + kerf;
                        if (curX < usableMaxX) {
                            cuts.add(new GuillotineCutLineDto("V", bd2(curX - kerf / 2.0), bd2(curY), bd2(curY + shelfHeight)));
                        }
                        addedInShelf = true;
                        break;
                    }
                }
            }

            double rightRemW = usableMaxX - curX;
            if (rightRemW >= minRemW && shelfHeight >= minRemH) {
                offcuts.add(new CandidateOffcutDto(
                        bd2(curX), bd2(curY), bd2(rightRemW), bd2(shelfHeight),
                        bd4((rightRemW * shelfHeight) / 1_000_000.0)));
            }

            curY += shelfHeight + kerf;
            if (curY < usableMaxY) {
                cuts.add(new GuillotineCutLineDto("H", bd2(curY - kerf / 2.0), bd2(trim), bd2(usableMaxX)));
            }
        }

        if (placements.isEmpty()) {
            return null;
        }

        double topRemH = usableMaxY - curY;
        double topRemW = usableMaxX - trim;
        if (topRemW >= minRemW && topRemH >= minRemH) {
            offcuts.add(new CandidateOffcutDto(
                    bd2(trim), bd2(curY), bd2(topRemW), bd2(topRemH),
                    bd4((topRemW * topRemH) / 1_000_000.0)));
        }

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
                cuts,
                offcuts
        );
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
        // Sort by height descending (then width descending) for tight horizontal guillotine strip packing
        list.sort(Comparator.comparingDouble((ExpandedPart p) -> Math.max(p.height(), p.width())).reversed()
                .thenComparingDouble(ExpandedPart::height).reversed());
        return list;
    }

    private BigDecimal bd2(double v) { return BigDecimal.valueOf(v).setScale(2, RoundingMode.HALF_UP); }
    private BigDecimal bd4(double v) { return BigDecimal.valueOf(v).setScale(4, RoundingMode.HALF_UP); }
}
