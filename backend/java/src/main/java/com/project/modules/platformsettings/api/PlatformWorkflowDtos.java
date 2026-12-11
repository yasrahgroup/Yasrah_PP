package com.project.modules.platformsettings.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class PlatformWorkflowDtos {
    private PlatformWorkflowDtos() {}

    public record ApprovalStepInput(
            @NotNull @Positive Integer stepOrder,
            @NotBlank String stepName,
            String requiredRole,
            String requiredPermission,
            BigDecimal minAmount,
            BigDecimal maxAmount,
            boolean allowSelfApproval
    ) {}

    public record CreateApprovalWorkflowRequest(
            @NotBlank String workflowCode,
            @NotBlank String name,
            @NotBlank String moduleKey,
            @NotBlank String entityType,
            @NotEmpty @Valid List<ApprovalStepInput> steps
    ) {}

    public record ApprovalStepDto(
            UUID id,
            Integer stepOrder,
            String stepName,
            String requiredRole,
            String requiredPermission,
            BigDecimal minAmount,
            BigDecimal maxAmount,
            boolean allowSelfApproval
    ) {}

    public record ApprovalWorkflowDto(
            UUID id,
            String workflowCode,
            String name,
            String moduleKey,
            String entityType,
            boolean active,
            Instant createdAt,
            List<ApprovalStepDto> steps
    ) {}

    public record SubmitApprovalRequest(
            @NotBlank String workflowCode,
            @NotBlank String entityType,
            @NotNull UUID entityId,
            BigDecimal amount,
            String payloadSummary
    ) {}

    public record DecideApprovalRequest(
            @NotBlank String decision,
            String comment
    ) {}

    public record ApprovalRequestDto(
            UUID id,
            UUID workflowId,
            String entityType,
            UUID entityId,
            Integer currentStepOrder,
            String status,
            UUID requestedByUserId,
            String requestedByUsername,
            BigDecimal amount,
            String payloadSummary,
            UUID lastDecisionByUserId,
            String lastDecisionByUsername,
            String lastDecisionComment,
            Instant decidedAt,
            Long version,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record ApprovalRequestDecidedEvent(
            UUID tenantId,
            UUID requestId,
            UUID workflowId,
            String entityType,
            UUID entityId,
            String status,
            UUID decidedByUserId,
            String decidedByUsername,
            Instant decidedAt
    ) {}

    public record DocumentUploadCommand(
            @NotBlank String entityType,
            @NotNull UUID entityId,
            @NotBlank String fileName,
            @NotBlank String contentType,
            byte[] content,
            UUID uploadedByUserId,
            String uploadedByUsername
    ) {}

    public record DocumentBase64UploadRequest(
            @NotBlank String entityType,
            @NotNull UUID entityId,
            @NotBlank String fileName,
            @NotBlank String contentType,
            @NotBlank String contentBase64
    ) {}

    public record DocumentAttachmentDto(
            UUID id,
            String entityType,
            UUID entityId,
            String fileName,
            String contentType,
            long fileSizeBytes,
            String storageKey,
            String checksumSha256,
            UUID uploadedByUserId,
            String uploadedByUsername,
            Instant createdAt
    ) {}

    public record DocumentContentDto(
            DocumentAttachmentDto metadata,
            byte[] content
    ) {}
}
