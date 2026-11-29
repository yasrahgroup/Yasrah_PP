package com.project.modules.production.web.controller;

import com.project.modules.production.application.dto.WorkflowDtos.*;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.production.application.service.WorkflowService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/workflows")
@PreAuthorize("@authz.allow(authentication, 'PRODUCTION.EXECUTE', 'PRODUCTION.WORKFLOW')")
public class WorkflowController {

    private final WorkflowService workflowService;

    public WorkflowController(WorkflowService workflowService) {
        this.workflowService = workflowService;
    }

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.ORDER.VIEW', 'PRODUCTION.WORKFLOW')")
    public List<WorkflowSummaryItem> list(@RequestParam(required = false) String status) {
        return workflowService.listWorkflows(status);
    }

    @GetMapping("/{id}")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.ORDER.VIEW', 'PRODUCTION.WORKFLOW')")
    public WorkflowDetailResponse get(@PathVariable UUID id) {
        return workflowService.getWorkflowDetail(id);
    }

    @PostMapping("/{id}/actions")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.EXECUTE', 'PRODUCTION.WORKFLOW')")
    public Object executeAction(
            @PathVariable UUID id,
            @Valid @RequestBody WorkflowActionRequest request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return workflowService.executeWorkflowAction(id, request, user);
    }
}
