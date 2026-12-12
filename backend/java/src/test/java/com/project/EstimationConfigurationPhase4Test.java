package com.project;

import com.project.modules.estimation.application.dto.EstimationDtos.EstimationDetailResponse;
import com.project.modules.estimation.application.service.EstimationService;
import com.project.modules.estimation.domain.model.EstimationRecordEntity;
import com.project.modules.estimation.domain.model.EstimationRecordItemEntity;
import com.project.modules.estimation.infrastructure.repository.EstimationRecordItemRepository;
import com.project.modules.estimation.infrastructure.repository.EstimationRecordRepository;
import com.project.modules.estimation.infrastructure.repository.TaxConfigurationRepository;
import com.project.modules.glassengineering.domain.model.GlassConfigurationEntity;
import com.project.modules.glassengineering.infrastructure.repository.GlassConfigurationRepository;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.sales.application.dto.SalesDtos.QuotationDetailResponse;
import com.project.modules.sales.application.dto.SalesDtos.QuotationResponse;
import com.project.modules.sales.application.service.SalesService;
import com.project.modules.sitesurvey.infrastructure.repository.SiteSurveyOpeningRepository;
import com.project.modules.sitesurvey.infrastructure.repository.SiteSurveyRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class EstimationConfigurationPhase4Test {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
        SecurityContextHolder.clearContext();
    }

    @Test
    void rejectsDraftConfigurationAndGeneratesReproducibleEstimationFromApprovedConfig() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID configId = UUID.randomUUID();

        GlassConfigurationEntity config = new GlassConfigurationEntity();
        config.setId(configId);
        config.setTenantId(tenantId);
        config.setCode("GC-101");
        config.setName("12mm Tempered Curtain Wall");
        config.setGlazingType("SINGLE");
        config.setWidthMm(new BigDecimal("2000"));
        config.setHeightMm(new BigDecimal("1000"));
        config.setTotalThicknessMm(new BigDecimal("12"));
        config.setEdgeProcessType("POLISHED");
        config.setTemperingRequired(true);
        config.setDrillingCount(4);
        config.setCutoutCount(1);
        config.setStatus("DRAFT");

        GlassConfigurationRepository glassRepo = mock(GlassConfigurationRepository.class);
        EstimationRecordRepository estRepo = mock(EstimationRecordRepository.class);
        EstimationRecordItemRepository itemRepo = mock(EstimationRecordItemRepository.class);
        TaxConfigurationRepository taxRepo = mock(TaxConfigurationRepository.class);
        SalesService salesService = mock(SalesService.class);

        when(glassRepo.findByIdAndTenantIdAndDeletedAtIsNull(configId, tenantId)).thenReturn(Optional.of(config));
        when(estRepo.saveAndFlush(any(EstimationRecordEntity.class))).thenAnswer(inv -> {
            EstimationRecordEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });
        when(estRepo.save(any(EstimationRecordEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(itemRepo.save(any(EstimationRecordItemEntity.class))).thenAnswer(inv -> {
            EstimationRecordItemEntity i = inv.getArgument(0);
            if (i.getId() == null) i.setId(UUID.randomUUID());
            return i;
        });

        EstimationService service = new EstimationService(
                estRepo, itemRepo, taxRepo,
                mock(SiteSurveyRepository.class), mock(SiteSurveyOpeningRepository.class),
                salesService, glassRepo
        );

        // Unapproved config rejected
        assertThrows(ConflictException.class,
                () -> service.createFromGlassConfiguration(configId, UUID.randomUUID(), null, "AED", 2));

        // Approve and run twice to verify reproducibility
        config.setStatus("APPROVED");
        UUID customerId = UUID.randomUUID();
        EstimationDetailResponse run1 = service.createFromGlassConfiguration(configId, customerId, null, "AED", 2);
        EstimationDetailResponse run2 = service.createFromGlassConfiguration(configId, customerId, null, "AED", 2);

        assertNotNull(run1.estimation().id());
        assertEquals(run1.estimation().finalAmount(), run2.estimation().finalAmount());
        assertTrue(run1.estimation().finalAmount().compareTo(BigDecimal.ZERO) > 0);
        assertEquals(1, run1.items().size());
        assertEquals(new BigDecimal("4.0000"), run1.items().get(0).areaM2());
    }

    @Test
    void convertToQuotationRequiresApprovedEstimation() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID estId = UUID.randomUUID();

        EstimationRecordEntity est = new EstimationRecordEntity();
        est.setId(estId);
        est.setTenantId(tenantId);
        est.setEstimationNo("EST-001");
        est.setCustomerId(UUID.randomUUID());
        est.setCurrencyCode("AED");
        est.setTaxPercent(new BigDecimal("5.00"));
        est.setStatus("DRAFT");
        est.setCreatedBy("estimator_a");

        EstimationRecordItemEntity item = new EstimationRecordItemEntity();
        item.setId(UUID.randomUUID());
        item.setDescription("Tempered Panel");
        item.setGlassType("SINGLE");
        item.setThicknessMm(new BigDecimal("12"));
        item.setWidthMm(new BigDecimal("1000"));
        item.setHeightMm(new BigDecimal("1000"));
        item.setQuantity(2);
        item.setLineTotal(new BigDecimal("500.00"));

        EstimationRecordRepository estRepo = mock(EstimationRecordRepository.class);
        EstimationRecordItemRepository itemRepo = mock(EstimationRecordItemRepository.class);
        SalesService salesService = mock(SalesService.class);

        when(estRepo.findByIdAndTenantId(estId, tenantId)).thenReturn(Optional.of(est));
        when(estRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        QuotationResponse quoteResp = new QuotationResponse(
                UUID.randomUUID(), tenantId, "QT-001", est.getCustomerId(), null, null, estId,
                1, "DRAFT", "AED", new BigDecimal("500.00"), BigDecimal.ZERO,
                new BigDecimal("5.00"), new BigDecimal("25.00"), new BigDecimal("525.00"),
                null, null, null, null, null, null, null, null, null
        );
        when(salesService.createQuotation(any())).thenReturn(new QuotationDetailResponse(quoteResp, List.of()));

        EstimationService service = new EstimationService(
                estRepo, itemRepo, mock(TaxConfigurationRepository.class),
                mock(SiteSurveyRepository.class), mock(SiteSurveyOpeningRepository.class),
                salesService, (GlassConfigurationRepository) null
        );

        // DRAFT estimation cannot convert to quotation
        assertThrows(ConflictException.class, () -> service.convertToQuotation(estId));

        // Approve by a different user, then convert
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("manager_b", "n/a", List.of()));
        service.approveEstimation(estId);
        assertEquals("APPROVED", est.getStatus());

        QuotationDetailResponse quote = service.convertToQuotation(estId);
        assertEquals("QT-001", quote.quotation().quotationNo());
        assertEquals("QUOTED", est.getStatus());
    }
}
