package com.project.modules.subscriptionmanagement.web.controller;

import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.subscriptionmanagement.application.service.*;
import com.project.modules.subscriptionmanagement.domain.model.*;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Customer Self-Service Billing Portal Controller.
 * Strictly resolves tenant identity from TenantContext (authenticated JWT) — never trusts
 * client-supplied tenant IDs — and restricts access to Tenant Owner / Admin / Finance roles.
 */
@RestController
@RequestMapping("/api/v1/billing/portal")
@PreAuthorize("hasAnyRole('ADMIN','COMPANY_OWNER','COMPANY_SUPER_ADMIN','COMPANY_ADMIN','TENANT_ADMIN','TENANT_OWNER','FINANCE_MANAGER','FINANCE_ADMIN','PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
public class CustomerBillingPortalController {

    private final SubscriptionValidationService validationService;
    private final SubscriptionLifecycleService lifecycleService;
    private final SubscriptionInvoiceService invoiceService;
    private final PaymentGatewayService gatewayService;
    private final UsageMeteringService usageMeteringService;
    private final EntitlementPort entitlementPort;
    private final SubscriptionPlanRepository planRepository;
    private final SubscriptionBillingProfileRepository billingProfileRepository;
    private final SubscriptionBillingSettingsRepository settingsRepository;
    private final TenantSubscriptionRepository subscriptionRepository;

    public CustomerBillingPortalController(
            SubscriptionValidationService validationService,
            SubscriptionLifecycleService lifecycleService,
            SubscriptionInvoiceService invoiceService,
            PaymentGatewayService gatewayService,
            UsageMeteringService usageMeteringService,
            EntitlementPort entitlementPort,
            SubscriptionPlanRepository planRepository,
            SubscriptionBillingProfileRepository billingProfileRepository,
            SubscriptionBillingSettingsRepository settingsRepository,
            TenantSubscriptionRepository subscriptionRepository
    ) {
        this.validationService = validationService;
        this.lifecycleService = lifecycleService;
        this.invoiceService = invoiceService;
        this.gatewayService = gatewayService;
        this.usageMeteringService = usageMeteringService;
        this.entitlementPort = entitlementPort;
        this.planRepository = planRepository;
        this.billingProfileRepository = billingProfileRepository;
        this.settingsRepository = settingsRepository;
        this.subscriptionRepository = subscriptionRepository;
    }

    @GetMapping("/summary")
    public Map<String, Object> summary() {
        UUID tenantId = TenantContext.requireTenantId();
        return Map.of(
                "subscription", validationService.getForTenant(tenantId),
                "entitlements", entitlementPort.getEntitlementSnapshot(tenantId),
                "usage", usageMeteringService.getTenantUsageBreakdown(tenantId, null),
                "billing_profile", billingProfileRepository.findByTenantId(tenantId).orElse(null),
                "public_plans", planRepository.findByStatusOrderByPlanCodeAsc("ACTIVE").stream()
                        .filter(SubscriptionPlanEntity::isPubliclyVisible).toList()
        );
    }

    @GetMapping("/invoices")
    public List<SubscriptionInvoiceEntity> invoices() {
        return invoiceService.listInvoices(TenantContext.requireTenantId());
    }

    @GetMapping("/invoices/{invoiceId}/pdf")
    public ResponseEntity<byte[]> downloadInvoicePdf(@PathVariable UUID invoiceId) {
        UUID tenantId = TenantContext.requireTenantId();
        byte[] pdf = invoiceService.renderInvoicePdf(invoiceId, tenantId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"invoice-" + invoiceId + ".pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }

    @GetMapping("/payments")
    public List<SubscriptionPaymentEntity> payments() {
        return lifecycleService.listPayments(TenantContext.requireTenantId());
    }

    @PostMapping("/invoices/{invoiceId}/pay")
    public PaymentGatewayPort.GatewaySessionResult initiateInvoicePayment(
            @PathVariable UUID invoiceId,
            @RequestBody(required = false) Map<String, String> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        UUID tenantId = TenantContext.requireTenantId();
        String provider = body != null ? body.getOrDefault("provider", "STRIPE") : "STRIPE";
        String idem = body != null ? body.getOrDefault("idempotency_key", UUID.randomUUID().toString()) : UUID.randomUUID().toString();
        return gatewayService.createCheckoutSession(tenantId, invoiceId, provider, idem, actorId(principal), actorName(principal));
    }

    @GetMapping("/proration")
    public SubscriptionLifecycleService.ProrationPreview previewPlanChange(@RequestParam String planCode) {
        return lifecycleService.previewPlanChange(TenantContext.requireTenantId(), planCode);
    }

    @PostMapping("/plan-change")
    public TenantSubscriptionEntity requestPlanChange(
            @RequestBody Map<String, Object> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        UUID tenantId = TenantContext.requireTenantId();
        SubscriptionBillingSettingsEntity settings = settingsRepository.findById("DEFAULT")
                .orElseGet(SubscriptionBillingSettingsEntity::new);
        String targetPlan = String.valueOf(body.get("plan_code"));
        boolean scheduleAtPeriodEnd = Boolean.TRUE.equals(body.get("schedule_at_period_end"));

        if (!settings.isAllowTenantSelfUpgrade() && !scheduleAtPeriodEnd) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Self-service plan change is disabled by platform policy");
        }
        if (scheduleAtPeriodEnd) {
            TenantSubscriptionEntity sub = subscriptionRepository.findByIdForUpdate(tenantId)
                    .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Subscription not found"));
            sub.setScheduledPlanCode(targetPlan.trim().toUpperCase());
            sub.setScheduledChangeAt(sub.getBillingPeriodEnd());
            return subscriptionRepository.saveAndFlush(sub);
        }
        return lifecycleService.changePlan(tenantId, targetPlan, actorId(principal), actorName(principal),
                "Customer portal self-service plan change");
    }

    @PostMapping("/cancel")
    public TenantSubscriptionEntity requestCancel(
            @RequestBody(required = false) Map<String, Object> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        UUID tenantId = TenantContext.requireTenantId();
        SubscriptionBillingSettingsEntity settings = settingsRepository.findById("DEFAULT")
                .orElseGet(SubscriptionBillingSettingsEntity::new);
        if (!settings.isAllowTenantSelfCancel()) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Self-service cancellation is disabled");
        }
        boolean immediate = body != null && Boolean.TRUE.equals(body.get("immediate"));
        String reason = body != null && body.get("reason") != null ? String.valueOf(body.get("reason")) : "Customer portal cancellation";
        if (immediate) {
            return lifecycleService.transition(tenantId, "CANCELLED", actorId(principal), actorName(principal), reason);
        }
        TenantSubscriptionEntity sub = subscriptionRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Subscription not found"));
        sub.setCancelAtPeriodEnd(true);
        sub.setAutoRenew(false);
        sub.setChangeReason(reason);
        return subscriptionRepository.saveAndFlush(sub);
    }

    @PutMapping("/billing-profile")
    public SubscriptionBillingProfileEntity updateOwnBillingProfile(@RequestBody SubscriptionBillingProfileEntity payload) {
        UUID tenantId = TenantContext.requireTenantId();
        SubscriptionBillingProfileEntity entity = billingProfileRepository.findByTenantId(tenantId)
                .orElseGet(SubscriptionBillingProfileEntity::new);
        entity.setTenantId(tenantId);
        entity.setLegalName(payload.getLegalName());
        entity.setBillingEmail(payload.getBillingEmail());
        entity.setBillingContactName(payload.getBillingContactName());
        entity.setBillingPhone(payload.getBillingPhone());
        entity.setAddressLine1(payload.getAddressLine1());
        entity.setCity(payload.getCity());
        entity.setCountryCode(payload.getCountryCode() != null ? payload.getCountryCode() : "AE");
        entity.setTaxId(payload.getTaxId());
        return billingProfileRepository.save(entity);
    }

    private UUID actorId(UserDetails p) { return p instanceof UserPrincipal up ? up.getId() : null; }
    private String actorName(UserDetails p) { return p != null ? p.getUsername() : "tenant-billing"; }
}
