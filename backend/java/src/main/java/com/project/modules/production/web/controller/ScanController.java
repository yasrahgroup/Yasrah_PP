package com.project.modules.production.web.controller;

import com.project.modules.production.application.dto.ScanDtos.*;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.production.application.service.ScanService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/scans")
public class ScanController {

    private final ScanService scanService;

    public ScanController(ScanService scanService) {
        this.scanService = scanService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.EXECUTE')")
    public ScanResponse submitScan(
            @Valid @RequestBody ScanRequest request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return scanService.processScan(request, user.getId());
    }

    @GetMapping("/lookup/{qrToken}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.EXECUTE') or @authz.hasPermission(authentication, 'PRODUCTION.ORDER.VIEW')")
    public ScanLookupResponse lookupQr(
            @PathVariable String qrToken,
            @RequestParam(name = "station_code", required = false) String stationCode
    ) {
        return scanService.lookupQr(qrToken, stationCode);
    }

    @GetMapping("/audit")
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.EXECUTE') or @authz.hasPermission(authentication, 'AUDIT.VIEW')")
    public List<ScanEventResponse> audit(
            @RequestParam(name = "job_card_no", required = false) String jobCardNo,
            @RequestParam(name = "station_code", required = false) String stationCode,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) Boolean accepted,
            @RequestParam(defaultValue = "100") int limit
    ) {
        return scanService.getAuditEvents(jobCardNo, stationCode, action, accepted, limit);
    }
}
