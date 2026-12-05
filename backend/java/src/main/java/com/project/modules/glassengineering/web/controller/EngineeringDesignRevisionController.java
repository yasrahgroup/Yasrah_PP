package com.project.modules.glassengineering.web.controller;

import com.project.modules.glassengineering.application.service.EngineeringDesignRevisionService;
import com.project.modules.glassengineering.application.service.EngineeringDesignRevisionService.*;
import com.project.modules.glassengineering.domain.model.EngineeringDesignRevisionEntity;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/engineering/design-revisions")
public class EngineeringDesignRevisionController {
    private final EngineeringDesignRevisionService service;

    public EngineeringDesignRevisionController(EngineeringDesignRevisionService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'GLASS_ENGINEERING.MANAGE', 'GLASS3D.VIEW')")
    public List<EngineeringDesignRevisionEntity> list(@RequestParam UUID designId) {
        return service.list(designId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS_ENGINEERING.MANAGE')")
    public EngineeringDesignRevisionEntity create(@RequestBody CreateRevisionRequest request) {
        return service.create(request);
    }

    @PostMapping("/{revisionId}/submit")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS_ENGINEERING.MANAGE')")
    public EngineeringDesignRevisionEntity submit(
            @PathVariable UUID revisionId,
            @RequestBody ImpactAnalysisRequest request
    ) {
        return service.submitImpactAnalysis(revisionId, request);
    }

    @PostMapping("/{revisionId}/approve")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS_ENGINEERING.MANAGE')")
    public EngineeringDesignRevisionEntity approve(
            @PathVariable UUID revisionId,
            @RequestBody(required = false) RevisionApprovalRequest request
    ) {
        return service.approve(revisionId, request != null ? request : new RevisionApprovalRequest(null));
    }
}
