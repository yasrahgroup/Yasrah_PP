package com.project;

import com.project.modules.platformsettings.config.AppProperties;
import com.project.modules.platformsettings.domain.exception.BadRequestException;
import com.project.modules.reporting.internal.WebhookUrlPolicy;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertThrows;

class WebhookUrlPolicyTest {
    @Test
    void requiresExactConfiguredPublicHttpsDestination() {
        AppProperties properties = new AppProperties();
        properties.setWebhookAllowedHosts(List.of("hooks.example.com"));
        WebhookUrlPolicy policy = new WebhookUrlPolicy(properties);

        assertThrows(BadRequestException.class, () -> policy.validate("http://hooks.example.com/callback"));
        assertThrows(BadRequestException.class, () -> policy.validate("https://other.example.com/callback"));
        assertThrows(BadRequestException.class, () -> policy.validate("https://127.0.0.1/callback"));
        assertThrows(BadRequestException.class, () -> policy.validate("https://hooks.example.com/callback?token=secret"));
    }

    @Test
    void failsClosedWhenNoDestinationAllowlistIsConfigured() {
        WebhookUrlPolicy policy = new WebhookUrlPolicy(new AppProperties());

        assertThrows(BadRequestException.class, () -> policy.validate("https://hooks.example.com/callback"));
    }
}
