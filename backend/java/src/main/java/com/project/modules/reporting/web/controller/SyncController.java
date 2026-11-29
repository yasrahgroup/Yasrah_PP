package com.project.modules.reporting.web.controller;

import com.project.modules.reporting.application.dto.SyncDtos.*;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.reporting.application.service.SyncService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/sync")
@PreAuthorize("@authz.allow(authentication, null, 'PRODUCTION.QR_SCANNING.OFFLINE_MODE')")
public class SyncController {

    private final SyncService syncService;

    public SyncController(SyncService syncService) {
        this.syncService = syncService;
    }

    @PostMapping("/push")
    public SyncPushResponse push(
            @Valid @RequestBody SyncPushRequest request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return syncService.push(request, user);
    }

    @GetMapping("/pull")
    public SyncPullResponse pull(
            @RequestParam(defaultValue = "0") Long cursor,
            @RequestParam(defaultValue = "100") int limit
    ) {
        return syncService.pull(cursor, limit);
    }

    @GetMapping("/status")
    public SyncStatusResponse status(@AuthenticationPrincipal UserPrincipal user) {
        return syncService.status(user.getId());
    }

    @PostMapping("/resolve")
    public SyncOperationResult resolve(
            @Valid @RequestBody SyncResolveRequest request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return syncService.resolve(request, user);
    }
}
