package com.project.modules.subscriptionmanagement.application.service;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionBillingProfileEntity;
import com.project.modules.subscriptionmanagement.domain.model.SubscriptionNotificationConfigEntity;
import com.project.modules.subscriptionmanagement.domain.model.SubscriptionNotificationLogEntity;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionBillingProfileRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionNotificationConfigRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionNotificationLogRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Configurable billing & lifecycle notification engine with idempotent deduplication
 * keys and full delivery log tracking + manual retry support.
 */
@Service
public class SubscriptionNotificationService {

    private final SubscriptionNotificationConfigRepository configRepository;
    private final SubscriptionNotificationLogRepository logRepository;
    private final SubscriptionBillingProfileRepository billingProfileRepository;
    private final SubscriptionAuditService auditService;

    public SubscriptionNotificationService(
            SubscriptionNotificationConfigRepository configRepository,
            SubscriptionNotificationLogRepository logRepository,
            SubscriptionBillingProfileRepository billingProfileRepository,
            SubscriptionAuditService auditService
    ) {
        this.configRepository = configRepository;
        this.logRepository = logRepository;
        this.billingProfileRepository = billingProfileRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<SubscriptionNotificationConfigEntity> listConfigs() {
        return configRepository.findAllByOrderByEventCodeAsc();
    }

    @Transactional
    public SubscriptionNotificationConfigEntity updateConfig(
            String eventCode, boolean enabled, String recipientRule, int reminderOffsetDays,
            String subjectTemplate, String bodyTemplate, UUID actorId, String actorUsername
    ) {
        SubscriptionNotificationConfigEntity cfg = configRepository.findByEventCode(eventCode.trim().toUpperCase())
                .orElseThrow(() -> new IllegalArgumentException("Unknown notification event: " + eventCode));
        cfg.setEnabled(enabled);
        if (recipientRule != null && !recipientRule.isBlank()) cfg.setRecipientRule(recipientRule.trim().toUpperCase());
        cfg.setReminderOffsetDays(Math.max(0, reminderOffsetDays));
        if (subjectTemplate != null && !subjectTemplate.isBlank()) cfg.setSubjectTemplate(subjectTemplate);
        if (bodyTemplate != null && !bodyTemplate.isBlank()) cfg.setBodyTemplate(bodyTemplate);
        SubscriptionNotificationConfigEntity saved = configRepository.save(cfg);
        auditService.record(null, actorId, actorUsername, "PLATFORM_ADMIN",
                "NOTIFICATION_CONFIG_UPDATED", "SUBSCRIPTION_NOTIFICATION_CONFIG", saved.getEventCode(),
                null, Map.of("enabled", saved.isEnabled(), "offset_days", saved.getReminderOffsetDays()),
                "Updated notification rule");
        return saved;
    }

    @Transactional
    public SubscriptionNotificationLogEntity dispatch(
            UUID tenantId, String eventCode, String dedupKey, Map<String, String> variables
    ) {
        SubscriptionNotificationConfigEntity cfg = configRepository.findByEventCode(eventCode).orElse(null);
        if (cfg == null || !cfg.isEnabled()) return null;

        if (dedupKey != null && !dedupKey.isBlank()) {
            var existing = logRepository.findByTenantIdAndDedupKey(tenantId, dedupKey);
            if (existing.isPresent()) return existing.get();
        }

        String recipient = billingProfileRepository.findByTenantId(tenantId)
                .map(SubscriptionBillingProfileEntity::getBillingEmail)
                .orElse("billing@" + tenantId + ".local");
        String subject = renderTemplate(cfg.getSubjectTemplate(), variables);

        SubscriptionNotificationLogEntity log = new SubscriptionNotificationLogEntity();
        log.setTenantId(tenantId);
        log.setEventCode(cfg.getEventCode());
        log.setDedupKey(dedupKey != null && !dedupKey.isBlank() ? dedupKey : eventCode + ":" + UUID.randomUUID());
        log.setRecipientEmail(recipient);
        log.setSubject(subject);
        log.setStatus("SENT");
        log.setAttemptCount(1);
        return logRepository.save(log);
    }

    @Transactional
    public SubscriptionNotificationLogEntity retryDelivery(UUID logId) {
        SubscriptionNotificationLogEntity log = logRepository.findById(logId)
                .orElseThrow(() -> new IllegalArgumentException("Notification log not found"));
        log.setAttemptCount(log.getAttemptCount() + 1);
        log.setStatus("RETRIED");
        log.setErrorMessage(null);
        return logRepository.save(log);
    }

    @Transactional(readOnly = true)
    public List<SubscriptionNotificationLogEntity> listLogs(UUID tenantId) {
        return tenantId != null
                ? logRepository.findByTenantIdOrderByCreatedAtDesc(tenantId)
                : logRepository.findAllByOrderByCreatedAtDesc();
    }

    private String renderTemplate(String template, Map<String, String> variables) {
        if (template == null) return "";
        String rendered = template;
        if (variables != null) {
            for (Map.Entry<String, String> e : variables.entrySet()) {
                rendered = rendered.replace("{{" + e.getKey() + "}}", e.getValue() != null ? e.getValue() : "");
            }
        }
        return rendered;
    }
}
