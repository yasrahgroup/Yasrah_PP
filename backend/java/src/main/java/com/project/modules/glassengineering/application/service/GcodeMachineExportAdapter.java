package com.project.modules.glassengineering.application.service;

import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.GuillotineCutLineDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.OptimizedSheetPlanDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.PlacedPartDto;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

/**
 * Generates ISO G-code (.nc) for CNC glass cutting tables from cutting optimization runs.
 */
@Component
public class GcodeMachineExportAdapter implements MachineExportAdapter {

    @Override
    public String format() {
        return "GCODE";
    }

    @Override
    public String contentType() {
        return "text/plain";
    }

    @Override
    public String fileExtension() {
        return "nc";
    }

    @Override
    public String render(CuttingRunExportContext context) {
        StringBuilder sb = new StringBuilder();
        sb.append("%\n");
        sb.append("(YASRAH GLASS CNC G-CODE - RUN ").append(context.run().getId()).append(")\n");
        sb.append("(SPEC ").append(safeComment(context.run().getGlassSpec()))
                .append(" THICKNESS ").append(context.run().getSheetThicknessMm()).append("MM)\n");
        sb.append("G21 (METRIC MM)\n");
        sb.append("G90 (ABSOLUTE COORDINATES)\n");
        sb.append("G00 Z10.00\n");

        for (OptimizedSheetPlanDto sheet : context.sheets()) {
            sb.append("(SHEET ").append(sheet.sheetIndex())
                    .append(" ").append(sheet.sourceType())
                    .append(" ").append(sheet.sheetWidthMm()).append("x").append(sheet.sheetHeightMm()).append(")\n");

            if (sheet.guillotineCuts() != null && !sheet.guillotineCuts().isEmpty()) {
                for (GuillotineCutLineDto cut : sheet.guillotineCuts()) {
                    boolean vertical = "VERTICAL".equalsIgnoreCase(cut.orientation())
                            || "V".equalsIgnoreCase(cut.orientation());
                    BigDecimal x1 = vertical ? cut.coordinateMm() : cut.startMm();
                    BigDecimal y1 = vertical ? cut.startMm() : cut.coordinateMm();
                    BigDecimal x2 = vertical ? cut.coordinateMm() : cut.endMm();
                    BigDecimal y2 = vertical ? cut.endMm() : cut.coordinateMm();
                    appendCutSegment(sb, x1, y1, x2, y2);
                }
            } else if (sheet.placements() != null) {
                for (PlacedPartDto p : sheet.placements()) {
                    BigDecimal x0 = p.xMm();
                    BigDecimal y0 = p.yMm();
                    BigDecimal w = p.rotated() ? p.heightMm() : p.widthMm();
                    BigDecimal h = p.rotated() ? p.widthMm() : p.heightMm();
                    BigDecimal x1 = x0.add(w);
                    BigDecimal y1 = y0.add(h);
                    sb.append("(PART ").append(safeComment(p.partId())).append(")\n");
                    sb.append("G00 X").append(x0).append(" Y").append(y0).append('\n');
                    sb.append("M03\n");
                    sb.append("G01 Z0.00 F1200\n");
                    sb.append("G01 X").append(x1).append(" Y").append(y0).append(" F3000\n");
                    sb.append("G01 X").append(x1).append(" Y").append(y1).append('\n');
                    sb.append("G01 X").append(x0).append(" Y").append(y1).append('\n');
                    sb.append("G01 X").append(x0).append(" Y").append(y0).append('\n');
                    sb.append("M05\n");
                    sb.append("G00 Z10.00\n");
                }
            }
        }

        sb.append("G00 X0.00 Y0.00\n");
        sb.append("M30\n");
        sb.append("%\n");
        return sb.toString();
    }

    private void appendCutSegment(StringBuilder sb, BigDecimal x1, BigDecimal y1, BigDecimal x2, BigDecimal y2) {
        sb.append("G00 X").append(x1).append(" Y").append(y1).append('\n');
        sb.append("M03\n");
        sb.append("G01 Z0.00 F1200\n");
        sb.append("G01 X").append(x2).append(" Y").append(y2).append(" F3000\n");
        sb.append("M05\n");
        sb.append("G00 Z10.00\n");
    }

    private String safeComment(String s) {
        return s == null ? "" : s.replace("(", "[").replace(")", "]").replace("\n", " ").replace("\r", "");
    }
}
