package com.project.modules.subscriptionmanagement.web.controller;

import com.project.modules.security.api.UserPrincipal;
import com.project.modules.subscriptionmanagement.application.service.PaymentGatewayPort;
import com.project.modules.subscriptionmanagement.application.service.PaymentGatewayService;
import com.project.modules.subscriptionmanagement.application.service.RecurringBillingAndDunningService;
import com.project.modules.subscriptionmanagement.domain.model.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/subscriptions")
public class PaymentGatewayController {

    private final PaymentGatewayService gatewayService;
    private final RecurringBillingAndDunningService recurringService;

    public PaymentGatewayController(
            PaymentGatewayService gatewayService,
            RecurringBillingAndDunningService recurringService
    ) {
        this.gatewayService = gatewayService;
        this.recurringService = recurringService;
    }

    /** Public webhook ingestion endpoint — strictly verified via HMAC-SHA256 signature. */
    @PostMapping("/webhooks/{provider}")
    public PaymentGatewayService.WebhookProcessResult ingestWebhook(
            @PathVariable String provider,
            @RequestBody String rawPayload,
            @RequestHeader(value = "Stripe-Signature", required = false) String stripeSig,
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String razorpaySig,
            @RequestHeader(value = "X-Webhook-Signature", required = false) String genericSig
    ) {
        String sig = stripeSig != null ? stripeSig : (razorpaySig != null ? razorpaySig : genericSig);
        return gatewayService.processWebhook(provider, rawPayload, sig);
    }

    @GetMapping("/gateways")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_FINANCE_ADMIN')")
    public List<PaymentGatewayService.MaskedGatewayConfigView> listGateways() {
        return gatewayService.listGatewayConfigs();
    }

    @PutMapping("/gateways/{provider}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public PaymentGatewayService.MaskedGatewayConfigView updateGateway(
            @PathVariable String provider,
            @RequestBody Map<String, Object> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        String mode = body.get("mode") != null ? String.valueOf(body.get("mode")) : "SANDBOX";
        boolean enabled = Boolean.TRUE.equals(body.get("enabled"));
        String publicKeyHint = body.get("public_key_hint") != null ? String.valueOf(body.get("public_key_hint")) : null;
        return gatewayService.updateGatewayConfig(provider, mode, enabled, publicKeyHint, actorId(principal), actorName(principal));
    }

    @PostMapping("/gateways/{provider}/test")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public PaymentGatewayPort.GatewayConnectionResult testGateway(
            @PathVariable String provider,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return gatewayService.testGatewayConnection(provider, actorId(principal), actorName(principal));
    }

    @PostMapping("/gateways/sessions")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_FINANCE_ADMIN')")
    public PaymentGatewayPort.GatewaySessionResult createSession(
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return gatewayService.createCheckoutSession(
                UUID.fromString(body.get("tenant_id")),
                UUID.fromString(body.get("invoice_id")),
                body.getOrDefault("provider", "STRIPE"),
                body.getOrDefault("idempotency_key", UUID.randomUUID().toString()),
                actorId(principal), actorName(principal)
        );
    }

    @GetMapping("/gateways/transactions")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_FINANCE_ADMIN','PLATFORM_AUDITOR')")
    public List<SubscriptionGatewayTransactionEntity> listGatewayTx(@RequestParam(required = false) UUID tenantId) {
        return gatewayService.listGatewayTransactions(tenantId);
    }

    @GetMapping("/webhooks/events")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_FINANCE_ADMIN','PLATFORM_AUDITOR')")
    public List<SubscriptionWebhookEventEntity> listWebhookEvents() {
        return gatewayService.listWebhookEvents();
    }

    @GetMapping("/refunds")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_FINANCE_ADMIN','PLATFORM_AUDITOR')")
    public List<SubscriptionRefundEntity> listRefunds(@RequestParam(required = false) UUID tenantId) {
        return gatewayService.listRefunds(tenantId);
    }

    @PostMapping("/refunds")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_FINANCE_ADMIN')")
    public SubscriptionRefundEntity executeRefund(
            @RequestBody Map<String, Object> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        UUID tenantId = UUID.fromString(String.valueOf(body.get("tenant_id")));
        UUID paymentId = UUID.fromString(String.valueOf(body.get("payment_id")));
        BigDecimal amount = body.get("amount") != null ? new BigDecimal(String.valueOf(body.get("amount"))) : null;
        String reason = body.get("reason") != null ? String.valueOf(body.get("reason")) : "Refund";
        return gatewayService.processRefund(tenantId, paymentId, amount, reason, actorId(principal), actorName(principal));
    }

    @GetMapping("/dunning/policy")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_FINANCE_ADMIN')")
    public SubscriptionDunningPolicyEntity getDunningPolicy() {
        return recurringService.getActivePolicy();
    }

    @PutMapping("/dunning/policy")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public SubscriptionDunningPolicyEntity updateDunningPolicy(
            @RequestBody Map<String, Object> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        String intervals = body.get("retry_intervals_days_json") != null ? String.valueOf(body.get("retry_intervals_days_json")) : "[1,3,7]";
        int maxRetries = body.get("max_retries") instanceof Number n ? n.intValue() : 3;
        int graceDays = body.get("grace_period_days") instanceof Number n ? n.intValue() : 7;
        String finalAction = body.get("final_action") != null ? String.valueOf(body.get("final_action")) : "SUSPEND";
        boolean stopPermanent = !Boolean.FALSE.equals(body.get("stop_on_permanent_failure"));
        return recurringService.updatePolicy(intervals, maxRetries, graceDays, finalAction, stopPermanent,
                actorId(principal), actorName(principal));
    }

    @GetMapping("/dunning/attempts")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_FINANCE_ADMIN')")
    public List<SubscriptionDunningAttemptEntity> listDunningAttempts(@RequestParam(required = false) UUID tenantId) {
        return recurringService.listDunningAttempts(tenantId);
    }

    @PostMapping("/dunning/attempts/{attemptId}/retry")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_FINANCE_ADMIN')")
    public SubscriptionDunningAttemptEntity retryDunning(
            @PathVariable UUID attemptId,
            @RequestBody(required = false) Map<String, Object> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        boolean succeed = body == null || !Boolean.FALSE.equals(body.get("succeed"));
        return recurringService.executeManualRetry(attemptId, succeed, actorId(principal), actorName(principal));
    }

    @PostMapping("/dunning/attempts/{attemptId}/cancel")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_FINANCE_ADMIN')")
    public SubscriptionDunningAttemptEntity cancelDunning(
            @PathVariable UUID attemptId,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return recurringService.cancelDunningAttempt(attemptId, actorId(principal), actorName(principal));
    }

    @PostMapping("/recurring/run")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN')")
    public RecurringBillingAndDunningService.RecurringRunSummary runRecurring(
            @RequestBody(required = false) Map<String, String> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        Instant evalAt = body != null && body.get("evaluation_time") != null
                ? Instant.parse(body.get("evaluation_time")) : Instant.now();
        return recurringService.runBillingCycle(evalAt, actorId(principal), actorName(principal));
    }

    private UUID actorId(UserDetails p) { return p instanceof UserPrincipal up ? up.getId() : null; }
    private String actorName(UserDetails p) { return p != null ? p.getUsername() : "platform-admin"; }
}
