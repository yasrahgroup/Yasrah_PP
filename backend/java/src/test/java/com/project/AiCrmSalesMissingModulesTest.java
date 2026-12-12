package com.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.ai.application.dto.AiDtos.*;
import com.project.modules.ai.application.service.AiIntelligenceService;
import com.project.modules.ai.domain.model.AiDecisionAuditEntity;
import com.project.modules.ai.infrastructure.repository.AiDecisionAuditRepository;
import com.project.modules.authorization.application.service.AuthorizationEvaluator;
import com.project.modules.crm.api.OpportunitySalesOrderPort;
import com.project.modules.crm.application.service.CrmService;
import com.project.modules.crm.domain.model.CrmCommunicationEntity;
import com.project.modules.crm.domain.model.CrmLeadEntity;
import com.project.modules.crm.domain.model.CrmSupportTicketEntity;
import com.project.modules.crm.infrastructure.repository.*;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.reporting.api.OutboxPublisher;
import com.project.modules.sales.application.service.SalesService;
import com.project.modules.sales.domain.model.QuotationEntity;
import com.project.modules.sales.domain.model.SalesContractEntity;
import com.project.modules.sales.domain.model.SalesOrderEntity;
import com.project.modules.sales.infrastructure.repository.*;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AiCrmSalesMissingModulesTest {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
    }

    @Test
    void aiIntelligenceCoversAll11CapabilitiesWithAuditAndOverride() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        AiDecisionAuditRepository auditRepo = mock(AiDecisionAuditRepository.class);
        when(auditRepo.save(any(AiDecisionAuditEntity.class))).thenAnswer(inv -> {
            AiDecisionAuditEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });

        AiIntelligenceService ai = new AiIntelligenceService(auditRepo);

        var quoteAssist = ai.assistQuotation(new QuotationAssistRequest(
                "TEMPERED", new BigDecimal("12"), new BigDecimal("10"),
                new BigDecimal("100.00"), new BigDecimal("25.00")));
        assertNotNull(quoteAssist.decisionId());
        assertEquals(new BigDecimal("125.00"), quoteAssist.recommendedUnitPrice());
        assertFalse(quoteAssist.fallbackUsed());

        var docExtract = ai.extractDocument(new DocumentExtractRequest(
                "INVOICE", "Invoice INV-2026-99 dated 2026-12-01 TOTAL AED 4500.50"));
        assertEquals("INV-2026-99", docExtract.extractedReferenceNo());
        assertEquals("2026-12-01", docExtract.extractedDate());
        assertEquals("AED", docExtract.extractedCurrency());
        assertEquals(new BigDecimal("4500.50"), docExtract.extractedTotalAmount());

        var forecast = ai.forecastDemand(new DemandForecastRequest(
                List.of(new BigDecimal("100"), new BigDecimal("120"), new BigDecimal("140")), 2));
        assertEquals("UPWARD", forecast.trendDirection());
        assertEquals(2, forecast.forecastedVolumes().size());
        assertEquals(new BigDecimal("160.00"), forecast.forecastedVolumes().get(0));

        var prodOpt = ai.optimizeProduction(new ProductionOptimizeRequest(24, 4, new BigDecimal("15"), List.of("TEMPERING")));
        assertEquals(6, prodOpt.recommendedBatchSize());

        var matOpt = ai.optimizeMaterial(new MaterialOptimizeRequest(
                new BigDecimal("10.00"), new BigDecimal("7.2225"), new BigDecimal("3.00")));
        assertEquals(1, matOpt.recommendedFullSheets());

        var anomaly = ai.detectAnomalies(new AnomalyDetectRequest(
                "DEFECT_RATE", List.of(1.0, 1.1, 1.0, 1.2, 0.9, 1.1, 1.0, 1.1, 1.0, 9.5)));
        assertFalse(anomaly.anomalies().isEmpty());
        assertEquals(9, anomaly.anomalies().get(0).index());

        var exec = ai.getExecutiveInsights();
        assertFalse(exec.topRecommendations().isEmpty());

        var rec = ai.recommendForModule("SALES");
        assertFalse(rec.recommendations().isEmpty());

        AiDecisionAuditEntity saved = new AiDecisionAuditEntity();
        saved.setId(quoteAssist.decisionId());
        saved.setTenantId(tenantId);
        saved.setFeatureCode("AI-001");
        saved.setModuleName("SALES");
        when(auditRepo.findByIdAndTenantId(quoteAssist.decisionId(), tenantId)).thenReturn(Optional.of(saved));

        var overridden = ai.recordHumanOverride(quoteAssist.decisionId(), "Customer negotiated fixed rate");
        assertTrue(overridden.humanOverride());
        assertEquals("Customer negotiated fixed rate", overridden.overrideReason());
    }

    @Test
    void crmScoringSupportTicketsAndWhatsAppWork() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID leadId = UUID.randomUUID();
        UUID custId = UUID.randomUUID();

        CrmLeadEntity lead = new CrmLeadEntity();
        lead.setId(leadId);
        lead.setTenantId(tenantId);
        lead.setLeadNo("LD-777");
        lead.setEmail("ceo@tower.ae");
        lead.setPhone("+971501234567");
        lead.setEstimatedValue(new BigDecimal("150000"));
        lead.setClassification("ENTERPRISE");
        lead.setSource("REFERRAL");

        CrmLeadRepository leadRepo = mock(CrmLeadRepository.class);
        CrmCommunicationRepository commRepo = mock(CrmCommunicationRepository.class);
        CrmSupportTicketRepository ticketRepo = mock(CrmSupportTicketRepository.class);

        when(leadRepo.findByIdAndTenantId(leadId, tenantId)).thenReturn(Optional.of(lead));
        when(commRepo.save(any(CrmCommunicationEntity.class))).thenAnswer(inv -> {
            CrmCommunicationEntity c = inv.getArgument(0);
            if (c.getId() == null) c.setId(UUID.randomUUID());
            return c;
        });
        when(ticketRepo.save(any(CrmSupportTicketEntity.class))).thenAnswer(inv -> {
            CrmSupportTicketEntity t = inv.getArgument(0);
            if (t.getId() == null) t.setId(UUID.randomUUID());
            return t;
        });

        CrmService crm = new CrmService(
                mock(CustomerRepository.class),
                mock(CustomerContactRepository.class),
                leadRepo,
                mock(CrmEnquiryRepository.class),
                mock(CrmFollowUpRepository.class),
                commRepo,
                mock(CrmDocumentRepository.class),
                mock(CrmOpportunityRepository.class),
                null, null, new ObjectMapper(), null, ticketRepo
        );

        var score = crm.scoreLead(leadId);
        assertEquals(100, score.get("score"));
        assertEquals("HOT", score.get("tier"));

        var ticket = crm.createSupportTicket(custId, "Cracked IGU Seal", "Site reported condensation", "HIGH");
        assertEquals("OPEN", ticket.getStatus());
        when(ticketRepo.findByIdAndTenantId(ticket.getId(), tenantId)).thenReturn(Optional.of(ticket));
        var resolved = crm.resolveSupportTicket(ticket.getId(), "Replaced unit under warranty");
        assertEquals("RESOLVED", resolved.getStatus());

        var wa = crm.sendWhatsAppMessage(custId, "+971501234567", "Your glass order is ready for dispatch");
        assertEquals("WHATSAPP", wa.channel());
    }

    @Test
    void salesContractsEsignatureForecastThresholdsAndRecurringOrdersWork() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID custId = UUID.randomUUID();
        UUID soId = UUID.randomUUID();

        QuotationRepository qRepo = mock(QuotationRepository.class);
        SalesOrderRepository soRepo = mock(SalesOrderRepository.class);
        SalesContractRepository contractRepo = mock(SalesContractRepository.class);

        QuotationEntity q = new QuotationEntity();
        q.setStatus("SENT");
        q.setTotalAmount(new BigDecimal("1000.00"));
        when(qRepo.findByTenantIdOrderByCreatedAtDesc(tenantId)).thenReturn(List.of(q));

        SalesOrderEntity so = new SalesOrderEntity();
        so.setId(soId);
        so.setTenantId(tenantId);
        so.setSalesOrderNo("SO-500");
        so.setCustomerId(custId);
        so.setCurrencyCode("AED");
        so.setSubtotal(new BigDecimal("2000.00"));
        so.setDiscountAmount(BigDecimal.ZERO);
        so.setTaxPercent(new BigDecimal("5.00"));
        so.setTaxAmount(new BigDecimal("100.00"));
        so.setTotalAmount(new BigDecimal("2100.00"));

        when(soRepo.findByTenantIdOrderByCreatedAtDesc(tenantId)).thenReturn(List.of(so));
        when(soRepo.findByIdAndTenantId(soId, tenantId)).thenReturn(Optional.of(so));
        when(soRepo.save(any(SalesOrderEntity.class))).thenAnswer(inv -> {
            SalesOrderEntity s = inv.getArgument(0);
            if (s.getId() == null) s.setId(UUID.randomUUID());
            return s;
        });
        when(contractRepo.save(any(SalesContractEntity.class))).thenAnswer(inv -> {
            SalesContractEntity c = inv.getArgument(0);
            if (c.getId() == null) c.setId(UUID.randomUUID());
            return c;
        });

        SalesService sales = new SalesService(
                mock(SalesEnquiryRepository.class),
                qRepo,
                mock(QuotationItemRepository.class),
                soRepo,
                mock(SalesOrderAmendmentRepository.class),
                (ObjectProvider<EntitlementPort>) null,
                mock(ProductionOrderRepository.class),
                mock(ProductRepository.class),
                mock(AuthorizationEvaluator.class),
                new ObjectProvider<>() {
                    @Override public SalesContractRepository getObject(Object... args) { return contractRepo; }
                    @Override public SalesContractRepository getIfAvailable() { return contractRepo; }
                    @Override public SalesContractRepository getIfUnique() { return contractRepo; }
                    @Override public SalesContractRepository getObject() { return contractRepo; }
                }
        );

        assertEquals(5, sales.getApprovalThresholds().size());

        var forecast = sales.getSalesForecast();
        assertEquals(new BigDecimal("2100.00"), forecast.get("committedRevenue"));
        assertEquals(new BigDecimal("600.00"), forecast.get("weightedPipeline"));
        assertEquals(new BigDecimal("2700.00"), forecast.get("projectedTotalRevenue"));

        var contract = sales.createContract(custId, null, soId, "Annual Facade Supply",
                new BigDecimal("50000.00"), "AED", LocalDate.now(), LocalDate.now().plusYears(1));
        when(contractRepo.findByIdAndTenantId(contract.getId(), tenantId)).thenReturn(Optional.of(contract));
        var signed = sales.signContract(contract.getId(), "Tariq Al Mansoor", "sig-base64-data");
        assertEquals("SIGNED", signed.getStatus());
        assertNotNull(signed.getSignatureHash());
        assertThrows(ConflictException.class, () -> sales.signContract(contract.getId(), "Tariq", "sig"));

        var recurring = sales.createRecurringOrder(soId);
        assertNotNull(recurring.id());
        assertEquals(new BigDecimal("2100.00"), recurring.totalAmount());
    }
}
