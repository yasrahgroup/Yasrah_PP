package com.project.modules.estimation.application.service;

import com.project.modules.estimation.api.EstimationCostPort;
import com.project.modules.estimation.application.dto.EstimationDtos.*;
import com.project.modules.estimation.domain.model.*;
import com.project.modules.estimation.infrastructure.repository.*;
import com.project.modules.glass3dstudio.domain.model.Glass3dConfigurationEntity;
import com.project.modules.glass3dstudio.domain.repository.Glass3dConfigurationRepository;
import com.project.modules.glassengineering.domain.model.GlassConfigurationEntity;
import com.project.modules.glassengineering.infrastructure.repository.GlassConfigurationRepository;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import com.project.modules.sales.application.dto.SalesDtos.*;
import com.project.modules.sales.application.service.SalesService;
import com.project.modules.sitesurvey.domain.model.SiteSurveyOpeningEntity;
import com.project.modules.sitesurvey.infrastructure.repository.SiteSurveyOpeningRepository;
import com.project.modules.sitesurvey.infrastructure.repository.SiteSurveyRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Map;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class EstimationService implements EstimationCostPort {

        private static final BigDecimal SQFT_PER_M2 = new BigDecimal("10.7639104");

        private final EstimationRecordRepository estRepo;
        private final EstimationRecordItemRepository itemRepo;
        private final TaxConfigurationRepository taxRepo;
        private final SiteSurveyRepository surveyRepo;
        private final SiteSurveyOpeningRepository openingRepo;
        private final SalesService salesService;
        private final GlassConfigurationRepository glassConfigRepo;
        private final Glass3dConfigurationRepository glass3dConfigRepo;

        public EstimationService(
                        EstimationRecordRepository estRepo,
                        EstimationRecordItemRepository itemRepo,
                        TaxConfigurationRepository taxRepo,
                        SiteSurveyRepository surveyRepo,
                        SiteSurveyOpeningRepository openingRepo,
                        SalesService salesService) {
                this(estRepo, itemRepo, taxRepo, surveyRepo, openingRepo, salesService,
                                (GlassConfigurationRepository) null, (Glass3dConfigurationRepository) null);
        }

        @Autowired
        public EstimationService(
                        EstimationRecordRepository estRepo,
                        EstimationRecordItemRepository itemRepo,
                        TaxConfigurationRepository taxRepo,
                        SiteSurveyRepository surveyRepo,
                        SiteSurveyOpeningRepository openingRepo,
                        SalesService salesService,
                        ObjectProvider<GlassConfigurationRepository> glassConfigRepoProvider,
                        ObjectProvider<Glass3dConfigurationRepository> glass3dConfigRepoProvider) {
                this(estRepo, itemRepo, taxRepo, surveyRepo, openingRepo, salesService,
                                glassConfigRepoProvider != null ? glassConfigRepoProvider.getIfAvailable() : null,
                                glass3dConfigRepoProvider != null ? glass3dConfigRepoProvider.getIfAvailable() : null);
        }

        public EstimationService(
                        EstimationRecordRepository estRepo,
                        EstimationRecordItemRepository itemRepo,
                        TaxConfigurationRepository taxRepo,
                        SiteSurveyRepository surveyRepo,
                        SiteSurveyOpeningRepository openingRepo,
                        SalesService salesService,
                        GlassConfigurationRepository glassConfigRepo) {
                this(estRepo, itemRepo, taxRepo, surveyRepo, openingRepo, salesService,
                                glassConfigRepo, null);
        }

        public EstimationService(
                        EstimationRecordRepository estRepo,
                        EstimationRecordItemRepository itemRepo,
                        TaxConfigurationRepository taxRepo,
                        SiteSurveyRepository surveyRepo,
                        SiteSurveyOpeningRepository openingRepo,
                        SalesService salesService,
                        GlassConfigurationRepository glassConfigRepo,
                        Glass3dConfigurationRepository glass3dConfigRepo) {
                this.estRepo = estRepo;
                this.itemRepo = itemRepo;
                this.taxRepo = taxRepo;
                this.surveyRepo = surveyRepo;
                this.openingRepo = openingRepo;
                this.salesService = salesService;
                this.glassConfigRepo = glassConfigRepo;
                this.glass3dConfigRepo = glass3dConfigRepo;
        }

        private String actor() {
                Authentication auth = SecurityContextHolder.getContext().getAuthentication();
                return auth != null ? auth.getName() : "system";
        }

        public record SubstrateRate(String glassType, BigDecimal thicknessMm, BigDecimal ratePerM2, String description) {}
        public record EdgeRate(String finishCode, String finishName, BigDecimal ratePerLm) {}
        public record FabricationRate(String operationCode, String operationName, BigDecimal ratePerUnit) {}
        public record TreatmentRate(String treatmentCode, String treatmentName, BigDecimal ratePerM2) {}
        public record RateCardResponse(
                        List<SubstrateRate> substrates,
                        List<EdgeRate> edgeFinishes,
                        List<FabricationRate> fabrications,
                        List<TreatmentRate> treatments,
                        BigDecimal defaultMinChargeableAreaM2,
                        BigDecimal defaultWastagePercent) {}

        public record EstimationItemInput(
                        String description, String glassType, BigDecimal thicknessMm,
                        BigDecimal widthMm, BigDecimal heightMm, int quantity,
                        BigDecimal unitRatePerM2, BigDecimal temperingRatePerM2,
                        BigDecimal laminationRatePerM2, BigDecimal iguRatePerM2,
                        BigDecimal processingCost, BigDecimal laborCost,
                        String edgeFinish, BigDecimal edgeRatePerLm,
                        Integer holesCount, BigDecimal holeRate,
                        Integer cutoutsCount, BigDecimal cutoutRate,
                        BigDecimal minChargeableAreaM2,
                        Boolean applyHst, BigDecimal hstRatePerM2) {

                public EstimationItemInput(
                                String description, String glassType, BigDecimal thicknessMm,
                                BigDecimal widthMm, BigDecimal heightMm, int quantity,
                                BigDecimal unitRatePerM2, BigDecimal temperingRatePerM2,
                                BigDecimal laminationRatePerM2, BigDecimal iguRatePerM2,
                                BigDecimal processingCost, BigDecimal laborCost) {
                        this(description, glassType, thicknessMm, widthMm, heightMm, quantity,
                                unitRatePerM2, temperingRatePerM2, laminationRatePerM2, iguRatePerM2,
                                processingCost, laborCost,
                                "NONE", BigDecimal.ZERO, 0, BigDecimal.ZERO, 0, BigDecimal.ZERO,
                                BigDecimal.ZERO, false, BigDecimal.ZERO);
                }
        }

        public record EstimationCreateRequest(
                        UUID customerId, UUID projectId, UUID surveyId, String currencyCode,
                        BigDecimal sheetWidthMm, BigDecimal sheetHeightMm, BigDecimal wastagePercent,
                        BigDecimal packingCost, BigDecimal transportCost, BigDecimal installationCost,
                        BigDecimal overheadCost, BigDecimal marginPercent, BigDecimal discountPercent,
                        String taxCode, String formulaConfigJson, String notes,
                        List<EstimationItemInput> items) {
        }

        public record EstimationDetail(
                        EstimationRecordEntity estimation,
                        List<EstimationRecordItemEntity> items,
                        int estimatedSheetsRequired) {
        }

        public RateCardResponse getStandardRateCards() {
                List<SubstrateRate> substrates = List.of(
                                new SubstrateRate("CLEAR", new BigDecimal("4.0"), new BigDecimal("55.00"), "Clear Float Glass 4mm"),
                                new SubstrateRate("CLEAR", new BigDecimal("6.0"), new BigDecimal("75.00"), "Clear Float Glass 6mm"),
                                new SubstrateRate("CLEAR", new BigDecimal("8.0"), new BigDecimal("95.00"), "Clear Float Glass 8mm"),
                                new SubstrateRate("CLEAR", new BigDecimal("10.0"), new BigDecimal("130.00"), "Clear Float Glass 10mm"),
                                new SubstrateRate("CLEAR", new BigDecimal("12.0"), new BigDecimal("165.00"), "Clear Float Glass 12mm"),
                                new SubstrateRate("CLEAR", new BigDecimal("15.0"), new BigDecimal("260.00"), "Clear Float Glass 15mm"),
                                new SubstrateRate("CLEAR", new BigDecimal("19.0"), new BigDecimal("350.00"), "Clear Float Glass 19mm"),
                                new SubstrateRate("EXTRA_CLEAR", new BigDecimal("6.0"), new BigDecimal("110.00"), "Extra Clear Low-Iron 6mm"),
                                new SubstrateRate("EXTRA_CLEAR", new BigDecimal("10.0"), new BigDecimal("185.00"), "Extra Clear Low-Iron 10mm"),
                                new SubstrateRate("EXTRA_CLEAR", new BigDecimal("12.0"), new BigDecimal("230.00"), "Extra Clear Low-Iron 12mm"),
                                new SubstrateRate("TINTED_GREY", new BigDecimal("6.0"), new BigDecimal("90.00"), "Tinted Grey Float 6mm"),
                                new SubstrateRate("TINTED_GREY", new BigDecimal("10.0"), new BigDecimal("155.00"), "Tinted Grey Float 10mm"),
                                new SubstrateRate("LOW_E", new BigDecimal("6.0"), new BigDecimal("140.00"), "High-Performance Low-E 6mm")
                );

                List<EdgeRate> edgeFinishes = List.of(
                                new EdgeRate("ARRIS", "Arrised / Seamed Edge", new BigDecimal("8.00")),
                                new EdgeRate("FLAT_POLISH", "Flat Ground & Polished Edge", new BigDecimal("15.00")),
                                new EdgeRate("BEVEL", "Decorative Beveled Edge (up to 25mm)", new BigDecimal("28.00")),
                                new EdgeRate("MITER", "45° Mitered Edge for Structural Joints", new BigDecimal("32.00"))
                );

                List<FabricationRate> fabrications = List.of(
                                new FabricationRate("HOLE_DRILL", "Standard Hole Drill (up to 50mm)", new BigDecimal("15.00")),
                                new FabricationRate("COUNTERSUNK_HOLE", "Countersunk Hole Drill", new BigDecimal("25.00")),
                                new FabricationRate("CUTOUT_CORNER", "Corner Cutout / Notch", new BigDecimal("45.00")),
                                new FabricationRate("CUTOUT_INTERNAL", "Internal CNC Cutout / Socket", new BigDecimal("65.00"))
                );

                List<TreatmentRate> treatments = List.of(
                                new TreatmentRate("TEMPERING_6MM", "Tempering / Toughening 6mm", new BigDecimal("35.00")),
                                new TreatmentRate("TEMPERING_8_10MM", "Tempering / Toughening 8-10mm", new BigDecimal("45.00")),
                                new TreatmentRate("TEMPERING_12MM", "Tempering / Toughening 12mm", new BigDecimal("65.00")),
                                new TreatmentRate("HEAT_SOAK_TEST", "Heat Soak Testing (HST) Safety Treatment", new BigDecimal("18.00")),
                                new TreatmentRate("LAMINATION_PVB", "PVB Interlayer Lamination 0.76mm", new BigDecimal("85.00")),
                                new TreatmentRate("IGU_STANDARD", "Double Glazed Unit (Spacer + Sealant)", new BigDecimal("90.00"))
                );

                return new RateCardResponse(substrates, edgeFinishes, fabrications, treatments, new BigDecimal("0.25"), new BigDecimal("8.00"));
        }

        public List<TaxConfigurationEntity> listTaxConfigs() {
                UUID tenantId = TenantContext.currentOrDefault();
                List<TaxConfigurationEntity> configs = taxRepo.findByTenantIdAndActiveTrueOrderByTaxNameAsc(tenantId);
                if (configs.isEmpty()) {
                        TaxConfigurationEntity uaeVat = new TaxConfigurationEntity();
                        uaeVat.setTenantId(tenantId);
                        uaeVat.setTaxCode("VAT_5");
                        uaeVat.setTaxName("Standard VAT (5%)");
                        uaeVat.setCountryCode("AE");
                        uaeVat.setRatePercent(new BigDecimal("5.00"));
                        uaeVat.setDefault(true);
                        uaeVat.setActive(true);
                        configs = List.of(taxRepo.save(uaeVat));
                }
                return configs;
        }

        @Transactional
        public TaxConfigurationEntity upsertTaxConfig(String taxCode, String taxName, String countryCode,
                        BigDecimal ratePercent, boolean isDefault) {
                UUID tenantId = TenantContext.currentOrDefault();
                TaxConfigurationEntity entity = taxRepo.findByTenantIdAndTaxCode(tenantId, taxCode)
                                .orElseGet(TaxConfigurationEntity::new);
                entity.setTenantId(tenantId);
                entity.setTaxCode(taxCode);
                entity.setTaxName(taxName);
                entity.setCountryCode(countryCode != null ? countryCode : "AE");
                entity.setRatePercent(ratePercent != null ? ratePercent : new BigDecimal("5.00"));
                entity.setDefault(isDefault);
                entity.setActive(true);
                return taxRepo.save(entity);
        }

        public List<EstimationRecordEntity> listEstimations() {
                return estRepo.findByTenantIdOrderByCreatedAtDesc(TenantContext.currentOrDefault());
        }

        public EstimationDetail getEstimation(UUID id) {
                EstimationRecordEntity e = estRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                                .orElseThrow(() -> new ResourceNotFoundException("Estimation not found"));
                List<EstimationRecordItemEntity> items = itemRepo.findByEstimationIdOrderByLineNoAsc(e.getId());
                int sheets = computeSheetsRequired(e);
                return new EstimationDetail(e, items, sheets);
        }

        private int computeSheetsRequired(EstimationRecordEntity e) {
                BigDecimal sheetAreaM2 = e.getSheetWidthMm().multiply(e.getSheetHeightMm())
                                .divide(BigDecimal.valueOf(1_000_000), 4, RoundingMode.HALF_UP);
                if (sheetAreaM2.compareTo(BigDecimal.ZERO) <= 0 || e.getTotalAreaM2().compareTo(BigDecimal.ZERO) <= 0) {
                        return 0;
                }
                BigDecimal grossArea = e.getTotalAreaM2().multiply(
                                BigDecimal.ONE.add(e.getWastagePercent().divide(BigDecimal.valueOf(100), 4,
                                                RoundingMode.HALF_UP)));
                return grossArea.divide(sheetAreaM2, 0, RoundingMode.CEILING).intValue();
        }

        @Transactional
        public EstimationDetail createEstimation(EstimationCreateRequest req) {
                UUID tenantId = TenantContext.currentOrDefault();
                EstimationRecordEntity e = new EstimationRecordEntity();
                e.setTenantId(tenantId);
                e.setEstimationNo("EST-" + Long.toString(System.currentTimeMillis(), 36).toUpperCase());
                e.setCustomerId(req.customerId());
                e.setProjectId(req.projectId());
                e.setSurveyId(req.surveyId());
                e.setCurrencyCode(req.currencyCode() != null ? req.currencyCode() : "AED");
                e.setSheetWidthMm(req.sheetWidthMm() != null ? req.sheetWidthMm() : new BigDecimal("3210"));
                e.setSheetHeightMm(req.sheetHeightMm() != null ? req.sheetHeightMm() : new BigDecimal("2250"));
                BigDecimal wastage = req.wastagePercent() != null ? req.wastagePercent() : new BigDecimal("8.00");
                e.setWastagePercent(wastage);
                e.setYieldPercent(BigDecimal.valueOf(100).subtract(wastage).max(BigDecimal.ZERO));
                e.setPackingCost(nz(req.packingCost()));
                e.setTransportCost(nz(req.transportCost()));
                e.setInstallationCost(nz(req.installationCost()));
                e.setOverheadCost(nz(req.overheadCost()));
                e.setMarginPercent(req.marginPercent() != null ? req.marginPercent() : new BigDecimal("20.00"));
                e.setDiscountPercent(nz(req.discountPercent()));
                e.setFormulaConfigJson(req.formulaConfigJson());
                e.setNotes(req.notes());
                e.setCreatedBy(actor());

                // Resolve configurable tax (defaults to VAT 5%)
                String taxCode = req.taxCode() != null && !req.taxCode().isBlank() ? req.taxCode() : "VAT_5";
                BigDecimal taxPct = taxRepo.findByTenantIdAndTaxCode(tenantId, taxCode)
                                .map(TaxConfigurationEntity::getRatePercent)
                                .orElseGet(() -> taxRepo.findFirstByTenantIdAndIsDefaultTrue(tenantId)
                                                .map(TaxConfigurationEntity::getRatePercent)
                                                .orElse(new BigDecimal("5.00")));
                e.setTaxCode(taxCode);
                e.setTaxPercent(taxPct);

                EstimationRecordEntity saved = estRepo.saveAndFlush(e);

                List<EstimationItemInput> itemInputs = req.items();
                if ((itemInputs == null || itemInputs.isEmpty()) && req.surveyId() != null) {
                        itemInputs = importItemsFromSurvey(req.surveyId());
                }

                BigDecimal totalAreaM2 = BigDecimal.ZERO;
                BigDecimal totalMaterial = BigDecimal.ZERO;
                BigDecimal totalTempering = BigDecimal.ZERO;
                BigDecimal totalLamination = BigDecimal.ZERO;
                BigDecimal totalIgu = BigDecimal.ZERO;
                BigDecimal totalProcessing = BigDecimal.ZERO;
                BigDecimal totalLabor = BigDecimal.ZERO;
                BigDecimal totalPerimeterLmAll = BigDecimal.ZERO;
                int totalHolesAll = 0;
                int totalCutoutsAll = 0;

                List<EstimationRecordItemEntity> savedItems = new ArrayList<>();
                if (itemInputs != null) {
                        int lineNo = 1;
                        for (EstimationItemInput in : itemInputs) {
                                int qty = Math.max(1, in.quantity());

                                BigDecimal rawAreaPerPiece = in.widthMm().multiply(in.heightMm())
                                                .divide(BigDecimal.valueOf(1_000_000), 4, RoundingMode.HALF_UP);
                                BigDecimal minArea = in.minChargeableAreaM2() != null && in.minChargeableAreaM2().compareTo(BigDecimal.ZERO) > 0
                                                ? in.minChargeableAreaM2() : BigDecimal.ZERO;
                                BigDecimal chargeableAreaPerPiece = rawAreaPerPiece.max(minArea);
                                BigDecimal areaM2 = chargeableAreaPerPiece.multiply(BigDecimal.valueOf(qty));
                                BigDecimal areaSqft = areaM2.multiply(SQFT_PER_M2).setScale(4, RoundingMode.HALF_UP);

                                // Linear meter perimeter: 2 * (W + H) / 1000 * qty
                                BigDecimal perimeterLmPerPiece = in.widthMm().add(in.heightMm())
                                                .multiply(BigDecimal.valueOf(2))
                                                .divide(BigDecimal.valueOf(1000), 4, RoundingMode.HALF_UP);
                                BigDecimal totalPerimeterLm = perimeterLmPerPiece.multiply(BigDecimal.valueOf(qty));
                                BigDecimal edgeCost = totalPerimeterLm.multiply(nz(in.edgeRatePerLm())).setScale(2, RoundingMode.HALF_UP);

                                int holes = in.holesCount() != null ? Math.max(0, in.holesCount()) : 0;
                                BigDecimal holeCost = BigDecimal.valueOf(holes).multiply(nz(in.holeRate())).setScale(2, RoundingMode.HALF_UP);

                                int cutouts = in.cutoutsCount() != null ? Math.max(0, in.cutoutsCount()) : 0;
                                BigDecimal cutoutCost = BigDecimal.valueOf(cutouts).multiply(nz(in.cutoutRate())).setScale(2, RoundingMode.HALF_UP);

                                BigDecimal procCost = nz(in.processingCost()).add(edgeCost).add(holeCost).add(cutoutCost).setScale(2, RoundingMode.HALF_UP);

                                BigDecimal hstRate = Boolean.TRUE.equals(in.applyHst()) ? nz(in.hstRatePerM2()) : BigDecimal.ZERO;
                                BigDecimal effectiveTemperingRate = nz(in.temperingRatePerM2()).add(hstRate);

                                BigDecimal matCost = areaM2.multiply(nz(in.unitRatePerM2())).setScale(2, RoundingMode.HALF_UP);
                                BigDecimal tempCost = areaM2.multiply(effectiveTemperingRate).setScale(2, RoundingMode.HALF_UP);
                                BigDecimal lamCost = areaM2.multiply(nz(in.laminationRatePerM2())).setScale(2, RoundingMode.HALF_UP);
                                BigDecimal iguCost = areaM2.multiply(nz(in.iguRatePerM2())).setScale(2, RoundingMode.HALF_UP);
                                BigDecimal labCost = nz(in.laborCost());
                                BigDecimal lineTotal = matCost.add(tempCost).add(lamCost).add(iguCost).add(procCost).add(labCost);

                                EstimationRecordItemEntity item = new EstimationRecordItemEntity();
                                item.setTenantId(tenantId);
                                item.setEstimationId(saved.getId());
                                item.setLineNo(lineNo++);
                                item.setDescription(in.description());
                                item.setGlassType(in.glassType() != null ? in.glassType() : "TEMPERED_CLEAR");
                                item.setThicknessMm(in.thicknessMm() != null ? in.thicknessMm() : BigDecimal.TEN);
                                item.setWidthMm(in.widthMm());
                                item.setHeightMm(in.heightMm());
                                item.setQuantity(qty);
                                item.setAreaM2(areaM2);
                                item.setAreaSqft(areaSqft);
                                item.setUnitRatePerM2(nz(in.unitRatePerM2()));
                                item.setTemperingRatePerM2(effectiveTemperingRate);
                                item.setLaminationRatePerM2(nz(in.laminationRatePerM2()));
                                item.setIguRatePerM2(nz(in.iguRatePerM2()));
                                item.setProcessingCost(procCost);
                                item.setLaborCost(labCost);
                                item.setLineTotal(lineTotal);
                                savedItems.add(itemRepo.save(item));

                                totalAreaM2 = totalAreaM2.add(areaM2);
                                totalMaterial = totalMaterial.add(matCost);
                                totalTempering = totalTempering.add(tempCost);
                                totalLamination = totalLamination.add(lamCost);
                                totalIgu = totalIgu.add(iguCost);
                                totalProcessing = totalProcessing.add(procCost);
                                totalLabor = totalLabor.add(labCost);
                                totalPerimeterLmAll = totalPerimeterLmAll.add(totalPerimeterLm);
                                totalHolesAll += holes;
                                totalCutoutsAll += cutouts;
                        }
                }

                // Apply wastage to material cost
                BigDecimal materialWithWastage = totalMaterial.multiply(
                                BigDecimal.ONE.add(wastage.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP)))
                                .setScale(2, RoundingMode.HALF_UP);

                saved.setTotalAreaM2(totalAreaM2);
                saved.setTotalAreaSqft(totalAreaM2.multiply(SQFT_PER_M2).setScale(4, RoundingMode.HALF_UP));
                saved.setMaterialCost(materialWithWastage);
                saved.setTemperingCost(totalTempering);
                saved.setLaminationCost(totalLamination);
                saved.setIguCost(totalIgu);
                saved.setProcessingCost(totalProcessing);
                saved.setLaborCost(totalLabor);

                if (saved.getFormulaConfigJson() == null || saved.getFormulaConfigJson().isBlank()) {
                        saved.setFormulaConfigJson(String.format(
                                        "{\"totalPerimeterLm\":%s,\"totalHoles\":%d,\"totalCutouts\":%d,\"wastagePct\":%s,\"marginPct\":%s}",
                                        totalPerimeterLmAll, totalHolesAll, totalCutoutsAll, wastage, saved.getMarginPercent()));
                }

                BigDecimal baseCost = materialWithWastage
                                .add(totalLabor).add(totalProcessing).add(totalTempering)
                                .add(totalLamination).add(totalIgu)
                                .add(saved.getPackingCost()).add(saved.getTransportCost())
                                .add(saved.getInstallationCost()).add(saved.getOverheadCost());

                BigDecimal withMargin = baseCost.multiply(
                                BigDecimal.ONE.add(saved.getMarginPercent().divide(BigDecimal.valueOf(100), 4,
                                                RoundingMode.HALF_UP)));
                BigDecimal afterDiscount = withMargin.multiply(
                                BigDecimal.ONE.subtract(saved.getDiscountPercent().divide(BigDecimal.valueOf(100), 4,
                                                RoundingMode.HALF_UP)))
                                .setScale(2, RoundingMode.HALF_UP);

                BigDecimal taxAmt = afterDiscount.multiply(taxPct).divide(BigDecimal.valueOf(100), 2,
                                RoundingMode.HALF_UP);
                saved.setTaxAmount(taxAmt);
                saved.setFinalAmount(afterDiscount.add(taxAmt));
                estRepo.save(saved);

                return new EstimationDetail(saved, savedItems, computeSheetsRequired(saved));
        }

        private List<EstimationItemInput> importItemsFromSurvey(UUID surveyId) {
                var survey = surveyRepo.findByIdAndTenantId(surveyId, TenantContext.currentOrDefault())
                                .orElseThrow(() -> new ResourceNotFoundException("Site survey not found"));
                List<SiteSurveyOpeningEntity> openings = openingRepo.findBySurveyIdAndRevisionOrderByOpeningCodeAsc(
                                survey.getId(), survey.getCurrentRevision());
                List<EstimationItemInput> list = new ArrayList<>();
                for (SiteSurveyOpeningEntity o : openings) {
                        list.add(new EstimationItemInput(
                                        o.getOpeningCode() + " ("
                                                        + (o.getFloorLocation() != null ? o.getFloorLocation() : "Site")
                                                        + ")",
                                        o.getGlassType(), o.getThicknessMm(), o.getWidth(), o.getHeight(),
                                        o.getQuantity(),
                                        new BigDecimal("180.00"), new BigDecimal("45.00"), BigDecimal.ZERO,
                                        BigDecimal.ZERO,
                                        new BigDecimal("25.00"), new BigDecimal("30.00")));
                }
                return list;
        }

        @Transactional
        public EstimationRecordEntity approveEstimation(UUID id) {
                EstimationRecordEntity e = estRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                                .orElseThrow(() -> new ResourceNotFoundException("Estimation not found"));
                // Maker-checker: the estimation creator cannot approve their own estimation
                if (e.getCreatedBy() != null && e.getCreatedBy().equalsIgnoreCase(actor())) {
                        throw new com.project.modules.platformsettings.domain.exception.ConflictException(
                                        "Self-approval is not permitted: the estimation creator must be different from the approver");
                }
                e.setStatus("APPROVED");
                return estRepo.save(e);
        }

        /** EST-002/007/008/009/013: Advanced Glass Costing (Material, Hardware, Accessories, Labor) with Multi-Currency */
        public Map<String, Object> calculateAdvancedCostBreakdown(
                        BigDecimal materialCost,
                        BigDecimal hardwareCost,
                        BigDecimal accessoriesCost,
                        BigDecimal laborCost,
                        String currencyCode) {
                String currency = currencyCode != null && !currencyCode.isBlank()
                                ? currencyCode.trim().toUpperCase() : "AED";
                BigDecimal fxRate = switch (currency) {
                        case "USD" -> new BigDecimal("0.2723");
                        case "EUR" -> new BigDecimal("0.2510");
                        case "SAR" -> new BigDecimal("1.0210");
                        default -> BigDecimal.ONE;
                };
                BigDecimal mat = nz(materialCost);
                BigDecimal hw = nz(hardwareCost);
                BigDecimal acc = nz(accessoriesCost);
                BigDecimal lab = nz(laborCost);
                BigDecimal baseTotal = mat.add(hw).add(acc).add(lab);
                BigDecimal convertedTotal = baseTotal.multiply(fxRate).setScale(2, RoundingMode.HALF_UP);
                return Map.of(
                                "currency", currency,
                                "fxRateFromAed", fxRate,
                                "materialCost", mat.multiply(fxRate).setScale(2, RoundingMode.HALF_UP),
                                "hardwareCost", hw.multiply(fxRate).setScale(2, RoundingMode.HALF_UP),
                                "accessoriesCost", acc.multiply(fxRate).setScale(2, RoundingMode.HALF_UP),
                                "laborCost", lab.multiply(fxRate).setScale(2, RoundingMode.HALF_UP),
                                "totalCost", convertedTotal);
        }

        /** EST-006: Wastage Analytics across estimations */
        @Transactional(readOnly = true)
        public Map<String, Object> getWastageAnalytics() {
                List<EstimationRecordEntity> records = listEstimations();
                BigDecimal totalArea = BigDecimal.ZERO;
                BigDecimal avgWastage = BigDecimal.ZERO;
                BigDecimal avgYield = BigDecimal.ZERO;
                if (!records.isEmpty()) {
                        for (EstimationRecordEntity r : records) {
                                totalArea = totalArea.add(nz(r.getTotalAreaM2()));
                                avgWastage = avgWastage.add(nz(r.getWastagePercent()));
                                avgYield = avgYield.add(nz(r.getYieldPercent()));
                        }
                        BigDecimal count = BigDecimal.valueOf(records.size());
                        avgWastage = avgWastage.divide(count, 2, RoundingMode.HALF_UP);
                        avgYield = avgYield.divide(count, 2, RoundingMode.HALF_UP);
                }
                return Map.of(
                                "estimationsAnalyzed", records.size(),
                                "totalAreaM2", totalArea.setScale(4, RoundingMode.HALF_UP),
                                "averageWastagePercent", avgWastage,
                                "averageYieldPercent", avgYield);
        }

        /** EST-012: Apply pricing revision (margin/discount) and recalculate totals */
        @Transactional
        public EstimationRecordResponse applyPricingRevision(
                        UUID estimationId, BigDecimal marginPercent, BigDecimal discountPercent) {
                EstimationRecordEntity e = estRepo.findByIdAndTenantId(estimationId, TenantContext.currentOrDefault())
                                .orElseThrow(() -> new ResourceNotFoundException("Estimation not found"));
                BigDecimal baseCost = nz(e.getMaterialCost()).add(nz(e.getLaborCost()))
                                .add(nz(e.getProcessingCost())).add(nz(e.getTemperingCost()))
                                .add(nz(e.getLaminationCost())).add(nz(e.getIguCost()))
                                .add(nz(e.getPackingCost())).add(nz(e.getTransportCost()))
                                .add(nz(e.getInstallationCost())).add(nz(e.getOverheadCost()));
                BigDecimal margin = marginPercent != null ? marginPercent : nz(e.getMarginPercent());
                BigDecimal discount = discountPercent != null ? discountPercent : nz(e.getDiscountPercent());
                e.setMarginPercent(margin);
                e.setDiscountPercent(discount);
                BigDecimal withMargin = baseCost.multiply(
                                BigDecimal.ONE.add(margin.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP)));
                BigDecimal net = withMargin.multiply(
                                BigDecimal.ONE.subtract(discount.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP)))
                                .max(BigDecimal.ZERO);
                BigDecimal tax = net.multiply(nz(e.getTaxPercent()))
                                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                e.setTaxAmount(tax);
                e.setFinalAmount(net.add(tax).setScale(2, RoundingMode.HALF_UP));
                return toEstimationDto(estRepo.save(e));
        }

        @Transactional
        public EstimationDetailResponse createFromGlassConfiguration(
                        UUID configurationId,
                        UUID customerId,
                        UUID projectId,
                        String currencyCode,
                        Integer quantity) {
                if (glassConfigRepo == null) {
                        throw new IllegalStateException("GlassConfigurationRepository is not available");
                }
                UUID tenantId = TenantContext.currentOrDefault();
                GlassConfigurationEntity config = glassConfigRepo.findByIdAndTenantIdAndDeletedAtIsNull(configurationId, tenantId)
                                .orElseThrow(() -> new ResourceNotFoundException("Glass configuration not found"));
                if (!"APPROVED".equalsIgnoreCase(config.getStatus())) {
                        throw new ConflictException("Glass configuration must be APPROVED before generating an estimation (current: "
                                        + config.getStatus() + ")");
                }
                int qty = quantity != null && quantity > 0 ? quantity : 1;
                int holes = config.getDrillingCount() != null ? config.getDrillingCount() : 0;
                int cutouts = config.getCutoutCount() != null ? config.getCutoutCount() : 0;

                EstimationItemInput item = new EstimationItemInput(
                                config.getCode() + " - " + config.getName(),
                                config.getGlazingType(),
                                config.getTotalThicknessMm(),
                                config.getWidthMm(),
                                config.getHeightMm(),
                                qty,
                                null,
                                config.isTemperingRequired() ? new BigDecimal("45.00") : BigDecimal.ZERO,
                                "LAMINATED".equalsIgnoreCase(config.getGlazingType()) ? new BigDecimal("60.00") : BigDecimal.ZERO,
                                "IGU".equalsIgnoreCase(config.getGlazingType()) || "DOUBLE".equalsIgnoreCase(config.getGlazingType())
                                                ? new BigDecimal("75.00") : BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                config.getEdgeProcessType(),
                                null,
                                holes,
                                null,
                                cutouts,
                                null,
                                BigDecimal.ZERO,
                                config.isHeatSoakRequired(),
                                null);

                EstimationCreateRequest req = new EstimationCreateRequest(
                                customerId,
                                projectId,
                                null,
                                currencyCode != null ? currencyCode : "AED",
                                null,
                                null,
                                null,
                                BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                null,
                                null,
                                "Generated from approved Glass Configuration " + config.getCode(),
                                List.of(item));
                return toDetailDto(createEstimation(req));
        }

        @Transactional
        public EstimationDetailResponse createFromGlass3dConfiguration(
                        UUID config3dId,
                        UUID customerId,
                        UUID projectId,
                        String currencyCode,
                        Integer quantity) {
                if (glass3dConfigRepo == null) {
                        throw new IllegalStateException("Glass3dConfigurationRepository is not available");
                }
                UUID tenantId = TenantContext.currentOrDefault();
                Glass3dConfigurationEntity config = glass3dConfigRepo.findByIdAndCompanyId(config3dId, tenantId)
                                .orElseThrow(() -> new ResourceNotFoundException("3D Glass configuration not found"));
                if (!"APPROVED".equalsIgnoreCase(config.getStatus())) {
                        throw new ConflictException("3D Glass configuration must be APPROVED before generating an estimation (current: "
                                        + config.getStatus() + ")");
                }
                int qty = quantity != null && quantity > 0 ? quantity : 1;
                String glassType = config.getGlassType() != null ? config.getGlassType() : "SINGLE";
                boolean tempered = "TEMPERED".equalsIgnoreCase(glassType)
                                || "TEMPERED".equalsIgnoreCase(config.getSurfaceTreatment());
                boolean heatSoak = "HEAT_SOAK".equalsIgnoreCase(config.getSurfaceTreatment());

                EstimationItemInput item = new EstimationItemInput(
                                config.getCode() + " - " + config.getName(),
                                glassType,
                                config.getThicknessMm() != null ? config.getThicknessMm() : new BigDecimal("10"),
                                config.getWidthMm() != null ? config.getWidthMm() : new BigDecimal("1000"),
                                config.getHeightMm() != null ? config.getHeightMm() : new BigDecimal("1000"),
                                qty,
                                null,
                                tempered ? new BigDecimal("45.00") : BigDecimal.ZERO,
                                "LAMINATED".equalsIgnoreCase(glassType) ? new BigDecimal("60.00") : BigDecimal.ZERO,
                                "IGU".equalsIgnoreCase(glassType) || "DOUBLE".equalsIgnoreCase(glassType)
                                                ? new BigDecimal("75.00") : BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                config.getEdgeType() != null ? config.getEdgeType() : "ARRIS",
                                null,
                                0,
                                null,
                                0,
                                null,
                                BigDecimal.ZERO,
                                heatSoak,
                                null);

                EstimationCreateRequest req = new EstimationCreateRequest(
                                customerId != null ? customerId : config.getCustomerId(),
                                projectId,
                                null,
                                currencyCode != null ? currencyCode : "AED",
                                null,
                                null,
                                null,
                                BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                BigDecimal.ZERO,
                                null,
                                null,
                                "Generated from approved 3D Studio Configuration " + config.getCode(),
                                List.of(item));
                return toDetailDto(createEstimation(req));
        }

        @Transactional
        public QuotationDetailResponse convertToQuotation(UUID estimationId) {
                EstimationDetail detail = getEstimation(estimationId);
                EstimationRecordEntity e = detail.estimation();
                if (!"APPROVED".equalsIgnoreCase(e.getStatus())) {
                        throw new ConflictException("Estimation must be APPROVED before converting to quotation (current: "
                                        + e.getStatus() + ")");
                }
                List<QuotationItemInput> qItems = detail.items().stream().map(i -> new QuotationItemInput(
                                i.getDescription(),
                                i.getGlassType(),
                                i.getThicknessMm(),
                                i.getWidthMm(),
                                i.getHeightMm(),
                                i.getQuantity(),
                                i.getQuantity() > 0 ? i.getLineTotal().divide(BigDecimal.valueOf(i.getQuantity()), 2,
                                                RoundingMode.HALF_UP) : i.getLineTotal(),
                                null, null))
                                .toList();

                QuotationDetailResponse quote = salesService.createQuotation(new QuotationCreateRequest(
                                e.getCustomerId(), e.getProjectId(), null, e.getId(),
                                e.getCurrencyCode(), BigDecimal.ZERO, e.getTaxPercent(), null,
                                "Generated from Estimation " + e.getEstimationNo(), qItems));
                e.setStatus("QUOTED");
                estRepo.save(e);
                return quote;
        }

        private BigDecimal nz(BigDecimal val) {
                return val != null ? val : BigDecimal.ZERO;
        }

        public List<TaxConfigurationResponse> listTaxConfigDtos() {
                return listTaxConfigs().stream().map(this::toTaxConfigDto).toList();
        }

        @Transactional
        public TaxConfigurationResponse upsertTaxConfigDto(String taxCode, String taxName, String countryCode,
                        BigDecimal ratePercent, boolean isDefault) {
                return toTaxConfigDto(upsertTaxConfig(taxCode, taxName, countryCode, ratePercent, isDefault));
        }

        public List<EstimationRecordResponse> listEstimationDtos() {
                return listEstimations().stream().map(this::toEstimationDto).toList();
        }

        public EstimationDetailResponse getEstimationDto(UUID id) {
                return toDetailDto(getEstimation(id));
        }

        @Transactional
        public EstimationDetailResponse createEstimationDto(EstimationCreateRequest req) {
                return toDetailDto(createEstimation(req));
        }

        @Transactional
        public EstimationRecordResponse approveEstimationDto(UUID id) {
                return toEstimationDto(approveEstimation(id));
        }

        @Override
        public Optional<PlannedCostBreakdown> findPlannedCost(UUID estimationId) {
                if (estimationId == null) return Optional.empty();
                return estRepo.findByIdAndTenantId(estimationId, TenantContext.currentOrDefault())
                                .map(this::toPlannedCostBreakdown);
        }

        @Override
        public Optional<PlannedCostBreakdown> findLatestApprovedPlannedCostForCustomerOrProject(UUID customerId, UUID projectId) {
                UUID tenantId = TenantContext.currentOrDefault();
                List<EstimationRecordEntity> candidates = estRepo.findByTenantIdOrderByCreatedAtDesc(tenantId);
                return candidates.stream()
                                .filter(e -> projectId != null ? projectId.equals(e.getProjectId())
                                                : (customerId != null && customerId.equals(e.getCustomerId())))
                                .filter(e -> "APPROVED".equalsIgnoreCase(e.getStatus()) || "QUOTED".equalsIgnoreCase(e.getStatus()))
                                .findFirst()
                                .or(() -> candidates.stream()
                                                .filter(e -> customerId != null && customerId.equals(e.getCustomerId()))
                                                .findFirst())
                                .map(this::toPlannedCostBreakdown);
        }

        private PlannedCostBreakdown toPlannedCostBreakdown(EstimationRecordEntity e) {
                BigDecimal material = nz(e.getMaterialCost());
                BigDecimal furnace = nz(e.getTemperingCost());
                BigDecimal labor = nz(e.getLaborCost()).add(nz(e.getProcessingCost()))
                                .add(nz(e.getLaminationCost())).add(nz(e.getIguCost()));
                BigDecimal reworkAllowance = BigDecimal.ZERO;
                BigDecimal total = material.add(furnace).add(labor).add(reworkAllowance);
                return new PlannedCostBreakdown(
                                e.getId(),
                                e.getEstimationNo(),
                                e.getCurrencyCode(),
                                material,
                                furnace,
                                labor,
                                reworkAllowance,
                                total
                );
        }

        public TaxConfigurationResponse toTaxConfigDto(TaxConfigurationEntity t) {
                return new TaxConfigurationResponse(
                                t.getId(), t.getTenantId(), t.getTaxCode(), t.getTaxName(),
                                t.getCountryCode(), t.getRatePercent(), t.isDefault(), t.isActive(), t.getCreatedAt()
                );
        }

        public EstimationRecordResponse toEstimationDto(EstimationRecordEntity e) {
                return new EstimationRecordResponse(
                                e.getId(), e.getTenantId(), e.getEstimationNo(), e.getCustomerId(),
                                e.getProjectId(), e.getSurveyId(), e.getStatus(), e.getCurrencyCode(),
                                e.getTotalAreaM2(), e.getTotalAreaSqft(), e.getSheetWidthMm(), e.getSheetHeightMm(),
                                e.getWastagePercent(), e.getYieldPercent(), e.getMaterialCost(), e.getLaborCost(),
                                e.getProcessingCost(), e.getTemperingCost(), e.getLaminationCost(), e.getIguCost(),
                                e.getPackingCost(), e.getTransportCost(), e.getInstallationCost(), e.getOverheadCost(),
                                e.getMarginPercent(), e.getDiscountPercent(), e.getTaxCode(), e.getTaxPercent(),
                                e.getTaxAmount(), e.getFinalAmount(), e.getFormulaConfigJson(), e.getNotes(),
                                e.getCreatedBy(), e.getCreatedAt(), e.getUpdatedAt()
                );
        }

        public EstimationRecordItemResponse toEstimationItemDto(EstimationRecordItemEntity i) {
                return new EstimationRecordItemResponse(
                                i.getId(), i.getTenantId(), i.getEstimationId(), i.getLineNo(),
                                i.getDescription(), i.getGlassType(), i.getThicknessMm(),
                                i.getWidthMm(), i.getHeightMm(), i.getQuantity(), i.getAreaM2(),
                                i.getAreaSqft(), i.getUnitRatePerM2(), i.getTemperingRatePerM2(),
                                i.getLaminationRatePerM2(), i.getIguRatePerM2(), i.getProcessingCost(),
                                i.getLaborCost(), i.getLineTotal()
                );
        }

        public EstimationDetailResponse toDetailDto(EstimationDetail detail) {
                return new EstimationDetailResponse(
                                toEstimationDto(detail.estimation()),
                                detail.items().stream().map(this::toEstimationItemDto).toList(),
                                detail.estimatedSheetsRequired()
                );
        }
}
