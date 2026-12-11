package com.project.modules.reporting.application.service;

import com.project.modules.reporting.internal.WebhookUrlPolicy;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.platformsettings.config.AppProperties;
import com.project.modules.reporting.application.dto.IntegrationDtos.*;
import com.project.modules.platformsettings.domain.exception.BadRequestException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;

@Service
public class WebhookService {
    private static final int MAX_ATTEMPTS = 8;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    private final AppProperties properties;
    private final WebhookUrlPolicy urlPolicy;

    public WebhookService(
            JdbcTemplate jdbc,
            ObjectMapper objectMapper,
            AppProperties properties,
            WebhookUrlPolicy urlPolicy) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
        this.properties = properties;
        this.urlPolicy = urlPolicy;
    }

    @Transactional
    public WebhookResponse createWebhook(WebhookCreateRequest request) {
        String normalizedUrl = urlPolicy.validate(request.url()).toString();
        List<String> eventTypes = request.eventTypes().stream().map(String::trim).distinct().toList();
        if (eventTypes.isEmpty())
            throw new BadRequestException("At least one event type is required");

        UUID tenantId = TenantContext.requireTenantId();
        UUID id = UUID.randomUUID();
        byte[] secretBytes = new byte[32];
        RANDOM.nextBytes(secretBytes);
        String secret = Base64.getUrlEncoder().withoutPadding().encodeToString(secretBytes);
        String encryptedSecret = encrypt(secret);
        String eventsJson = writeJson(eventTypes);
        jdbc.update("""
                INSERT INTO integration_webhooks (id, tenant_id, target_url, event_types, encrypted_signing_secret)
                VALUES (?, ?, ?, ?, ?)
                """, id, tenantId, normalizedUrl, eventsJson, encryptedSecret);
        return new WebhookResponse(id, normalizedUrl, eventTypes, true, Instant.now(), secret);
    }

    public List<WebhookResponse> listWebhooks() {
        UUID tenantId = TenantContext.requireTenantId();
        return jdbc.query("""
                SELECT id, target_url, event_types, enabled, created_at
                FROM integration_webhooks
                WHERE tenant_id = ?
                ORDER BY created_at DESC
                """, (rs, row) -> new WebhookResponse(
                rs.getObject("id", UUID.class),
                rs.getString("target_url"),
                readStringList(rs.getString("event_types")),
                rs.getBoolean("enabled"),
                rs.getTimestamp("created_at").toInstant(),
                null), tenantId);
    }

    @Transactional
    public void disableWebhook(UUID webhookId) {
        UUID tenantId = TenantContext.requireTenantId();
        if (jdbc.update("UPDATE integration_webhooks SET enabled = false WHERE id = ? AND tenant_id = ?",
                webhookId, tenantId) == 0) {
            throw new ResourceNotFoundException("Webhook not found");
        }
        jdbc.update("""
                UPDATE webhook_deliveries
                SET status = 'FAILED', last_error = 'Webhook disabled by administrator',
                    lease_token = NULL, lease_until = NULL
                WHERE webhook_id = ? AND tenant_id = ? AND status = 'PENDING'
                """, webhookId, tenantId);
    }

    @Transactional
    public EventPublishResponse publishEvent(String idempotencyKey, EventPublishRequest request) {
        if (idempotencyKey == null || idempotencyKey.isBlank() || idempotencyKey.length() > 128
                || !idempotencyKey.matches("[A-Za-z0-9._:-]+")) {
            throw new BadRequestException("A valid Idempotency-Key header is required");
        }
        return persistEvent(idempotencyKey, request.eventType(), request.payload());
    }

    @Transactional
    public EventPublishResponse publishSystemEvent(String idempotencyKey, String eventType, Object payload) {
        if (idempotencyKey == null || idempotencyKey.isBlank() || idempotencyKey.length() > 128
                || !idempotencyKey.matches("[A-Za-z0-9._:-]+")
                || eventType == null || !eventType.matches("[a-z][a-z0-9_.-]{0,119}")) {
            throw new IllegalArgumentException("Invalid system event identity");
        }
        return persistEvent(idempotencyKey, eventType, objectMapper.valueToTree(payload));
    }

    private EventPublishResponse persistEvent(String idempotencyKey, String eventType, JsonNode payloadNode) {
        if (payloadNode == null || !payloadNode.isObject()) {
            throw new BadRequestException("Event payload must be a JSON object");
        }

        UUID tenantId = TenantContext.requireTenantId();
        String payload = writeJson(payloadNode);
        if (payload.getBytes(StandardCharsets.UTF_8).length > 64 * 1024) {
            throw new BadRequestException("Event payload must not exceed 64 KiB");
        }
        String payloadHash = sha256(payload);
        List<EventRow> existingEvents = jdbc.query("""
                SELECT id, event_type, payload_sha256, created_at
                FROM integration_events
                WHERE tenant_id = ? AND idempotency_key = ?
                """, (rs, row) -> new EventRow(
                rs.getObject("id", UUID.class),
                rs.getString("event_type"),
                rs.getString("payload_sha256"),
                rs.getTimestamp("created_at").toInstant()), tenantId, idempotencyKey);
        if (!existingEvents.isEmpty()) {
            EventRow existing = existingEvents.get(0);
            assertSameEvent(existing, eventType, payloadHash);
            int existingCount = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM webhook_deliveries WHERE tenant_id = ? AND event_id = ?",
                    Integer.class,
                    tenantId,
                    existing.id());
            return new EventPublishResponse(existing.id(), existingCount, existing.createdAt());
        }

        UUID eventId = UUID.randomUUID();
        int inserted;
        if (isPostgres()) {
            inserted = jdbc.update("""
                    INSERT INTO integration_events (id, tenant_id, idempotency_key, event_type, payload, payload_sha256)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT (tenant_id, idempotency_key) DO NOTHING
                    """, eventId, tenantId, idempotencyKey, eventType, payload, payloadHash);
        } else {
            inserted = jdbc.update("""
                    INSERT INTO integration_events (id, tenant_id, idempotency_key, event_type, payload, payload_sha256)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """, eventId, tenantId, idempotencyKey, eventType, payload, payloadHash);
        }
        if (inserted == 0) {
            EventRow winner = jdbc.queryForObject("""
                    SELECT id, event_type, payload_sha256, created_at
                    FROM integration_events
                    WHERE tenant_id = ? AND idempotency_key = ?
                    """, (rs, row) -> new EventRow(
                    rs.getObject("id", UUID.class),
                    rs.getString("event_type"),
                    rs.getString("payload_sha256"),
                    rs.getTimestamp("created_at").toInstant()), tenantId, idempotencyKey);
            assertSameEvent(winner, eventType, payloadHash);
            int existingCount = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM webhook_deliveries WHERE tenant_id = ? AND event_id = ?",
                    Integer.class,
                    tenantId,
                    winner.id());
            return new EventPublishResponse(winner.id(), existingCount, winner.createdAt());
        }
        List<WebhookRow> targets = jdbc.query("""
                SELECT id, event_types FROM integration_webhooks
                WHERE tenant_id = ? AND enabled = true
                """, (rs, row) -> new WebhookRow(
                rs.getObject("id", UUID.class),
                null,
                rs.getString("event_types"),
                null), tenantId);
        int count = 0;
        for (WebhookRow target : targets) {
            List<String> subscribedTypes = readStringList(target.eventTypes());
            if (subscribedTypes.contains("*") || subscribedTypes.contains(eventType)) {
                jdbc.update("""
                        INSERT INTO webhook_deliveries (tenant_id, event_id, webhook_id)
                        VALUES (?, ?, ?)
                        """, tenantId, eventId, target.id());
                count++;
            }
        }
        Instant createdAt = jdbc.queryForObject(
                "SELECT created_at FROM integration_events WHERE tenant_id = ? AND id = ?",
                (rs, row) -> rs.getTimestamp(1).toInstant(),
                tenantId,
                eventId);
        return new EventPublishResponse(eventId, count, createdAt);
    }

    private boolean isPostgres() {
        return Boolean.TRUE.equals(jdbc.execute(
                (org.springframework.jdbc.core.ConnectionCallback<Boolean>) connection -> connection.getMetaData()
                        .getDatabaseProductName().equalsIgnoreCase("PostgreSQL")));
    }

    private void assertSameEvent(EventRow event, String eventType, String payloadHash) {
        if (!event.eventType().equals(eventType) || !event.payloadHash().equals(payloadHash)) {
            throw new ConflictException("Idempotency-Key was already used with a different event");
        }
    }

    public List<DeliveryResponse> getDeliveries(UUID eventId) {
        UUID tenantId = TenantContext.requireTenantId();
        if (jdbc.queryForObject("SELECT COUNT(*) FROM integration_events WHERE tenant_id = ? AND id = ?",
                Integer.class, tenantId, eventId) == 0) {
            throw new ResourceNotFoundException("Event not found");
        }
        return jdbc.query("""
                SELECT d.webhook_id, w.target_url, d.status, d.attempts, d.last_http_status,
                       d.last_error, d.delivered_at
                FROM webhook_deliveries d
                JOIN integration_webhooks w ON w.id = d.webhook_id AND w.tenant_id = d.tenant_id
                WHERE d.tenant_id = ? AND d.event_id = ?
                ORDER BY d.created_at, d.webhook_id
                """, (rs, row) -> new DeliveryResponse(
                rs.getObject("webhook_id", UUID.class),
                rs.getString("target_url"),
                rs.getString("status"),
                rs.getInt("attempts"),
                (Integer) rs.getObject("last_http_status"),
                rs.getString("last_error"),
                rs.getTimestamp("delivered_at") == null ? null : rs.getTimestamp("delivered_at").toInstant()),
                tenantId, eventId);
    }

    public void dispatchDueDeliveries() {
        UUID tenantId = TenantContext.requireTenantId();
        for (int i = 0; i < 20; i++) {
            ClaimedDelivery delivery = claimNextDelivery(tenantId);
            if (delivery == null)
                return;
            dispatch(tenantId, delivery);
        }
    }

    private ClaimedDelivery claimNextDelivery(UUID tenantId) {
        List<UUID> candidates = jdbc.query("""
                SELECT d.id FROM webhook_deliveries d
                JOIN integration_webhooks w ON w.id = d.webhook_id AND w.tenant_id = d.tenant_id
                WHERE d.tenant_id = ? AND d.status = 'PENDING' AND d.attempts < ?
                  AND d.next_attempt_at <= now() AND w.enabled = true
                  AND (d.lease_until IS NULL OR d.lease_until < now())
                ORDER BY d.next_attempt_at, d.created_at
                LIMIT 1
                """, (rs, row) -> rs.getObject(1, UUID.class), tenantId, MAX_ATTEMPTS);
        if (candidates.isEmpty())
            return null;

        UUID deliveryId = candidates.get(0);
        UUID leaseToken = UUID.randomUUID();
        int claimed = jdbc.update("""
                UPDATE webhook_deliveries
                SET lease_token = ?, lease_until = ?
                WHERE id = ? AND tenant_id = ? AND status = 'PENDING' AND attempts < ?
                  AND next_attempt_at <= now() AND (lease_until IS NULL OR lease_until < now())
                """, leaseToken, java.sql.Timestamp.from(Instant.now().plusSeconds(30)),
                deliveryId, tenantId, MAX_ATTEMPTS);
        if (claimed == 0)
            return null;
        return jdbc.queryForObject("""
                SELECT d.id, d.event_id, d.webhook_id, e.event_type, e.payload,
                       w.target_url, w.encrypted_signing_secret, d.attempts, d.lease_token
                FROM webhook_deliveries d
                JOIN integration_events e ON e.id = d.event_id AND e.tenant_id = d.tenant_id
                JOIN integration_webhooks w ON w.id = d.webhook_id AND w.tenant_id = d.tenant_id
                WHERE d.id = ? AND d.tenant_id = ? AND d.lease_token = ?
                """, (rs, row) -> new ClaimedDelivery(
                rs.getObject("id", UUID.class),
                rs.getObject("event_id", UUID.class),
                rs.getObject("webhook_id", UUID.class),
                rs.getString("event_type"),
                rs.getString("payload"),
                rs.getString("target_url"),
                rs.getString("encrypted_signing_secret"),
                rs.getInt("attempts"),
                rs.getObject("lease_token", UUID.class)), deliveryId, tenantId, leaseToken);
    }

    private void dispatch(UUID tenantId, ClaimedDelivery delivery) {
        Integer status = null;
        String error = null;
        boolean success = false;
        try {
            URI uri = urlPolicy.validate(delivery.url());
            byte[] body = delivery.payload().getBytes(StandardCharsets.UTF_8);
            URL url = uri.toURL();
            HttpURLConnection connection = (HttpURLConnection) url.openConnection();
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(3000);
            connection.setReadTimeout(5000);
            connection.setInstanceFollowRedirects(false);
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("X-Yasrah-Event-Id", delivery.eventId().toString());
            connection.setRequestProperty("X-Yasrah-Event-Type", delivery.eventType());
            connection.setRequestProperty("X-Yasrah-Signature", "sha256=" +
                    hmacSha256(decrypt(delivery.encryptedSecret()), body));
            connection.setFixedLengthStreamingMode(body.length);
            try (var output = connection.getOutputStream()) {
                output.write(body);
            }
            status = connection.getResponseCode();
            success = status >= 200 && status < 300;
            if (!success)
                error = "Endpoint returned HTTP " + status;
            try (var responseBody = success ? connection.getInputStream() : connection.getErrorStream()) {
                if (responseBody != null && responseBody.readNBytes(1025).length > 1024) {
                    success = false;
                    error = "Endpoint response exceeded 1 KiB";
                }
            }
            connection.disconnect();
        } catch (Exception ex) {
            error = safeError(ex);
        }
        completeAttempt(tenantId, delivery, success, status, error);
    }

    private void completeAttempt(UUID tenantId, ClaimedDelivery delivery, boolean success, Integer httpStatus, String error) {
        int attempts = delivery.attempts() + 1;
        String nextStatus = success ? "DELIVERED" : attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING";
        long retrySeconds = Math.min(3600, 5L << Math.min(attempts - 1, 9));
        Instant nextAttemptAt = Instant.now().plusSeconds(retrySeconds);
        jdbc.update("""
                UPDATE webhook_deliveries
                SET attempts = attempts + 1, status = ?, last_http_status = ?, last_error = ?,
                    next_attempt_at = ?, delivered_at = ?, lease_token = NULL, lease_until = NULL
                WHERE id = ? AND tenant_id = ? AND lease_token = ?
                """, nextStatus, httpStatus, truncate(error, 500),
                java.sql.Timestamp.from(nextAttemptAt),
                success ? java.sql.Timestamp.from(Instant.now()) : null,
                delivery.id(), tenantId, delivery.leaseToken());
    }

    private String encrypt(String value) {
        try {
            byte[] nonce = new byte[12];
            RANDOM.nextBytes(nonce);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, masterKey(), new GCMParameterSpec(128, nonce));
            byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            byte[] result = new byte[nonce.length + encrypted.length];
            System.arraycopy(nonce, 0, result, 0, nonce.length);
            System.arraycopy(encrypted, 0, result, nonce.length, encrypted.length);
            return Base64.getEncoder().encodeToString(result);
        } catch (Exception ex) {
            throw new IllegalStateException("Unable to protect webhook secret", ex);
        }
    }

    private String decrypt(String value) {
        try {
            byte[] encrypted = Base64.getDecoder().decode(value);
            byte[] nonce = Arrays.copyOfRange(encrypted, 0, 12);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, masterKey(), new GCMParameterSpec(128, nonce));
            return new String(cipher.doFinal(Arrays.copyOfRange(encrypted, 12, encrypted.length)),
                    StandardCharsets.UTF_8);
        } catch (Exception ex) {
            throw new IllegalStateException("Unable to decrypt webhook signing secret; check app.secret-key", ex);
        }
    }

    private SecretKeySpec masterKey() throws Exception {
        byte[] key = MessageDigest.getInstance("SHA-256")
                .digest(properties.getSecretKey().getBytes(StandardCharsets.UTF_8));
        return new SecretKeySpec(key, "AES");
    }

    private String hmacSha256(String secret, byte[] body) throws Exception {
        var mac = javax.crypto.Mac.getInstance("HmacSHA256");
        mac.init(new javax.crypto.spec.SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(body));
    }

    private String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("Unable to hash event payload", ex);
        }
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException ex) {
            throw new BadRequestException("Event payload could not be serialized");
        }
    }

    private List<String> readStringList(String json) {
        try {
            return objectMapper.readValue(json, new TypeReference<>() {
            });
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Stored webhook event subscriptions are invalid", ex);
        }
    }

    private String safeError(Exception ex) {
        String message = ex.getMessage();
        if (message == null || message.isBlank())
            return ex.getClass().getSimpleName();
        return ex.getClass().getSimpleName() + ": " + message;
    }

    private String truncate(String value, int maxLength) {
        return value == null ? null : value.substring(0, Math.min(value.length(), maxLength));
    }

    private record EventRow(UUID id, String eventType, String payloadHash, Instant createdAt) {
    }

    private record WebhookRow(UUID id, String url, String eventTypes, String encryptedSecret) {
    }

    private record ClaimedDelivery(
            UUID id, UUID eventId, UUID webhookId, String eventType, String payload,
            String url, String encryptedSecret, int attempts, UUID leaseToken) {
    }
}
