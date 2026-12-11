package com.project.modules.glassengineering.application.service;

import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.OptimizedSheetPlanDto;
import com.project.modules.glassengineering.domain.model.CuttingOptimizationRunEntity;

import java.util.List;

/**
 * Adapter SPI for generating CNC/CAD cutting machine files (DXF, CSV, Optima).
 */
public interface MachineExportAdapter {

    record CuttingRunExportContext(
            CuttingOptimizationRunEntity run,
            List<OptimizedSheetPlanDto> sheets
    ) {}

    String format();

    String contentType();

    String fileExtension();

    String render(CuttingRunExportContext context);
}
