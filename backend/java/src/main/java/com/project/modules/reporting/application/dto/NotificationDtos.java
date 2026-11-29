package com.project.modules.reporting.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public class NotificationDtos {

    public record DeviceRegisterRequest(
            @NotBlank String deviceId,
            @NotBlank @Pattern(regexp = "^(ios|android|web)$", message = "Platform must be ios, android, or web")
            String platform,
            String pushToken
    ) {}

    public record DeviceResponse(
            UUID id,
            UUID userId,
            String deviceId,
            String platform,
            boolean isActive,
            Instant createdAt,
            Instant lastSeenAt
    ) {}

    public record NotificationResponse(
            UUID id,
            String title,
            String body,
            String category,
            String entityType,
            String entityId,
            String deepLink,
            boolean isRead,
            Instant readAt,
            Instant createdAt
    ) {}

    public record NotificationListResponse(
            List<NotificationResponse> items,
            long total,
            long unreadCount
    ) {}
}
