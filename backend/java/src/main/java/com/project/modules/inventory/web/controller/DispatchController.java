package com.project.modules.inventory.web.controller;

import com.project.modules.inventory.application.service.DispatchService;
import com.project.modules.inventory.application.service.DispatchService.CreateDispatchNoteRequest;
import com.project.modules.inventory.application.service.DispatchService.DispatchNoteView;
import com.project.modules.inventory.application.service.DispatchService.UpdateDispatchStatusRequest;
import com.project.modules.security.api.UserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/dispatch-notes")
public class DispatchController {

    private final DispatchService dispatchService;

    public DispatchController(DispatchService dispatchService) {
        this.dispatchService = dispatchService;
    }

    @GetMapping
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.READ')")
    public List<DispatchNoteView> list(@RequestParam(required = false) String status) {
        return dispatchService.list(status);
    }

    @GetMapping("/{id}")
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.READ')")
    public DispatchNoteView get(@PathVariable UUID id) {
        return dispatchService.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.WRITE')")
    public DispatchNoteView create(
            @RequestBody CreateDispatchNoteRequest request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return dispatchService.create(request, user != null ? user.getId() : null);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.WRITE')")
    public DispatchNoteView updateStatus(
            @PathVariable UUID id,
            @RequestBody UpdateDispatchStatusRequest request
    ) {
        return dispatchService.updateStatus(id, request);
    }
}
