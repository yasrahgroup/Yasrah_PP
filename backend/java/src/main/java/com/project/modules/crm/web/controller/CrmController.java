package com.project.modules.crm.web.controller;

import com.project.modules.crm.application.dto.CrmDtos.*;
import com.project.modules.crm.application.service.CrmService;
import com.project.modules.crm.domain.model.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/crm")
public class CrmController {

    private final CrmService crmService;

    public CrmController(CrmService crmService) {
        this.crmService = crmService;
    }

    @GetMapping("/customers")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.CUSTOMER_MANAGEMENT')")
    public List<CustomerProfileResponse> listCustomers(@RequestParam(required = false) String search) {
        return crmService.listCustomerProfiles(search);
    }

    @PutMapping("/customers/{customerId}")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public CustomerProfileResponse updateCustomer(@PathVariable UUID customerId, @Valid @RequestBody CustomerUpdateRequest req) {
        return crmService.updateCustomer(customerId, req);
    }

    @GetMapping("/customers/{customerId}/history")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.CUSTOMER_MANAGEMENT')")
    public CustomerHistoryResponse getHistory(@PathVariable UUID customerId) {
        return crmService.getCustomerHistory(customerId);
    }

    @PostMapping("/customers/{customerId}/contacts")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public CustomerContactEntity addContact(@PathVariable UUID customerId, @Valid @RequestBody ContactCreateRequest req) {
        return crmService.addContact(customerId, req);
    }

    @DeleteMapping("/contacts/{contactId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public void deleteContact(@PathVariable UUID contactId) {
        crmService.deleteContact(contactId);
    }

    @GetMapping("/leads")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.LEAD_MANAGEMENT')")
    public List<CrmLeadEntity> listLeads(@RequestParam(required = false) String status) {
        return crmService.listLeads(status);
    }

    @PostMapping("/leads")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.LEAD_MANAGEMENT')")
    public CrmLeadEntity createLead(@Valid @RequestBody LeadCreateRequest req) {
        return crmService.createLead(req);
    }

    @PatchMapping("/leads/{leadId}/status")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.LEAD_MANAGEMENT')")
    public CrmLeadEntity updateLeadStatus(@PathVariable UUID leadId, @Valid @RequestBody LeadStatusRequest req) {
        return crmService.updateLeadStatus(leadId, req.status());
    }

    @PostMapping("/leads/{leadId}/convert")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.LEAD_MANAGEMENT')")
    public CustomerProfileResponse convertLead(@PathVariable UUID leadId) {
        return crmService.convertLeadToCustomer(leadId);
    }

    @GetMapping("/opportunities")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.MANAGE')")
    public List<CrmOpportunityEntity> listOpportunities(@RequestParam(required = false) String stage) {
        return crmService.listOpportunities(stage);
    }

    @PostMapping("/opportunities")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.MANAGE')")
    public CrmOpportunityEntity createOpportunity(@Valid @RequestBody OpportunityCreateRequest req) {
        return crmService.createOpportunity(req);
    }

    @PutMapping("/opportunities/{opportunityId}")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.MANAGE')")
    public CrmOpportunityEntity updateOpportunity(
            @PathVariable UUID opportunityId,
            @Valid @RequestBody OpportunityUpdateRequest req
    ) {
        return crmService.updateOpportunity(opportunityId, req);
    }

    @GetMapping("/enquiries")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.CUSTOMER_MANAGEMENT')")
    public List<CrmEnquiryEntity> listEnquiries() {
        return crmService.listEnquiries();
    }

    @PostMapping("/enquiries")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public CrmEnquiryEntity createEnquiry(@Valid @RequestBody EnquiryCreateRequest req) {
        return crmService.createEnquiry(req);
    }

    @PatchMapping("/enquiries/{enquiryId}/status")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public CrmEnquiryEntity updateEnquiryStatus(@PathVariable UUID enquiryId, @Valid @RequestBody LeadStatusRequest req) {
        return crmService.updateEnquiryStatus(enquiryId, req.status());
    }

    @GetMapping("/follow-ups")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.FOLLOW_UP')")
    public List<CrmFollowUpEntity> listFollowUps() {
        return crmService.listFollowUps();
    }

    @PostMapping("/follow-ups")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.FOLLOW_UP')")
    public CrmFollowUpEntity createFollowUp(@Valid @RequestBody FollowUpCreateRequest req) {
        return crmService.createFollowUp(req);
    }

    @PatchMapping("/follow-ups/{id}/complete")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.FOLLOW_UP')")
    public CrmFollowUpEntity completeFollowUp(@PathVariable UUID id, @RequestBody(required = false) FollowUpCompleteRequest req) {
        return crmService.completeFollowUp(id, req != null ? req.outcome() : null);
    }

    @GetMapping("/communications")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.CUSTOMER_MANAGEMENT')")
    public List<CrmCommunicationEntity> listCommunications(@RequestParam(required = false) UUID customerId) {
        return crmService.listCommunications(customerId);
    }

    @PostMapping("/communications")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public CrmCommunicationEntity logCommunication(@Valid @RequestBody CommunicationCreateRequest req) {
        return crmService.logCommunication(req);
    }

    @PostMapping("/customers/{customerId}/documents")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public CrmDocumentEntity addDocument(@PathVariable UUID customerId, @Valid @RequestBody DocumentCreateRequest req) {
        return crmService.addDocument(customerId, req);
    }

    @DeleteMapping("/documents/{docId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.DELETE', 'CRM.CUSTOMER_MANAGEMENT')")
    public void deleteDocument(@PathVariable UUID docId) {
        crmService.deleteDocument(docId);
    }
}
