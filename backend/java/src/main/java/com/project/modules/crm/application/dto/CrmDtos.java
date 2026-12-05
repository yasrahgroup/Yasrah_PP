package com.project.modules.crm.application.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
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
            @JsonProperty("trn_number") @JsonAlias("trnNumber") String trnNumber,
            String email,
            String phone,
            String address,
            @JsonProperty("credit_limit") @JsonAlias("creditLimit") BigDecimal creditLimit,
            @JsonProperty("payment_terms_days") @JsonAlias("paymentTermsDays") Integer paymentTermsDays,
            String notes
    ) {}

    public record CustomerProfileResponse(
            UUID id, String name, String code, String classification, String industry,
            String trnNumber, String email, String phone, String address,
            BigDecimal creditLimit, Integer paymentTermsDays, String notes,
            Instant createdAt, Integer version
    ) {}

    public record ContactCreateRequest(
            @NotBlank @JsonProperty("full_name") @JsonAlias("fullName") String fullName,
            String designation,
            String email,
            String phone,
            boolean primary
    ) {}

    public record LeadCreateRequest(
            @NotBlank @JsonProperty("company_name") @JsonAlias("companyName") String companyName,
            @NotBlank @JsonProperty("contact_name") @JsonAlias("contactName") String contactName,
            String email,
            String phone,
            String source,
            String classification,
            @JsonProperty("estimated_value") @JsonAlias("estimatedValue") BigDecimal estimatedValue,
            @JsonProperty("assigned_to") @JsonAlias("assignedTo") String assignedTo,
            String notes
    ) {}

    public record LeadStatusRequest(@NotBlank String status) {}

    public record EnquiryCreateRequest(
            @JsonProperty("customer_id") @JsonAlias("customerId") UUID customerId,
            @JsonProperty("lead_id") @JsonAlias("leadId") UUID leadId,
            @NotBlank String subject,
            String description,
            String priority,
            @JsonProperty("assigned_to") @JsonAlias("assignedTo") String assignedTo
    ) {}

    public record FollowUpCreateRequest(
            @JsonProperty("customer_id") @JsonAlias("customerId") UUID customerId,
            @JsonProperty("lead_id") @JsonAlias("leadId") UUID leadId,
            @JsonProperty("enquiry_id") @JsonAlias("enquiryId") UUID enquiryId,
            @NotBlank @JsonProperty("follow_up_type") @JsonAlias("followUpType") String followUpType,
            @NotNull @JsonProperty("scheduled_at") @JsonAlias("scheduledAt") Instant scheduledAt,
            String notes
    ) {}

    public record FollowUpCompleteRequest(String outcome) {}

    public record CommunicationCreateRequest(
            @JsonProperty("customer_id") @JsonAlias("customerId") UUID customerId,
            @JsonProperty("lead_id") @JsonAlias("leadId") UUID leadId,
            @NotBlank String channel,
            @NotBlank String direction,
            @NotBlank String subject,
            String summary
    ) {}

    public record DocumentCreateRequest(
            @NotBlank @JsonProperty("document_type") @JsonAlias("documentType") String documentType,
            @NotBlank String title,
            @NotBlank @JsonProperty("file_url") @JsonAlias("fileUrl") String fileUrl
    ) {}

    public record OpportunityCreateRequest(
            @JsonProperty("customer_id") @JsonAlias("customerId") UUID customerId,
            @JsonProperty("lead_id") @JsonAlias("leadId") UUID leadId,
            @NotBlank String name,
            String stage,
            BigDecimal probability,
            @JsonProperty("expected_value") @JsonAlias("expectedValue") BigDecimal expectedValue,
            @JsonProperty("expected_close_date") @JsonAlias("expectedCloseDate") java.time.LocalDate expectedCloseDate,
            @JsonProperty("owner_name") @JsonAlias("ownerName") String ownerName,
            @JsonProperty("project_id") @JsonAlias("projectId") UUID projectId,
            String notes
    ) {}

    public record OpportunityUpdateRequest(
            @NotBlank String name,
            @NotBlank String stage,
            BigDecimal probability,
            @JsonProperty("expected_value") @JsonAlias("expectedValue") BigDecimal expectedValue,
            @JsonProperty("expected_close_date") @JsonAlias("expectedCloseDate") java.time.LocalDate expectedCloseDate,
            @JsonProperty("owner_name") @JsonAlias("ownerName") String ownerName,
            @JsonProperty("project_id") @JsonAlias("projectId") UUID projectId,
            @JsonProperty("lost_reason") @JsonAlias("lostReason") String lostReason,
            String notes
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
