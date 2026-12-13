package com.project.modules.subscriptionmanagement.web.controller;

import com.project.modules.security.api.UserPrincipal;
import com.project.modules.subscriptionmanagement.application.service.PlanAdministrationService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/subscriptions/admin/plans")
@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
public class PlanAdministrationController {

    private final PlanAdministrationService planService;

    public PlanAdministrationController(PlanAdministrationService planService) {
        this.planService = planService;
    }

    @GetMapping
    public List<PlanAdministrationService.PlanDetailView> listAll(@RequestParam(defaultValue = "true") boolean includeArchived) {
        return planService.listAllPlans(includeArchived);
    }

    @GetMapping("/{planCode}")
    public PlanAdministrationService.PlanDetailView getOne(@PathVariable String planCode) {
        return planService.getPlan(planCode);
    }

    @PostMapping
    public PlanAdministrationService.PlanDetailView create(
            @RequestBody PlanAdministrationService.PlanUpsertRequest req,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return planService.createPlan(req, actorId(principal), actorName(principal));
    }

    @PutMapping("/{planCode}")
    public PlanAdministrationService.PlanDetailView update(
            @PathVariable String planCode,
            @RequestBody PlanAdministrationService.PlanUpsertRequest req,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return planService.updatePlan(planCode, req, actorId(principal), actorName(principal));
    }

    @PostMapping("/{planCode}/publish")
    public PlanAdministrationService.PlanDetailView publish(
            @PathVariable String planCode,
            @RequestBody(required = false) Map<String, String> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        String summary = body != null ? body.get("change_summary") : null;
        return planService.publishPlan(planCode, summary, actorId(principal), actorName(principal));
    }

    @PostMapping("/{planCode}/duplicate")
    public PlanAdministrationService.PlanDetailView duplicate(
            @PathVariable String planCode,
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return planService.duplicatePlan(planCode, body.get("new_plan_code"), body.get("new_name"),
                actorId(principal), actorName(principal));
    }

    @PostMapping("/{planCode}/status")
    public PlanAdministrationService.PlanDetailView changeStatus(
            @PathVariable String planCode,
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return planService.changePlanStatus(planCode, body.get("status"), actorId(principal), actorName(principal), body.get("reason"));
    }

    @GetMapping("/{planCode}/publish-impact")
    public PlanAdministrationService.PublishImpactPreview impact(@PathVariable String planCode) {
        return planService.previewPublishImpact(planCode);
    }

    @GetMapping("/{planCode}/versions/compare")
    public PlanAdministrationService.VersionComparison compare(
            @PathVariable String planCode,
            @RequestParam int fromVersion,
            @RequestParam int toVersion
    ) {
        return planService.compareVersions(planCode, fromVersion, toVersion);
    }

    private UUID actorId(UserDetails p) { return p instanceof UserPrincipal up ? up.getId() : null; }
    private String actorName(UserDetails p) { return p != null ? p.getUsername() : "platform-admin"; }
}
