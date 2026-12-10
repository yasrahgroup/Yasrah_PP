package com.project.modules.glassengineering.application.service;

import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.CandidateOffcutDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.GuillotineCutLineDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.OptimizedSheetPlanDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.PlacedPartDto;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Locale;

/**
 * Generates AutoCAD-compatible ASCII DXF (millimeter units) with separate layers
 * for sheet borders, placed glass lites, guillotine cuts, offcuts, and labels.
 */
@Component
public class DxfCuttingExportAdapter implements MachineExportAdapter {

    @Override
    public String format() {
        return "DXF";
    }

    @Override
    public String contentType() {
        return "application/dxf";
    }

    @Override
    public String fileExtension() {
        return "dxf";
    }

    @Override
    public String render(CuttingRunExportContext context) {
        StringBuilder sb = new StringBuilder();
        appendHeader(sb);
        sb.append("0\nSECTION\n2\nENTITIES\n");

        double offsetX = 0.0;
        for (OptimizedSheetPlanDto sheet : context.sheets()) {
            double sw = sheet.sheetWidthMm().doubleValue();
            double sh = sheet.sheetHeightMm().doubleValue();

            // Sheet outer boundary
            appendRect(sb, "SHEET_BORDER", 7, offsetX, 0.0, sw, sh);
            appendText(sb, "TEXT_LABELS", 7, offsetX + 20.0, sh + 40.0, 35.0,
                    "SHEET-" + sheet.sheetIndex() + " [" + sheet.sourceType() + "]");

            // Placed lites
            for (PlacedPartDto p : sheet.placements()) {
                double px = offsetX + p.xMm().doubleValue();
                double py = p.yMm().doubleValue();
                double pw = p.widthMm().doubleValue();
                double ph = p.heightMm().doubleValue();
                appendRect(sb, "CUT_PART", 3, px, py, pw, ph);
                String label = (p.orderRef() != null ? p.orderRef() + ":" : "") + p.partName()
                        + (p.rotated() ? " (R)" : "");
                appendText(sb, "TEXT_LABELS", 3, px + 10.0, py + (ph / 2.0), 20.0, label);
            }

            // Guillotine cut lines
            if (sheet.guillotineCuts() != null) {
                for (GuillotineCutLineDto cut : sheet.guillotineCuts()) {
                    if ("H".equalsIgnoreCase(cut.orientation())) {
                        appendLine(sb, "GUILLOTINE_CUT", 1,
                                offsetX + cut.startMm().doubleValue(), cut.coordinateMm().doubleValue(),
                                offsetX + cut.endMm().doubleValue(), cut.coordinateMm().doubleValue());
                    } else {
                        appendLine(sb, "GUILLOTINE_CUT", 1,
                                offsetX + cut.coordinateMm().doubleValue(), cut.startMm().doubleValue(),
                                offsetX + cut.coordinateMm().doubleValue(), cut.endMm().doubleValue());
                    }
                }
            }

            // Candidate offcuts
            if (sheet.offcuts() != null) {
                for (CandidateOffcutDto offcut : sheet.offcuts()) {
                    appendRect(sb, "OFFCUT_REMNANT", 5,
                            offsetX + offcut.xMm().doubleValue(),
                            offcut.yMm().doubleValue(),
                            offcut.widthMm().doubleValue(),
                            offcut.heightMm().doubleValue());
                }
            }

            offsetX += sw + 250.0;
        }

        sb.append("0\nENDSEC\n0\nEOF\n");
        return sb.toString();
    }

    private void appendHeader(StringBuilder sb) {
        sb.append("0\nSECTION\n2\nHEADER\n")
                .append("9\n$ACADVER\n1\nAC1015\n")
                .append("9\n$INSUNITS\n70\n4\n")
                .append("0\nENDSEC\n");
    }

    private void appendRect(StringBuilder sb, String layer, int color, double x, double y, double w, double h) {
        sb.append("0\nLWPOLYLINE\n")
                .append("8\n").append(layer).append("\n")
                .append("62\n").append(color).append("\n")
                .append("90\n4\n70\n1\n")
                .append("10\n").append(fmt(x)).append("\n20\n").append(fmt(y)).append("\n")
                .append("10\n").append(fmt(x + w)).append("\n20\n").append(fmt(y)).append("\n")
                .append("10\n").append(fmt(x + w)).append("\n20\n").append(fmt(y + h)).append("\n")
                .append("10\n").append(fmt(x)).append("\n20\n").append(fmt(y + h)).append("\n");
    }

    private void appendLine(StringBuilder sb, String layer, int color, double x1, double y1, double x2, double y2) {
        sb.append("0\nLINE\n")
                .append("8\n").append(layer).append("\n")
                .append("62\n").append(color).append("\n")
                .append("10\n").append(fmt(x1)).append("\n20\n").append(fmt(y1)).append("\n30\n0.0\n")
                .append("11\n").append(fmt(x2)).append("\n21\n").append(fmt(y2)).append("\n31\n0.0\n");
    }

    private void appendText(StringBuilder sb, String layer, int color, double x, double y, double height, String text) {
        String safe = text != null ? text.replace("\n", " ").replace("\r", "") : "";
        sb.append("0\nTEXT\n")
                .append("8\n").append(layer).append("\n")
                .append("62\n").append(color).append("\n")
                .append("10\n").append(fmt(x)).append("\n20\n").append(fmt(y)).append("\n30\n0.0\n")
                .append("40\n").append(fmt(height)).append("\n")
                .append("1\n").append(safe).append("\n");
    }

    private String fmt(double v) {
        return String.format(Locale.US, "%.2f", BigDecimal.valueOf(v));
    }
}
