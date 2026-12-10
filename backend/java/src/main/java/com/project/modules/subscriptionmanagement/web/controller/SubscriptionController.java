package com.project.modules.subscriptionmanagement.web.controller;

import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService.CreateSubscriptionRequest;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService.SubscriptionStatus;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService.UpsertSubscriptionRequest;
import com.project.modules.subscriptionmanagement.domain.model.SubscriptionPlanEntity;
import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionEntity;
import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionHistoryEntity;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/subscriptions")
public class SubscriptionController {

    public record LifecycleRequest(String action, String planCode, String reason) {}

    public record PlanView(
            UUID id, String planCode, String name, String description,
            String billingCycle, String currency, java.math.BigDecimal price,
            boolean trialEligible, int trialDays, String status, int version
    ) {}

    private final SubscriptionValidationService subscriptionService;
    private final SubscriptionLifecycleService lifecycleService;
    private final EntitlementPort entitlementPort;
    private final SubscriptionPlanRepository planRepository;

    public SubscriptionController(
            SubscriptionValidationService subscriptionService,
            SubscriptionLifecycleService lifecycleService,
            EntitlementPort entitlementPort,
            SubscriptionPlanRepository planRepository
    ) {
        this.subscriptionService = subscriptionService;
        this.lifecycleService = lifecycleService;
        this.entitlementPort = entitlementPort;
        this.planRepository = planRepository;
    }

    // ---------------- Tenant-facing reads ----------------

    @GetMapping("/current")
    @PreAuthorize("isAuthenticated()")
    public SubscriptionStatus getCurrent() {
        return subscriptionService.getStatusForCurrentTenant();
    }

    @GetMapping("/entitlements")
    @PreAuthorize("isAuthenticated()")
    public EntitlementPort.EntitlementSnapshot getEntitlements() {
        return entitlementPort.getEntitlementSnapshot(TenantContext.requireTenantId());
    }

    @GetMapping("/usage")
    @PreAuthorize("isAuthenticated()")
    public EntitlementPort.UsageSummary getUsage() {
        return entitlementPort.getUsageSummary(TenantContext.requireTenantId());
    }

    @GetMapping("/history")
    @PreAuthorize("isAuthenticated()")
    public List<TenantSubscriptionHistoryEntity> getHistory() {
        return lifecycleService.getHistory(TenantContext.requireTenantId());
    }

    @GetMapping("/plans")
    @PreAuthorize("isAuthenticated()")
    public List<PlanView> listPlans() {
        return planRepository.findByStatusOrderByPlanCodeAsc("ACTIVE").stream()
                .map(this::toPlanView)
                .toList();
    }

    // ---------------- Platform-admin management ----------------

    @GetMapping
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public List<SubscriptionStatus> listAll() {
        return subscriptionService.listAll();
    }

    @GetMapping("/{tenantId}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public SubscriptionStatus getForTenant(@PathVariable UUID tenantId) {
        return subscriptionService.getForTenant(tenantId);
    }

    @GetMapping("/{tenantId}/entitlements")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public EntitlementPort.EntitlementSnapshot getEntitlementsForTenant(@PathVariable UUID tenantId) {
        return entitlementPort.getEntitlementSnapshot(tenantId);
    }

    @GetMapping("/{tenantId}/usage")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public EntitlementPort.UsageSummary getUsageForTenant(@PathVariable UUID tenantId) {
        return entitlementPort.getUsageSummary(tenantId);
    }

    @GetMapping("/{tenantId}/history")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public List<TenantSubscriptionHistoryEntity> getHistoryForTenant(@PathVariable UUID tenantId) {
        return lifecycleService.getHistory(tenantId);
    }

    @PutMapping("/{tenantId}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public SubscriptionStatus upsertForTenant(
            @PathVariable UUID tenantId,
            @RequestBody UpsertSubscriptionRequest request
    ) {
        return subscriptionService.upsertSubscription(tenantId, request);
    }

    /**
     * Lifecycle actions: transition (SUSPEND/REACTIVATE/PAST_DUE/EXPIRE/CANCEL),
     * RENEW, CHANGE_PLAN (requires planCode), or PROVISION (initial creation).
     */
    @PostMapping("/{tenantId}/lifecycle")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public TenantSubscriptionEntity lifecycle(
            @PathVariable UUID tenantId,
            @RequestBody LifecycleRequest request,
            @AuthenticationPrincipal org.springframework.security.core.userdetails.UserDetails principal
    ) {
        UUID actorId = principal != null && principal instanceof com.project.modules.security.api.UserPrincipal up
                ? up.getId() : null;
        String actorName = principal != null ? principal.getUsername() : "platform-admin";
        String action = request.action() == null ? "" : request.action().trim().toUpperCase();
        return switch (action) {
            case "RENEW" -> lifecycleService.renew(tenantId, actorId, actorName, request.reason());
            case "CHANGE_PLAN" -> lifecycleService.changePlan(tenantId, request.planCode(), actorId, actorName, request.reason());
            case "PROVISION" -> lifecycleService.createSubscription(tenantId,
                    new CreateSubscriptionRequest(request.planCode(), "ACTIVE", false, false, null, request.reason()),
                    actorId, actorName);
            case "SUSPEND", "REACTIVATE", "MARK_PAST_DUE", "EXPIRE", "CANCEL" ->
                    lifecycleService.transition(tenantId, mapActionToStatus(action), actorId, actorName, request.reason());
            default -> throw new IllegalArgumentException("Unknown lifecycle action: " + action);
        };
    }

    private String mapActionToStatus(String action) {
        return switch (action) {
            case "SUSPEND" -> "SUSPENDED";
            case "REACTIVATE" -> "ACTIVE";
            case "MARK_PAST_DUE" -> "PAST_DUE";
            case "EXPIRE" -> "EXPIRED";
            case "CANCEL" -> "CANCELLED";
            default -> action;
        };
    }

    private PlanView toPlanView(SubscriptionPlanEntity p) {
        return new PlanView(p.getId(), p.getPlanCode(), p.getName(), p.getDescription(),
                p.getBillingCycle(), p.getCurrency(), p.getPrice(),
                p.isTrialEligible(), p.getTrialDays(), p.getStatus(), p.getVersion());
    }
}
