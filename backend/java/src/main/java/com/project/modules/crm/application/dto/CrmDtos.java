package com.project.modules.crm.application.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class CrmDtos {
    private CrmDtos() {}

    public record CustomerCreateRequest(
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

    public record ContactResponse(
            UUID id,
            UUID tenantId,
            UUID customerId,
            String fullName,
            String designation,
            String email,
            String phone,
            boolean primary,
            Instant createdAt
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

    public record LeadResponse(
            UUID id,
            UUID tenantId,
            String leadNo,
            String companyName,
            String contactName,
            String email,
            String phone,
            String source,
            String classification,
            String status,
            BigDecimal estimatedValue,
            String assignedTo,
            UUID convertedCustomerId,
            String notes,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record LeadStatusRequest(@NotBlank String status) {}

    public record LeadConvertRequest(
            @JsonProperty("create_opportunity") @JsonAlias("createOpportunity") Boolean createOpportunity,
            @JsonProperty("opportunity_name") @JsonAlias("opportunityName") String opportunityName,
            @JsonProperty("expected_close_date") @JsonAlias("expectedCloseDate") LocalDate expectedCloseDate,
            @JsonProperty("owner_name") @JsonAlias("ownerName") String ownerName
    ) {}

    public record EnquiryCreateRequest(
            @JsonProperty("customer_id") @JsonAlias("customerId") UUID customerId,
            @JsonProperty("lead_id") @JsonAlias("leadId") UUID leadId,
            @NotBlank String subject,
            String description,
            String priority,
            @JsonProperty("assigned_to") @JsonAlias("assignedTo") String assignedTo
    ) {}

    public record EnquiryResponse(
            UUID id,
            UUID tenantId,
            String enquiryNo,
            UUID customerId,
            UUID leadId,
            String subject,
            String description,
            String priority,
            String status,
            String assignedTo,
            Instant createdAt,
            Instant updatedAt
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

    public record FollowUpResponse(
            UUID id,
            UUID tenantId,
            UUID customerId,
            UUID leadId,
            UUID enquiryId,
            String followUpType,
            Instant scheduledAt,
            Instant completedAt,
            String status,
            String outcome,
            String notes,
            String createdBy,
            Instant createdAt
    ) {}

    public record CommunicationCreateRequest(
            @JsonProperty("customer_id") @JsonAlias("customerId") UUID customerId,
            @JsonProperty("lead_id") @JsonAlias("leadId") UUID leadId,
            @NotBlank String channel,
            @NotBlank String direction,
            @NotBlank String subject,
            String summary
    ) {}

    public record CommunicationResponse(
            UUID id,
            UUID tenantId,
            UUID customerId,
            UUID leadId,
            String channel,
            String direction,
            String subject,
            String summary,
            String loggedBy,
            Instant loggedAt
    ) {}

    public record DocumentCreateRequest(
            @NotBlank @JsonProperty("document_type") @JsonAlias("documentType") String documentType,
            @NotBlank String title,
            @NotBlank @JsonProperty("file_url") @JsonAlias("fileUrl") String fileUrl
    ) {}

    public record CrmDocumentResponse(
            UUID id,
            UUID tenantId,
            UUID customerId,
            String documentType,
            String title,
            String fileUrl,
            String uploadedBy,
            Instant uploadedAt
    ) {}

    public record OpportunityCreateRequest(
            @JsonProperty("customer_id") @JsonAlias("customerId") UUID customerId,
            @JsonProperty("lead_id") @JsonAlias("leadId") UUID leadId,
            @NotBlank String name,
            String stage,
            BigDecimal probability,
            @JsonProperty("expected_value") @JsonAlias("expectedValue") BigDecimal expectedValue,
            @JsonProperty("expected_close_date") @JsonAlias("expectedCloseDate") LocalDate expectedCloseDate,
            @JsonProperty("owner_name") @JsonAlias("ownerName") String ownerName,
            @JsonProperty("project_id") @JsonAlias("projectId") UUID projectId,
            String notes
    ) {}

    public record OpportunityUpdateRequest(
            @NotBlank String name,
            @NotBlank String stage,
            BigDecimal probability,
            @JsonProperty("expected_value") @JsonAlias("expectedValue") BigDecimal expectedValue,
            @JsonProperty("expected_close_date") @JsonAlias("expectedCloseDate") LocalDate expectedCloseDate,
            @JsonProperty("owner_name") @JsonAlias("ownerName") String ownerName,
            @JsonProperty("project_id") @JsonAlias("projectId") UUID projectId,
            @JsonProperty("lost_reason") @JsonAlias("lostReason") String lostReason,
            String notes
    ) {}

    public record OpportunityRevisionRequest(
            @NotBlank String name,
            String stage,
            BigDecimal probability,
            @JsonProperty("expected_value") @JsonAlias("expectedValue") BigDecimal expectedValue,
            @JsonProperty("expected_close_date") @JsonAlias("expectedCloseDate") LocalDate expectedCloseDate,
            @JsonProperty("owner_name") @JsonAlias("ownerName") String ownerName,
            @JsonProperty("project_id") @JsonAlias("projectId") UUID projectId,
            String notes
    ) {}

    public record OpportunityResponse(
            UUID id,
            UUID tenantId,
            String opportunityNo,
            UUID customerId,
            UUID leadId,
            String name,
            String stage,
            BigDecimal probability,
            BigDecimal expectedValue,
            LocalDate expectedCloseDate,
            String ownerName,
            UUID projectId,
            UUID convertedSalesOrderId,
            String lostReason,
            String notes,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record OpportunityConvertRequest(
            @JsonProperty("currency_code") @JsonAlias("currencyCode") String currencyCode,
            @JsonProperty("tax_percent") @JsonAlias("taxPercent") BigDecimal taxPercent,
            @JsonProperty("delivery_date") @JsonAlias("deliveryDate") LocalDate deliveryDate,
            String notes
    ) {}

    public record ConvertedSalesOrderSummary(
            UUID id,
            String salesOrderNo,
            UUID customerId,
            UUID projectId,
            String status,
            String currencyCode,
            BigDecimal subtotal,
            BigDecimal taxAmount,
            BigDecimal totalAmount,
            LocalDate deliveryDate,
            Instant createdAt
    ) {}

    public record OpportunityConversionResponse(
            OpportunityResponse opportunity,
            ConvertedSalesOrderSummary salesOrder
    ) {}

    public record CustomerHistoryResponse(
            CustomerProfileResponse customer,
            List<ContactResponse> contacts,
            List<EnquiryResponse> enquiries,
            List<FollowUpResponse> followUps,
            List<CommunicationResponse> communications,
            List<CrmDocumentResponse> documents
    ) {}
}
