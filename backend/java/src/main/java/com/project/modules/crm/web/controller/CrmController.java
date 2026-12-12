package com.project.modules.crm.web.controller;

import com.project.modules.crm.application.dto.CrmDtos.*;
import com.project.modules.crm.application.service.CrmService;
import com.project.modules.crm.domain.model.CrmSupportTicketEntity;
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

    @PostMapping("/customers")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public CustomerProfileResponse createCustomer(@Valid @RequestBody CustomerCreateRequest req) {
        return crmService.createCustomer(req);
    }

    @GetMapping("/customers")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.CUSTOMER_MANAGEMENT')")
    public List<CustomerProfileResponse> listCustomers(@RequestParam(required = false) String search) {
        return crmService.listCustomerProfiles(search);
    }

    @GetMapping("/customers/{customerId}")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.CUSTOMER_MANAGEMENT')")
    public CustomerProfileResponse getCustomer(@PathVariable UUID customerId) {
        return crmService.getCustomerProfile(customerId);
    }

    @PutMapping("/customers/{customerId}")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public CustomerProfileResponse updateCustomer(@PathVariable UUID customerId, @Valid @RequestBody CustomerUpdateRequest req) {
        return crmService.updateCustomer(customerId, req);
    }

    @DeleteMapping("/customers/{customerId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.DELETE', 'CRM.CUSTOMER_MANAGEMENT')")
    public void deleteCustomer(@PathVariable UUID customerId) {
        crmService.deleteCustomer(customerId);
    }

    @GetMapping("/customers/{customerId}/history")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.CUSTOMER_MANAGEMENT')")
    public CustomerHistoryResponse getHistory(@PathVariable UUID customerId) {
        return crmService.getCustomerHistory(customerId);
    }

    @PostMapping("/customers/{customerId}/contacts")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public ContactResponse addContact(@PathVariable UUID customerId, @Valid @RequestBody ContactCreateRequest req) {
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
    public List<LeadResponse> listLeads(@RequestParam(required = false) String status) {
        return crmService.listLeads(status);
    }

    @PostMapping("/leads")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.LEAD_MANAGEMENT')")
    public LeadResponse createLead(@Valid @RequestBody LeadCreateRequest req) {
        return crmService.createLead(req);
    }

    @PatchMapping("/leads/{leadId}/status")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.LEAD_MANAGEMENT')")
    public LeadResponse updateLeadStatus(@PathVariable UUID leadId, @Valid @RequestBody LeadStatusRequest req) {
        return crmService.updateLeadStatus(leadId, req.status());
    }

    @PostMapping("/leads/{leadId}/convert")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.LEAD_MANAGEMENT')")
    public CustomerProfileResponse convertLead(
            @PathVariable UUID leadId,
            @RequestBody(required = false) LeadConvertRequest req
    ) {
        return crmService.convertLeadToCustomer(leadId, req);
    }

    @GetMapping("/leads/{leadId}/score")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM')")
    public java.util.Map<String, Object> scoreLead(@PathVariable UUID leadId) {
        return crmService.scoreLead(leadId);
    }

    public record SupportTicketRequest(UUID customerId, String subject, String description, String priority) {}
    public record TicketResolveRequest(String resolutionNotes) {}
    public record WhatsAppSendRequest(UUID customerId, String phone, String message) {}

    @GetMapping("/tickets")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM')")
    public List<CrmSupportTicketEntity> listTickets() {
        return crmService.listSupportTickets();
    }

    @PostMapping("/tickets")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM')")
    public CrmSupportTicketEntity createTicket(@RequestBody SupportTicketRequest req) {
        return crmService.createSupportTicket(req.customerId(), req.subject(), req.description(), req.priority());
    }

    @PostMapping("/tickets/{ticketId}/resolve")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM')")
    public CrmSupportTicketEntity resolveTicket(
            @PathVariable UUID ticketId,
            @RequestBody(required = false) TicketResolveRequest req
    ) {
        return crmService.resolveSupportTicket(ticketId, req != null ? req.resolutionNotes() : null);
    }

    @PostMapping("/communications/whatsapp")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM')")
    public CommunicationResponse sendWhatsApp(@RequestBody WhatsAppSendRequest req) {
        return crmService.sendWhatsAppMessage(req.customerId(), req.phone(), req.message());
    }

    @GetMapping("/opportunities")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM')")
    public List<OpportunityResponse> listOpportunities(@RequestParam(required = false) String stage) {
        return crmService.listOpportunities(stage);
    }

    @PostMapping("/opportunities")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM')")
    public OpportunityResponse createOpportunity(@Valid @RequestBody OpportunityCreateRequest req) {
        return crmService.createOpportunity(req);
    }

    @PutMapping("/opportunities/{opportunityId}")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM')")
    public OpportunityResponse updateOpportunity(
            @PathVariable UUID opportunityId,
            @Valid @RequestBody OpportunityUpdateRequest req
    ) {
        return crmService.updateOpportunity(opportunityId, req);
    }

    @PatchMapping("/opportunities/{opportunityId}/revision")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM')")
    public OpportunityResponse updateOpportunityRevision(
            @PathVariable UUID opportunityId,
            @Valid @RequestBody OpportunityRevisionRequest req
    ) {
        return crmService.updateOpportunityRevision(opportunityId, req);
    }

    @PostMapping("/opportunities/{id}/convert-to-sales-order")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'SALES.WRITE', 'SALES')")
    public OpportunityConversionResponse convertOpportunityToSalesOrder(
            @PathVariable UUID id,
            @RequestBody(required = false) OpportunityConvertRequest req
    ) {
        return crmService.convertOpportunityToSalesOrder(id, req);
    }

    @GetMapping("/enquiries")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.CUSTOMER_MANAGEMENT')")
    public List<EnquiryResponse> listEnquiries() {
        return crmService.listEnquiries();
    }

    @PostMapping("/enquiries")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public EnquiryResponse createEnquiry(@Valid @RequestBody EnquiryCreateRequest req) {
        return crmService.createEnquiry(req);
    }

    @PatchMapping("/enquiries/{enquiryId}/status")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public EnquiryResponse updateEnquiryStatus(@PathVariable UUID enquiryId, @Valid @RequestBody LeadStatusRequest req) {
        return crmService.updateEnquiryStatus(enquiryId, req.status());
    }

    @GetMapping("/follow-ups")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.FOLLOW_UP')")
    public List<FollowUpResponse> listFollowUps() {
        return crmService.listFollowUps();
    }

    @PostMapping("/follow-ups")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.FOLLOW_UP')")
    public FollowUpResponse createFollowUp(@Valid @RequestBody FollowUpCreateRequest req) {
        return crmService.createFollowUp(req);
    }

    @PatchMapping("/follow-ups/{id}/complete")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.FOLLOW_UP')")
    public FollowUpResponse completeFollowUp(@PathVariable UUID id, @RequestBody(required = false) FollowUpCompleteRequest req) {
        return crmService.completeFollowUp(id, req != null ? req.outcome() : null);
    }

    @GetMapping("/communications")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.CUSTOMER_MANAGEMENT')")
    public List<CommunicationResponse> listCommunications(@RequestParam(required = false) UUID customerId) {
        return crmService.listCommunications(customerId);
    }

    @PostMapping("/communications")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public CommunicationResponse logCommunication(@Valid @RequestBody CommunicationCreateRequest req) {
        return crmService.logCommunication(req);
    }

    @PostMapping("/customers/{customerId}/documents")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.UPDATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public CrmDocumentResponse addDocument(@PathVariable UUID customerId, @Valid @RequestBody DocumentCreateRequest req) {
        return crmService.addDocument(customerId, req);
    }

    @DeleteMapping("/documents/{docId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.DELETE', 'CRM.CUSTOMER_MANAGEMENT')")
    public void deleteDocument(@PathVariable UUID docId) {
        crmService.deleteDocument(docId);
    }
}
