package com.project.modules.crm.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.crm.api.OpportunitySalesOrderPort;
import com.project.modules.crm.api.OpportunitySalesOrderPort.CreatedSalesOrder;
import com.project.modules.crm.application.dto.CrmDtos.*;
import com.project.modules.crm.domain.model.*;
import com.project.modules.crm.infrastructure.repository.*;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.reporting.api.OutboxPublisher;
import com.project.modules.reporting.api.SyncChangePublisher;
import com.project.modules.tenancy.api.TenantContext;
import org.slf4j.MDC;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class CrmService {

    private final CustomerRepository customerRepo;
    private final CustomerContactRepository contactRepo;
    private final CrmLeadRepository leadRepo;
    private final CrmEnquiryRepository enquiryRepo;
    private final CrmFollowUpRepository followUpRepo;
    private final CrmCommunicationRepository commRepo;
    private final CrmDocumentRepository docRepo;
    private final CrmOpportunityRepository opportunityRepo;
    private final OpportunitySalesOrderPort salesOrderPort;
    private final OutboxPublisher outboxPublisher;
    private final ObjectMapper objectMapper;
    private final com.project.modules.subscriptionmanagement.api.EntitlementPort entitlementPort;
    private final SyncChangePublisher syncChangePublisher;
    private final CrmSupportTicketRepository ticketRepo;

    public CrmService(
            CustomerRepository customerRepo,
            CustomerContactRepository contactRepo,
            CrmLeadRepository leadRepo,
            CrmEnquiryRepository enquiryRepo,
            CrmFollowUpRepository followUpRepo,
            CrmCommunicationRepository commRepo,
            CrmDocumentRepository docRepo,
            CrmOpportunityRepository opportunityRepo
    ) {
        this(customerRepo, contactRepo, leadRepo, enquiryRepo, followUpRepo, commRepo, docRepo, opportunityRepo,
                null, null, new ObjectMapper(), null, null, null);
    }

    @Autowired
    public CrmService(
            CustomerRepository customerRepo,
            CustomerContactRepository contactRepo,
            CrmLeadRepository leadRepo,
            CrmEnquiryRepository enquiryRepo,
            CrmFollowUpRepository followUpRepo,
            CrmCommunicationRepository commRepo,
            CrmDocumentRepository docRepo,
            CrmOpportunityRepository opportunityRepo,
            ObjectProvider<OpportunitySalesOrderPort> salesOrderPortProvider,
            ObjectProvider<OutboxPublisher> outboxPublisherProvider,
            ObjectProvider<ObjectMapper> objectMapperProvider,
            ObjectProvider<com.project.modules.subscriptionmanagement.api.EntitlementPort> entitlementPortProvider,
            ObjectProvider<SyncChangePublisher> syncChangePublisherProvider,
            ObjectProvider<CrmSupportTicketRepository> ticketRepoProvider
    ) {
        this(
                customerRepo,
                contactRepo,
                leadRepo,
                enquiryRepo,
                followUpRepo,
                commRepo,
                docRepo,
                opportunityRepo,
                salesOrderPortProvider != null ? salesOrderPortProvider.getIfAvailable() : null,
                outboxPublisherProvider != null ? outboxPublisherProvider.getIfAvailable() : null,
                objectMapperProvider != null && objectMapperProvider.getIfAvailable() != null
                        ? objectMapperProvider.getIfAvailable()
                        : new ObjectMapper(),
                entitlementPortProvider != null ? entitlementPortProvider.getIfAvailable() : null,
                syncChangePublisherProvider != null ? syncChangePublisherProvider.getIfAvailable() : null,
                ticketRepoProvider != null ? ticketRepoProvider.getIfAvailable() : null
        );
    }

    public CrmService(
            CustomerRepository customerRepo,
            CustomerContactRepository contactRepo,
            CrmLeadRepository leadRepo,
            CrmEnquiryRepository enquiryRepo,
            CrmFollowUpRepository followUpRepo,
            CrmCommunicationRepository commRepo,
            CrmDocumentRepository docRepo,
            CrmOpportunityRepository opportunityRepo,
            OpportunitySalesOrderPort salesOrderPort,
            OutboxPublisher outboxPublisher,
            ObjectMapper objectMapper
    ) {
        this(customerRepo, contactRepo, leadRepo, enquiryRepo, followUpRepo, commRepo, docRepo, opportunityRepo,
                salesOrderPort, outboxPublisher, objectMapper, null, null, null);
    }

    public CrmService(
            CustomerRepository customerRepo,
            CustomerContactRepository contactRepo,
            CrmLeadRepository leadRepo,
            CrmEnquiryRepository enquiryRepo,
            CrmFollowUpRepository followUpRepo,
            CrmCommunicationRepository commRepo,
            CrmDocumentRepository docRepo,
            CrmOpportunityRepository opportunityRepo,
            OpportunitySalesOrderPort salesOrderPort,
            OutboxPublisher outboxPublisher,
            ObjectMapper objectMapper,
            com.project.modules.subscriptionmanagement.api.EntitlementPort entitlementPort
    ) {
        this(customerRepo, contactRepo, leadRepo, enquiryRepo, followUpRepo, commRepo, docRepo, opportunityRepo,
                salesOrderPort, outboxPublisher, objectMapper, entitlementPort, null, null);
    }

    public CrmService(
            CustomerRepository customerRepo,
            CustomerContactRepository contactRepo,
            CrmLeadRepository leadRepo,
            CrmEnquiryRepository enquiryRepo,
            CrmFollowUpRepository followUpRepo,
            CrmCommunicationRepository commRepo,
            CrmDocumentRepository docRepo,
            CrmOpportunityRepository opportunityRepo,
            OpportunitySalesOrderPort salesOrderPort,
            OutboxPublisher outboxPublisher,
            ObjectMapper objectMapper,
            com.project.modules.subscriptionmanagement.api.EntitlementPort entitlementPort,
            SyncChangePublisher syncChangePublisher
    ) {
        this(customerRepo, contactRepo, leadRepo, enquiryRepo, followUpRepo, commRepo, docRepo, opportunityRepo,
                salesOrderPort, outboxPublisher, objectMapper, entitlementPort, syncChangePublisher, null);
    }

    public CrmService(
            CustomerRepository customerRepo,
            CustomerContactRepository contactRepo,
            CrmLeadRepository leadRepo,
            CrmEnquiryRepository enquiryRepo,
            CrmFollowUpRepository followUpRepo,
            CrmCommunicationRepository commRepo,
            CrmDocumentRepository docRepo,
            CrmOpportunityRepository opportunityRepo,
            OpportunitySalesOrderPort salesOrderPort,
            OutboxPublisher outboxPublisher,
            ObjectMapper objectMapper,
            com.project.modules.subscriptionmanagement.api.EntitlementPort entitlementPort,
            CrmSupportTicketRepository ticketRepo
    ) {
        this(customerRepo, contactRepo, leadRepo, enquiryRepo, followUpRepo, commRepo, docRepo, opportunityRepo,
                salesOrderPort, outboxPublisher, objectMapper, entitlementPort, null, ticketRepo);
    }

    public CrmService(
            CustomerRepository customerRepo,
            CustomerContactRepository contactRepo,
            CrmLeadRepository leadRepo,
            CrmEnquiryRepository enquiryRepo,
            CrmFollowUpRepository followUpRepo,
            CrmCommunicationRepository commRepo,
            CrmDocumentRepository docRepo,
            CrmOpportunityRepository opportunityRepo,
            OpportunitySalesOrderPort salesOrderPort,
            OutboxPublisher outboxPublisher,
            ObjectMapper objectMapper,
            com.project.modules.subscriptionmanagement.api.EntitlementPort entitlementPort,
            SyncChangePublisher syncChangePublisher,
            CrmSupportTicketRepository ticketRepo
    ) {
        this.customerRepo = customerRepo;
        this.contactRepo = contactRepo;
        this.leadRepo = leadRepo;
        this.enquiryRepo = enquiryRepo;
        this.followUpRepo = followUpRepo;
        this.commRepo = commRepo;
        this.docRepo = docRepo;
        this.opportunityRepo = opportunityRepo;
        this.salesOrderPort = salesOrderPort;
        this.outboxPublisher = outboxPublisher;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.entitlementPort = entitlementPort;
        this.syncChangePublisher = syncChangePublisher;
        this.ticketRepo = ticketRepo;
    }

    private void consumeQuota(UUID tenantId, String quotaCode, String idempotencyKey, String resourceType) {
        if (entitlementPort != null) {
            entitlementPort.consumeQuota(tenantId, quotaCode, idempotencyKey, resourceType);
        }
    }

    private String currentActor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null ? auth.getName() : "system";
    }

    private String nextNo(String prefix) {
        return prefix + "-" + Long.toString(System.currentTimeMillis(), 36).toUpperCase();
    }

    @Transactional
    public CustomerProfileResponse createCustomer(CustomerCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (req.code() != null && !req.code().isBlank()
                && customerRepo.findByTenantIdAndCode(tenantId, req.code().trim()).isPresent()) {
            throw new ConflictException("Customer code already exists");
        }
        String code = (req.code() != null && !req.code().isBlank()) ? req.code().trim() : null;
        consumeQuota(tenantId, "CRM_CUSTOMERS",
                "crm-customer:" + (code != null ? code : req.name()),
                "CRM_CUSTOMER");
        CustomerEntity c = new CustomerEntity();
        c.setTenantId(tenantId);
        c.setName(req.name().trim());
        c.setCode(code);
        if (req.classification() != null) c.setClassification(req.classification());
        c.setIndustry(req.industry());
        c.setTrnNumber(req.trnNumber());
        c.setEmail(req.email());
        c.setPhone(req.phone());
        c.setAddress(req.address());
        if (req.creditLimit() != null) c.setCreditLimit(req.creditLimit());
        if (req.paymentTermsDays() != null) c.setPaymentTermsDays(req.paymentTermsDays());
        c.setNotes(req.notes());
        CustomerEntity saved = customerRepo.saveAndFlush(c);
        if (syncChangePublisher != null) {
            syncChangePublisher.publishUpsert("customer", saved.getId().toString(), saved.getVersion());
        }
        return toProfile(saved);
    }

    public CustomerProfileResponse getCustomerProfile(UUID customerId) {
        UUID tenantId = TenantContext.currentOrDefault();
        CustomerEntity c = customerRepo.findByIdAndTenantId(customerId, tenantId)
                .filter(x -> x.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        return toProfile(c);
    }

    @Transactional
    public void deleteCustomer(UUID customerId) {
        UUID tenantId = TenantContext.currentOrDefault();
        CustomerEntity c = customerRepo.findByIdAndTenantId(customerId, tenantId)
                .filter(x -> x.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        c.setDeletedAt(Instant.now());
        CustomerEntity saved = customerRepo.saveAndFlush(c);
        if (syncChangePublisher != null) {
            syncChangePublisher.publishDelete("customer", saved.getId().toString(), saved.getVersion());
        }
    }

    @Transactional
    public CustomerProfileResponse updateCustomer(UUID customerId, CustomerUpdateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        CustomerEntity c = customerRepo.findByIdAndTenantId(customerId, tenantId)
                .filter(x -> x.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        c.setName(req.name());
        if (req.code() != null) c.setCode(req.code());
        if (req.classification() != null) c.setClassification(req.classification());
        c.setIndustry(req.industry());
        c.setTrnNumber(req.trnNumber());
        c.setEmail(req.email());
        c.setPhone(req.phone());
        c.setAddress(req.address());
        if (req.creditLimit() != null) c.setCreditLimit(req.creditLimit());
        if (req.paymentTermsDays() != null) c.setPaymentTermsDays(req.paymentTermsDays());
        c.setNotes(req.notes());
        CustomerEntity saved = customerRepo.saveAndFlush(c);
        if (syncChangePublisher != null) {
            syncChangePublisher.publishUpsert("customer", saved.getId().toString(), saved.getVersion());
        }
        return toProfile(saved);
    }

    public CustomerProfileResponse toProfile(CustomerEntity c) {
        return new CustomerProfileResponse(
                c.getId(), c.getName(), c.getCode(), c.getClassification(), c.getIndustry(),
                c.getTrnNumber(), c.getEmail(), c.getPhone(), c.getAddress(),
                c.getCreditLimit(), c.getPaymentTermsDays(), c.getNotes(),
                c.getCreatedAt(), c.getVersion()
        );
    }

    public List<CustomerProfileResponse> listCustomerProfiles(String search) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<CustomerEntity> list = (search != null && !search.isBlank())
                ? customerRepo.findByTenantIdAndDeletedAtIsNullAndNameContainingIgnoreCaseOrderByNameAsc(tenantId, search.trim())
                : customerRepo.findByTenantIdAndDeletedAtIsNullOrderByNameAsc(tenantId);
        return list.stream().map(this::toProfile).toList();
    }

    public CustomerHistoryResponse getCustomerHistory(UUID customerId) {
        UUID tenantId = TenantContext.currentOrDefault();
        CustomerEntity c = customerRepo.findByIdAndTenantId(customerId, tenantId)
                .filter(x -> x.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        return new CustomerHistoryResponse(
                toProfile(c),
                contactRepo.findByTenantIdAndCustomerIdOrderByPrimaryDescFullNameAsc(tenantId, customerId).stream().map(this::toContactResponse).toList(),
                enquiryRepo.findByTenantIdAndCustomerIdOrderByCreatedAtDesc(tenantId, customerId).stream().map(this::toEnquiryResponse).toList(),
                followUpRepo.findByTenantIdAndCustomerIdOrderByScheduledAtDesc(tenantId, customerId).stream().map(this::toFollowUpResponse).toList(),
                commRepo.findByTenantIdAndCustomerIdOrderByLoggedAtDesc(tenantId, customerId).stream().map(this::toCommunicationResponse).toList(),
                docRepo.findByTenantIdAndCustomerIdOrderByUploadedAtDesc(tenantId, customerId).stream().map(this::toDocumentResponse).toList()
        );
    }

    @Transactional
    public ContactResponse addContact(UUID customerId, ContactCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        customerRepo.findByIdAndTenantId(customerId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        CustomerContactEntity contact = new CustomerContactEntity();
        contact.setTenantId(tenantId);
        contact.setCustomerId(customerId);
        contact.setFullName(req.fullName());
        contact.setDesignation(req.designation());
        contact.setEmail(req.email());
        contact.setPhone(req.phone());
        contact.setPrimary(req.primary());
        return toContactResponse(contactRepo.save(contact));
    }

    @Transactional
    public void deleteContact(UUID contactId) {
        UUID tenantId = TenantContext.currentOrDefault();
        CustomerContactEntity c = contactRepo.findByIdAndTenantId(contactId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Contact not found"));
        contactRepo.delete(c);
    }

    public List<LeadResponse> listLeads(String status) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<CrmLeadEntity> list = (status != null && !status.isBlank())
                ? leadRepo.findByTenantIdAndStatusOrderByCreatedAtDesc(tenantId, status)
                : leadRepo.findByTenantIdOrderByCreatedAtDesc(tenantId);
        return list.stream().map(this::toLeadResponse).toList();
    }

    @Transactional
    public LeadResponse createLead(LeadCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (req.email() != null && !req.email().isBlank()) {
            String normalizedEmail = req.email().trim();
            boolean duplicateActive = leadRepo.findByTenantIdOrderByCreatedAtDesc(tenantId).stream()
                    .anyMatch(existing -> existing.getEmail() != null
                            && existing.getEmail().trim().equalsIgnoreCase(normalizedEmail)
                            && !"LOST".equalsIgnoreCase(existing.getStatus()));
            if (duplicateActive) {
                throw new ConflictException("An active lead with email '" + normalizedEmail + "' already exists");
            }
        }
        CrmLeadEntity lead = new CrmLeadEntity();
        lead.setTenantId(tenantId);
        lead.setLeadNo(nextNo("LD"));
        consumeQuota(tenantId, "CRM_LEADS", "crm-lead:" + lead.getLeadNo(), "CRM_LEAD");
        lead.setCompanyName(req.companyName());
        lead.setContactName(req.contactName());
        lead.setEmail(req.email());
        lead.setPhone(req.phone());
        lead.setSource(req.source() != null ? req.source() : "DIRECT");
        lead.setClassification(req.classification() != null ? req.classification() : "COMMERCIAL");
        lead.setEstimatedValue(req.estimatedValue() != null ? req.estimatedValue() : BigDecimal.ZERO);
        lead.setAssignedTo(req.assignedTo());
        lead.setNotes(req.notes());
        return toLeadResponse(leadRepo.save(lead));
    }

    private static final java.util.Map<String, java.util.Set<String>> LEAD_STATUS_TRANSITIONS = java.util.Map.of(
            "NEW", java.util.Set.of("CONTACTED", "QUALIFIED", "LOST"),
            "CONTACTED", java.util.Set.of("QUALIFIED", "LOST"),
            "QUALIFIED", java.util.Set.of("PROPOSAL", "WON", "LOST"),
            "PROPOSAL", java.util.Set.of("QUALIFIED", "WON", "LOST"),
            "LOST", java.util.Set.of("CONTACTED", "QUALIFIED"),
            "WON", java.util.Set.of()
    );

    @Transactional
    public LeadResponse updateLeadStatus(UUID id, String status) {
        if (status == null || status.isBlank()) {
            throw new IllegalArgumentException("Lead status is required");
        }
        String targetStatus = status.trim().toUpperCase();
        if (!LEAD_STATUS_TRANSITIONS.containsKey(targetStatus)) {
            throw new IllegalArgumentException("Invalid lead status: " + status);
        }
        UUID tenantId = TenantContext.currentOrDefault();
        CrmLeadEntity lead = leadRepo.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Lead not found"));
        String currentStatus = lead.getStatus() != null ? lead.getStatus().toUpperCase() : "NEW";
        if (!currentStatus.equals(targetStatus)) {
            java.util.Set<String> allowed = LEAD_STATUS_TRANSITIONS.getOrDefault(currentStatus, java.util.Set.of());
            if (!allowed.contains(targetStatus)) {
                throw new ConflictException(
                        "Cannot transition lead from " + currentStatus + " to " + targetStatus);
            }
            lead.setStatus(targetStatus);
        }
        return toLeadResponse(leadRepo.save(lead));
    }

    private static final java.util.Set<String> OPPORTUNITY_STAGES = java.util.Set.of(
            "QUALIFICATION", "DISCOVERY", "PROPOSAL", "NEGOTIATION", "WON", "LOST", "CANCELLED",
            "REVISION", "APPROVED"
    );

    private void validateOpportunity(String stage, BigDecimal probability) {
        if (!OPPORTUNITY_STAGES.contains(stage)) {
            throw new IllegalArgumentException("Invalid opportunity stage: " + stage);
        }
        if (probability != null && (probability.signum() < 0 || probability.compareTo(new BigDecimal("100")) > 0)) {
            throw new IllegalArgumentException("Opportunity probability must be between 0 and 100");
        }
    }

    public List<OpportunityResponse> listOpportunities(String stage) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<CrmOpportunityEntity> list = (stage != null && !stage.isBlank())
                ? opportunityRepo.findByTenantIdAndStageOrderByCreatedAtDesc(tenantId, stage)
                : opportunityRepo.findByTenantIdOrderByCreatedAtDesc(tenantId);
        return list.stream().map(this::toOpportunityResponse).toList();
    }

    @Transactional
    public OpportunityResponse createOpportunity(OpportunityCreateRequest req) {
        String stage = req.stage() != null ? req.stage() : "QUALIFICATION";
        validateOpportunity(stage, req.probability());
        UUID tenantId = TenantContext.currentOrDefault();
        if (req.customerId() == null && req.leadId() == null) {
            throw new IllegalArgumentException("Opportunity must reference a customer or lead");
        }
        if (req.customerId() != null) {
            customerRepo.findByIdAndTenantId(req.customerId(), tenantId)
                    .filter(customer -> customer.getDeletedAt() == null)
                    .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        }
        if (req.leadId() != null) {
            leadRepo.findByIdAndTenantId(req.leadId(), tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("Lead not found"));
        }
        CrmOpportunityEntity opportunity = new CrmOpportunityEntity();
        opportunity.setTenantId(tenantId);
        opportunity.setOpportunityNo(nextNo("OPP"));
        consumeQuota(tenantId, "CRM_OPPORTUNITIES", "crm-opportunity:" + opportunity.getOpportunityNo(), "CRM_OPPORTUNITY");
        opportunity.setCustomerId(req.customerId());
        opportunity.setLeadId(req.leadId());
        opportunity.setName(req.name());
        opportunity.setStage(stage);
        opportunity.setProbability(req.probability() != null ? req.probability() : BigDecimal.ZERO);
        opportunity.setExpectedValue(req.expectedValue() != null ? req.expectedValue() : BigDecimal.ZERO);
        opportunity.setExpectedCloseDate(req.expectedCloseDate());
        opportunity.setOwnerName(req.ownerName());
        opportunity.setProjectId(req.projectId());
        opportunity.setNotes(req.notes());
        return toOpportunityResponse(opportunityRepo.save(opportunity));
    }

    @Transactional
    public OpportunityResponse updateOpportunity(UUID id, OpportunityUpdateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        validateOpportunity(req.stage(), req.probability());
        CrmOpportunityEntity opportunity = opportunityRepo.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Opportunity not found"));
        if ("WON".equals(req.stage()) && req.lostReason() != null && !req.lostReason().isBlank()) {
            throw new IllegalArgumentException("Won opportunities cannot have a lost reason");
        }
        if ("LOST".equals(req.stage()) && (req.lostReason() == null || req.lostReason().isBlank())) {
            throw new IllegalArgumentException("Lost opportunities require a lost reason");
        }
        if ("REVISION".equals(req.stage()) && req.lostReason() != null && !req.lostReason().isBlank()) {
            throw new IllegalArgumentException("Revision opportunities cannot have a lost reason");
        }
        if ("APPROVED".equals(req.stage()) && req.probability() != null && req.probability().compareTo(new BigDecimal("100")) < 0) {
            throw new IllegalArgumentException("Approved opportunities must have 100% probability");
        }
        opportunity.setName(req.name());
        opportunity.setStage(req.stage());
        opportunity.setProbability(req.probability() != null ? req.probability() : BigDecimal.ZERO);
        opportunity.setExpectedValue(req.expectedValue() != null ? req.expectedValue() : BigDecimal.ZERO);
        opportunity.setExpectedCloseDate(req.expectedCloseDate());
        opportunity.setOwnerName(req.ownerName());
        opportunity.setProjectId(req.projectId());
        opportunity.setLostReason(req.lostReason());
        opportunity.setNotes(req.notes());
        return toOpportunityResponse(opportunityRepo.save(opportunity));
    }

    @Transactional
    public OpportunityResponse updateOpportunityRevision(UUID id, OpportunityRevisionRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        CrmOpportunityEntity opportunity = opportunityRepo.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Opportunity not found"));
        if ("WON".equals(opportunity.getStage()) || "CANCELLED".equals(opportunity.getStage())) {
            throw new BusinessRuleException("INVALID_OPPORTUNITY_STAGE",
                    "Cannot update a " + opportunity.getStage() + " opportunity");
        }
        if ("APPROVED".equals(opportunity.getStage())) {
            throw new BusinessRuleException("INVALID_OPPORTUNITY_STAGE",
                    "Approved opportunities cannot be revised");
        }
        opportunity.setName(req.name());
        opportunity.setStage(req.stage());
        opportunity.setProbability(req.probability() != null ? req.probability() : BigDecimal.ZERO);
        opportunity.setExpectedValue(req.expectedValue() != null ? req.expectedValue() : BigDecimal.ZERO);
        opportunity.setExpectedCloseDate(req.expectedCloseDate());
        opportunity.setOwnerName(req.ownerName());
        opportunity.setProjectId(req.projectId());
        opportunity.setNotes(req.notes());
        return toOpportunityResponse(opportunityRepo.save(opportunity));
    }

    @Transactional
    public OpportunityConversionResponse convertOpportunityToSalesOrder(UUID opportunityId, OpportunityConvertRequest req) {
        if (salesOrderPort == null) {
            throw new IllegalStateException("SalesOrder creation port is not available");
        }
        UUID tenantId = TenantContext.currentOrDefault();
        CrmOpportunityEntity opportunity = opportunityRepo.findByIdAndTenantId(opportunityId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Opportunity not found"));

        if (opportunity.getConvertedSalesOrderId() != null) {
            throw new ConflictException("Opportunity is already converted to sales order " + opportunity.getConvertedSalesOrderId());
        }
        if ("LOST".equalsIgnoreCase(opportunity.getStage()) || "CANCELLED".equalsIgnoreCase(opportunity.getStage())) {
            throw new BusinessRuleException("INVALID_OPPORTUNITY_STAGE",
                    "Cannot convert a " + opportunity.getStage() + " opportunity to a sales order");
        }

        UUID customerId = opportunity.getCustomerId();
        if (customerId == null && opportunity.getLeadId() != null) {
            CustomerProfileResponse convertedCustomer = convertLeadToCustomer(opportunity.getLeadId());
            customerId = convertedCustomer.id();
            opportunity.setCustomerId(customerId);
        }
        if (customerId == null) {
            throw new BusinessRuleException("CUSTOMER_REQUIRED",
                    "Opportunity must be linked to a customer or lead before conversion");
        }

        String notes = (req != null && req.notes() != null && !req.notes().isBlank())
                ? req.notes()
                : "Converted from Opportunity " + opportunity.getOpportunityNo() + " (" + opportunity.getName() + ")";

        CreatedSalesOrder createdOrder = salesOrderPort.createFromOpportunity(
                customerId,
                opportunity.getProjectId(),
                opportunity.getExpectedValue(),
                req != null ? req.currencyCode() : null,
                req != null ? req.taxPercent() : null,
                req != null && req.deliveryDate() != null ? req.deliveryDate() : opportunity.getExpectedCloseDate(),
                notes
        );

        opportunity.setConvertedSalesOrderId(createdOrder.id());
        opportunity.setStage("WON");
        opportunity.setProbability(new BigDecimal("100.00"));
        CrmOpportunityEntity savedOpp = opportunityRepo.saveAndFlush(opportunity);

        if (outboxPublisher != null) {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("opportunity_id", savedOpp.getId().toString());
            payload.put("opportunity_no", savedOpp.getOpportunityNo());
            payload.put("sales_order_id", createdOrder.id().toString());
            payload.put("sales_order_no", createdOrder.salesOrderNo());
            payload.put("customer_id", customerId.toString());
            payload.put("total_amount", createdOrder.totalAmount());
            try {
                outboxPublisher.publish(
                        UUID.randomUUID(),
                        "crm.opportunity.converted",
                        "CRM_OPPORTUNITY",
                        savedOpp.getId(),
                        MDC.get("correlationId"),
                        objectMapper.writeValueAsString(payload)
                );
            } catch (Exception ex) {
                throw new IllegalStateException("Failed to serialize crm.opportunity.converted outbox payload", ex);
            }
        }

        return new OpportunityConversionResponse(
                toOpportunityResponse(savedOpp),
                new ConvertedSalesOrderSummary(
                        createdOrder.id(),
                        createdOrder.salesOrderNo(),
                        createdOrder.customerId(),
                        createdOrder.projectId(),
                        createdOrder.status(),
                        createdOrder.currencyCode(),
                        createdOrder.subtotal(),
                        createdOrder.taxAmount(),
                        createdOrder.totalAmount(),
                        createdOrder.deliveryDate(),
                        createdOrder.createdAt()
                )
        );
    }

    @Transactional
    public CustomerProfileResponse convertLeadToCustomer(UUID leadId) {
        return convertLeadToCustomer(leadId, null);
    }

    @Transactional
    public CustomerProfileResponse convertLeadToCustomer(UUID leadId, LeadConvertRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        CrmLeadEntity lead = leadRepo.findByIdAndTenantId(leadId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Lead not found"));
        if ("LOST".equalsIgnoreCase(lead.getStatus())) {
            throw new ConflictException(
                    "Cannot convert a LOST lead; re-open the lead before converting");
        }
        if (lead.getConvertedCustomerId() != null) {
            CustomerEntity existing = customerRepo.findByIdAndTenantId(lead.getConvertedCustomerId(), tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("Converted customer not found"));
            return toProfile(existing);
        }
        String leadStatus = lead.getStatus() != null ? lead.getStatus().toUpperCase() : "NEW";
        if (!"QUALIFIED".equals(leadStatus) && !"PROPOSAL".equals(leadStatus) && !"WON".equals(leadStatus)) {
            throw new ConflictException(
                    "Lead must be QUALIFIED or PROPOSAL before converting to a customer (current status: " + leadStatus + ")");
        }
        CustomerEntity customer = new CustomerEntity();
        customer.setTenantId(tenantId);
        customer.setName(lead.getCompanyName());
        customer.setCode(nextNo("CUST"));
        // Conversion creates a real customer: enforce the customer quota here.
        // The convertedCustomerId guard above keeps retries idempotent.
        consumeQuota(tenantId, "CRM_CUSTOMERS", "crm-customer:" + customer.getCode(), "CRM_CUSTOMER");
        customer.setClassification(lead.getClassification());
        customer.setEmail(lead.getEmail());
        customer.setPhone(lead.getPhone());
        customer.setNotes(lead.getNotes());
        CustomerEntity savedCustomer = customerRepo.saveAndFlush(customer);
        if (syncChangePublisher != null) {
            syncChangePublisher.publishUpsert("customer", savedCustomer.getId().toString(), savedCustomer.getVersion());
        }

        CustomerContactEntity primary = new CustomerContactEntity();
        primary.setTenantId(tenantId);
        primary.setCustomerId(savedCustomer.getId());
        primary.setFullName(lead.getContactName());
        primary.setEmail(lead.getEmail());
        primary.setPhone(lead.getPhone());
        primary.setPrimary(true);
        contactRepo.save(primary);

        lead.setStatus("WON");
        lead.setConvertedCustomerId(savedCustomer.getId());
        leadRepo.save(lead);

        if (req != null && Boolean.TRUE.equals(req.createOpportunity())) {
            String oppName = (req.opportunityName() != null && !req.opportunityName().isBlank())
                    ? req.opportunityName().trim()
                    : lead.getCompanyName() + " — Initial Opportunity";
            createOpportunity(new OpportunityCreateRequest(
                    savedCustomer.getId(),
                    lead.getId(),
                    oppName,
                    "QUALIFICATION",
                    new BigDecimal("25.00"),
                    lead.getEstimatedValue(),
                    req.expectedCloseDate(),
                    req.ownerName() != null ? req.ownerName() : lead.getAssignedTo(),
                    null,
                    lead.getNotes()
            ));
        }
        return toProfile(savedCustomer);
    }

    public List<EnquiryResponse> listEnquiries() {
        return enquiryRepo.findByTenantIdOrderByCreatedAtDesc(TenantContext.currentOrDefault())
                .stream().map(this::toEnquiryResponse).toList();
    }

    @Transactional
    public EnquiryResponse createEnquiry(EnquiryCreateRequest req) {
        CrmEnquiryEntity e = new CrmEnquiryEntity();
        e.setTenantId(TenantContext.currentOrDefault());
        e.setEnquiryNo(nextNo("ENQ"));
        e.setCustomerId(req.customerId());
        e.setLeadId(req.leadId());
        e.setSubject(req.subject());
        e.setDescription(req.description());
        e.setPriority(req.priority() != null ? req.priority() : "NORMAL");
        e.setAssignedTo(req.assignedTo());
        return toEnquiryResponse(enquiryRepo.save(e));
    }

    @Transactional
    public EnquiryResponse updateEnquiryStatus(UUID id, String status) {
        CrmEnquiryEntity e = enquiryRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Enquiry not found"));
        e.setStatus(status);
        return toEnquiryResponse(enquiryRepo.save(e));
    }

    public List<FollowUpResponse> listFollowUps() {
        return followUpRepo.findByTenantIdOrderByScheduledAtAsc(TenantContext.currentOrDefault())
                .stream().map(this::toFollowUpResponse).toList();
    }

    @Transactional
    public FollowUpResponse createFollowUp(FollowUpCreateRequest req) {
        CrmFollowUpEntity f = new CrmFollowUpEntity();
        f.setTenantId(TenantContext.currentOrDefault());
        f.setCustomerId(req.customerId());
        f.setLeadId(req.leadId());
        f.setEnquiryId(req.enquiryId());
        f.setFollowUpType(req.followUpType());
        f.setScheduledAt(req.scheduledAt());
        f.setNotes(req.notes());
        f.setCreatedBy(currentActor());
        return toFollowUpResponse(followUpRepo.save(f));
    }

    @Transactional
    public FollowUpResponse completeFollowUp(UUID id, String outcome) {
        CrmFollowUpEntity f = followUpRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Follow-up not found"));
        f.setStatus("COMPLETED");
        f.setCompletedAt(Instant.now());
        f.setOutcome(outcome);
        return toFollowUpResponse(followUpRepo.save(f));
    }

    public List<CommunicationResponse> listCommunications(UUID customerId) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<CrmCommunicationEntity> list = customerId != null
                ? commRepo.findByTenantIdAndCustomerIdOrderByLoggedAtDesc(tenantId, customerId)
                : commRepo.findByTenantIdOrderByLoggedAtDesc(tenantId);
        return list.stream().map(this::toCommunicationResponse).toList();
    }

    @Transactional
    public CommunicationResponse logCommunication(CommunicationCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (req.customerId() == null && req.leadId() == null) {
            throw new IllegalArgumentException("Communication must reference a customer or lead");
        }
        if (req.customerId() != null) {
            customerRepo.findByIdAndTenantId(req.customerId(), tenantId)
                    .filter(customer -> customer.getDeletedAt() == null)
                    .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        }
        if (req.leadId() != null) {
            leadRepo.findByIdAndTenantId(req.leadId(), tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("Lead not found"));
        }
        CrmCommunicationEntity c = new CrmCommunicationEntity();
        c.setTenantId(tenantId);
        c.setCustomerId(req.customerId());
        c.setLeadId(req.leadId());
        c.setChannel(req.channel());
        c.setDirection(req.direction());
        c.setSubject(req.subject());
        c.setSummary(req.summary());
        c.setLoggedBy(currentActor());
        return toCommunicationResponse(commRepo.save(c));
    }

    @Transactional
    public CrmDocumentResponse addDocument(UUID customerId, DocumentCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        customerRepo.findByIdAndTenantId(customerId, tenantId)
                .filter(customer -> customer.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        CrmDocumentEntity doc = new CrmDocumentEntity();
        doc.setTenantId(tenantId);
        doc.setCustomerId(customerId);
        doc.setDocumentType(req.documentType());
        doc.setTitle(req.title());
        doc.setFileUrl(req.fileUrl());
        doc.setUploadedBy(currentActor());
        return toDocumentResponse(docRepo.save(doc));
    }

    @Transactional
    public void deleteDocument(UUID docId) {
        CrmDocumentEntity doc = docRepo.findByIdAndTenantId(docId, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Document not found"));
        docRepo.delete(doc);
    }

    public Map<String, Object> scoreLead(UUID leadId) {
        UUID tenantId = TenantContext.currentOrDefault();
        CrmLeadEntity lead = leadRepo.findByIdAndTenantId(leadId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Lead not found"));

        int score = 20;
        Map<String, Integer> factors = new LinkedHashMap<>();
        factors.put("base", 20);

        if (lead.getEmail() != null && !lead.getEmail().isBlank()) {
            score += 10;
            factors.put("email_present", 10);
        }
        if (lead.getPhone() != null && !lead.getPhone().isBlank()) {
            score += 10;
            factors.put("phone_present", 10);
        }
        if (lead.getEstimatedValue() != null) {
            if (lead.getEstimatedValue().compareTo(new BigDecimal("100000")) >= 0) {
                score += 30;
                factors.put("deal_size", 30);
            } else if (lead.getEstimatedValue().compareTo(new BigDecimal("25000")) >= 0) {
                score += 20;
                factors.put("deal_size", 20);
            } else if (lead.getEstimatedValue().signum() > 0) {
                score += 10;
                factors.put("deal_size", 10);
            }
        }
        if ("ENTERPRISE".equalsIgnoreCase(lead.getClassification()) || "VIP".equalsIgnoreCase(lead.getClassification())) {
            score += 15;
            factors.put("classification", 15);
        }
        if ("REFERRAL".equalsIgnoreCase(lead.getSource()) || "PARTNER".equalsIgnoreCase(lead.getSource())) {
            score += 15;
            factors.put("source", 15);
        }
        String status = lead.getStatus() != null ? lead.getStatus().toUpperCase() : "NEW";
        int stageBonus = switch (status) {
            case "WON" -> 30;
            case "PROPOSAL" -> 25;
            case "QUALIFIED" -> 20;
            case "CONTACTED" -> 10;
            default -> 0;
        };
        if (stageBonus > 0) {
            score += stageBonus;
            factors.put("stage_progress", stageBonus);
        }
        int finalScore = Math.min(100, score);
        String tier = finalScore >= 75 ? "HOT" : (finalScore >= 45 ? "WARM" : "COLD");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("leadId", lead.getId());
        result.put("leadNo", lead.getLeadNo());
        result.put("score", finalScore);
        result.put("tier", tier);
        result.put("factors", factors);
        return result;
    }

    public List<CrmSupportTicketEntity> listSupportTickets() {
        if (ticketRepo == null) {
            return List.of();
        }
        return ticketRepo.findByTenantIdOrderByCreatedAtDesc(TenantContext.currentOrDefault());
    }

    @Transactional
    public CrmSupportTicketEntity createSupportTicket(UUID customerId, String subject, String description, String priority) {
        if (ticketRepo == null) {
            throw new IllegalStateException("Support ticket repository is not available");
        }
        if (subject == null || subject.isBlank()) {
            throw new IllegalArgumentException("Ticket subject is required");
        }
        UUID tenantId = TenantContext.currentOrDefault();
        CrmSupportTicketEntity ticket = new CrmSupportTicketEntity();
        ticket.setTenantId(tenantId);
        ticket.setTicketNo(nextNo("TKT"));
        ticket.setCustomerId(customerId);
        ticket.setSubject(subject.trim());
        ticket.setDescription(description);
        ticket.setPriority(priority != null && !priority.isBlank() ? priority.trim().toUpperCase() : "MEDIUM");
        ticket.setStatus("OPEN");
        ticket.setAssignedTo(currentActor());
        return ticketRepo.save(ticket);
    }

    @Transactional
    public CrmSupportTicketEntity resolveSupportTicket(UUID ticketId, String resolutionNotes) {
        if (ticketRepo == null) {
            throw new IllegalStateException("Support ticket repository is not available");
        }
        UUID tenantId = TenantContext.currentOrDefault();
        CrmSupportTicketEntity ticket = ticketRepo.findByIdAndTenantId(ticketId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Support ticket not found"));
        ticket.setStatus("RESOLVED");
        ticket.setResolutionNotes(resolutionNotes);
        ticket.setResolvedAt(Instant.now());
        return ticketRepo.save(ticket);
    }

    @Transactional
    public CommunicationResponse sendWhatsAppMessage(UUID customerId, String phone, String message) {
        if (message == null || message.isBlank()) {
            throw new IllegalArgumentException("WhatsApp message body is required");
        }
        UUID tenantId = TenantContext.currentOrDefault();
        CrmCommunicationEntity comm = new CrmCommunicationEntity();
        comm.setTenantId(tenantId);
        comm.setCustomerId(customerId);
        comm.setChannel("WHATSAPP");
        comm.setDirection("OUTBOUND");
        comm.setSubject(phone != null && !phone.isBlank() ? "WhatsApp to " + phone.trim() : "WhatsApp Message");
        comm.setSummary(message.trim());
        comm.setLoggedBy(currentActor());
        return toCommunicationResponse(commRepo.save(comm));
    }

    private ContactResponse toContactResponse(CustomerContactEntity e) {
        return new ContactResponse(e.getId(), e.getTenantId(), e.getCustomerId(), e.getFullName(),
                e.getDesignation(), e.getEmail(), e.getPhone(), e.isPrimary(), e.getCreatedAt());
    }

    private LeadResponse toLeadResponse(CrmLeadEntity e) {
        return new LeadResponse(e.getId(), e.getTenantId(), e.getLeadNo(), e.getCompanyName(),
                e.getContactName(), e.getEmail(), e.getPhone(), e.getSource(), e.getClassification(),
                e.getStatus(), e.getEstimatedValue(), e.getAssignedTo(), e.getConvertedCustomerId(),
                e.getNotes(), e.getCreatedAt(), e.getUpdatedAt());
    }

    private OpportunityResponse toOpportunityResponse(CrmOpportunityEntity e) {
        return new OpportunityResponse(e.getId(), e.getTenantId(), e.getOpportunityNo(), e.getCustomerId(),
                e.getLeadId(), e.getName(), e.getStage(), e.getProbability(), e.getExpectedValue(),
                e.getExpectedCloseDate(), e.getOwnerName(), e.getProjectId(), e.getConvertedSalesOrderId(),
                e.getLostReason(), e.getNotes(), e.getCreatedAt(), e.getUpdatedAt());
    }

    private EnquiryResponse toEnquiryResponse(CrmEnquiryEntity e) {
        return new EnquiryResponse(e.getId(), e.getTenantId(), e.getEnquiryNo(), e.getCustomerId(),
                e.getLeadId(), e.getSubject(), e.getDescription(), e.getPriority(), e.getStatus(),
                e.getAssignedTo(), e.getCreatedAt(), e.getUpdatedAt());
    }

    private FollowUpResponse toFollowUpResponse(CrmFollowUpEntity e) {
        return new FollowUpResponse(e.getId(), e.getTenantId(), e.getCustomerId(), e.getLeadId(),
                e.getEnquiryId(), e.getFollowUpType(), e.getScheduledAt(), e.getCompletedAt(),
                e.getStatus(), e.getOutcome(), e.getNotes(), e.getCreatedBy(), e.getCreatedAt());
    }

    private CommunicationResponse toCommunicationResponse(CrmCommunicationEntity e) {
        return new CommunicationResponse(e.getId(), e.getTenantId(), e.getCustomerId(), e.getLeadId(),
                e.getChannel(), e.getDirection(), e.getSubject(), e.getSummary(), e.getLoggedBy(), e.getLoggedAt());
    }

    private CrmDocumentResponse toDocumentResponse(CrmDocumentEntity e) {
        return new CrmDocumentResponse(e.getId(), e.getTenantId(), e.getCustomerId(), e.getDocumentType(),
                e.getTitle(), e.getFileUrl(), e.getUploadedBy(), e.getUploadedAt());
    }
}
