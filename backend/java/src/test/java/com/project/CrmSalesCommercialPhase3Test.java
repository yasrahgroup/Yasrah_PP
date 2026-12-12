package com.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.authorization.application.service.AuthorizationEvaluator;
import com.project.modules.crm.api.OpportunitySalesOrderPort;
import com.project.modules.crm.application.dto.CrmDtos.LeadCreateRequest;
import com.project.modules.crm.application.service.CrmService;
import com.project.modules.crm.domain.model.CrmLeadEntity;
import com.project.modules.crm.domain.model.CustomerContactEntity;
import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.crm.infrastructure.repository.*;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.reporting.api.OutboxPublisher;
import com.project.modules.sales.application.dto.SalesDtos.QuotationCreateRequest;
import com.project.modules.sales.application.dto.SalesDtos.QuotationItemInput;
import com.project.modules.sales.application.service.SalesService;
import com.project.modules.sales.domain.model.QuotationEntity;
import com.project.modules.sales.infrastructure.repository.*;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.tenancy.api.TenantContext;
import org.mockito.Mockito;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CrmSalesCommercialPhase3Test {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
        SecurityContextHolder.clearContext();
    }

    private CrmService buildCrmService(
            CrmLeadRepository leadRepo,
            CustomerRepository customerRepo,
            CustomerContactRepository contactRepo
    ) {
        return new CrmService(
                customerRepo,
                contactRepo,
                leadRepo,
                mock(CrmEnquiryRepository.class),
                mock(CrmFollowUpRepository.class),
                mock(CrmCommunicationRepository.class),
                mock(CrmDocumentRepository.class),
                mock(CrmOpportunityRepository.class),
                mock(OpportunitySalesOrderPort.class),
                mock(OutboxPublisher.class),
                new ObjectMapper(),
                Mockito.mock(com.project.modules.subscriptionmanagement.api.EntitlementPort.class)
        );
    }

    private SalesService buildSalesService(
            QuotationRepository quotationRepo,
            QuotationItemRepository itemRepo,
            AuthorizationEvaluator authEval
    ) {
        return new SalesService(
                mock(SalesEnquiryRepository.class),
                quotationRepo,
                itemRepo,
                mock(SalesOrderRepository.class),
                mock(SalesOrderAmendmentRepository.class),
                (ObjectProvider<EntitlementPort>) null,
                mock(ProductionOrderRepository.class),
                mock(ProductRepository.class),
                authEval
        );
    }

    @Test
    void crmRejectsInvalidLeadTransitionsAndUnqualifiedConversion() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID leadId = UUID.randomUUID();

        CrmLeadEntity lead = new CrmLeadEntity();
        lead.setId(leadId);
        lead.setTenantId(tenantId);
        lead.setLeadNo("LD-001");
        lead.setCompanyName("Al Noor Glass");
        lead.setContactName("Tariq");
        lead.setStatus("NEW");

        CrmLeadRepository leadRepo = mock(CrmLeadRepository.class);
        when(leadRepo.findByIdAndTenantId(leadId, tenantId)).thenReturn(Optional.of(lead));
        when(leadRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));

        CrmService crm = buildCrmService(leadRepo, mock(CustomerRepository.class), mock(CustomerContactRepository.class));

        // Invalid jump NEW -> WON
        assertThrows(ConflictException.class, () -> crm.updateLeadStatus(leadId, "WON"));

        // Valid NEW -> CONTACTED
        assertEquals("CONTACTED", crm.updateLeadStatus(leadId, "CONTACTED").status());

        // Cannot convert while CONTACTED (must be QUALIFIED)
        assertThrows(ConflictException.class, () -> crm.convertLeadToCustomer(leadId));

        // Valid CONTACTED -> QUALIFIED
        assertEquals("QUALIFIED", crm.updateLeadStatus(leadId, "QUALIFIED").status());

        // Cannot jump back QUALIFIED -> NEW
        assertThrows(ConflictException.class, () -> crm.updateLeadStatus(leadId, "NEW"));
    }

    @Test
    void crmPreventsDuplicateActiveLeadByEmailAndAllowsQualifiedConversion() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        CrmLeadEntity existing = new CrmLeadEntity();
        existing.setId(UUID.randomUUID());
        existing.setTenantId(tenantId);
        existing.setEmail("buyer@glassco.ae");
        existing.setStatus("QUALIFIED");
        existing.setCompanyName("GlassCo");
        existing.setContactName("Omar");

        CrmLeadRepository leadRepo = mock(CrmLeadRepository.class);
        CustomerRepository customerRepo = mock(CustomerRepository.class);
        CustomerContactRepository contactRepo = mock(CustomerContactRepository.class);

        when(leadRepo.findByTenantIdOrderByCreatedAtDesc(tenantId)).thenReturn(List.of(existing));
        when(leadRepo.findByIdAndTenantId(existing.getId(), tenantId)).thenReturn(Optional.of(existing));
        when(customerRepo.saveAndFlush(any(CustomerEntity.class))).thenAnswer(inv -> {
            CustomerEntity c = inv.getArgument(0);
            c.setId(UUID.randomUUID());
            return c;
        });
        when(contactRepo.save(any(CustomerContactEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(leadRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));

        CrmService crm = buildCrmService(leadRepo, customerRepo, contactRepo);

        assertThrows(ConflictException.class, () -> crm.createLead(new LeadCreateRequest(
                "GlassCo", "Omar", "BUYER@glassco.ae", null, null, null, BigDecimal.TEN, null, null
        )));

        var profile = crm.convertLeadToCustomer(existing.getId());
        assertNotNull(profile.id());
        assertEquals("WON", existing.getStatus());
    }

    @Test
    void salesEnforcesMakerCheckerAndDiscountApprovalThresholds() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID qId = UUID.randomUUID();

        QuotationEntity q = new QuotationEntity();
        q.setId(qId);
        q.setTenantId(tenantId);
        q.setQuotationNo("QT-100");
        q.setStatus("PENDING_APPROVAL");
        q.setCreatedBy("sales_exec");
        q.setSubtotal(new BigDecimal("1000.00"));
        q.setDiscountAmount(new BigDecimal("200.00")); // 20% discount (> 10% threshold)

        QuotationRepository quotationRepo = mock(QuotationRepository.class);
        AuthorizationEvaluator authEval = mock(AuthorizationEvaluator.class);
        when(quotationRepo.findByIdAndTenantId(qId, tenantId)).thenReturn(Optional.of(q));
        when(quotationRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(authEval.canApproveMakerChecker(any(), any(), any())).thenReturn(true);

        SalesService sales = buildSalesService(quotationRepo, mock(QuotationItemRepository.class), authEval);

        // Self-approval blocked
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("sales_exec", "n/a",
                        List.of(new SimpleGrantedAuthority("ROLE_SALES_DIRECTOR"))));
        assertThrows(ConflictException.class, () -> sales.approveQuotation(qId));

        // SALES_MANAGER cannot approve 20% discount (> 10%)
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("sales_mgr", "n/a",
                        List.of(new SimpleGrantedAuthority("ROLE_SALES_MANAGER"))));
        assertThrows(AccessDeniedException.class, () -> sales.approveQuotation(qId));

        // SALES_DIRECTOR can approve 20% discount
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("sales_dir", "n/a",
                        List.of(new SimpleGrantedAuthority("ROLE_SALES_DIRECTOR"))));
        var approved = sales.approveQuotation(qId);
        assertEquals("APPROVED", approved.status());
    }

    @Test
    void salesRejectsNegativeDiscount() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        QuotationRepository quotationRepo = mock(QuotationRepository.class);
        when(quotationRepo.saveAndFlush(any(QuotationEntity.class))).thenAnswer(inv -> {
            QuotationEntity q = inv.getArgument(0);
            q.setId(UUID.randomUUID());
            return q;
        });

        SalesService sales = buildSalesService(
                quotationRepo, mock(QuotationItemRepository.class), mock(AuthorizationEvaluator.class));

        assertThrows(IllegalArgumentException.class, () -> sales.createQuotation(new QuotationCreateRequest(
                UUID.randomUUID(), null, null, null, "AED",
                new BigDecimal("-50.00"), new BigDecimal("5.00"), null, null,
                List.of(new QuotationItemInput("Clear Glass", "TEMPERED", new BigDecimal("10"),
                        new BigDecimal("1000"), new BigDecimal("1000"), 1, new BigDecimal("500.00"), null, null))
        )));
    }
}
