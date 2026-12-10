package com.project.modules.glassengineering.application.service;

import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.OptimizedSheetPlanDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.PlacedPartDto;
import org.springframework.stereotype.Component;

/**
 * Generates formula-safe RFC 4180 CSV cut list for CNC optimization tables and ERP reporting.
 */
@Component
public class CsvCuttingExportAdapter implements MachineExportAdapter {

    @Override
    public String format() {
        return "CSV";
    }

    @Override
    public String contentType() {
        return "text/csv";
    }

    @Override
    public String fileExtension() {
        return "csv";
    }

    @Override
    public String render(CuttingRunExportContext context) {
        StringBuilder sb = new StringBuilder();
        sb.append("run_id,run_name,engine_code,sheet_index,source_type,remnant_code,sheet_width_mm,sheet_height_mm,part_id,order_ref,part_name,x_mm,y_mm,width_mm,height_mm,rotated\n");

        for (OptimizedSheetPlanDto sheet : context.sheets()) {
            for (PlacedPartDto p : sheet.placements()) {
                sb.append(csv(context.run().getId().toString())).append(',')
                        .append(csv(context.run().getName())).append(',')
                        .append(csv(context.run().getEngineCode())).append(',')
                        .append(sheet.sheetIndex()).append(',')
                        .append(csv(sheet.sourceType())).append(',')
                        .append(csv(sheet.remnantCode())).append(',')
                        .append(sheet.sheetWidthMm()).append(',')
                        .append(sheet.sheetHeightMm()).append(',')
                        .append(csv(p.partId())).append(',')
                        .append(csv(p.orderRef())).append(',')
                        .append(csv(p.partName())).append(',')
                        .append(p.xMm()).append(',')
                        .append(p.yMm()).append(',')
                        .append(p.widthMm()).append(',')
                        .append(p.heightMm()).append(',')
                        .append(p.rotated()).append('\n');
            }
        }
        return sb.toString();
    }

    private String csv(String raw) {
        if (raw == null) return "\"\"";
        String val = raw;
        if (!val.isEmpty()) {
            char first = val.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
                val = "'" + val;
            }
        }
        return "\"" + val.replace("\"", "\"\"") + "\"";
    }
}
