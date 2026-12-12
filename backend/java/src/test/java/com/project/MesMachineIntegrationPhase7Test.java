package com.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.GuillotineCutLineDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.MachineExportResponse;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.OptimizedSheetPlanDto;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.PlacedPartDto;
import com.project.modules.glassengineering.application.service.CuttingOptimizationService;
import com.project.modules.glassengineering.application.service.GcodeMachineExportAdapter;
import com.project.modules.glassengineering.application.service.MachineExportAdapter.CuttingRunExportContext;
import com.project.modules.glassengineering.domain.model.CuttingMachineExportEntity;
import com.project.modules.glassengineering.domain.model.CuttingOptimizationRunEntity;
import com.project.modules.glassengineering.infrastructure.repository.CuttingMachineExportRepository;
import com.project.modules.glassengineering.infrastructure.repository.CuttingOptimizationRunRepository;
import com.project.modules.glassengineering.infrastructure.repository.RawMaterialConsumptionRepository;
import com.project.modules.inventory.api.GlassRemnantPort;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class MesMachineIntegrationPhase7Test {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
    }

    @Test
    void gcodeAdapterRendersValidIsoGcodeForGuillotineCuts() {
        GcodeMachineExportAdapter adapter = new GcodeMachineExportAdapter();
        assertEquals("GCODE", adapter.format());
        assertEquals("nc", adapter.fileExtension());

        CuttingOptimizationRunEntity run = new CuttingOptimizationRunEntity();
        run.setId(UUID.randomUUID());
        run.setName("CNC-RUN-01");
        run.setGlassSpec("CLEAR");
        run.setSheetThicknessMm(new BigDecimal("10.00"));

        OptimizedSheetPlanDto sheet = new OptimizedSheetPlanDto(
                1, "FULL_SHEET", null, null,
                new BigDecimal("3210"), new BigDecimal("2250"),
                new BigDecimal("6.0000"), new BigDecimal("1.2225"), new BigDecimal("83.07"),
                List.of(new PlacedPartDto("P1", "SO-1", null, "Panel A",
                        BigDecimal.ZERO, BigDecimal.ZERO,
                        new BigDecimal("1000"), new BigDecimal("800"), false)),
                List.of(new GuillotineCutLineDto("VERTICAL", new BigDecimal("1000"),
                        BigDecimal.ZERO, new BigDecimal("2250"))),
                List.of()
        );

        String nc = adapter.render(new CuttingRunExportContext(run, List.of(sheet)));
        assertTrue(nc.contains("G21 (METRIC MM)"));
        assertTrue(nc.contains("G90 (ABSOLUTE COORDINATES)"));
        assertTrue(nc.contains("G00 X1000 Y0"));
        assertTrue(nc.contains("M03"));
        assertTrue(nc.contains("G01 X1000 Y2250"));
        assertTrue(nc.contains("M05"));
        assertTrue(nc.contains("M30"));
    }

    @Test
    void cuttingOptimizationServiceExportsGcodeAndPersistsExportRecord() throws Exception {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID runId = UUID.randomUUID();

        ObjectMapper mapper = new ObjectMapper();
        CuttingOptimizationRunEntity run = new CuttingOptimizationRunEntity();
        run.setId(runId);
        run.setTenantId(tenantId);
        run.setName("CNC-RUN-02");
        run.setGlassSpec("TEMPERED");
        run.setSheetThicknessMm(new BigDecimal("12.00"));
        run.setMultiOrderBatchJson("{\"demands\":[],\"sheets\":[{\"sheetIndex\":1,\"sourceType\":\"FULL_SHEET\","
                + "\"sheetWidthMm\":3210,\"sheetHeightMm\":2250,\"usedAreaSqm\":2.0,\"wasteAreaSqm\":5.2,"
                + "\"utilizationPct\":27.7,\"placements\":[{\"partId\":\"P1\",\"orderRef\":\"SO-2\","
                + "\"partName\":\"Door\",\"xMm\":0,\"yMm\":0,\"widthMm\":1000,\"heightMm\":2000,\"rotated\":false}],"
                + "\"guillotineCuts\":[],\"offcuts\":[]}],\"unplacedParts\":[],\"createdRemnantIds\":[],\"glassType\":\"TEMPERED\"}");

        CuttingOptimizationRunRepository runRepo = mock(CuttingOptimizationRunRepository.class);
        CuttingMachineExportRepository exportRepo = mock(CuttingMachineExportRepository.class);
        when(runRepo.findByIdAndTenantIdAndDeletedAtIsNull(runId, tenantId)).thenReturn(Optional.of(run));
        when(exportRepo.saveAndFlush(any(CuttingMachineExportEntity.class))).thenAnswer(inv -> {
            CuttingMachineExportEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });

        CuttingOptimizationService service = new CuttingOptimizationService(
                runRepo,
                mock(RawMaterialConsumptionRepository.class),
                exportRepo,
                mock(GlassRemnantPort.class),
                List.of(),
                List.of(new GcodeMachineExportAdapter()),
                mapper
        );

        MachineExportResponse resp = service.exportRun(runId, "GCODE");
        assertEquals("GCODE", resp.format());
        assertTrue(resp.fileName().endsWith(".nc"));
        assertTrue(resp.payload().contains("G21"));
        assertTrue(resp.payload().contains("M30"));
    }
}
