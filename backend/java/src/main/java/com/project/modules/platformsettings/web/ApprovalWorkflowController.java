package com.project.modules.platformsettings.web;

import com.project.modules.platformsettings.api.ApprovalWorkflowPort;
import com.project.modules.platformsettings.api.PlatformWorkflowDtos.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/approvals")
public class ApprovalWorkflowController {

    private final ApprovalWorkflowPort approvalWorkflowPort;

    public ApprovalWorkflowController(ApprovalWorkflowPort approvalWorkflowPort) {
        this.approvalWorkflowPort = approvalWorkflowPort;
    }

    @GetMapping("/workflows")
    @PreAuthorize("@authz.hasPermission(authentication, 'APPROVAL.DECIDE') or @authz.hasPermission(authentication, 'COMPANY.ADMIN')")
    public List<ApprovalWorkflowDto> listWorkflows() {
        return approvalWorkflowPort.listWorkflows();
    }

    @PostMapping("/workflows")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'COMPANY.ADMIN')")
    public ApprovalWorkflowDto createWorkflow(@Valid @RequestBody CreateApprovalWorkflowRequest request) {
        return approvalWorkflowPort.createWorkflow(request);
    }

    @GetMapping("/requests")
    @PreAuthorize("isAuthenticated()")
    public List<ApprovalRequestDto> listRequests(
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) UUID entityId,
            @RequestParam(required = false) String status
    ) {
        return approvalWorkflowPort.listRequests(entityType, entityId, status);
    }

    @GetMapping("/requests/{id}")
    @PreAuthorize("isAuthenticated()")
    public ApprovalRequestDto getRequest(@PathVariable UUID id) {
        return approvalWorkflowPort.getRequest(id);
    }

    @PostMapping("/requests")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("isAuthenticated()")
    public ApprovalRequestDto submitRequest(
            @Valid @RequestBody SubmitApprovalRequest request,
            Authentication authentication
    ) {
        return approvalWorkflowPort.submitRequest(
                request,
                extractUserId(authentication),
                authentication != null ? authentication.getName() : "system"
        );
    }

    @PostMapping("/requests/{id}/decide")
    @PreAuthorize("@authz.hasPermission(authentication, 'APPROVAL.DECIDE')")
    public ApprovalRequestDto decideRequest(
            @PathVariable UUID id,
            @Valid @RequestBody DecideApprovalRequest request,
            Authentication authentication
    ) {
        return approvalWorkflowPort.decide(
                id,
                request,
                extractUserId(authentication),
                authentication != null ? authentication.getName() : "system",
                extractRole(authentication),
                extractPermissions(authentication)
        );
    }

    private UUID extractUserId(Authentication auth) {
        if (auth == null || auth.getPrincipal() == null) return null;
        try {
            Object id = auth.getPrincipal().getClass().getMethod("getId").invoke(auth.getPrincipal());
            return id instanceof UUID uuid ? uuid : null;
        } catch (Exception ignored) {
            return null;
        }
    }

    private String extractRole(Authentication auth) {
        if (auth == null) return null;
        for (GrantedAuthority ga : auth.getAuthorities()) {
            String a = ga.getAuthority();
            if (a != null && a.startsWith("ROLE_")) {
                return a.substring("ROLE_".length());
            }
        }
        return null;
    }

    private Set<String> extractPermissions(Authentication auth) {
        if (auth == null) return Set.of();
        Set<String> perms = new HashSet<>();
        for (GrantedAuthority ga : auth.getAuthorities()) {
            String a = ga.getAuthority();
            if (a != null && a.startsWith("PERM_")) {
                perms.add(a.substring("PERM_".length()).toUpperCase(Locale.ROOT));
            }
        }
        return perms;
    }
}
