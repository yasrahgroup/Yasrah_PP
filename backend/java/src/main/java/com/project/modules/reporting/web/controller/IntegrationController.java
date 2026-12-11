package com.project.modules.reporting.web.controller;

import com.project.modules.reporting.application.dto.IntegrationDtos.*;
import com.project.modules.reporting.application.service.WebhookService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/integrations")
public class IntegrationController {
    private final WebhookService webhookService;

    public IntegrationController(WebhookService webhookService) {
        this.webhookService = webhookService;
    }

    @PostMapping("/webhooks")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'COMPANY.ADMIN')")
    public WebhookResponse createWebhook(@Valid @RequestBody WebhookCreateRequest request) {
        return webhookService.createWebhook(request);
    }

    @GetMapping("/webhooks")
    @PreAuthorize("@authz.hasPermission(authentication, 'COMPANY.ADMIN')")
    public List<WebhookResponse> listWebhooks() {
        return webhookService.listWebhooks();
    }

    @DeleteMapping("/webhooks/{webhookId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.hasPermission(authentication, 'COMPANY.ADMIN')")
    public void disableWebhook(@PathVariable UUID webhookId) {
        webhookService.disableWebhook(webhookId);
    }

    @PostMapping("/events")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @PreAuthorize("@authz.hasPermission(authentication, 'COMPANY.ADMIN')")
    public EventPublishResponse publishEvent(
            @RequestHeader(name = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody EventPublishRequest request
    ) {
        return webhookService.publishEvent(idempotencyKey, request);
    }

    @GetMapping("/events/{eventId}/deliveries")
    @PreAuthorize("@authz.hasPermission(authentication, 'COMPANY.ADMIN')")
    public List<DeliveryResponse> getDeliveries(@PathVariable UUID eventId) {
        return webhookService.getDeliveries(eventId);
    }
}
