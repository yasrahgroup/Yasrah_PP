package com.project.modules.reporting.application.dto;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class IntegrationDtos {
    private IntegrationDtos() {}

    public record WebhookCreateRequest(
            @NotBlank @Size(max = 2048) String url,
            @NotEmpty @Size(max = 50) List<@NotBlank @Size(max = 120)
                    @Pattern(regexp = "(\\*|[a-z][a-z0-9_.-]{0,119})") String> eventTypes
    ) {}

    public record WebhookResponse(
            UUID id,
            String url,
            List<String> eventTypes,
            boolean enabled,
            Instant createdAt,
            String signingSecret
    ) {}

    public record EventPublishRequest(
            @NotBlank @Size(max = 120) @Pattern(regexp = "[a-z][a-z0-9_.-]{0,119}") String eventType,
            @NotNull JsonNode payload
    ) {}

    public record EventPublishResponse(UUID eventId, int deliveryCount, Instant createdAt) {}

    public record DeliveryResponse(
            UUID webhookId,
            String url,
            String status,
            int attempts,
            Integer lastHttpStatus,
            String lastError,
            Instant deliveredAt
    ) {}
}
