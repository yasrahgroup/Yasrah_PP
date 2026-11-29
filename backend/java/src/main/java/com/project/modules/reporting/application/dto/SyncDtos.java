package com.project.modules.reporting.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public class SyncDtos {

    public record SyncPushOperation(
            @NotBlank String operationId,
            @NotBlank String operationType,
            @NotBlank String entityType,
            String entityId,
            Integer expectedVersion,
            Map<String, Object> payload
    ) {}

    public record SyncPushRequest(
            String deviceId,
            @NotEmpty @Valid List<SyncPushOperation> operations
    ) {}

    public record ConflictInfo(
            String entityType,
            String entityId,
            Integer expectedVersion,
            Integer currentVersion,
            Map<String, Object> serverRecord,
            String message
    ) {}

    public record SyncOperationResult(
            String operationId,
            String status,
            String entityType,
            String entityId,
            Integer newVersion,
            String message,
            ConflictInfo conflict,
            Map<String, Object> data
    ) {}

    public record SyncPushResponse(
            List<SyncOperationResult> results,
            Long serverCursor,
            Instant serverTime
    ) {}

    public record SyncChangeItem(
            Long cursorId,
            String entityType,
            String entityId,
            Integer version,
            String operation,
            Instant changedAt,
            Map<String, Object> record
    ) {}

    public record SyncPullResponse(
            Long cursor,
            Long nextCursor,
            boolean hasMore,
            List<SyncChangeItem> changes,
            Instant serverTime
    ) {}

    public record SyncStatusResponse(
            Long latestCursor,
            long unreadNotifications,
            List<SyncOperationSummary> recentOperations,
            Instant serverTime
    ) {}

    public record SyncOperationSummary(
            String operationId,
            String entityType,
            String entityId,
            String operationType,
            String status,
            Instant createdAt
    ) {}

    public record SyncResolveRequest(
            @NotBlank String operationId,
            @NotBlank @Pattern(regexp = "^(KEEP_SERVER|FORCE_CLIENT|RETRY)$")
            String resolution,
            Map<String, Object> mergedPayload
    ) {}
}
