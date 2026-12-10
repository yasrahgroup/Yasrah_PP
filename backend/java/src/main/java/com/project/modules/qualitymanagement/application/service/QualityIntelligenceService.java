package com.project.modules.qualitymanagement.application.service;

import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.qualitymanagement.application.dto.QualityIntelligenceDtos.*;
import com.project.modules.qualitymanagement.domain.model.NcrEntity;
import com.project.modules.qualitymanagement.domain.model.QcDefectCategoryEntity;
import com.project.modules.qualitymanagement.domain.model.QcInspectionResultEntity;
import com.project.modules.qualitymanagement.infrastructure.repository.NcrRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.QcDefectCategoryRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.QcInspectionResultRepository;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;

@Service
public class QualityIntelligenceService {

    private static final BigDecimal THREE = BigDecimal.valueOf(3);
    private static final BigDecimal SIX = BigDecimal.valueOf(6);

    private final QcInspectionResultRepository resultRepository;
    private final NcrRepository ncrRepository;
    private final QcDefectCategoryRepository defectCategoryRepository;
    private final JobCardRepository jobCardRepository;
    private final ProductionOrderRepository productionOrderRepository;

    public QualityIntelligenceService(
            QcInspectionResultRepository resultRepository,
            NcrRepository ncrRepository,
            QcDefectCategoryRepository defectCategoryRepository,
            JobCardRepository jobCardRepository,
            ProductionOrderRepository productionOrderRepository
    ) {
        this.resultRepository = resultRepository;
        this.ncrRepository = ncrRepository;
        this.defectCategoryRepository = defectCategoryRepository;
        this.jobCardRepository = jobCardRepository;
        this.productionOrderRepository = productionOrderRepository;
    }

    @Transactional
    public InspectionMeasurementResponse recordMeasurement(InspectionMeasurementCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        verifyJobCardInTenant(req.jobCardId(), tenantId);

        if (req.lowerSpecLimit() != null && req.upperSpecLimit() != null
                && req.lowerSpecLimit().compareTo(req.upperSpecLimit()) > 0) {
            throw new BusinessRuleException("lowerSpecLimit cannot exceed upperSpecLimit");
        }

        boolean withinSpec = isWithinSpec(req.measuredValue(), req.lowerSpecLimit(), req.upperSpecLimit());
        boolean passed = req.passed() != null ? req.passed() : withinSpec;

        QcInspectionResultEntity entity = new QcInspectionResultEntity();
        entity.setTenantId(tenantId);
        entity.setInspectionId(req.inspectionId());
        entity.setTemplateId(req.templateId());
        entity.setJobCardId(req.jobCardId());
        entity.setPassportId(req.passportId());
        entity.setParameterName(req.parameterName().trim());
        entity.setMeasuredValue(req.measuredValue());
        entity.setLowerSpecLimit(req.lowerSpecLimit());
        entity.setUpperSpecLimit(req.upperSpecLimit());
        entity.setPassed(passed);
        entity.setInspectedAt(Instant.now());

        return toMeasurementResponse(resultRepository.saveAndFlush(entity));
    }

    @Transactional(readOnly = true)
    public List<InspectionMeasurementResponse> listMeasurements(UUID jobCardId, String parameterName) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<QcInspectionResultEntity> rows;
        if (jobCardId != null) {
            rows = resultRepository.findByTenantIdAndJobCardIdOrderByInspectedAtAsc(tenantId, jobCardId);
        } else if (parameterName != null && !parameterName.isBlank()) {
            rows = resultRepository.findByTenantIdAndParameterNameOrderByInspectedAtAsc(tenantId, parameterName.trim());
        } else {
            rows = resultRepository.findByTenantIdOrderByInspectedAtAsc(tenantId);
        }

        return rows.stream()
                .filter(r -> parameterName == null || parameterName.isBlank()
                        || parameterName.trim().equalsIgnoreCase(r.getParameterName()))
                .map(QualityIntelligenceService::toMeasurementResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public DefectParetoResponse computeDefectPareto(Instant from, Instant to) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<NcrEntity> ncrs = ncrRepository.findByTenantIdOrderByCreatedAtDesc(tenantId).stream()
                .filter(n -> from == null || (n.getCreatedAt() != null && !n.getCreatedAt().isBefore(from)))
                .filter(n -> to == null || (n.getCreatedAt() != null && !n.getCreatedAt().isAfter(to)))
                .toList();

        if (ncrs.isEmpty()) {
            return new DefectParetoResponse(0L, List.of());
        }

        Map<UUID, QcDefectCategoryEntity> categories = new HashMap<>();
        for (QcDefectCategoryEntity c : defectCategoryRepository.findByTenantIdAndActiveTrueOrderByCodeAsc(tenantId)) {
            categories.put(c.getId(), c);
        }

        Map<String, ParetoAccumulator> buckets = new LinkedHashMap<>();
        for (NcrEntity ncr : ncrs) {
            final NcrEntity currentNcr = ncr;
            UUID catId = currentNcr.getDefectCategoryId();
            QcDefectCategoryEntity cat = catId != null ? categories.get(catId) : null;
            if (cat == null && catId != null) {
                cat = defectCategoryRepository.findById(catId)
                        .filter(c -> tenantId.equals(c.getTenantId()))
                        .orElse(null);
                if (cat != null) {
                    categories.put(catId, cat);
                }
            }

            final QcDefectCategoryEntity resolvedCat = cat;
            String key = resolvedCat != null ? resolvedCat.getId().toString() : "UNCLASSIFIED";
            String code = resolvedCat != null ? resolvedCat.getCode() : "UNCLASSIFIED";
            String name = resolvedCat != null ? resolvedCat.getName() : "Unclassified Defect";
            String severity = resolvedCat != null ? resolvedCat.getSeverity() : currentNcr.getSeverity();

            ParetoAccumulator acc = buckets.computeIfAbsent(
                    key, k -> new ParetoAccumulator(resolvedCat != null ? resolvedCat.getId() : null, code, name, severity)
            );
            acc.count++;
            if (currentNcr.getScrapQuantitySqm() != null) {
                acc.totalScrap = acc.totalScrap.add(ncr.getScrapQuantitySqm());
            }
        }

        List<ParetoAccumulator> sorted = buckets.values().stream()
                .sorted(Comparator.comparingLong((ParetoAccumulator a) -> a.count).reversed()
                        .thenComparing(a -> a.code))
                .toList();

        long totalNcrs = ncrs.size();
        double cumulative = 0.0;
        List<DefectParetoItem> items = new ArrayList<>();
        for (int i = 0; i < sorted.size(); i++) {
            ParetoAccumulator acc = sorted.get(i);
            double pct = round2((acc.count * 100.0) / totalNcrs);
            cumulative = (i == sorted.size() - 1) ? 100.0 : round2(Math.min(100.0, cumulative + pct));
            items.add(new DefectParetoItem(
                    acc.defectCategoryId,
                    acc.code,
                    acc.name,
                    acc.severity,
                    acc.count,
                    pct,
                    cumulative,
                    acc.totalScrap
            ));
        }

        return new DefectParetoResponse(totalNcrs, items);
    }

    @Transactional(readOnly = true)
    public SpcReportResponse computeSpcMetrics(String parameterName, UUID jobCardId, Instant from, Instant to) {
        if (parameterName == null || parameterName.isBlank()) {
            throw new BusinessRuleException("parameterName is required for SPC calculation");
        }
        UUID tenantId = TenantContext.currentOrDefault();
        String targetParam = parameterName.trim();

        List<QcInspectionResultEntity> rawRows = jobCardId != null
                ? resultRepository.findByTenantIdAndJobCardIdOrderByInspectedAtAsc(tenantId, jobCardId)
                : resultRepository.findByTenantIdAndParameterNameOrderByInspectedAtAsc(tenantId, targetParam);

        List<QcInspectionResultEntity> rows = rawRows.stream()
                .filter(r -> targetParam.equalsIgnoreCase(r.getParameterName()))
                .filter(r -> from == null || (r.getInspectedAt() != null && !r.getInspectedAt().isBefore(from)))
                .filter(r -> to == null || (r.getInspectedAt() != null && !r.getInspectedAt().isAfter(to)))
                .toList();

        if (rows.isEmpty()) {
            return new SpcReportResponse(
                    targetParam, 0, BigDecimal.ZERO, BigDecimal.ZERO,
                    BigDecimal.ZERO, BigDecimal.ZERO, null, null, null, null, 0, List.of()
            );
        }

        int n = rows.size();
        BigDecimal sum = BigDecimal.ZERO;
        BigDecimal latestLsl = null;
        BigDecimal latestUsl = null;

        for (QcInspectionResultEntity r : rows) {
            sum = sum.add(r.getMeasuredValue());
            if (r.getLowerSpecLimit() != null) {
                latestLsl = r.getLowerSpecLimit();
            }
            if (r.getUpperSpecLimit() != null) {
                latestUsl = r.getUpperSpecLimit();
            }
        }

        BigDecimal mean = sum.divide(BigDecimal.valueOf(n), 4, RoundingMode.HALF_UP);
        BigDecimal sigma = BigDecimal.ZERO;
        if (n > 1) {
            double meanD = mean.doubleValue();
            double sqSum = 0.0;
            for (QcInspectionResultEntity r : rows) {
                double diff = r.getMeasuredValue().doubleValue() - meanD;
                sqSum += diff * diff;
            }
            double sampleStdDev = Math.sqrt(sqSum / (n - 1));
            sigma = BigDecimal.valueOf(sampleStdDev).setScale(4, RoundingMode.HALF_UP);
        }

        BigDecimal threeSigma = sigma.multiply(THREE);
        BigDecimal ucl = mean.add(threeSigma).setScale(4, RoundingMode.HALF_UP);
        BigDecimal lcl = mean.subtract(threeSigma).setScale(4, RoundingMode.HALF_UP);

        BigDecimal cp = null;
        BigDecimal cpk = null;
        if (sigma.compareTo(BigDecimal.ZERO) > 0) {
            if (latestLsl != null && latestUsl != null) {
                cp = latestUsl.subtract(latestLsl)
                        .divide(sigma.multiply(SIX), 4, RoundingMode.HALF_UP);
                BigDecimal cpu = latestUsl.subtract(mean).divide(threeSigma, 4, RoundingMode.HALF_UP);
                BigDecimal cpl = mean.subtract(latestLsl).divide(threeSigma, 4, RoundingMode.HALF_UP);
                cpk = cpu.min(cpl);
            } else if (latestUsl != null) {
                cpk = latestUsl.subtract(mean).divide(threeSigma, 4, RoundingMode.HALF_UP);
            } else if (latestLsl != null) {
                cpk = mean.subtract(latestLsl).divide(threeSigma, 4, RoundingMode.HALF_UP);
            }
        }

        int outOfControlCount = 0;
        List<SpcMeasurementPoint> points = new ArrayList<>(n);
        for (QcInspectionResultEntity r : rows) {
            BigDecimal val = r.getMeasuredValue();
            boolean outsideControl = sigma.compareTo(BigDecimal.ZERO) > 0
                    && (val.compareTo(ucl) > 0 || val.compareTo(lcl) < 0);
            boolean outsideSpec = !isWithinSpec(val,
                    r.getLowerSpecLimit() != null ? r.getLowerSpecLimit() : latestLsl,
                    r.getUpperSpecLimit() != null ? r.getUpperSpecLimit() : latestUsl);
            boolean ooc = outsideControl || outsideSpec || !r.isPassed();
            if (ooc) {
                outOfControlCount++;
            }
            points.add(new SpcMeasurementPoint(
                    r.getId(),
                    r.getJobCardId(),
                    val,
                    r.isPassed(),
                    ooc,
                    r.getInspectedAt()
            ));
        }

        return new SpcReportResponse(
                targetParam,
                n,
                mean,
                sigma,
                ucl,
                lcl,
                latestLsl,
                latestUsl,
                cp,
                cpk,
                outOfControlCount,
                points
        );
    }

    @Transactional(readOnly = true)
    public ReleaseReadinessResponse evaluateReleaseReadiness(UUID jobCardId) {
        UUID tenantId = TenantContext.currentOrDefault();
        verifyJobCardInTenant(jobCardId, tenantId);

        List<NcrEntity> ncrs = ncrRepository.findByTenantIdAndJobCardIdOrderByCreatedAtDesc(tenantId, jobCardId);
        List<QcInspectionResultEntity> measurements = resultRepository
                .findByTenantIdAndJobCardIdOrderByInspectedAtAsc(tenantId, jobCardId);

        int openNcrCount = 0;
        int blockingNcrCount = 0;
        List<String> blockingReasons = new ArrayList<>();

        for (NcrEntity ncr : ncrs) {
            if (!"CLOSED".equalsIgnoreCase(ncr.getStatus())) {
                openNcrCount++;
                if ("CRITICAL".equalsIgnoreCase(ncr.getSeverity()) || "MAJOR".equalsIgnoreCase(ncr.getSeverity())) {
                    blockingNcrCount++;
                    blockingReasons.add("Open " + ncr.getSeverity() + " NCR: " + ncr.getNcrNumber() + " (" + ncr.getStatus() + ")");
                }
            }
        }

        int failedMeasurementCount = 0;
        for (QcInspectionResultEntity m : measurements) {
            if (!m.isPassed()) {
                failedMeasurementCount++;
                blockingReasons.add("Failed QC measurement: " + m.getParameterName() + " = " + m.getMeasuredValue());
            }
        }

        boolean ready = blockingNcrCount == 0 && failedMeasurementCount == 0;
        return new ReleaseReadinessResponse(
                jobCardId,
                ready,
                openNcrCount,
                blockingNcrCount,
                failedMeasurementCount,
                measurements.size(),
                blockingReasons
        );
    }

    private void verifyJobCardInTenant(UUID jobCardId, UUID tenantId) {
        JobCardEntity jc = jobCardRepository.findById(jobCardId)
                .orElseThrow(() -> new ResourceNotFoundException("Job card not found: " + jobCardId));
        ProductionOrderEntity order = productionOrderRepository.findById(jc.getProductionOrderId()).orElse(null);
        if (order != null && !tenantId.equals(order.getTenantId())) {
            throw new ResourceNotFoundException("Job card not found in tenant: " + jobCardId);
        }
    }

    private static boolean isWithinSpec(BigDecimal value, BigDecimal lsl, BigDecimal usl) {
        if (lsl != null && value.compareTo(lsl) < 0) {
            return false;
        }
        if (usl != null && value.compareTo(usl) > 0) {
            return false;
        }
        return true;
    }

    private static double round2(double val) {
        return BigDecimal.valueOf(val).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private static InspectionMeasurementResponse toMeasurementResponse(QcInspectionResultEntity e) {
        return new InspectionMeasurementResponse(
                e.getId(),
                e.getTenantId(),
                e.getInspectionId(),
                e.getTemplateId(),
                e.getJobCardId(),
                e.getPassportId(),
                e.getParameterName(),
                e.getMeasuredValue(),
                e.getLowerSpecLimit(),
                e.getUpperSpecLimit(),
                e.isPassed(),
                e.getInspectedAt()
        );
    }

    private static class ParetoAccumulator {
        final UUID defectCategoryId;
        final String code;
        final String name;
        final String severity;
        long count = 0;
        BigDecimal totalScrap = BigDecimal.ZERO;

        ParetoAccumulator(UUID defectCategoryId, String code, String name, String severity) {
            this.defectCategoryId = defectCategoryId;
            this.code = code;
            this.name = name;
            this.severity = severity;
        }
    }
}
