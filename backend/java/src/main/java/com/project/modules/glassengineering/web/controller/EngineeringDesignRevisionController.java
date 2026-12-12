package com.project.modules.glassengineering.web.controller;

import com.project.modules.glassengineering.application.service.EngineeringDesignRevisionService;
import com.project.modules.glassengineering.application.service.EngineeringDesignRevisionService.*;
import com.project.modules.glassengineering.domain.model.EngineeringDesignRevisionEntity;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/engineering/design-revisions")
public class EngineeringDesignRevisionController {
    private final EngineeringDesignRevisionService service;

    public EngineeringDesignRevisionController(EngineeringDesignRevisionService service) {
        this.service = service;
    }

    public record EngineeringDesignRevisionResponse(
            UUID id,
            UUID tenantId,
            UUID designId,
            Integer revisionNo,
            String status,
            String specificationJson,
            String changeReason,
            String impactAnalysisJson,
            String createdBy,
            Instant createdAt,
            String approvedBy,
            Instant approvedAt
    ) {}

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'GLASS_3D_STUDIO')")
    public List<EngineeringDesignRevisionResponse> list(@RequestParam UUID designId) {
        return service.list(designId).stream().map(EngineeringDesignRevisionController::toResponse).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS_ENGINEERING.MANAGE')")
    public EngineeringDesignRevisionResponse create(@RequestBody CreateRevisionRequest request) {
        return toResponse(service.create(request));
    }

    @PostMapping("/{revisionId}/submit")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS_ENGINEERING.MANAGE')")
    public EngineeringDesignRevisionResponse submit(
            @PathVariable UUID revisionId,
            @RequestBody ImpactAnalysisRequest request
    ) {
        return toResponse(service.submitImpactAnalysis(revisionId, request));
    }

    @PostMapping("/{revisionId}/approve")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS_ENGINEERING.MANAGE')")
    public EngineeringDesignRevisionResponse approve(
            @PathVariable UUID revisionId,
            @RequestBody(required = false) RevisionApprovalRequest request
    ) {
        return toResponse(service.approve(revisionId, request != null ? request : new RevisionApprovalRequest(null)));
    }

    private static EngineeringDesignRevisionResponse toResponse(EngineeringDesignRevisionEntity e) {
        return new EngineeringDesignRevisionResponse(
                e.getId(),
                e.getTenantId(),
                e.getDesignId(),
                e.getRevisionNo(),
                e.getStatus(),
                e.getSpecificationJson(),
                e.getChangeReason(),
                e.getImpactAnalysisJson(),
                e.getCreatedBy(),
                e.getCreatedAt(),
                e.getApprovedBy(),
                e.getApprovedAt()
        );
    }
}
