package com.project.modules.estimation.application.service;

import com.project.modules.estimation.domain.model.*;
import com.project.modules.estimation.infrastructure.repository.*;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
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
import java.util.List;
import java.util.UUID;

@Service
public class EstimationService {

        private static final BigDecimal SQFT_PER_M2 = new BigDecimal("10.7639104");

        private final EstimationRecordRepository estRepo;
        private final EstimationRecordItemRepository itemRepo;
        private final TaxConfigurationRepository taxRepo;
        private final SiteSurveyRepository surveyRepo;
        private final SiteSurveyOpeningRepository openingRepo;
        private final SalesService salesService;

        public EstimationService(
                        EstimationRecordRepository estRepo,
                        EstimationRecordItemRepository itemRepo,
                        TaxConfigurationRepository taxRepo,
                        SiteSurveyRepository surveyRepo,
                        SiteSurveyOpeningRepository openingRepo,
                        SalesService salesService) {
                this.estRepo = estRepo;
                this.itemRepo = itemRepo;
                this.taxRepo = taxRepo;
                this.surveyRepo = surveyRepo;
                this.openingRepo = openingRepo;
                this.salesService = salesService;
        }

        private String actor() {
                Authentication auth = SecurityContextHolder.getContext().getAuthentication();
                return auth != null ? auth.getName() : "system";
        }

        public record EstimationItemInput(
                        String description, String glassType, BigDecimal thicknessMm,
                        BigDecimal widthMm, BigDecimal heightMm, int quantity,
                        BigDecimal unitRatePerM2, BigDecimal temperingRatePerM2,
                        BigDecimal laminationRatePerM2, BigDecimal iguRatePerM2,
                        BigDecimal processingCost, BigDecimal laborCost) {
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

                List<EstimationRecordItemEntity> savedItems = new ArrayList<>();
                if (itemInputs != null) {
                        int lineNo = 1;
                        for (EstimationItemInput in : itemInputs) {
                                int qty = Math.max(1, in.quantity());
                                BigDecimal areaM2 = in.widthMm().multiply(in.heightMm())
                                                .divide(BigDecimal.valueOf(1_000_000), 4, RoundingMode.HALF_UP)
                                                .multiply(BigDecimal.valueOf(qty));
                                BigDecimal areaSqft = areaM2.multiply(SQFT_PER_M2).setScale(4, RoundingMode.HALF_UP);

                                BigDecimal matCost = areaM2.multiply(nz(in.unitRatePerM2())).setScale(2,
                                                RoundingMode.HALF_UP);
                                BigDecimal tempCost = areaM2.multiply(nz(in.temperingRatePerM2())).setScale(2,
                                                RoundingMode.HALF_UP);
                                BigDecimal lamCost = areaM2.multiply(nz(in.laminationRatePerM2())).setScale(2,
                                                RoundingMode.HALF_UP);
                                BigDecimal iguCost = areaM2.multiply(nz(in.iguRatePerM2())).setScale(2,
                                                RoundingMode.HALF_UP);
                                BigDecimal procCost = nz(in.processingCost());
                                BigDecimal labCost = nz(in.laborCost());
                                BigDecimal lineTotal = matCost.add(tempCost).add(lamCost).add(iguCost).add(procCost)
                                                .add(labCost);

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
                                item.setTemperingRatePerM2(nz(in.temperingRatePerM2()));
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
                e.setStatus("APPROVED");
                return estRepo.save(e);
        }

        @Transactional
        public QuotationDetailResponse convertToQuotation(UUID estimationId) {
                EstimationDetail detail = getEstimation(estimationId);
                EstimationRecordEntity e = detail.estimation();
                List<QuotationItemInput> qItems = detail.items().stream().map(i -> new QuotationItemInput(
                                i.getDescription(),
                                i.getGlassType(),
                                i.getThicknessMm(),
                                i.getWidthMm(),
                                i.getHeightMm(),
                                i.getQuantity(),
                                i.getQuantity() > 0 ? i.getLineTotal().divide(BigDecimal.valueOf(i.getQuantity()), 2,
                                                RoundingMode.HALF_UP) : i.getLineTotal()))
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
}
