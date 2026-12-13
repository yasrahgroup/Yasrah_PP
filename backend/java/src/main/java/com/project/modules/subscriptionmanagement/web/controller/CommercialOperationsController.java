package com.project.modules.subscriptionmanagement.web.controller;

import com.project.modules.security.api.UserPrincipal;
import com.project.modules.subscriptionmanagement.application.service.*;
import com.project.modules.subscriptionmanagement.domain.model.*;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/subscriptions")
@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_FINANCE_ADMIN','PLATFORM_AUDITOR')")
public class CommercialOperationsController {

    private final TaxAndCouponService taxAndCouponService;
    private final UsageMeteringService usageMeteringService;
    private final SubscriptionAnalyticsAndReportService analyticsService;
    private final SubscriptionNotificationService notificationService;
    private final SubscriptionAuditService auditService;
    private final SubscriptionCouponRepository couponRepository;
    private final SubscriptionCouponRedemptionRepository redemptionRepository;

    public CommercialOperationsController(
            TaxAndCouponService taxAndCouponService,
            UsageMeteringService usageMeteringService,
            SubscriptionAnalyticsAndReportService analyticsService,
            SubscriptionNotificationService notificationService,
            SubscriptionAuditService auditService,
            SubscriptionCouponRepository couponRepository,
            SubscriptionCouponRedemptionRepository redemptionRepository
    ) {
        this.taxAndCouponService = taxAndCouponService;
        this.usageMeteringService = usageMeteringService;
        this.analyticsService = analyticsService;
        this.notificationService = notificationService;
        this.auditService = auditService;
        this.couponRepository = couponRepository;
        this.redemptionRepository = redemptionRepository;
    }

    @GetMapping("/analytics/overview")
    public SubscriptionAnalyticsAndReportService.OverviewKpiSnapshot overviewKpis(
            @RequestParam(required = false) String currency,
            @RequestParam(required = false) String planCode,
            @RequestParam(required = false) String status
    ) {
        return analyticsService.getOverviewKpis(currency, planCode, status);
    }

    @GetMapping("/reports/{reportCode}/export")
    public ResponseEntity<byte[]> exportReportCsv(@PathVariable String reportCode) {
        String csv = analyticsService.generateReportCsv(reportCode);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + reportCode.toLowerCase() + ".csv\"")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(csv.getBytes(StandardCharsets.UTF_8));
    }

    @GetMapping("/coupons")
    public List<SubscriptionCouponEntity> listCoupons() {
        return couponRepository.findAllByOrderByCreatedAtDesc();
    }

    @PostMapping("/coupons")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public SubscriptionCouponEntity saveCoupon(
            @RequestBody SubscriptionCouponEntity coupon,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return taxAndCouponService.saveCoupon(coupon, actorId(principal), actorName(principal));
    }

    @PostMapping("/coupons/validate")
    public TaxAndCouponService.CouponValidationResult validateCoupon(@RequestBody Map<String, Object> body) {
        String code = String.valueOf(body.getOrDefault("code", ""));
        UUID tenantId = body.get("tenant_id") != null && !String.valueOf(body.get("tenant_id")).isBlank()
                ? UUID.fromString(String.valueOf(body.get("tenant_id"))) : null;
        String planCode = body.get("plan_code") != null ? String.valueOf(body.get("plan_code")) : null;
        String currency = body.get("currency") != null ? String.valueOf(body.get("currency")) : "AED";
        BigDecimal subtotal = new BigDecimal(String.valueOf(body.getOrDefault("subtotal", "0")));
        boolean stacked = Boolean.TRUE.equals(body.get("already_has_discount"));
        return taxAndCouponService.validateCoupon(code, tenantId, planCode, currency, subtotal, stacked);
    }

    @GetMapping("/coupons/redemptions")
    public List<SubscriptionCouponRedemptionEntity> listRedemptions(@RequestParam(required = false) UUID tenantId) {
        return tenantId != null
                ? redemptionRepository.findByTenantIdOrderByRedeemedAtDesc(tenantId)
                : redemptionRepository.findAll();
    }

    @GetMapping("/usage/{tenantId}/breakdown")
    public List<UsageMeteringService.UsageMeterRow> tenantUsageBreakdown(
            @PathVariable UUID tenantId,
            @RequestParam(required = false) String periodKey
    ) {
        return usageMeteringService.getTenantUsageBreakdown(tenantId, periodKey);
    }

    @PostMapping("/usage/{tenantId}/events")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public SubscriptionUsageEventEntity recordUsage(
            @PathVariable UUID tenantId,
            @RequestBody Map<String, Object> body
    ) {
        return usageMeteringService.recordUsageEvent(
                tenantId,
                String.valueOf(body.get("quota_code")),
                ((Number) body.getOrDefault("quantity", 1)).longValue(),
                body.get("period_key") != null ? String.valueOf(body.get("period_key")) : null,
                body.get("idempotency_key") != null ? String.valueOf(body.get("idempotency_key")) : null,
                body.get("source_module") != null ? String.valueOf(body.get("source_module")) : "ERP"
        );
    }

    @GetMapping("/notifications/configs")
    public List<SubscriptionNotificationConfigEntity> listNotificationConfigs() {
        return notificationService.listConfigs();
    }

    @PutMapping("/notifications/configs/{eventCode}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public SubscriptionNotificationConfigEntity updateNotificationConfig(
            @PathVariable String eventCode,
            @RequestBody Map<String, Object> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return notificationService.updateConfig(
                eventCode,
                !Boolean.FALSE.equals(body.get("enabled")),
                body.get("recipient_rule") != null ? String.valueOf(body.get("recipient_rule")) : null,
                body.get("reminder_offset_days") instanceof Number n ? n.intValue() : 0,
                body.get("subject_template") != null ? String.valueOf(body.get("subject_template")) : null,
                body.get("body_template") != null ? String.valueOf(body.get("body_template")) : null,
                actorId(principal), actorName(principal)
        );
    }

    @GetMapping("/notifications/logs")
    public List<SubscriptionNotificationLogEntity> listNotificationLogs(@RequestParam(required = false) UUID tenantId) {
        return notificationService.listLogs(tenantId);
    }

    @PostMapping("/notifications/logs/{logId}/retry")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public SubscriptionNotificationLogEntity retryNotification(@PathVariable UUID logId) {
        return notificationService.retryDelivery(logId);
    }

    @GetMapping("/audit")
    public List<SubscriptionAuditEventEntity> listAuditEvents(
            @RequestParam(required = false) UUID tenantId,
            @RequestParam(required = false) String operation
    ) {
        return auditService.listRecent(tenantId, operation);
    }

    private UUID actorId(UserDetails p) { return p instanceof UserPrincipal up ? up.getId() : null; }
    private String actorName(UserDetails p) { return p != null ? p.getUsername() : "platform-admin"; }
}
