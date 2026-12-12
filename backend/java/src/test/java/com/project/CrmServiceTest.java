package com.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.crm.api.OpportunitySalesOrderPort;
import com.project.modules.crm.application.dto.CrmDtos.*;
import com.project.modules.crm.application.service.CrmService;
import com.project.modules.crm.domain.model.*;
import com.project.modules.crm.infrastructure.repository.*;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.reporting.api.OutboxPublisher;
import com.project.modules.reporting.api.SyncChangePublisher;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/**
 * CRM C5 Unit Tests (REM-03, REM-04, REM-05, REM-06, REM-08).
 */
class CrmServiceTest {

    private CustomerRepository customerRepo;
    private CustomerContactRepository contactRepo;
    private CrmLeadRepository leadRepo;
    private CrmEnquiryRepository enquiryRepo;
    private CrmFollowUpRepository followUpRepo;
    private CrmCommunicationRepository commRepo;
    private CrmDocumentRepository docRepo;
    private CrmOpportunityRepository opportunityRepo;
    private OpportunitySalesOrderPort salesOrderPort;
    private OutboxPublisher outboxPublisher;
    private EntitlementPort entitlementPort;
    private SyncChangePublisher syncChangePublisher;
    private CrmService service;
    private UUID tenantId;

    @BeforeEach
    void setUp() {
        tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        customerRepo = mock(CustomerRepository.class);
        contactRepo = mock(CustomerContactRepository.class);
        leadRepo = mock(CrmLeadRepository.class);
        enquiryRepo = mock(CrmEnquiryRepository.class);
        followUpRepo = mock(CrmFollowUpRepository.class);
        commRepo = mock(CrmCommunicationRepository.class);
        docRepo = mock(CrmDocumentRepository.class);
        opportunityRepo = mock(CrmOpportunityRepository.class);
        salesOrderPort = mock(OpportunitySalesOrderPort.class);
        outboxPublisher = mock(OutboxPublisher.class);
        entitlementPort = mock(EntitlementPort.class);
        syncChangePublisher = mock(SyncChangePublisher.class);

        service = new CrmService(
                customerRepo, contactRepo, leadRepo, enquiryRepo,
                followUpRepo, commRepo, docRepo, opportunityRepo,
                salesOrderPort, outboxPublisher, new ObjectMapper(),
                entitlementPort, syncChangePublisher
        );
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void createCustomerRejectsDuplicateCodeWithinTenant() {
        CustomerEntity existing = new CustomerEntity();
        existing.setId(UUID.randomUUID());
        existing.setTenantId(tenantId);
        existing.setCode("CUST-001");
        when(customerRepo.findByTenantIdAndCode(tenantId, "CUST-001")).thenReturn(Optional.of(existing));

        CustomerCreateRequest req = new CustomerCreateRequest(
                "Al Noor Glass", "CUST-001", "COMMERCIAL", "Facade",
                null, "info@alnoor.ae", null, null, null, null, null
        );

        assertThatThrownBy(() -> service.createCustomer(req))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Customer code already exists");
        verifyNoInteractions(entitlementPort);
    }

    @Test
    void createAndSoftDeleteCustomerConsumesQuotaAndPublishesSyncEvents() {
        UUID savedId = UUID.randomUUID();
        when(customerRepo.findByTenantIdAndCode(tenantId, "CUST-002")).thenReturn(Optional.empty());
        when(customerRepo.saveAndFlush(any(CustomerEntity.class))).thenAnswer(inv -> {
            CustomerEntity c = inv.getArgument(0);
            if (c.getId() == null) {
                c.setId(savedId);
            }
            return c;
        });

        CustomerProfileResponse created = service.createCustomer(new CustomerCreateRequest(
                "Gulf Architectural Glass", "CUST-002", "COMMERCIAL", "Construction",
                "TRN-12345", "sales@gulfglass.ae", "+9715000000", "Dubai", BigDecimal.valueOf(50000), 30, null
        ));

        assertThat(created.id()).isEqualTo(savedId);
        assertThat(created.name()).isEqualTo("Gulf Architectural Glass");
        verify(entitlementPort).consumeQuota(eq(tenantId), eq("CRM_CUSTOMERS"), eq("crm-customer:CUST-002"), eq("CRM_CUSTOMER"));
        verify(syncChangePublisher).publishUpsert(eq("customer"), eq(savedId.toString()), any());

        CustomerEntity stored = new CustomerEntity();
        stored.setId(savedId);
        stored.setTenantId(tenantId);
        stored.setName("Gulf Architectural Glass");
        when(customerRepo.findByIdAndTenantId(savedId, tenantId)).thenReturn(Optional.of(stored));

        service.deleteCustomer(savedId);
        assertThat(stored.getDeletedAt()).isNotNull();
        verify(syncChangePublisher).publishDelete(eq("customer"), eq(savedId.toString()), any());
    }

    @Test
    void leadStatusEnforcesValidTransitionsAndBlocksRevertingWonLead() {
        UUID leadId = UUID.randomUUID();
        CrmLeadEntity lead = new CrmLeadEntity();
        lead.setId(leadId);
        lead.setTenantId(tenantId);
        lead.setStatus("NEW");
        when(leadRepo.findByIdAndTenantId(leadId, tenantId)).thenReturn(Optional.of(lead));
        when(leadRepo.save(any(CrmLeadEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        LeadResponse qualified = service.updateLeadStatus(leadId, "QUALIFIED");
        assertThat(qualified.status()).isEqualTo("QUALIFIED");

        assertThatThrownBy(() -> service.updateLeadStatus(leadId, "NEW"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("Cannot transition lead from QUALIFIED to NEW");

        lead.setStatus("WON");
        assertThatThrownBy(() -> service.updateLeadStatus(leadId, "LOST"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("Cannot transition lead from WON to LOST");

        assertThatThrownBy(() -> service.updateLeadStatus(leadId, "UNKNOWN_STAGE"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid lead status");
    }

    @Test
    void convertLeadBlocksLostLeadAndCreatesCustomerAndOptionalOpportunityAtomically() {
        UUID lostLeadId = UUID.randomUUID();
        CrmLeadEntity lostLead = new CrmLeadEntity();
        lostLead.setId(lostLeadId);
        lostLead.setTenantId(tenantId);
        lostLead.setStatus("LOST");
        when(leadRepo.findByIdAndTenantId(lostLeadId, tenantId)).thenReturn(Optional.of(lostLead));

        assertThatThrownBy(() -> service.convertLeadToCustomer(lostLeadId))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("Cannot convert a LOST lead");

        UUID qualifiedLeadId = UUID.randomUUID();
        UUID createdCustomerId = UUID.randomUUID();
        CrmLeadEntity qualifiedLead = new CrmLeadEntity();
        qualifiedLead.setId(qualifiedLeadId);
        qualifiedLead.setTenantId(tenantId);
        qualifiedLead.setStatus("QUALIFIED");
        qualifiedLead.setCompanyName("Horizon Facades LLC");
        qualifiedLead.setContactName("Tariq Mansoor");
        qualifiedLead.setEmail("tariq@horizon.ae");
        qualifiedLead.setEstimatedValue(BigDecimal.valueOf(120000));

        when(leadRepo.findByIdAndTenantId(qualifiedLeadId, tenantId)).thenReturn(Optional.of(qualifiedLead));
        when(customerRepo.saveAndFlush(any(CustomerEntity.class))).thenAnswer(inv -> {
            CustomerEntity c = inv.getArgument(0);
            c.setId(createdCustomerId);
            return c;
        });
        when(customerRepo.findByIdAndTenantId(createdCustomerId, tenantId)).thenAnswer(inv -> {
            CustomerEntity c = new CustomerEntity();
            c.setId(createdCustomerId);
            c.setTenantId(tenantId);
            c.setName("Horizon Facades LLC");
            return Optional.of(c);
        });
        when(leadRepo.save(any(CrmLeadEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(opportunityRepo.save(any(CrmOpportunityEntity.class))).thenAnswer(inv -> {
            CrmOpportunityEntity opp = inv.getArgument(0);
            opp.setId(UUID.randomUUID());
            return opp;
        });

        CustomerProfileResponse converted = service.convertLeadToCustomer(
                qualifiedLeadId,
                new LeadConvertRequest(true, "Tower A Curtain Wall", LocalDate.now().plusDays(30), "Sara")
        );

        assertThat(converted.id()).isEqualTo(createdCustomerId);
        assertThat(qualifiedLead.getStatus()).isEqualTo("WON");
        assertThat(qualifiedLead.getConvertedCustomerId()).isEqualTo(createdCustomerId);
        verify(contactRepo).save(any(CustomerContactEntity.class));
        verify(opportunityRepo).save(any(CrmOpportunityEntity.class));
    }

    @Test
    void convertOpportunityToSalesOrderUsesSalesOrderPortAndPublishesOutboxEvent() {
        UUID oppId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        UUID salesOrderId = UUID.randomUUID();

        CrmOpportunityEntity opp = new CrmOpportunityEntity();
        opp.setId(oppId);
        opp.setTenantId(tenantId);
        opp.setOpportunityNo("OPP-100");
        opp.setName("Lobby Glazing Package");
        opp.setCustomerId(customerId);
        opp.setStage("NEGOTIATION");
        opp.setExpectedValue(BigDecimal.valueOf(85000));

        when(opportunityRepo.findByIdAndTenantId(oppId, tenantId)).thenReturn(Optional.of(opp));
        when(opportunityRepo.saveAndFlush(any(CrmOpportunityEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(salesOrderPort.createFromOpportunity(eq(customerId), any(), eq(BigDecimal.valueOf(85000)), any(), any(), any(), any()))
                .thenReturn(new OpportunitySalesOrderPort.CreatedSalesOrder(
                        salesOrderId, "SO-100", customerId, null, "CONFIRMED", "AED",
                        BigDecimal.valueOf(85000), BigDecimal.valueOf(4250), BigDecimal.valueOf(89250),
                        LocalDate.now().plusDays(14), Instant.now()
                ));

        OpportunityConversionResponse result = service.convertOpportunityToSalesOrder(oppId, null);

        assertThat(result.opportunity().stage()).isEqualTo("WON");
        assertThat(result.salesOrder().id()).isEqualTo(salesOrderId);
        verify(outboxPublisher).publish(any(UUID.class), eq("crm.opportunity.converted"), eq("CRM_OPPORTUNITY"), eq(oppId), any(), any());
    }

    @Test
    void logCommunicationAndAddDocumentVerifyTenantScopedReferences() {
        assertThatThrownBy(() -> service.logCommunication(
                new CommunicationCreateRequest(null, null, "EMAIL", "OUTBOUND", "Quote", "Follow-up")
        )).isInstanceOf(IllegalArgumentException.class);

        UUID missingCustomer = UUID.randomUUID();
        when(customerRepo.findByIdAndTenantId(missingCustomer, tenantId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.addDocument(
                missingCustomer,
                new DocumentCreateRequest("TRADE_LICENSE", "License.pdf", "https://files.example.com/license.pdf")
        )).isInstanceOf(ResourceNotFoundException.class);
    }
}
