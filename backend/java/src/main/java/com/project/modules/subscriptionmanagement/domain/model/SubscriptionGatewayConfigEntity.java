package com.project.modules.subscriptionmanagement.domain.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "subscription_gateway_configs")
public class SubscriptionGatewayConfigEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(nullable = false, unique = true, length = 40)
    private String provider;

    @Column(name = "display_name", nullable = false, length = 120)
    private String displayName;

    @Column(nullable = false, length = 20)
    private String mode = "SANDBOX";

    @Column(nullable = false)
    private boolean enabled = false;

    @Column(name = "supported_currencies_json", nullable = false, columnDefinition = "TEXT")
    private String supportedCurrenciesJson = "[\"AED\",\"USD\"]";

    @Column(name = "supported_intervals_json", nullable = false, columnDefinition = "TEXT")
    private String supportedIntervalsJson = "[\"MONTHLY\",\"QUARTERLY\",\"ANNUAL\"]";

    @Column(name = "public_key_hint", length = 80)
    private String publicKeyHint;

    @Column(name = "secret_env_var", length = 120)
    private String secretEnvVar;

    @Column(name = "webhook_secret_env_var", length = 120)
    private String webhookSecretEnvVar;

    @Column(name = "webhook_endpoint_path", length = 200)
    private String webhookEndpointPath;

    @Column(name = "last_tested_at")
    private Instant lastTestedAt;

    @Column(name = "last_test_status", length = 30)
    private String lastTestStatus;

    @Column(name = "config_metadata_json", nullable = false, columnDefinition = "TEXT")
    private String configMetadataJson = "{}";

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
    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }
    public String getDisplayName() { return displayName; }
    public void setDisplayName(String displayName) { this.displayName = displayName; }
    public String getMode() { return mode; }
    public void setMode(String mode) { this.mode = mode; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }
    public String getSupportedCurrenciesJson() { return supportedCurrenciesJson; }
    public void setSupportedCurrenciesJson(String supportedCurrenciesJson) { this.supportedCurrenciesJson = supportedCurrenciesJson; }
    public String getSupportedIntervalsJson() { return supportedIntervalsJson; }
    public void setSupportedIntervalsJson(String supportedIntervalsJson) { this.supportedIntervalsJson = supportedIntervalsJson; }
    public String getPublicKeyHint() { return publicKeyHint; }
    public void setPublicKeyHint(String publicKeyHint) { this.publicKeyHint = publicKeyHint; }
    public String getSecretEnvVar() { return secretEnvVar; }
    public void setSecretEnvVar(String secretEnvVar) { this.secretEnvVar = secretEnvVar; }
    public String getWebhookSecretEnvVar() { return webhookSecretEnvVar; }
    public void setWebhookSecretEnvVar(String webhookSecretEnvVar) { this.webhookSecretEnvVar = webhookSecretEnvVar; }
    public String getWebhookEndpointPath() { return webhookEndpointPath; }
    public void setWebhookEndpointPath(String webhookEndpointPath) { this.webhookEndpointPath = webhookEndpointPath; }
    public Instant getLastTestedAt() { return lastTestedAt; }
    public void setLastTestedAt(Instant lastTestedAt) { this.lastTestedAt = lastTestedAt; }
    public String getLastTestStatus() { return lastTestStatus; }
    public void setLastTestStatus(String lastTestStatus) { this.lastTestStatus = lastTestStatus; }
    public String getConfigMetadataJson() { return configMetadataJson; }
    public void setConfigMetadataJson(String configMetadataJson) { this.configMetadataJson = configMetadataJson; }
    public Instant getUpdatedAt() { return updatedAt; }
}
