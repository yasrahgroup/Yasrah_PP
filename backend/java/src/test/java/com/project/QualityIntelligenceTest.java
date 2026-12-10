package com.project;

import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.qualitymanagement.api.QualityScrapRecordedEvent;
import com.project.modules.qualitymanagement.application.dto.QualityIntelligenceDtos.*;
import com.project.modules.qualitymanagement.application.service.NcrService;
import com.project.modules.qualitymanagement.application.service.QualityIntelligenceService;
import com.project.modules.qualitymanagement.domain.model.NcrEntity;
import com.project.modules.qualitymanagement.domain.model.QcDefectCategoryEntity;
import com.project.modules.qualitymanagement.domain.model.QcInspectionResultEntity;
import com.project.modules.qualitymanagement.infrastructure.repository.NcrRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.QcDefectCategoryRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.QcInspectionResultRepository;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class QualityIntelligenceTest {

    @Mock private NcrRepository ncrRepository;
    @Mock private QcDefectCategoryRepository defectCategoryRepository;
    @Mock private QcInspectionResultRepository resultRepository;
    @Mock private JobCardRepository jobCardRepository;
    @Mock private ProductionOrderRepository productionOrderRepository;
    @Mock private ApplicationEventPublisher eventPublisher;

    private final UUID tenantId = UUID.randomUUID();
    private NcrService ncrService;
    private QualityIntelligenceService qualityService;

    @BeforeEach
    void setUp() {
        TenantContext.setTenantId(tenantId);
        ncrService = new NcrService(
                ncrRepository, defectCategoryRepository, jobCardRepository, productionOrderRepository, eventPublisher
        );
        qualityService = new QualityIntelligenceService(
                resultRepository, ncrRepository, defectCategoryRepository, jobCardRepository, productionOrderRepository
        );
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void ncrLifecycleEmitsScrapEventOnScrapDispositionAndEnforcesVersionLock() {
        UUID jobCardId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID passportId = UUID.randomUUID();

        JobCardEntity jc = new JobCardEntity();
        jc.setId(jobCardId);
        jc.setProductionOrderId(orderId);
        ProductionOrderEntity order = new ProductionOrderEntity();
        order.setId(orderId);
        order.setTenantId(tenantId);

        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jc));
        when(productionOrderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(ncrRepository.findByTenantIdAndNcrNumber(eq(tenantId), any())).thenReturn(Optional.empty());
        when(ncrRepository.saveAndFlush(any(NcrEntity.class))).thenAnswer(inv -> {
            NcrEntity n = inv.getArgument(0);
            if (n.getId() == null) n.setId(UUID.randomUUID());
            return n;
        });

        NcrResponse created = ncrService.createNcr(new NcrCreateRequest(
                "NCR-2026-001", jobCardId, passportId, null, "MAJOR",
                "Edge chip", "Quarantine rack", "REWORK", BigDecimal.ZERO, null
        ));
        assertThat(created.status()).isEqualTo("OPEN");
        verify(eventPublisher, never()).publishEvent(any(QualityScrapRecordedEvent.class));

        NcrEntity stored = new NcrEntity();
        stored.setId(created.id());
        stored.setTenantId(tenantId);
        stored.setNcrNumber("NCR-2026-001");
        stored.setJobCardId(jobCardId);
        stored.setPassportId(passportId);
        stored.setSeverity("MAJOR");
        stored.setDisposition("REWORK");
        stored.setScrapQuantitySqm(BigDecimal.ZERO);
        stored.setStatus("OPEN");
        stored.setVersion(1L);

        when(ncrRepository.findByIdAndTenantId(created.id(), tenantId)).thenReturn(Optional.of(stored));

        // Stale expectedVersion must throw ConflictException
        assertThatThrownBy(() -> ncrService.updateDisposition(
                created.id(),
                new NcrDispositionUpdateRequest("SCRAP", new BigDecimal("4.250"), null, null, null, 0L)
        )).isInstanceOf(ConflictException.class);

        // Correct expectedVersion transitions to SCRAP and emits QualityScrapRecordedEvent
        NcrResponse scrapped = ncrService.updateDisposition(
                created.id(),
                new NcrDispositionUpdateRequest("SCRAP", new BigDecimal("4.250"), "Thermal shatter", "Segregate", "CONTAINMENT", 1L)
        );
        assertThat(scrapped.disposition()).isEqualTo("SCRAP");
        assertThat(scrapped.status()).isEqualTo("CONTAINMENT");

        ArgumentCaptor<QualityScrapRecordedEvent> scrapCaptor = ArgumentCaptor.forClass(QualityScrapRecordedEvent.class);
        verify(eventPublisher).publishEvent(scrapCaptor.capture());
        assertThat(scrapCaptor.getValue().ncrId()).isEqualTo(created.id());
        assertThat(scrapCaptor.getValue().scrapQuantitySqm()).isEqualByComparingTo("4.250");

        NcrResponse closed = ncrService.closeNcr(created.id(), new NcrCloseRequest("Root cause fixed", "Verified", 1L));
        assertThat(closed.status()).isEqualTo("CLOSED");
        assertThat(closed.closedAt()).isNotNull();
    }

    @Test
    void computesDefectParetoSortedDescendingWithCumulativePercentages() {
        UUID catChipId = UUID.randomUUID();
        UUID catScratchId = UUID.randomUUID();

        QcDefectCategoryEntity chip = new QcDefectCategoryEntity();
        chip.setId(catChipId);
        chip.setTenantId(tenantId);
        chip.setCode("EDGE-CHIP");
        chip.setName("Edge Chipping");
        chip.setSeverity("MAJOR");

        QcDefectCategoryEntity scratch = new QcDefectCategoryEntity();
        scratch.setId(catScratchId);
        scratch.setTenantId(tenantId);
        scratch.setCode("SURF-SCRATCH");
        scratch.setName("Surface Scratch");
        scratch.setSeverity("MINOR");

        List<NcrEntity> ncrs = List.of(
                ncrWithCat(catChipId, new BigDecimal("2.0")),
                ncrWithCat(catChipId, new BigDecimal("1.5")),
                ncrWithCat(catChipId, new BigDecimal("0.5")),
                ncrWithCat(catScratchId, BigDecimal.ZERO)
        );

        when(ncrRepository.findByTenantIdOrderByCreatedAtDesc(tenantId)).thenReturn(ncrs);
        when(defectCategoryRepository.findByTenantIdAndActiveTrueOrderByCodeAsc(tenantId)).thenReturn(List.of(chip, scratch));

        DefectParetoResponse pareto = qualityService.computeDefectPareto(null, null);
        assertThat(pareto.totalNcrs()).isEqualTo(4);
        assertThat(pareto.items()).hasSize(2);
        assertThat(pareto.items().get(0).defectCode()).isEqualTo("EDGE-CHIP");
        assertThat(pareto.items().get(0).count()).isEqualTo(3);
        assertThat(pareto.items().get(0).percentage()).isEqualTo(75.0);
        assertThat(pareto.items().get(0).totalScrapSqm()).isEqualByComparingTo("4.0");
        assertThat(pareto.items().get(1).defectCode()).isEqualTo("SURF-SCRATCH");
        assertThat(pareto.items().get(1).cumulativePercentage()).isEqualTo(100.0);
    }

    @Test
    void computesSpcMeanSigmaControlLimitsAndCpCpk() {
        UUID jobCardId = UUID.randomUUID();
        BigDecimal lsl = new BigDecimal("9.9000");
        BigDecimal usl = new BigDecimal("10.1000");

        // Values: 9.98, 10.00, 10.02, 10.01, 9.99 -> mean = 10.0000, sample stddev = 0.0158
        List<QcInspectionResultEntity> points = List.of(
                measurement(jobCardId, "THICKNESS_MM", "9.98", lsl, usl, true),
                measurement(jobCardId, "THICKNESS_MM", "10.00", lsl, usl, true),
                measurement(jobCardId, "THICKNESS_MM", "10.02", lsl, usl, true),
                measurement(jobCardId, "THICKNESS_MM", "10.01", lsl, usl, true),
                measurement(jobCardId, "THICKNESS_MM", "9.99", lsl, usl, true)
        );
        when(resultRepository.findByTenantIdAndParameterNameOrderByInspectedAtAsc(tenantId, "THICKNESS_MM"))
                .thenReturn(points);

        SpcReportResponse spc = qualityService.computeSpcMetrics("THICKNESS_MM", null, null, null);
        assertThat(spc.sampleCount()).isEqualTo(5);
        assertThat(spc.mean()).isEqualByComparingTo("10.0000");
        assertThat(spc.sigma()).isEqualByComparingTo("0.0158");
        assertThat(spc.ucl()).isEqualByComparingTo("10.0474");
        assertThat(spc.lcl()).isEqualByComparingTo("9.9526");
        // Cp = (10.10 - 9.90) / (6 * 0.0158) = 0.20 / 0.0948 = 2.1097
        assertThat(spc.cp()).isGreaterThan(new BigDecimal("2.0"));
        assertThat(spc.cpk()).isEqualByComparingTo(spc.cp());
        assertThat(spc.outOfControlCount()).isZero();
    }

    @Test
    void releaseReadinessGateBlocksOpenCriticalMajorNcrsAndFailedMeasurements() {
        UUID jobCardId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        JobCardEntity jc = new JobCardEntity();
        jc.setId(jobCardId);
        jc.setProductionOrderId(orderId);
        ProductionOrderEntity order = new ProductionOrderEntity();
        order.setId(orderId);
        order.setTenantId(tenantId);

        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jc));
        when(productionOrderRepository.findById(orderId)).thenReturn(Optional.of(order));

        NcrEntity openMajor = ncrWithCat(null, BigDecimal.ZERO);
        openMajor.setJobCardId(jobCardId);
        openMajor.setNcrNumber("NCR-OPEN-1");
        openMajor.setSeverity("MAJOR");
        openMajor.setStatus("OPEN");

        QcInspectionResultEntity failedMeasure = measurement(
                jobCardId, "BOW_WARP_MM", "2.50", BigDecimal.ZERO, new BigDecimal("1.50"), false
        );

        when(ncrRepository.findByTenantIdAndJobCardIdOrderByCreatedAtDesc(tenantId, jobCardId))
                .thenReturn(List.of(openMajor));
        when(resultRepository.findByTenantIdAndJobCardIdOrderByInspectedAtAsc(tenantId, jobCardId))
                .thenReturn(List.of(failedMeasure));

        ReleaseReadinessResponse blocked = qualityService.evaluateReleaseReadiness(jobCardId);
        assertThat(blocked.ready()).isFalse();
        assertThat(blocked.openNcrCount()).isEqualTo(1);
        assertThat(blocked.blockingNcrCount()).isEqualTo(1);
        assertThat(blocked.failedMeasurementCount()).isEqualTo(1);
        assertThat(blocked.blockingReasons()).hasSize(2);

        // Once NCR is closed and measurement passes, gate opens
        openMajor.setStatus("CLOSED");
        failedMeasure.setPassed(true);
        ReleaseReadinessResponse ready = qualityService.evaluateReleaseReadiness(jobCardId);
        assertThat(ready.ready()).isTrue();
        assertThat(ready.blockingReasons()).isEmpty();
    }

    private NcrEntity ncrWithCat(UUID defectCategoryId, BigDecimal scrapSqm) {
        NcrEntity n = new NcrEntity();
        n.setId(UUID.randomUUID());
        n.setTenantId(tenantId);
        n.setNcrNumber("NCR-" + UUID.randomUUID().toString().substring(0, 6));
        n.setJobCardId(UUID.randomUUID());
        n.setDefectCategoryId(defectCategoryId);
        n.setSeverity("MAJOR");
        n.setDisposition(scrapSqm.compareTo(BigDecimal.ZERO) > 0 ? "SCRAP" : "REWORK");
        n.setScrapQuantitySqm(scrapSqm);
        n.setStatus("OPEN");
        return n;
    }

    private QcInspectionResultEntity measurement(
            UUID jobCardId, String param, String val, BigDecimal lsl, BigDecimal usl, boolean passed
    ) {
        QcInspectionResultEntity r = new QcInspectionResultEntity();
        r.setId(UUID.randomUUID());
        r.setTenantId(tenantId);
        r.setJobCardId(jobCardId);
        r.setParameterName(param);
        r.setMeasuredValue(new BigDecimal(val));
        r.setLowerSpecLimit(lsl);
        r.setUpperSpecLimit(usl);
        r.setPassed(passed);
        r.setInspectedAt(Instant.now());
        return r;
    }
}
