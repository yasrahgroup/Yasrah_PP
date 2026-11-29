package com.project.modules.qualitymanagement.web.controller;

import com.project.modules.qualitymanagement.application.dto.QcDtos.*;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.qualitymanagement.application.service.QcService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/qc")
public class QcController {

    private final QcService qcService;

    public QcController(QcService qcService) {
        this.qcService = qcService;
    }

    @PostMapping("/inspections")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','QC')")
    public QcInspectionResponse createInspection(
            @Valid @RequestBody QcInspectionCreate request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return qcService.createInspection(request, user.getId());
    }

    @GetMapping("/{jobCardId}/inspections")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','QC')")
    public List<QcInspectionResponse> listInspections(@PathVariable UUID jobCardId) {
        return qcService.getInspections(jobCardId);
    }

    @GetMapping("/{jobCardId}/packable-balance")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','QC')")
    public Map<String, Integer> getPackableBalance(@PathVariable UUID jobCardId) {
        return Map.of("packable_balance", qcService.getPackableBalance(jobCardId));
    }

    @GetMapping("/rework")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','QC')")
    public List<ReworkItemResponse> listAllRework(@RequestParam(required = false) String disposition) {
        return qcService.getAllReworkItems(disposition);
    }

    @GetMapping("/{jobCardId}/rework")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','QC')")
    public List<ReworkItemResponse> listRework(@PathVariable UUID jobCardId) {
        return qcService.getReworkItems(jobCardId);
    }

    @PostMapping("/rework/{reworkId}/resolve")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','QC')")
    public ReworkItemResponse resolveRework(
            @PathVariable UUID reworkId,
            @Valid @RequestBody ReworkResolution request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return qcService.resolveRework(reworkId, request, user.getId());
    }
}
