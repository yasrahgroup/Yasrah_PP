package com.project.modules.reporting.web.controller;

import com.project.modules.production.application.dto.WorkflowDtos.DashboardResponse;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.production.application.service.WorkflowService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/dashboard")
@PreAuthorize("@authz.allow(authentication, null, null)")
public class DashboardController {

    private final WorkflowService workflowService;

    public DashboardController(WorkflowService workflowService) {
        this.workflowService = workflowService;
    }

    @GetMapping
    public DashboardResponse getDashboard(@AuthenticationPrincipal UserPrincipal user) {
        return workflowService.getDashboard(user.getId());
    }
}
