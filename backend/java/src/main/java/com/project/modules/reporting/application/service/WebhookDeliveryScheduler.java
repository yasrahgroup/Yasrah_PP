package com.project.modules.reporting.application.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class WebhookDeliveryScheduler {
    private final WebhookService webhookService;

    public WebhookDeliveryScheduler(WebhookService webhookService) {
        this.webhookService = webhookService;
    }

    @Scheduled(fixedDelayString = "${app.webhook-poll-delay-ms:5000}")
    public void deliverDueEvents() {
        webhookService.dispatchDueDeliveries();
    }
}
