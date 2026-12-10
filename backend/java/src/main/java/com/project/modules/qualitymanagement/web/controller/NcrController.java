package com.project.modules.qualitymanagement.web.controller;

import com.project.modules.qualitymanagement.application.dto.QualityIntelligenceDtos.*;
import com.project.modules.qualitymanagement.application.service.NcrService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/qc/ncrs")
public class NcrController {

    private final NcrService ncrService;

    public NcrController(NcrService ncrService) {
        this.ncrService = ncrService;
    }

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY_INTELLIGENCE')")
    public List<NcrResponse> listNcrs(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) UUID jobCardId,
            @RequestParam(required = false) String severity
    ) {
        return ncrService.listNcrs(status, jobCardId, severity);
    }

    @GetMapping("/{id}")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY_INTELLIGENCE')")
    public NcrResponse getNcr(@PathVariable UUID id) {
        return ncrService.getNcr(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.NCR.MANAGE', 'QUALITY_INTELLIGENCE')")
    public NcrResponse createNcr(@Valid @RequestBody NcrCreateRequest req) {
        return ncrService.createNcr(req);
    }

    @PatchMapping("/{id}/disposition")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.NCR.MANAGE', 'QUALITY_INTELLIGENCE')")
    public NcrResponse updateDisposition(
            @PathVariable UUID id,
            @Valid @RequestBody NcrDispositionUpdateRequest req
    ) {
        return ncrService.updateDisposition(id, req);
    }

    @PostMapping("/{id}/close")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.NCR.MANAGE', 'QUALITY_INTELLIGENCE')")
    public NcrResponse closeNcr(
            @PathVariable UUID id,
            @RequestBody(required = false) NcrCloseRequest req
    ) {
        return ncrService.closeNcr(id, req);
    }
}
