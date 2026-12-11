package com.project.modules.glassengineering.application.service;

import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.CandidateOffcutDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.GuillotineCutLineDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.OptimizedSheetPlanDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.PlacedPartDto;
import org.springframework.stereotype.Component;

/**
 * Generates Optima / CNC glass cutting table machine job format.
 */
@Component
public class OptimaMachineExportAdapter implements MachineExportAdapter {

    @Override
    public String format() {
        return "OPTIMA";
    }

    @Override
    public String contentType() {
        return "text/plain";
    }

    @Override
    public String fileExtension() {
        return "opt";
    }

    @Override
    public String render(CuttingRunExportContext context) {
        StringBuilder sb = new StringBuilder();
        sb.append("[OPTIMA_JOB]\n");
        sb.append("RUN_ID=").append(context.run().getId()).append('\n');
        sb.append("JOB_NAME=").append(safeLine(context.run().getName())).append('\n');
        sb.append("GLASS_SPEC=").append(safeLine(context.run().getGlassSpec())).append('\n');
        sb.append("THICKNESS_MM=").append(context.run().getSheetThicknessMm()).append('\n');
        sb.append("ENGINE=").append(safeLine(context.run().getEngineCode())).append('\n');
        sb.append("SHEETS_COUNT=").append(context.sheets().size()).append('\n');

        for (OptimizedSheetPlanDto sheet : context.sheets()) {
            sb.append("[SHEET]\n");
            sb.append("INDEX=").append(sheet.sheetIndex()).append('\n');
            sb.append("SOURCE=").append(sheet.sourceType()).append('\n');
            if (sheet.remnantCode() != null) {
                sb.append("REMNANT_CODE=").append(safeLine(sheet.remnantCode())).append('\n');
            }
            sb.append("WIDTH_MM=").append(sheet.sheetWidthMm()).append('\n');
            sb.append("HEIGHT_MM=").append(sheet.sheetHeightMm()).append('\n');
            sb.append("UTILIZATION_PCT=").append(sheet.utilizationPct()).append('\n');

            for (PlacedPartDto p : sheet.placements()) {
                sb.append("PART=")
                        .append(safeField(p.partId())).append(';')
                        .append(safeField(p.orderRef())).append(';')
                        .append(safeField(p.partName())).append(';')
                        .append(p.xMm()).append(';')
                        .append(p.yMm()).append(';')
                        .append(p.widthMm()).append(';')
                        .append(p.heightMm()).append(';')
                        .append(p.rotated() ? 90 : 0).append('\n');
            }

            if (sheet.guillotineCuts() != null) {
                for (GuillotineCutLineDto c : sheet.guillotineCuts()) {
                    sb.append("CUT=")
                            .append(c.orientation()).append(';')
                            .append(c.coordinateMm()).append(';')
                            .append(c.startMm()).append(';')
                            .append(c.endMm()).append('\n');
                }
            }

            if (sheet.offcuts() != null) {
                for (CandidateOffcutDto o : sheet.offcuts()) {
                    sb.append("REMNANT_OUT=")
                            .append(o.xMm()).append(';')
                            .append(o.yMm()).append(';')
                            .append(o.widthMm()).append(';')
                            .append(o.heightMm()).append(';')
                            .append(o.areaSqm()).append('\n');
                }
            }
        }
        sb.append("[END]\n");
        return sb.toString();
    }

    private String safeLine(String s) {
        return s == null ? "" : s.replace("\n", " ").replace("\r", "");
    }

    private String safeField(String s) {
        return safeLine(s).replace(";", ",");
    }
}
