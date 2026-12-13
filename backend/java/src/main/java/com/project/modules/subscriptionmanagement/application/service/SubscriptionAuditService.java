package com.project.modules.subscriptionmanagement.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.subscriptionmanagement.domain.model.SubscriptionAuditEventEntity;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionAuditEventRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Immutable audit trail for all commercial subscription, pricing, billing,
 * payment, gateway, tax, coupon, entitlement, and dunning mutations.
 * Automatically masks secret-bearing fields so raw keys/tokens never enter audit logs.
 */
@Service
public class SubscriptionAuditService {

    private static final Set<String> SENSITIVE_KEYS = Set.of(
            "secret", "api_key", "apikey", "webhook_secret", "password", "token", "cvv", "card_number", "pan"
    );

    private final SubscriptionAuditEventRepository auditRepository;
    private final ObjectMapper objectMapper;

    public SubscriptionAuditService(
            SubscriptionAuditEventRepository auditRepository,
            ObjectMapper objectMapper
    ) {
        this.auditRepository = auditRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public SubscriptionAuditEventEntity record(
            UUID tenantId,
            UUID actorId,
            String actorUsername,
            String actorRole,
            String operation,
            String entityType,
            String entityId,
            Object beforeState,
            Object afterState,
            String reason
    ) {
        SubscriptionAuditEventEntity ev = new SubscriptionAuditEventEntity();
        ev.setTenantId(tenantId);
        ev.setActorId(actorId);
        ev.setActorUsername(actorUsername != null && !actorUsername.isBlank() ? actorUsername : "system");
        ev.setActorRole(actorRole);
        ev.setOperation(operation);
        ev.setEntityType(entityType);
        ev.setEntityId(entityId);
        ev.setBeforeJson(serializeMasked(beforeState));
        ev.setAfterJson(serializeMasked(afterState));
        ev.setReason(reason);
        return auditRepository.save(ev);
    }

    @Transactional(readOnly = true)
    public List<SubscriptionAuditEventEntity> listRecent(UUID tenantId, String operation) {
        if (tenantId != null) {
            return auditRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
        }
        if (operation != null && !operation.isBlank()) {
            return auditRepository.findByOperationOrderByCreatedAtDesc(operation.trim().toUpperCase());
        }
        return auditRepository.findTop250ByOrderByCreatedAtDesc();
    }

    private String serializeMasked(Object value) {
        if (value == null) return null;
        try {
            Object sanitized = sanitizeObject(objectMapper.convertValue(value, Object.class));
            return objectMapper.writeValueAsString(sanitized);
        } catch (Exception ex) {
            return "{\"error\":\"unserializable_state\"}";
        }
    }

    @SuppressWarnings("unchecked")
    private Object sanitizeObject(Object node) {
        if (node instanceof Map<?, ?> map) {
            Map<String, Object> clean = new LinkedHashMap<>();
            for (Map.Entry<?, ?> entry : map.entrySet()) {
                String key = String.valueOf(entry.getKey());
                String lower = key.toLowerCase(Locale.ROOT);
                boolean sensitive = SENSITIVE_KEYS.stream().anyMatch(lower::contains);
                clean.put(key, sensitive ? "****MASKED****" : sanitizeObject(entry.getValue()));
            }
            return clean;
        }
        if (node instanceof List<?> list) {
            return list.stream().map(this::sanitizeObject).toList();
        }
        return node;
    }
}
