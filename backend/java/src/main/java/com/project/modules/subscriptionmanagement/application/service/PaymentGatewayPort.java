package com.project.modules.subscriptionmanagement.application.service;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Provider-independent payment gateway port.
 * All secrets are resolved strictly from server-side environment variables and never persisted in plaintext.
 */
public interface PaymentGatewayPort {

    String providerCode();

    record GatewaySessionResult(
            String provider,
            String sessionId,
            String checkoutUrl,
            String status,
            String externalReference
    ) {}

    record GatewayRefundResult(
            String provider,
            String gatewayRefundRef,
            String status,
            String message
    ) {}

    record GatewayConnectionResult(
            String provider,
            String mode,
            boolean secretConfigured,
            boolean webhookSecretConfigured,
            boolean reachable,
            String message
    ) {}

    GatewayConnectionResult testConnection(String mode, String secretEnvVar, String webhookSecretEnvVar);

    GatewaySessionResult createPaymentSession(
            UUID tenantId, UUID invoiceId, BigDecimal amount, String currency, String idempotencyKey, String mode
    );

    GatewayRefundResult executeRefund(
            String gatewayTxRef, BigDecimal amount, String currency, String reason, String mode
    );

    boolean verifyWebhookSignature(String rawPayload, String signatureHeader, String webhookSecretEnvVar);
}
