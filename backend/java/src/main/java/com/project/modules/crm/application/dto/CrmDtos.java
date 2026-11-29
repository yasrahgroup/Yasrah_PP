package com.project.modules.crm.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class CrmDtos {
    private CrmDtos() {}

    public record CustomerUpdateRequest(
            @NotBlank String name,
            String code,
            String classification,
            String industry,
            String trnNumber,
            String email,
            String phone,
            String address,
            BigDecimal creditLimit,
            Integer paymentTermsDays,
            String notes
    ) {}

    public record CustomerProfileResponse(
            UUID id, String name, String code, String classification, String industry,
            String trnNumber, String email, String phone, String address,
            BigDecimal creditLimit, Integer paymentTermsDays, String notes,
            Instant createdAt, Integer version
    ) {}

    public record ContactCreateRequest(
            @NotBlank String fullName, String designation, String email, String phone, boolean primary
    ) {}

    public record LeadCreateRequest(
            @NotBlank String companyName, @NotBlank String contactName,
            String email, String phone, String source, String classification,
            BigDecimal estimatedValue, String assignedTo, String notes
    ) {}

    public record LeadStatusRequest(@NotBlank String status) {}

    public record EnquiryCreateRequest(
            UUID customerId, UUID leadId, @NotBlank String subject,
            String description, String priority, String assignedTo
    ) {}

    public record FollowUpCreateRequest(
            UUID customerId, UUID leadId, UUID enquiryId,
            @NotBlank String followUpType, @NotNull Instant scheduledAt, String notes
    ) {}

    public record FollowUpCompleteRequest(String outcome) {}

    public record CommunicationCreateRequest(
            UUID customerId, UUID leadId, @NotBlank String channel,
            @NotBlank String direction, @NotBlank String subject, String summary
    ) {}

    public record DocumentCreateRequest(
            @NotBlank String documentType, @NotBlank String title, @NotBlank String fileUrl
    ) {}

    public record CustomerHistoryResponse(
            CustomerProfileResponse customer,
            List<?> contacts,
            List<?> enquiries,
            List<?> followUps,
            List<?> communications,
            List<?> documents
    ) {}
}
