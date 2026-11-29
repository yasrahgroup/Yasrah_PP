package com.project;

import com.project.modules.estimation.application.service.EstimationService;
import com.project.modules.estimation.application.service.EstimationService.*;
import com.project.modules.estimation.domain.model.EstimationRecordEntity;
import com.project.modules.estimation.domain.model.EstimationRecordItemEntity;
import com.project.modules.estimation.domain.model.TaxConfigurationEntity;
import com.project.modules.estimation.infrastructure.repository.EstimationRecordItemRepository;
import com.project.modules.estimation.infrastructure.repository.EstimationRecordRepository;
import com.project.modules.estimation.infrastructure.repository.TaxConfigurationRepository;
import com.project.modules.sales.application.service.SalesService;
import com.project.modules.sitesurvey.infrastructure.repository.SiteSurveyOpeningRepository;
import com.project.modules.sitesurvey.infrastructure.repository.SiteSurveyRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EstimationServiceRateCardTest {

    @Mock private EstimationRecordRepository estRepo;
    @Mock private EstimationRecordItemRepository itemRepo;
    @Mock private TaxConfigurationRepository taxRepo;
    @Mock private SiteSurveyRepository surveyRepo;
    @Mock private SiteSurveyOpeningRepository openingRepo;
    @Mock private SalesService salesService;

    @InjectMocks
    private EstimationService estimationService;

    private UUID tenantId;

    @BeforeEach
    void setUp() {
        tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void getStandardRateCards_returnsCompleteGlassRateCardStructure() {
        RateCardResponse rateCard = estimationService.getStandardRateCards();

        assertThat(rateCard).isNotNull();
        assertThat(rateCard.substrates()).isNotEmpty();
        assertThat(rateCard.edgeFinishes()).hasSize(4);
        assertThat(rateCard.fabrications()).hasSize(4);
        assertThat(rateCard.treatments()).hasSize(6);
        assertThat(rateCard.defaultMinChargeableAreaM2()).isEqualTo(new BigDecimal("0.25"));
        assertThat(rateCard.defaultWastagePercent()).isEqualTo(new BigDecimal("8.00"));

        // Verify key finishes exist
        List<String> finishCodes = rateCard.edgeFinishes().stream().map(EdgeRate::finishCode).toList();
        assertThat(finishCodes).contains("ARRIS", "FLAT_POLISH", "BEVEL", "MITER");
    }

    @Test
    void createEstimation_computesEdgingPerimeterFabricationAndHstAccurately() {
        when(taxRepo.findByTenantIdAndTaxCode(any(), any())).thenReturn(Optional.empty());
        when(taxRepo.findFirstByTenantIdAndIsDefaultTrue(any())).thenReturn(Optional.of(createTaxConfig()));
        when(estRepo.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(itemRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));

        // 4 panes of 1200mm x 2400mm (2.88 m2 each = 11.52 m2 total)
        // Perimeter per piece: 2 * (1.2 + 2.4) = 7.2 LM * 4 = 28.8 LM
        // Edging: FLAT_POLISH @ 15.00/LM = 432.00
        // Holes: 4 holes @ 15.00 = 60.00
        // Processing cost total = 492.00
        // Tempering 45.00 + HST 18.00 = 63.00/m2 * 11.52 m2 = 725.76
        // Base glass @ 130.00/m2 * 11.52 m2 = 1497.60
        EstimationItemInput item = new EstimationItemInput(
                "10mm Clear Tempered Glass with Flat Polish and Holes",
                "TEMPERED_CLEAR",
                new BigDecimal("10.0"),
                new BigDecimal("1200.00"),
                new BigDecimal("2400.00"),
                4,
                new BigDecimal("130.00"), // unitRatePerM2
                new BigDecimal("45.00"),  // temperingRatePerM2
                BigDecimal.ZERO,          // laminationRatePerM2
                BigDecimal.ZERO,          // iguRatePerM2
                BigDecimal.ZERO,          // base processingCost
                new BigDecimal("100.00"), // laborCost
                "FLAT_POLISH",
                new BigDecimal("15.00"),  // edgeRatePerLm
                4,
                new BigDecimal("15.00"),  // holeRate
                0,
                BigDecimal.ZERO,
                new BigDecimal("0.25"),   // minChargeableAreaM2
                true,                     // applyHst
                new BigDecimal("18.00")   // hstRatePerM2
        );

        EstimationCreateRequest req = new EstimationCreateRequest(
                UUID.randomUUID(), null, null, "AED",
                new BigDecimal("3210"), new BigDecimal("2250"),
                new BigDecimal("8.00"),
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                new BigDecimal("20.00"), BigDecimal.ZERO, "VAT_5", null, "Rate card test",
                List.of(item)
        );

        EstimationDetail detail = estimationService.createEstimation(req);

        assertThat(detail).isNotNull();
        EstimationRecordEntity e = detail.estimation();
        assertThat(e.getTotalAreaM2()).isEqualByComparingTo(new BigDecimal("11.5200"));
        assertThat(e.getProcessingCost()).isEqualByComparingTo(new BigDecimal("492.00")); // 432 edging + 60 holes
        assertThat(e.getTemperingCost()).isEqualByComparingTo(new BigDecimal("725.76")); // 11.52 * (45 + 18)
        assertThat(e.getFormulaConfigJson()).contains("totalPerimeterLm");
        assertThat(e.getFinalAmount()).isGreaterThan(BigDecimal.ZERO);
    }

    @Test
    void createEstimation_enforcesMinimumChargeableAreaRuleForSmallPanes() {
        when(taxRepo.findByTenantIdAndTaxCode(any(), any())).thenReturn(Optional.empty());
        when(taxRepo.findFirstByTenantIdAndIsDefaultTrue(any())).thenReturn(Optional.of(createTaxConfig()));
        when(estRepo.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(itemRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));

        // Small lite: 300mm x 300mm = 0.09 m2 actual area
        // With minChargeableArea = 0.25 m2, 2 pieces should bill 0.50 m2
        EstimationItemInput smallPane = new EstimationItemInput(
                "Small Vision Panel 300x300mm",
                "TEMPERED_CLEAR",
                new BigDecimal("6.0"),
                new BigDecimal("300.00"),
                new BigDecimal("300.00"),
                2,
                new BigDecimal("100.00"),
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO,
                "ARRIS", new BigDecimal("8.00"),
                0, BigDecimal.ZERO, 0, BigDecimal.ZERO,
                new BigDecimal("0.25"), // minChargeableAreaM2
                false, BigDecimal.ZERO
        );

        EstimationCreateRequest req = new EstimationCreateRequest(
                UUID.randomUUID(), null, null, "AED",
                new BigDecimal("3210"), new BigDecimal("2250"),
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, "VAT_5", null, "Min area test",
                List.of(smallPane)
        );

        EstimationDetail detail = estimationService.createEstimation(req);

        assertThat(detail.estimation().getTotalAreaM2()).isEqualByComparingTo(new BigDecimal("0.5000"));
    }

    private TaxConfigurationEntity createTaxConfig() {
        TaxConfigurationEntity t = new TaxConfigurationEntity();
        t.setTaxCode("VAT_5");
        t.setTaxName("Standard VAT 5%");
        t.setRatePercent(new BigDecimal("5.00"));
        t.setDefault(true);
        t.setActive(true);
        return t;
    }
}
