package com.project.modules.subscriptionmanagement.domain.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "subscription_notification_configs")
public class SubscriptionNotificationConfigEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "event_code", nullable = false, unique = true, length = 60)
    private String eventCode;

    @Column(nullable = false, length = 140)
    private String name;

    @Column(nullable = false)
    private boolean enabled = true;

    @Column(name = "recipient_rule", nullable = false, length = 60)
    private String recipientRule = "BILLING_CONTACT";

    @Column(name = "reminder_offset_days", nullable = false)
    private int reminderOffsetDays = 0;

    @Column(name = "subject_template", nullable = false, length = 255)
    private String subjectTemplate;

    @Column(name = "body_template", nullable = false, columnDefinition = "TEXT")
    private String bodyTemplate;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        updatedAt = Instant.now();
    }

    @PreUpdate
    void onUpdate() { updatedAt = Instant.now(); }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getEventCode() { return eventCode; }
    public void setEventCode(String eventCode) { this.eventCode = eventCode; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }
    public String getRecipientRule() { return recipientRule; }
    public void setRecipientRule(String recipientRule) { this.recipientRule = recipientRule; }
    public int getReminderOffsetDays() { return reminderOffsetDays; }
    public void setReminderOffsetDays(int reminderOffsetDays) { this.reminderOffsetDays = reminderOffsetDays; }
    public String getSubjectTemplate() { return subjectTemplate; }
    public void setSubjectTemplate(String subjectTemplate) { this.subjectTemplate = subjectTemplate; }
    public String getBodyTemplate() { return bodyTemplate; }
    public void setBodyTemplate(String bodyTemplate) { this.bodyTemplate = bodyTemplate; }
    public Instant getUpdatedAt() { return updatedAt; }
}
