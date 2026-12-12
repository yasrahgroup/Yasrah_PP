package com.project;

import com.project.modules.estimation.application.service.EstimationService;
import com.project.modules.estimation.domain.model.EstimationRecordEntity;
import com.project.modules.estimation.infrastructure.repository.EstimationRecordItemRepository;
import com.project.modules.estimation.infrastructure.repository.EstimationRecordRepository;
import com.project.modules.estimation.infrastructure.repository.TaxConfigurationRepository;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.glass3dstudio.application.service.Glass3dConfigurationService;
import com.project.modules.glass3dstudio.domain.model.Glass3dConfigurationEntity;
import com.project.modules.glass3dstudio.domain.repository.Glass3dApprovalRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dConfigurationRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dLayerRepository;
import com.project.modules.glassengineering.infrastructure.repository.GlassConfigurationRepository;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.production.application.service.OperationsManagementService;
import com.project.modules.production.domain.model.MachineTelemetryEntity;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.production.infrastructure.repository.MachineTelemetryRepository;
import com.project.modules.production.infrastructure.repository.ShiftHandoverRepository;
import com.project.modules.production.infrastructure.repository.WorkCenterDowntimeRepository;
import com.project.modules.qualitymanagement.application.service.NcrService;
import com.project.modules.qualitymanagement.domain.model.CapaActionEntity;
import com.project.modules.qualitymanagement.domain.model.NcrEntity;
import com.project.modules.qualitymanagement.infrastructure.repository.CapaActionRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.NcrRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.QcDefectCategoryRepository;
import com.project.modules.sales.application.service.SalesService;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;
import com.project.modules.sitesurvey.infrastructure.repository.SiteSurveyOpeningRepository;
import com.project.modules.sitesurvey.infrastructure.repository.SiteSurveyRepository;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService;
import com.project.modules.subscriptionmanagement.domain.model.SubscriptionPaymentEntity;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPaymentRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanQuotaRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.TenantSubscriptionHistoryRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.TenantSubscriptionRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class MissingModulesBatch2Test {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
    }

    @Test
    void subscriptionPaymentCaptureAndRefundLifecycleWorks() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        SubscriptionPaymentRepository payRepo = mock(SubscriptionPaymentRepository.class);
        when(payRepo.save(any(SubscriptionPaymentEntity.class))).thenAnswer(inv -> {
            SubscriptionPaymentEntity p = inv.getArgument(0);
            if (p.getId() == null) p.setId(UUID.randomUUID());
            return p;
        });

        SubscriptionLifecycleService service = new SubscriptionLifecycleService(
                mock(TenantSubscriptionRepository.class),
                mock(SubscriptionPlanRepository.class),
                mock(SubscriptionPlanQuotaRepository.class),
                mock(TenantSubscriptionHistoryRepository.class),
                mock(FeatureAccessService.class),
                payRepo
        );

        var captured = service.capturePayment(tenantId, new BigDecimal("500.00"), "USD", "STRIPE");
        assertEquals("CAPTURED", captured.getStatus());
        assertEquals("USD", captured.getCurrency());

        when(payRepo.findByIdAndTenantId(captured.getId(), tenantId)).thenReturn(Optional.of(captured));
        var partialRefund = service.refundPayment(tenantId, captured.getId(), new BigDecimal("200.00"), "Prorated credit");
        assertEquals("PARTIALLY_REFUNDED", partialRefund.getStatus());
        assertEquals(new BigDecimal("200.00"), partialRefund.getRefundedAmount());
    }

    @Test
    void estimationAdvancedCostingWastageAnalyticsAndPricingRevisionWork() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID estId = UUID.randomUUID();

        EstimationRecordEntity est = new EstimationRecordEntity();
        est.setId(estId);
        est.setTenantId(tenantId);
        est.setEstimationNo("EST-200");
        est.setStatus("DRAFT");
        est.setTotalAreaM2(new BigDecimal("12.0000"));
        est.setWastagePercent(new BigDecimal("8.50"));
        est.setYieldPercent(new BigDecimal("91.50"));
        est.setMaterialCost(new BigDecimal("1000.00"));
        est.setTaxPercent(new BigDecimal("5.00"));

        EstimationRecordRepository estRepo = mock(EstimationRecordRepository.class);
        when(estRepo.findByTenantIdOrderByCreatedAtDesc(tenantId)).thenReturn(List.of(est));
        when(estRepo.findByIdAndTenantId(estId, tenantId)).thenReturn(Optional.of(est));
        when(estRepo.save(any(EstimationRecordEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        EstimationService service = new EstimationService(
                estRepo,
                mock(EstimationRecordItemRepository.class),
                mock(TaxConfigurationRepository.class),
                mock(SiteSurveyRepository.class),
                mock(SiteSurveyOpeningRepository.class),
                mock(SalesService.class),
                (GlassConfigurationRepository) null
        );

        var cost = service.calculateAdvancedCostBreakdown(
                new BigDecimal("1000"), new BigDecimal("200"), new BigDecimal("100"), new BigDecimal("300"), "USD");
        assertEquals("USD", cost.get("currency"));
        assertTrue(((BigDecimal) cost.get("totalCost")).compareTo(BigDecimal.ZERO) > 0);

        var wastage = service.getWastageAnalytics();
        assertEquals(1, wastage.get("estimationsAnalyzed"));
        assertEquals(new BigDecimal("8.50"), wastage.get("averageWastagePercent"));

        var revised = service.applyPricingRevision(estId, new BigDecimal("20.00"), new BigDecimal("10.00"));
        assertEquals(new BigDecimal("1134.00"), revised.finalAmount());
    }

    @Test
    void mesTelemetryAndQualityCapaAndGlass3dDrawingGeometryWork() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID machineId = UUID.randomUUID();
        UUID ncrId = UUID.randomUUID();
        UUID cfgId = UUID.randomUUID();

        MachineTelemetryRepository telRepo = mock(MachineTelemetryRepository.class);
        when(telRepo.save(any(MachineTelemetryEntity.class))).thenAnswer(inv -> {
            MachineTelemetryEntity t = inv.getArgument(0);
            if (t.getId() == null) t.setId(UUID.randomUUID());
            return t;
        });

        OperationsManagementService ops = new OperationsManagementService(
                mock(ShiftHandoverRepository.class),
                mock(WorkCenterDowntimeRepository.class),
                mock(WorkCenterRepository.class),
                telRepo
        );
        var telemetry = ops.recordMachineTelemetry(machineId, "RUNNING", new BigDecimal("42.5"), 12000, new BigDecimal("18.4"));
        assertEquals("RUNNING", telemetry.getStatus());
        assertEquals(12000, telemetry.getSpindleRpm());

        NcrRepository ncrRepo = mock(NcrRepository.class);
        CapaActionRepository capaRepo = mock(CapaActionRepository.class);
        when(ncrRepo.findByIdAndTenantId(ncrId, tenantId)).thenReturn(Optional.of(new NcrEntity()));
        when(capaRepo.save(any(CapaActionEntity.class))).thenAnswer(inv -> {
            CapaActionEntity c = inv.getArgument(0);
            if (c.getId() == null) c.setId(UUID.randomUUID());
            return c;
        });

        NcrService ncrService = new NcrService(
                ncrRepo,
                mock(QcDefectCategoryRepository.class),
                mock(JobCardRepository.class),
                mock(ProductionOrderRepository.class),
                mock(ApplicationEventPublisher.class),
                capaRepo
        );
        var capa = ncrService.createCapaAction(ncrId, "PREVENTIVE", "qc_lead", LocalDate.now().plusDays(7), "Calibrate edge polisher");
        assertEquals("OPEN", capa.getStatus());
        when(capaRepo.findByIdAndTenantId(capa.getId(), tenantId)).thenReturn(Optional.of(capa));
        var completed = ncrService.completeCapaAction(capa.getId(), "Verified 20 consecutive clean panels");
        assertEquals("COMPLETED", completed.getStatus());

        Glass3dConfigurationEntity g3d = new Glass3dConfigurationEntity();
        g3d.setId(cfgId);
        g3d.setCompanyId(tenantId);
        g3d.setCode("3D-200");
        g3d.setWidthMm(new BigDecimal("3000"));
        g3d.setHeightMm(new BigDecimal("200")); // 15:1 aspect ratio -> warning!
        g3d.setThicknessMm(new BigDecimal("6"));  // <8mm for >2500mm -> warning!
        g3d.setGlassType("TEMPERED");
        g3d.setEdgeType("POLISHED");

        Glass3dConfigurationRepository g3dRepo = mock(Glass3dConfigurationRepository.class);
        when(g3dRepo.findByIdAndCompanyId(cfgId, tenantId)).thenReturn(Optional.of(g3d));

        Glass3dConfigurationService g3dService = new Glass3dConfigurationService(
                g3dRepo, mock(Glass3dLayerRepository.class), mock(Glass3dApprovalRepository.class)
        );
        var geom = g3dService.validateManufacturabilityGeometry(cfgId);
        assertFalse((Boolean) geom.get("manufacturable"));
        assertEquals(2, ((List<?>) geom.get("warnings")).size());

        String svg = g3dService.generateProductionDrawingSvg(cfgId);
        assertTrue(svg.contains("<svg") && svg.contains("3D-200"));

        var scene = g3dService.getRenderSceneSpec(cfgId);
        assertTrue(scene.containsKey("material"));
        assertTrue(scene.containsKey("lighting"));
    }
}
