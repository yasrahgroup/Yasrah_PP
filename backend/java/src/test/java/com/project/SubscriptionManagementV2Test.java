package com.project;

import com.project.modules.subscriptionmanagement.application.service.RazorpaySandboxGatewayAdapter;
import com.project.modules.subscriptionmanagement.application.service.StripeSandboxGatewayAdapter;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionAnalyticsAndReportService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Unit tests for Subscription Management V2 Java services:
 * - Constant-time HMAC-SHA256 webhook signature verification (Stripe & Razorpay)
 * - Deterministic MRR normalization across billing cycles (BigDecimal HALF_UP)
 */
class SubscriptionManagementV2Test {

    private static String hmacSha256Hex(String payload, String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] digest = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder(digest.length * 2);
        for (byte b : digest) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    @Test
    @DisplayName("StripeSandboxGatewayAdapter verifies valid t=...,v1=... HMAC-SHA256 signatures and rejects tampered payloads")
    void stripeWebhookHmacVerification() throws Exception {
        StripeSandboxGatewayAdapter adapter = new StripeSandboxGatewayAdapter();
        String secret = "whsec_unit_test_stripe_secret";
        String rawPayload = "{\"id\":\"evt_123\",\"type\":\"payment.succeeded\",\"data\":{\"amount\":1260.00}}";
        String timestamp = "1734050000";
        String sig = hmacSha256Hex(timestamp + "." + rawPayload, secret);
        String header = "t=" + timestamp + ",v1=" + sig;

        assertTrue(adapter.verifyWebhookSignature(rawPayload, header, secret));
        assertFalse(adapter.verifyWebhookSignature(rawPayload + " ", header, secret));
        assertFalse(adapter.verifyWebhookSignature(rawPayload, "t=" + timestamp + ",v1=0000bad", secret));
        assertFalse(adapter.verifyWebhookSignature(rawPayload, "", secret));
        assertFalse(adapter.verifyWebhookSignature(rawPayload, header, ""));
    }

    @Test
    @DisplayName("RazorpaySandboxGatewayAdapter verifies raw HMAC-SHA256 hex signatures in constant time")
    void razorpayWebhookHmacVerification() throws Exception {
        RazorpaySandboxGatewayAdapter adapter = new RazorpaySandboxGatewayAdapter();
        String secret = "whsec_unit_test_razorpay_secret";
        String rawPayload = "{\"id\":\"evt_rzp_456\",\"type\":\"payment.failed\",\"data\":{\"amount\":2500.00}}";
        String sig = hmacSha256Hex(rawPayload, secret);

        assertTrue(adapter.verifyWebhookSignature(rawPayload, sig, secret));
        assertFalse(adapter.verifyWebhookSignature(rawPayload, "tampered_signature", secret));
        assertFalse(adapter.verifyWebhookSignature(rawPayload, null, secret));
    }

    @Test
    @DisplayName("SubscriptionAnalyticsAndReportService normalizes MONTHLY, QUARTERLY, HALF_YEARLY, and ANNUAL prices to monthly MRR")
    void normalizeToMonthlyMrrPrecision() {
        assertEquals(new BigDecimal("1200.00"),
                SubscriptionAnalyticsAndReportService.normalizeToMonthlyMrr(new BigDecimal("1200.00"), "MONTHLY"));
        assertEquals(new BigDecimal("1000.00"),
                SubscriptionAnalyticsAndReportService.normalizeToMonthlyMrr(new BigDecimal("3000.00"), "QUARTERLY"));
        assertEquals(new BigDecimal("1000.00"),
                SubscriptionAnalyticsAndReportService.normalizeToMonthlyMrr(new BigDecimal("6000.00"), "HALF_YEARLY"));
        assertEquals(new BigDecimal("1000.00"),
                SubscriptionAnalyticsAndReportService.normalizeToMonthlyMrr(new BigDecimal("12000.00"), "ANNUAL"));
        assertEquals(BigDecimal.ZERO,
                SubscriptionAnalyticsAndReportService.normalizeToMonthlyMrr(null, "MONTHLY"));
    }
}
