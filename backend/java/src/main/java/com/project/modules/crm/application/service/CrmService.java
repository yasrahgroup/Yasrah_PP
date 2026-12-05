package com.project.modules.crm.application.service;

import com.project.modules.crm.application.dto.CrmDtos.*;
import com.project.modules.crm.domain.model.*;
import com.project.modules.crm.infrastructure.repository.*;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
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
        this.customerRepo = customerRepo;
        this.contactRepo = contactRepo;
        this.leadRepo = leadRepo;
        this.enquiryRepo = enquiryRepo;
        this.followUpRepo = followUpRepo;
        this.commRepo = commRepo;
        this.docRepo = docRepo;
        this.opportunityRepo = opportunityRepo;
    }

    private String currentActor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null ? auth.getName() : "system";
    }

    private String nextNo(String prefix) {
        return prefix + "-" + Long.toString(System.currentTimeMillis(), 36).toUpperCase();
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
                contactRepo.findByTenantIdAndCustomerIdOrderByPrimaryDescFullNameAsc(tenantId, customerId),
                enquiryRepo.findByTenantIdAndCustomerIdOrderByCreatedAtDesc(tenantId, customerId),
                followUpRepo.findByTenantIdAndCustomerIdOrderByScheduledAtDesc(tenantId, customerId),
                commRepo.findByTenantIdAndCustomerIdOrderByLoggedAtDesc(tenantId, customerId),
                docRepo.findByTenantIdAndCustomerIdOrderByUploadedAtDesc(tenantId, customerId)
        );
    }

    @Transactional
    public CustomerContactEntity addContact(UUID customerId, ContactCreateRequest req) {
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
        return contactRepo.save(contact);
    }

    @Transactional
    public void deleteContact(UUID contactId) {
        UUID tenantId = TenantContext.currentOrDefault();
        CustomerContactEntity c = contactRepo.findByIdAndTenantId(contactId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Contact not found"));
        contactRepo.delete(c);
    }

    public List<CrmLeadEntity> listLeads(String status) {
        UUID tenantId = TenantContext.currentOrDefault();
        return (status != null && !status.isBlank())
                ? leadRepo.findByTenantIdAndStatusOrderByCreatedAtDesc(tenantId, status)
                : leadRepo.findByTenantIdOrderByCreatedAtDesc(tenantId);
    }

    @Transactional
    public CrmLeadEntity createLead(LeadCreateRequest req) {
        CrmLeadEntity lead = new CrmLeadEntity();
        lead.setTenantId(TenantContext.currentOrDefault());
        lead.setLeadNo(nextNo("LD"));
        lead.setCompanyName(req.companyName());
        lead.setContactName(req.contactName());
        lead.setEmail(req.email());
        lead.setPhone(req.phone());
        lead.setSource(req.source() != null ? req.source() : "DIRECT");
        lead.setClassification(req.classification() != null ? req.classification() : "COMMERCIAL");
        lead.setEstimatedValue(req.estimatedValue() != null ? req.estimatedValue() : BigDecimal.ZERO);
        lead.setAssignedTo(req.assignedTo());
        lead.setNotes(req.notes());
        return leadRepo.save(lead);
    }

    @Transactional
    public CrmLeadEntity updateLeadStatus(UUID id, String status) {
        UUID tenantId = TenantContext.currentOrDefault();
        CrmLeadEntity lead = leadRepo.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Lead not found"));
        lead.setStatus(status);
        return leadRepo.save(lead);
    }

    private static final java.util.Set<String> OPPORTUNITY_STAGES = java.util.Set.of(
            "QUALIFICATION", "DISCOVERY", "PROPOSAL", "NEGOTIATION", "WON", "LOST", "CANCELLED"
    );

    private void validateOpportunity(String stage, BigDecimal probability) {
        if (!OPPORTUNITY_STAGES.contains(stage)) {
            throw new IllegalArgumentException("Invalid opportunity stage: " + stage);
        }
        if (probability != null && (probability.signum() < 0 || probability.compareTo(new BigDecimal("100")) > 0)) {
            throw new IllegalArgumentException("Opportunity probability must be between 0 and 100");
        }
    }

    public List<CrmOpportunityEntity> listOpportunities(String stage) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (stage != null && !stage.isBlank()) {
            return opportunityRepo.findByTenantIdAndStageOrderByCreatedAtDesc(tenantId, stage);
        }
        return opportunityRepo.findByTenantIdOrderByCreatedAtDesc(tenantId);
    }

    @Transactional
    public CrmOpportunityEntity createOpportunity(OpportunityCreateRequest req) {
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
        return opportunityRepo.save(opportunity);
    }

    @Transactional
    public CrmOpportunityEntity updateOpportunity(UUID id, OpportunityUpdateRequest req) {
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
        opportunity.setName(req.name());
        opportunity.setStage(req.stage());
        opportunity.setProbability(req.probability() != null ? req.probability() : BigDecimal.ZERO);
        opportunity.setExpectedValue(req.expectedValue() != null ? req.expectedValue() : BigDecimal.ZERO);
        opportunity.setExpectedCloseDate(req.expectedCloseDate());
        opportunity.setOwnerName(req.ownerName());
        opportunity.setProjectId(req.projectId());
        opportunity.setLostReason(req.lostReason());
        opportunity.setNotes(req.notes());
        return opportunityRepo.save(opportunity);
    }

    @Transactional
    public CustomerProfileResponse convertLeadToCustomer(UUID leadId) {
        UUID tenantId = TenantContext.currentOrDefault();
        CrmLeadEntity lead = leadRepo.findByIdAndTenantId(leadId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Lead not found"));
        if (lead.getConvertedCustomerId() != null) {
            CustomerEntity existing = customerRepo.findByIdAndTenantId(lead.getConvertedCustomerId(), tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("Converted customer not found"));
            return toProfile(existing);
        }
        CustomerEntity customer = new CustomerEntity();
        customer.setTenantId(tenantId);
        customer.setName(lead.getCompanyName());
        customer.setCode(nextNo("CUST"));
        customer.setClassification(lead.getClassification());
        customer.setEmail(lead.getEmail());
        customer.setPhone(lead.getPhone());
        customer.setNotes(lead.getNotes());
        CustomerEntity savedCustomer = customerRepo.saveAndFlush(customer);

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
        return toProfile(savedCustomer);
    }

    public List<CrmEnquiryEntity> listEnquiries() {
        return enquiryRepo.findByTenantIdOrderByCreatedAtDesc(TenantContext.currentOrDefault());
    }

    @Transactional
    public CrmEnquiryEntity createEnquiry(EnquiryCreateRequest req) {
        CrmEnquiryEntity e = new CrmEnquiryEntity();
        e.setTenantId(TenantContext.currentOrDefault());
        e.setEnquiryNo(nextNo("ENQ"));
        e.setCustomerId(req.customerId());
        e.setLeadId(req.leadId());
        e.setSubject(req.subject());
        e.setDescription(req.description());
        e.setPriority(req.priority() != null ? req.priority() : "NORMAL");
        e.setAssignedTo(req.assignedTo());
        return enquiryRepo.save(e);
    }

    @Transactional
    public CrmEnquiryEntity updateEnquiryStatus(UUID id, String status) {
        CrmEnquiryEntity e = enquiryRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Enquiry not found"));
        e.setStatus(status);
        return enquiryRepo.save(e);
    }

    public List<CrmFollowUpEntity> listFollowUps() {
        return followUpRepo.findByTenantIdOrderByScheduledAtAsc(TenantContext.currentOrDefault());
    }

    @Transactional
    public CrmFollowUpEntity createFollowUp(FollowUpCreateRequest req) {
        CrmFollowUpEntity f = new CrmFollowUpEntity();
        f.setTenantId(TenantContext.currentOrDefault());
        f.setCustomerId(req.customerId());
        f.setLeadId(req.leadId());
        f.setEnquiryId(req.enquiryId());
        f.setFollowUpType(req.followUpType());
        f.setScheduledAt(req.scheduledAt());
        f.setNotes(req.notes());
        f.setCreatedBy(currentActor());
        return followUpRepo.save(f);
    }

    @Transactional
    public CrmFollowUpEntity completeFollowUp(UUID id, String outcome) {
        CrmFollowUpEntity f = followUpRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Follow-up not found"));
        f.setStatus("COMPLETED");
        f.setCompletedAt(Instant.now());
        f.setOutcome(outcome);
        return followUpRepo.save(f);
    }

    public List<CrmCommunicationEntity> listCommunications(UUID customerId) {
        UUID tenantId = TenantContext.currentOrDefault();
        return customerId != null
                ? commRepo.findByTenantIdAndCustomerIdOrderByLoggedAtDesc(tenantId, customerId)
                : commRepo.findByTenantIdOrderByLoggedAtDesc(tenantId);
    }

    @Transactional
    public CrmCommunicationEntity logCommunication(CommunicationCreateRequest req) {
        CrmCommunicationEntity c = new CrmCommunicationEntity();
        c.setTenantId(TenantContext.currentOrDefault());
        c.setCustomerId(req.customerId());
        c.setLeadId(req.leadId());
        c.setChannel(req.channel());
        c.setDirection(req.direction());
        c.setSubject(req.subject());
        c.setSummary(req.summary());
        c.setLoggedBy(currentActor());
        return commRepo.save(c);
    }

    @Transactional
    public CrmDocumentEntity addDocument(UUID customerId, DocumentCreateRequest req) {
        CrmDocumentEntity doc = new CrmDocumentEntity();
        doc.setTenantId(TenantContext.currentOrDefault());
        doc.setCustomerId(customerId);
        doc.setDocumentType(req.documentType());
        doc.setTitle(req.title());
        doc.setFileUrl(req.fileUrl());
        doc.setUploadedBy(currentActor());
        return docRepo.save(doc);
    }

    @Transactional
    public void deleteDocument(UUID docId) {
        CrmDocumentEntity doc = docRepo.findByIdAndTenantId(docId, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Document not found"));
        docRepo.delete(doc);
    }
}
