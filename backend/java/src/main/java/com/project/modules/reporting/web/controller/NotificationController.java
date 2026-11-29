package com.project.modules.reporting.web.controller;

import com.project.modules.reporting.application.dto.NotificationDtos.*;
import com.project.modules.reporting.application.service.NotificationService;
import com.project.modules.security.api.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@PreAuthorize("isAuthenticated()")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping("/notifications")
    public NotificationListResponse listNotifications(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(name = "page_size", defaultValue = "30") int pageSize
    ) {
        return notificationService.listUserNotifications(user.getId(), page, pageSize);
    }

    @PostMapping("/notifications/{id}/read")
    public NotificationResponse markRead(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return notificationService.markAsRead(user.getId(), id);
    }

    @PostMapping("/devices/register")
    @ResponseStatus(HttpStatus.CREATED)
    public DeviceResponse registerDevice(
            @Valid @RequestBody DeviceRegisterRequest request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return notificationService.registerDevice(user.getId(), request);
    }

    @DeleteMapping("/devices/{id}")
    public Map<String, String> unregisterDevice(
            @PathVariable String id,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        notificationService.unregisterDevice(user.getId(), id);
        return Map.of("status", "deactivated");
    }
}
