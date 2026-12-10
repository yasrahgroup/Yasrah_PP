package com.project.modules.estimation.web.controller;

import com.project.modules.estimation.application.dto.EstimationDtos.*;
import com.project.modules.estimation.application.service.BoqService;
import com.project.modules.estimation.application.service.BoqService.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/boqs")
public class BoqController {
    private final BoqService boqService;

    public BoqController(BoqService boqService) {
        this.boqService = boqService;
    }

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'SALES.READ')")
    public List<BoqRecordResponse> list(@RequestParam(required = false) UUID projectId) {
        return boqService.listDtos(projectId);
    }

    @GetMapping("/{boqId}")
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'SALES.READ')")
    public BoqDetailResponse get(@PathVariable UUID boqId) {
        return boqService.getDto(boqId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'SALES.WRITE')")
    public BoqDetailResponse create(@Valid @RequestBody BoqCreateRequest request) {
        return boqService.createDto(request);
    }

    @PostMapping("/{boqId}/approve")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS_ENGINEERING.MANAGE')")
    public BoqRecordResponse approve(
            @PathVariable UUID boqId,
            @RequestBody(required = false) BoqApprovalRequest request
    ) {
        return boqService.approveDto(boqId, request != null ? request : new BoqApprovalRequest(null));
    }

    @PostMapping("/{boqId}/supersede")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS_ENGINEERING.MANAGE')")
    public BoqDetailResponse supersede(@PathVariable UUID boqId, @RequestParam(required = false) String notes) {
        return boqService.supersedeDto(boqId, notes);
    }
}
