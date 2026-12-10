package com.project.modules.glassengineering.web.controller;

import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.*;
import com.project.modules.glassengineering.application.service.CuttingOptimizationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/cutting-optimizations")
public class CuttingOptimizationController {

    private final CuttingOptimizationService service;

    public CuttingOptimizationController(CuttingOptimizationService service) {
        this.service = service;
    }

    @PostMapping("/runs")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CUTTING.OPTIMIZE', 'CUTTING_OPTIMIZATION_AI')")
    public CuttingOptimizationRunResponse createRun(@Valid @RequestBody CuttingOptimizationRunCreateRequest request) {
        return service.createAndRun(request);
    }

    @GetMapping("/runs")
    @PreAuthorize("@authz.allow(authentication, 'CUTTING.OPTIMIZE', 'CUTTING_OPTIMIZATION_AI')")
    public List<CuttingOptimizationRunResponse> listRuns() {
        return service.listRuns();
    }

    @GetMapping("/runs/{id}")
    @PreAuthorize("@authz.allow(authentication, 'CUTTING.OPTIMIZE', 'CUTTING_OPTIMIZATION_AI')")
    public CuttingOptimizationRunResponse getRun(@PathVariable UUID id) {
        return service.getRun(id);
    }

    @PostMapping("/runs/{id}/match-remnants")
    @PreAuthorize("@authz.allow(authentication, 'CUTTING.OPTIMIZE', 'CUTTING_OPTIMIZATION_AI')")
    public RemnantMatchResponse matchRemnants(
            @PathVariable UUID id,
            @RequestBody(required = false) RemnantMatchRequest request
    ) {
        return service.matchRemnants(id, request);
    }

    @GetMapping("/runs/{id}/export")
    @PreAuthorize("@authz.allow(authentication, 'CUTTING.EXPORT', 'CUTTING_OPTIMIZATION_AI')")
    public MachineExportResponse exportRun(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "DXF") String format
    ) {
        return service.exportRun(id, format);
    }
}
