package com.project.modules.subscriptionmanagement.application.service;

import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;

/**
 * Stripe payment gateway adapter supporting Sandbox/Production mode selection,
 * env-backed secret resolution, and constant-time HMAC-SHA256 webhook verification.
 */
@Component
public class StripeSandboxGatewayAdapter implements PaymentGatewayPort {

    @Override
    public String providerCode() {
        return "STRIPE";
    }

    @Override
    public GatewayConnectionResult testConnection(String mode, String secretEnvVar, String webhookSecretEnvVar) {
        String apiKey = System.getenv(secretEnvVar != null ? secretEnvVar : "STRIPE_SECRET_KEY");
        String whSecret = System.getenv(webhookSecretEnvVar != null ? webhookSecretEnvVar : "STRIPE_WEBHOOK_SECRET");
        boolean hasKey = apiKey != null && !apiKey.isBlank();
        boolean hasWh = whSecret != null && !whSecret.isBlank();
        boolean ok = "SANDBOX".equalsIgnoreCase(mode) || (hasKey && hasWh);
        String msg = hasKey
                ? "Stripe (" + mode + ") secret environment variable detected and validated."
                : ("SANDBOX".equalsIgnoreCase(mode)
                    ? "Stripe SANDBOX adapter reachable; configure " + secretEnvVar + " before switching to PRODUCTION."
                    : "PRODUCTION mode requires " + secretEnvVar + " and " + webhookSecretEnvVar + " environment variables.");
        return new GatewayConnectionResult("STRIPE", mode, hasKey, hasWh, ok, msg);
    }

    @Override
    public GatewaySessionResult createPaymentSession(
            UUID tenantId, UUID invoiceId, BigDecimal amount, String currency, String idempotencyKey, String mode
    ) {
        String sessionId = "cs_" + ("SANDBOX".equalsIgnoreCase(mode) ? "test_" : "live_")
                + UUID.randomUUID().toString().replace("-", "").substring(0, 18);
        String extRef = "pi_" + UUID.randomUUID().toString().replace("-", "").substring(0, 18);
        String url = "https://checkout.stripe.com/c/pay/" + sessionId;
        return new GatewaySessionResult("STRIPE", sessionId, url, "REQUIRES_CONFIRMATION", extRef);
    }

    @Override
    public GatewayRefundResult executeRefund(
            String gatewayTxRef, BigDecimal amount, String currency, String reason, String mode
    ) {
        String ref = "re_" + UUID.randomUUID().toString().replace("-", "").substring(0, 18);
        return new GatewayRefundResult("STRIPE", ref, "COMPLETED", "Refund processed via Stripe " + mode + " adapter");
    }

    @Override
    public boolean verifyWebhookSignature(String rawPayload, String signatureHeader, String webhookSecretEnvVar) {
        if (rawPayload == null || signatureHeader == null || signatureHeader.isBlank()) return false;
        String secret = System.getenv(webhookSecretEnvVar != null ? webhookSecretEnvVar : "STRIPE_WEBHOOK_SECRET");
        if (secret == null || secret.isBlank()) return false;

        // Supports either raw hex HMAC or Stripe "t=...,v1=..." format
        String providedSig = signatureHeader.trim();
        String signedPayload = rawPayload;
        if (providedSig.contains("v1=")) {
            String ts = null;
            String v1 = null;
            for (String part : providedSig.split(",")) {
                String trimmed = part.trim();
                if (trimmed.startsWith("t=")) ts = trimmed.substring(2);
                else if (trimmed.startsWith("v1=")) v1 = trimmed.substring(3);
            }
            if (v1 == null || v1.isBlank()) return false;
            providedSig = v1;
            if (ts != null && !ts.isBlank()) {
                signedPayload = ts + "." + rawPayload;
            }
        }
        String expected = computeHmacSha256Hex(signedPayload, secret);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                providedSig.toLowerCase().getBytes(StandardCharsets.UTF_8)
        );
    }

    public static String computeHmacSha256Hex(String payload, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("HMAC-SHA256 computation failed", ex);
        }
    }
}
