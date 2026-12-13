package com.project.modules.subscriptionmanagement.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.subscriptionmanagement.domain.model.*;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;

/**
 * Payment Gateway orchestration, payment recording/reconciliation, refunds, and
 * cryptographically verified webhook ingestion with strict duplicate suppression.
 */
@Service
public class PaymentGatewayService {

    private final Map<String, PaymentGatewayPort> adaptersByCode;
    private final SubscriptionGatewayConfigRepository gatewayConfigRepository;
    private final SubscriptionGatewayTransactionRepository gatewayTxRepository;
    private final SubscriptionWebhookEventRepository webhookEventRepository;
    private final SubscriptionPaymentRepository paymentRepository;
    private final SubscriptionRefundRepository refundRepository;
    private final SubscriptionInvoiceRepository invoiceRepository;
    private final SubscriptionInvoiceService invoiceService;
    private final SubscriptionLifecycleService lifecycleService;
    private final SubscriptionNotificationService notificationService;
    private final SubscriptionAuditService auditService;
    private final ObjectMapper objectMapper;

    public PaymentGatewayService(
            List<PaymentGatewayPort> adapters,
            SubscriptionGatewayConfigRepository gatewayConfigRepository,
            SubscriptionGatewayTransactionRepository gatewayTxRepository,
            SubscriptionWebhookEventRepository webhookEventRepository,
            SubscriptionPaymentRepository paymentRepository,
            SubscriptionRefundRepository refundRepository,
            SubscriptionInvoiceRepository invoiceRepository,
            SubscriptionInvoiceService invoiceService,
            SubscriptionLifecycleService lifecycleService,
            SubscriptionNotificationService notificationService,
            SubscriptionAuditService auditService,
            ObjectMapper objectMapper
    ) {
        this.adaptersByCode = new HashMap<>();
        for (PaymentGatewayPort adapter : adapters) {
            this.adaptersByCode.put(adapter.providerCode().toUpperCase(Locale.ROOT), adapter);
        }
        this.gatewayConfigRepository = gatewayConfigRepository;
        this.gatewayTxRepository = gatewayTxRepository;
        this.webhookEventRepository = webhookEventRepository;
        this.paymentRepository = paymentRepository;
        this.refundRepository = refundRepository;
        this.invoiceRepository = invoiceRepository;
        this.invoiceService = invoiceService;
        this.lifecycleService = lifecycleService;
        this.notificationService = notificationService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    public record MaskedGatewayConfigView(
            UUID id,
            String provider,
            String displayName,
            String mode,
            boolean enabled,
            String supportedCurrenciesJson,
            String supportedIntervalsJson,
            String publicKeyHint,
            String secretEnvVar,
            boolean secretConfigured,
            String webhookSecretEnvVar,
            boolean webhookSecretConfigured,
            String webhookEndpointPath,
            Instant lastTestedAt,
            String lastTestStatus
    ) {}

    public record WebhookProcessResult(
            String provider,
            String externalEventId,
            String status,
            boolean signatureVerified,
            String message
    ) {}

    @Transactional(readOnly = true)
    public List<MaskedGatewayConfigView> listGatewayConfigs() {
        return gatewayConfigRepository.findAll().stream()
                .sorted(Comparator.comparing(SubscriptionGatewayConfigEntity::getProvider))
                .map(this::toMaskedView)
                .toList();
    }

    @Transactional
    public MaskedGatewayConfigView updateGatewayConfig(
            String provider, String mode, boolean enabled, String publicKeyHint, UUID actorId, String actorUsername
    ) {
        SubscriptionGatewayConfigEntity cfg = gatewayConfigRepository.findByProviderIgnoreCase(provider)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Unknown gateway: " + provider));
        String prevMode = cfg.getMode();
        boolean prevEnabled = cfg.isEnabled();
        if (mode != null && Set.of("SANDBOX", "PRODUCTION").contains(mode.trim().toUpperCase(Locale.ROOT))) {
            cfg.setMode(mode.trim().toUpperCase(Locale.ROOT));
        }
        cfg.setEnabled(enabled);
        if (publicKeyHint != null) {
            cfg.setPublicKeyHint(maskKeyHint(publicKeyHint));
        }
        SubscriptionGatewayConfigEntity saved = gatewayConfigRepository.save(cfg);
        auditService.record(null, actorId, actorUsername, "PLATFORM_ADMIN",
                "GATEWAY_CONFIG_UPDATED", "PAYMENT_GATEWAY", saved.getProvider(),
                Map.of("mode", prevMode, "enabled", prevEnabled),
                Map.of("mode", saved.getMode(), "enabled", saved.isEnabled()),
                "Updated payment gateway settings");
        return toMaskedView(saved);
    }

    @Transactional
    public PaymentGatewayPort.GatewayConnectionResult testGatewayConnection(String provider, UUID actorId, String actorUsername) {
        SubscriptionGatewayConfigEntity cfg = gatewayConfigRepository.findByProviderIgnoreCase(provider)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Unknown gateway: " + provider));
        PaymentGatewayPort adapter = requireAdapter(cfg.getProvider());
        PaymentGatewayPort.GatewayConnectionResult res = adapter.testConnection(
                cfg.getMode(), cfg.getSecretEnvVar(), cfg.getWebhookSecretEnvVar());
        cfg.setLastTestedAt(Instant.now());
        cfg.setLastTestStatus(res.reachable() ? "OK" : "MISSING_SECRETS");
        gatewayConfigRepository.save(cfg);
        auditService.record(null, actorId, actorUsername, "PLATFORM_ADMIN",
                "GATEWAY_CONNECTION_TESTED", "PAYMENT_GATEWAY", cfg.getProvider(),
                null, Map.of("reachable", res.reachable(), "mode", cfg.getMode()), res.message());
        return res;
    }

    @Transactional
    public PaymentGatewayPort.GatewaySessionResult createCheckoutSession(
            UUID tenantId, UUID invoiceId, String provider, String idempotencyKey, UUID actorId, String actorUsername
    ) {
        SubscriptionGatewayConfigEntity cfg = gatewayConfigRepository.findByProviderIgnoreCase(provider)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Unknown gateway: " + provider));
        if (!cfg.isEnabled()) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Payment gateway is disabled: " + provider);
        }
        SubscriptionInvoiceEntity inv = invoiceRepository.findByIdAndTenantId(invoiceId, tenantId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Invoice not found for tenant"));
        if (inv.getAmountDue().signum() <= 0) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Invoice has no remaining balance due");
        }
        PaymentGatewayPort adapter = requireAdapter(cfg.getProvider());
        PaymentGatewayPort.GatewaySessionResult session = adapter.createPaymentSession(
                tenantId, invoiceId, inv.getAmountDue(), inv.getCurrency(), idempotencyKey, cfg.getMode());

        SubscriptionGatewayTransactionEntity tx = new SubscriptionGatewayTransactionEntity();
        tx.setTenantId(tenantId);
        tx.setProvider(cfg.getProvider());
        tx.setOperation("CHECKOUT_SESSION");
        tx.setExternalTxId(session.externalReference());
        tx.setSessionId(session.sessionId());
        tx.setInvoiceId(inv.getId());
        tx.setAmount(inv.getAmountDue());
        tx.setCurrency(inv.getCurrency());
        tx.setStatus(session.status());
        tx.setIdempotencyKey(idempotencyKey);
        gatewayTxRepository.save(tx);

        auditService.record(tenantId, actorId, actorUsername, "BILLING",
                "PAYMENT_SESSION_CREATED", "PAYMENT_GATEWAY_TX", session.sessionId(),
                null, Map.of("provider", cfg.getProvider(), "invoice_id", inv.getId(), "amount", inv.getAmountDue()),
                "Created payment session (unconfirmed until verified webhook arrives)");
        return session;
    }

    /**
     * Authoritative payment webhook ingestion.
     * Verifies HMAC-SHA256 signature, rejects invalid signatures, suppresses duplicate
     * external event IDs, and reconciles invoice/payment/subscription state only upon verification.
     */
    @Transactional
    public WebhookProcessResult processWebhook(String provider, String rawPayload, String signatureHeader) {
        String prov = provider == null ? "" : provider.trim().toUpperCase(Locale.ROOT);
        SubscriptionGatewayConfigEntity cfg = gatewayConfigRepository.findByProviderIgnoreCase(prov)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Unknown gateway: " + prov));
        PaymentGatewayPort adapter = requireAdapter(cfg.getProvider());

        boolean verified = adapter.verifyWebhookSignature(rawPayload, signatureHeader, cfg.getWebhookSecretEnvVar());
        String payloadHash = sha256Hex(rawPayload != null ? rawPayload : "");
        String externalEventId = "evt_" + payloadHash.substring(0, 16);
        String eventType = "unknown";
        JsonNode root = null;
        try {
            root = objectMapper.readTree(rawPayload != null ? rawPayload : "{}");
            if (root.hasNonNull("id")) externalEventId = root.get("id").asText();
            if (root.hasNonNull("type")) eventType = root.get("type").asText();
        } catch (Exception ignored) {}

        if (!verified) {
            SubscriptionWebhookEventEntity rejected = new SubscriptionWebhookEventEntity();
            rejected.setProvider(prov);
            rejected.setExternalEventId(externalEventId + ":rejected:" + UUID.randomUUID().toString().substring(0, 8));
            rejected.setEventType(eventType);
            rejected.setSignatureVerified(false);
            rejected.setProcessingStatus("REJECTED_SIGNATURE");
            rejected.setPayloadHash(payloadHash);
            rejected.setErrorMessage("HMAC signature verification failed");
            webhookEventRepository.save(rejected);
            throw new BusinessRuleException("WEBHOOK_SIGNATURE_INVALID", "Webhook signature verification failed for " + prov);
        }

        Optional<SubscriptionWebhookEventEntity> duplicate = webhookEventRepository
                .findByProviderIgnoreCaseAndExternalEventId(prov, externalEventId);
        if (duplicate.isPresent()) {
            return new WebhookProcessResult(prov, externalEventId, "IGNORED_DUPLICATE", true,
                    "Duplicate webhook event suppressed safely");
        }

        SubscriptionWebhookEventEntity ev = new SubscriptionWebhookEventEntity();
        ev.setProvider(prov);
        ev.setExternalEventId(externalEventId);
        ev.setEventType(eventType);
        ev.setSignatureVerified(true);
        ev.setProcessingStatus("RECEIVED");
        ev.setPayloadHash(payloadHash);
        webhookEventRepository.saveAndFlush(ev);

        try {
            handleVerifiedWebhookPayload(prov, eventType, externalEventId, root);
            ev.setProcessingStatus("PROCESSED");
            ev.setProcessedAt(Instant.now());
            webhookEventRepository.save(ev);
            return new WebhookProcessResult(prov, externalEventId, "PROCESSED", true, "Webhook processed and reconciled");
        } catch (Exception ex) {
            ev.setProcessingStatus("FAILED");
            ev.setErrorMessage(ex.getMessage());
            webhookEventRepository.save(ev);
            throw ex;
        }
    }

    private void handleVerifiedWebhookPayload(String provider, String eventType, String eventId, JsonNode root) {
        if (root == null) return;
        JsonNode data = root.has("data") ? root.get("data") : root;
        String tenantIdStr = data.hasNonNull("tenant_id") ? data.get("tenant_id").asText() : null;
        String invoiceIdStr = data.hasNonNull("invoice_id") ? data.get("invoice_id").asText() : null;
        BigDecimal amount = data.hasNonNull("amount") ? new BigDecimal(data.get("amount").asText()).setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        String currency = data.hasNonNull("currency") ? data.get("currency").asText().toUpperCase(Locale.ROOT) : "AED";
        String txRef = data.hasNonNull("transaction_ref") ? data.get("transaction_ref").asText() : "gw_" + eventId;

        if ("payment.succeeded".equalsIgnoreCase(eventType) || "invoice.paid".equalsIgnoreCase(eventType)) {
            if (tenantIdStr == null) return;
            UUID tenantId = UUID.fromString(tenantIdStr);
            UUID invoiceId = invoiceIdStr != null ? UUID.fromString(invoiceIdStr) : null;

            SubscriptionPaymentEntity payment = new SubscriptionPaymentEntity();
            payment.setTenantId(tenantId);
            payment.setInvoiceId(invoiceId);
            payment.setPaymentRef("PAY-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT));
            payment.setAmount(amount);
            payment.setCurrency(currency);
            payment.setGateway(provider);
            payment.setPaymentMethod("CARD");
            payment.setPaymentSource("GATEWAY_VERIFIED");
            payment.setGatewayTxRef(txRef);
            payment.setStatus("CAPTURED");
            payment.setReconciliationStatus("RECONCILED");
            payment.setReconciledAt(Instant.now());
            payment.setIdempotencyKey("wh:" + provider + ":" + eventId);
            SubscriptionPaymentEntity saved = paymentRepository.saveAndFlush(payment);

            if (invoiceId != null) {
                invoiceService.applyPaymentToInvoice(invoiceId, amount);
            }
            notificationService.dispatch(tenantId, "PAYMENT_SUCCESSFUL", "pay:" + saved.getPaymentRef(),
                    Map.of("payment_ref", saved.getPaymentRef(), "currency", currency, "amount", amount.toPlainString()));
            auditService.record(tenantId, null, "webhook:" + provider.toLowerCase(Locale.ROOT), "SYSTEM",
                    "GATEWAY_PAYMENT_VERIFIED", "SUBSCRIPTION_PAYMENT", saved.getPaymentRef(),
                    null, Map.of("amount", amount, "currency", currency, "gateway_tx_ref", txRef),
                    "Verified via signed webhook " + eventId);
        } else if ("payment.failed".equalsIgnoreCase(eventType)) {
            if (tenantIdStr == null) return;
            UUID tenantId = UUID.fromString(tenantIdStr);
            UUID invoiceId = invoiceIdStr != null ? UUID.fromString(invoiceIdStr) : null;
            String failureReason = data.hasNonNull("failure_reason") ? data.get("failure_reason").asText() : "Card declined by issuer";
            String failureCat = data.hasNonNull("failure_category") ? data.get("failure_category").asText() : "INSUFFICIENT_FUNDS";

            SubscriptionPaymentEntity failed = new SubscriptionPaymentEntity();
            failed.setTenantId(tenantId);
            failed.setInvoiceId(invoiceId);
            failed.setPaymentRef("PAY-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT));
            failed.setAmount(amount);
            failed.setCurrency(currency);
            failed.setGateway(provider);
            failed.setPaymentMethod("CARD");
            failed.setPaymentSource("GATEWAY_VERIFIED");
            failed.setGatewayTxRef(txRef);
            failed.setStatus("FAILED");
            failed.setFailureCategory(failureCat);
            failed.setFailureReason(failureReason);
            failed.setReconciliationStatus("UNRECONCILED");
            failed.setIdempotencyKey("wh:" + provider + ":" + eventId);
            paymentRepository.save(failed);

            notificationService.dispatch(tenantId, "PAYMENT_FAILED", "payfail:" + eventId,
                    Map.of("invoice_number", invoiceIdStr != null ? invoiceIdStr : "N/A"));
        }
    }

    @Transactional
    public SubscriptionRefundEntity processRefund(
            UUID tenantId, UUID paymentId, BigDecimal amount, String reason, UUID actorId, String actorUsername
    ) {
        SubscriptionPaymentEntity payment = paymentRepository.findByIdAndTenantId(paymentId, tenantId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Payment not found"));
        BigDecimal refundAmt = amount != null ? amount.setScale(2, RoundingMode.HALF_UP) : payment.getAmount().subtract(payment.getRefundedAmount());
        if (refundAmt.signum() <= 0 || payment.getRefundedAmount().add(refundAmt).compareTo(payment.getAmount()) > 0) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Refund amount exceeds refundable payment balance");
        }

        String gatewayRefundRef = "MAN-RFND-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        if ("GATEWAY_VERIFIED".equalsIgnoreCase(payment.getPaymentSource()) && adaptersByCode.containsKey(payment.getGateway().toUpperCase(Locale.ROOT))) {
            SubscriptionGatewayConfigEntity cfg = gatewayConfigRepository.findByProviderIgnoreCase(payment.getGateway()).orElse(null);
            String mode = cfg != null ? cfg.getMode() : "SANDBOX";
            PaymentGatewayPort.GatewayRefundResult gwRes = adaptersByCode.get(payment.getGateway().toUpperCase(Locale.ROOT))
                    .executeRefund(payment.getGatewayTxRef(), refundAmt, payment.getCurrency(), reason, mode);
            gatewayRefundRef = gwRes.gatewayRefundRef();
        }

        payment.setRefundedAmount(payment.getRefundedAmount().add(refundAmt).setScale(2, RoundingMode.HALF_UP));
        payment.setStatus(payment.getRefundedAmount().compareTo(payment.getAmount()) == 0 ? "REFUNDED" : "PARTIALLY_REFUNDED");
        paymentRepository.save(payment);

        SubscriptionRefundEntity refund = new SubscriptionRefundEntity();
        refund.setTenantId(tenantId);
        refund.setPaymentId(payment.getId());
        refund.setInvoiceId(payment.getInvoiceId());
        refund.setRefundRef("RFND-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT));
        refund.setGateway(payment.getGateway());
        refund.setGatewayRefundRef(gatewayRefundRef);
        refund.setAmount(refundAmt);
        refund.setCurrency(payment.getCurrency());
        refund.setStatus("COMPLETED");
        refund.setReason(reason != null && !reason.isBlank() ? reason : "Refund issued");
        refund.setInitiatedBy(actorId);
        refund.setInitiatedByUsername(actorUsername != null ? actorUsername : "platform-admin");
        SubscriptionRefundEntity saved = refundRepository.saveAndFlush(refund);

        notificationService.dispatch(tenantId, "REFUND_PROCESSED", "rfnd:" + saved.getRefundRef(),
                Map.of("refund_ref", saved.getRefundRef(), "currency", saved.getCurrency(), "amount", saved.getAmount().toPlainString()));
        auditService.record(tenantId, actorId, actorUsername, "PLATFORM_ADMIN",
                "PAYMENT_REFUNDED", "SUBSCRIPTION_REFUND", saved.getRefundRef(),
                Map.of("payment_ref", payment.getPaymentRef()),
                Map.of("refund_amount", saved.getAmount(), "payment_status", payment.getStatus()),
                saved.getReason());
        return saved;
    }

    @Transactional(readOnly = true)
    public List<SubscriptionGatewayTransactionEntity> listGatewayTransactions(UUID tenantId) {
        return tenantId != null
                ? gatewayTxRepository.findByTenantIdOrderByCreatedAtDesc(tenantId)
                : gatewayTxRepository.findAllByOrderByCreatedAtDesc();
    }

    @Transactional(readOnly = true)
    public List<SubscriptionWebhookEventEntity> listWebhookEvents() {
        return webhookEventRepository.findAllByOrderByReceivedAtDesc();
    }

    @Transactional(readOnly = true)
    public List<SubscriptionRefundEntity> listRefunds(UUID tenantId) {
        return tenantId != null
                ? refundRepository.findByTenantIdOrderByCreatedAtDesc(tenantId)
                : refundRepository.findAllByOrderByCreatedAtDesc();
    }

    private PaymentGatewayPort requireAdapter(String provider) {
        PaymentGatewayPort adapter = adaptersByCode.get(provider.toUpperCase(Locale.ROOT));
        if (adapter == null) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "No gateway adapter registered for " + provider);
        }
        return adapter;
    }

    private MaskedGatewayConfigView toMaskedView(SubscriptionGatewayConfigEntity cfg) {
        String apiKey = cfg.getSecretEnvVar() != null ? System.getenv(cfg.getSecretEnvVar()) : null;
        String whSecret = cfg.getWebhookSecretEnvVar() != null ? System.getenv(cfg.getWebhookSecretEnvVar()) : null;
        return new MaskedGatewayConfigView(
                cfg.getId(), cfg.getProvider(), cfg.getDisplayName(), cfg.getMode(), cfg.isEnabled(),
                cfg.getSupportedCurrenciesJson(), cfg.getSupportedIntervalsJson(),
                maskKeyHint(cfg.getPublicKeyHint()),
                cfg.getSecretEnvVar(), apiKey != null && !apiKey.isBlank(),
                cfg.getWebhookSecretEnvVar(), whSecret != null && !whSecret.isBlank(),
                cfg.getWebhookEndpointPath(), cfg.getLastTestedAt(), cfg.getLastTestStatus()
        );
    }

    private String maskKeyHint(String hint) {
        if (hint == null || hint.isBlank()) return "";
        String t = hint.trim();
        if (t.length() <= 8) return "****";
        return t.substring(0, 6) + "****" + t.substring(t.length() - 4);
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            return UUID.randomUUID().toString();
        }
    }
}
