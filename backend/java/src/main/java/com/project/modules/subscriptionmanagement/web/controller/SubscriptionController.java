package com.project.modules.subscriptionmanagement.web.controller;

import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService.SubscriptionStatus;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService.UpsertSubscriptionRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/subscriptions")
public class SubscriptionController {

    private final SubscriptionValidationService subscriptionService;

    public SubscriptionController(SubscriptionValidationService subscriptionService) {
        this.subscriptionService = subscriptionService;
    }

    @GetMapping("/current")
    @PreAuthorize("isAuthenticated()")
    public SubscriptionStatus getCurrent() {
        return subscriptionService.getStatusForCurrentTenant();
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public List<SubscriptionStatus> listAll() {
        return subscriptionService.listAll();
    }

    @GetMapping("/{tenantId}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public SubscriptionStatus getForTenant(@PathVariable UUID tenantId) {
        return subscriptionService.getOrCreate(tenantId);
    }

    @PutMapping("/{tenantId}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public SubscriptionStatus upsertForTenant(
            @PathVariable UUID tenantId,
            @RequestBody UpsertSubscriptionRequest request
    ) {
        return subscriptionService.upsertSubscription(tenantId, request);
    }
}
