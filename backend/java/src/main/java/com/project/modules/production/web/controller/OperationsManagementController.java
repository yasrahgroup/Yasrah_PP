package com.project.modules.production.web.controller;

import com.project.modules.production.application.dto.OperationsDtos.*;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.production.application.service.OperationsManagementService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@PreAuthorize("isAuthenticated()")
public class OperationsManagementController {

    private final OperationsManagementService service;

    public OperationsManagementController(OperationsManagementService service) {
        this.service = service;
    }

    @GetMapping("/shift-handovers")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.EXECUTE', 'PRODUCTION.SHIFT_HANDOVER')")
    public List<ShiftHandoverResponse> listHandovers() {
        return service.listHandovers();
    }

    @PostMapping("/shift-handovers")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.EXECUTE', 'PRODUCTION.SHIFT_HANDOVER')")
    public ShiftHandoverResponse createHandover(
            @Valid @RequestBody ShiftHandoverCreate request,
            @AuthenticationPrincipal UserPrincipal actor
    ) {
        return service.createHandover(request, actor);
    }

    @GetMapping("/work-centers/downtime")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.EXECUTE', 'PRODUCTION.WORK_CENTER_DOWNTIME')")
    public List<DowntimeResponse> listDowntime(
            @RequestParam(name = "work_center_id", required = false) UUID workCenterId
    ) {
        return service.listDowntime(workCenterId);
    }

    @PostMapping("/work-centers/{workCenterId}/downtime")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.EXECUTE', 'PRODUCTION.WORK_CENTER_DOWNTIME')")
    public DowntimeResponse createDowntime(
            @PathVariable UUID workCenterId,
            @Valid @RequestBody DowntimeCreate request,
            @AuthenticationPrincipal UserPrincipal actor
    ) {
        return service.createDowntime(workCenterId, request, actor);
    }

    @PatchMapping("/work-centers/downtime/{id}/end")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.EXECUTE', 'PRODUCTION.WORK_CENTER_DOWNTIME')")
    public DowntimeResponse endDowntime(@PathVariable UUID id, @Valid @RequestBody DowntimeEnd request) {
        return service.endDowntime(id, request);
    }

    public record TelemetryIngestRequest(String status, java.math.BigDecimal temperatureC, Integer spindleRpm, java.math.BigDecimal powerKw) {}

    @GetMapping("/machines/{machineId}/telemetry")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.READ', 'PRODUCTION')")
    public List<com.project.modules.production.domain.model.MachineTelemetryEntity> listTelemetry(@PathVariable UUID machineId) {
        return service.listMachineTelemetry(machineId);
    }

    @PostMapping("/machines/{machineId}/telemetry")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.EXECUTE', 'PRODUCTION')")
    public com.project.modules.production.domain.model.MachineTelemetryEntity recordTelemetry(
            @PathVariable UUID machineId,
            @RequestBody TelemetryIngestRequest req
    ) {
        return service.recordMachineTelemetry(machineId, req.status(), req.temperatureC(), req.spindleRpm(), req.powerKw());
    }
}
