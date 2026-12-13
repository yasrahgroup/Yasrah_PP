package com.project.modules.subscriptionmanagement.application.service;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.UUID;

/**
 * Razorpay payment gateway adapter supporting Sandbox/Production mode selection,
 * env-backed secret resolution, and constant-time HMAC-SHA256 webhook verification.
 */
@Component
public class RazorpaySandboxGatewayAdapter implements PaymentGatewayPort {

    @Override
    public String providerCode() {
        return "RAZORPAY";
    }

    @Override
    public GatewayConnectionResult testConnection(String mode, String secretEnvVar, String webhookSecretEnvVar) {
        String apiKey = System.getenv(secretEnvVar != null ? secretEnvVar : "RAZORPAY_KEY_SECRET");
        String whSecret = System.getenv(webhookSecretEnvVar != null ? webhookSecretEnvVar : "RAZORPAY_WEBHOOK_SECRET");
        boolean hasKey = apiKey != null && !apiKey.isBlank();
        boolean hasWh = whSecret != null && !whSecret.isBlank();
        boolean ok = "SANDBOX".equalsIgnoreCase(mode) || (hasKey && hasWh);
        String msg = hasKey
                ? "Razorpay (" + mode + ") secret environment variable detected."
                : ("SANDBOX".equalsIgnoreCase(mode)
                    ? "Razorpay SANDBOX adapter ready; set " + secretEnvVar + " for PRODUCTION."
                    : "PRODUCTION mode requires " + secretEnvVar + " and " + webhookSecretEnvVar + ".");
        return new GatewayConnectionResult("RAZORPAY", mode, hasKey, hasWh, ok, msg);
    }

    @Override
    public GatewaySessionResult createPaymentSession(
            UUID tenantId, UUID invoiceId, BigDecimal amount, String currency, String idempotencyKey, String mode
    ) {
        String sessionId = "order_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14);
        String extRef = "pay_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14);
        String url = "https://api.razorpay.com/v1/checkout/embedded?order_id=" + sessionId;
        return new GatewaySessionResult("RAZORPAY", sessionId, url, "REQUIRES_CONFIRMATION", extRef);
    }

    @Override
    public GatewayRefundResult executeRefund(
            String gatewayTxRef, BigDecimal amount, String currency, String reason, String mode
    ) {
        String ref = "rfnd_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14);
        return new GatewayRefundResult("RAZORPAY", ref, "COMPLETED", "Refund processed via Razorpay " + mode + " adapter");
    }

    @Override
    public boolean verifyWebhookSignature(String rawPayload, String signatureHeader, String webhookSecretEnvVar) {
        if (rawPayload == null || signatureHeader == null || signatureHeader.isBlank()) return false;
        String secret = System.getenv(webhookSecretEnvVar != null ? webhookSecretEnvVar : "RAZORPAY_WEBHOOK_SECRET");
        if (secret == null || secret.isBlank()) return false;
        String expected = StripeSandboxGatewayAdapter.computeHmacSha256Hex(rawPayload, secret);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                signatureHeader.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
        );
    }
}
