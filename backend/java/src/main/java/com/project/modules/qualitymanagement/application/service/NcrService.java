package com.project.modules.qualitymanagement.application.service;

import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.qualitymanagement.api.QualityScrapRecordedEvent;
import com.project.modules.qualitymanagement.application.dto.QualityIntelligenceDtos.*;
import com.project.modules.qualitymanagement.domain.model.CapaActionEntity;
import com.project.modules.qualitymanagement.domain.model.NcrEntity;
import com.project.modules.qualitymanagement.domain.model.QcDefectCategoryEntity;
import com.project.modules.qualitymanagement.infrastructure.repository.CapaActionRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.NcrRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.QcDefectCategoryRepository;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

@Service
public class NcrService {

    private static final Set<String> VALID_SEVERITIES = Set.of("MINOR", "MAJOR", "CRITICAL");
    private static final Set<String> VALID_DISPOSITIONS = Set.of("REWORK", "SCRAP", "CONCESSION");
    private static final Set<String> VALID_OPEN_STATUSES = Set.of("OPEN", "CONTAINMENT");

    private final NcrRepository ncrRepository;
    private final QcDefectCategoryRepository defectCategoryRepository;
    private final JobCardRepository jobCardRepository;
    private final ProductionOrderRepository productionOrderRepository;
    private final ApplicationEventPublisher eventPublisher;
    private final CapaActionRepository capaRepository;

    public NcrService(
            NcrRepository ncrRepository,
            QcDefectCategoryRepository defectCategoryRepository,
            JobCardRepository jobCardRepository,
            ProductionOrderRepository productionOrderRepository,
            ApplicationEventPublisher eventPublisher
    ) {
        this(ncrRepository, defectCategoryRepository, jobCardRepository, productionOrderRepository,
                eventPublisher, (CapaActionRepository) null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public NcrService(
            NcrRepository ncrRepository,
            QcDefectCategoryRepository defectCategoryRepository,
            JobCardRepository jobCardRepository,
            ProductionOrderRepository productionOrderRepository,
            ApplicationEventPublisher eventPublisher,
            org.springframework.beans.factory.ObjectProvider<CapaActionRepository> capaRepositoryProvider
    ) {
        this(ncrRepository, defectCategoryRepository, jobCardRepository, productionOrderRepository,
                eventPublisher, capaRepositoryProvider != null ? capaRepositoryProvider.getIfAvailable() : null);
    }

    public NcrService(
            NcrRepository ncrRepository,
            QcDefectCategoryRepository defectCategoryRepository,
            JobCardRepository jobCardRepository,
            ProductionOrderRepository productionOrderRepository,
            ApplicationEventPublisher eventPublisher,
            CapaActionRepository capaRepository
    ) {
        this.ncrRepository = ncrRepository;
        this.defectCategoryRepository = defectCategoryRepository;
        this.jobCardRepository = jobCardRepository;
        this.productionOrderRepository = productionOrderRepository;
        this.eventPublisher = eventPublisher;
        this.capaRepository = capaRepository;
    }

    /** Quality CAPA (Corrective and Preventive Action) management */
    @Transactional(readOnly = true)
    public List<CapaActionEntity> listCapaActions(UUID ncrId) {
        if (capaRepository == null) return List.of();
        return capaRepository.findByTenantIdAndNcrIdOrderByCreatedAtDesc(TenantContext.currentOrDefault(), ncrId);
    }

    @Transactional
    public CapaActionEntity createCapaAction(
            UUID ncrId, String actionType, String ownerUsername, java.time.LocalDate dueDate, String description
    ) {
        if (capaRepository == null) throw new IllegalStateException("CapaActionRepository is not available");
        if (description == null || description.isBlank()) throw new IllegalArgumentException("CAPA description is required");
        UUID tenantId = TenantContext.currentOrDefault();
        ncrRepository.findByIdAndTenantId(ncrId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("NCR not found"));
        CapaActionEntity capa = new CapaActionEntity();
        capa.setTenantId(tenantId);
        capa.setNcrId(ncrId);
        capa.setActionType(actionType != null && !actionType.isBlank() ? actionType.trim().toUpperCase() : "CORRECTIVE");
        capa.setOwnerUsername(ownerUsername);
        capa.setDueDate(dueDate);
        capa.setDescription(description.trim());
        capa.setStatus("OPEN");
        return capaRepository.save(capa);
    }

    @Transactional
    public CapaActionEntity completeCapaAction(UUID capaId, String verificationNotes) {
        if (capaRepository == null) throw new IllegalStateException("CapaActionRepository is not available");
        UUID tenantId = TenantContext.currentOrDefault();
        CapaActionEntity capa = capaRepository.findByIdAndTenantId(capaId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("CAPA action not found"));
        capa.setStatus("COMPLETED");
        capa.setVerificationNotes(verificationNotes);
        capa.setCompletedAt(Instant.now());
        return capaRepository.save(capa);
    }

    @Transactional
    public NcrResponse createNcr(NcrCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        verifyJobCardInTenant(req.jobCardId(), tenantId);

        if (req.defectCategoryId() != null) {
            QcDefectCategoryEntity cat = defectCategoryRepository.findById(req.defectCategoryId())
                    .filter(c -> tenantId.equals(c.getTenantId()))
                    .orElseThrow(() -> new ResourceNotFoundException("Defect category not found: " + req.defectCategoryId()));
            if (!cat.isActive()) {
                throw new BusinessRuleException("Defect category is inactive: " + cat.getCode());
            }
        }

        String severity = normalizeEnum(req.severity(), "MAJOR", VALID_SEVERITIES, "severity");
        String disposition = normalizeEnum(req.disposition(), "REWORK", VALID_DISPOSITIONS, "disposition");
        BigDecimal scrapQty = req.scrapQuantitySqm() != null ? req.scrapQuantitySqm() : BigDecimal.ZERO;
        if (scrapQty.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessRuleException("scrapQuantitySqm cannot be negative");
        }

        String ncrNumber = req.ncrNumber() != null && !req.ncrNumber().isBlank()
                ? req.ncrNumber().trim().toUpperCase()
                : "NCR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        if (ncrRepository.findByTenantIdAndNcrNumber(tenantId, ncrNumber).isPresent()) {
            throw new BusinessRuleException("NCR number already exists: " + ncrNumber);
        }

        NcrEntity entity = new NcrEntity();
        entity.setTenantId(tenantId);
        entity.setNcrNumber(ncrNumber);
        entity.setJobCardId(req.jobCardId());
        entity.setPassportId(req.passportId());
        entity.setDefectCategoryId(req.defectCategoryId());
        entity.setSeverity(severity);
        entity.setRootCause(req.rootCause());
        entity.setContainmentAction(req.containmentAction());
        entity.setDisposition(disposition);
        entity.setScrapQuantitySqm(scrapQty);
        entity.setStatus("OPEN");
        entity.setAssignedToUserId(req.assignedToUserId());

        NcrEntity saved = ncrRepository.saveAndFlush(entity);

        if ("SCRAP".equals(disposition) && scrapQty.compareTo(BigDecimal.ZERO) > 0) {
            publishScrapEvent(saved, scrapQty);
        }

        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<NcrResponse> listNcrs(String status, UUID jobCardId, String severity) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<NcrEntity> rows;
        if (jobCardId != null) {
            rows = ncrRepository.findByTenantIdAndJobCardIdOrderByCreatedAtDesc(tenantId, jobCardId);
        } else if (status != null && !status.isBlank()) {
            rows = ncrRepository.findByTenantIdAndStatusOrderByCreatedAtDesc(tenantId, status.trim().toUpperCase());
        } else {
            rows = ncrRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
        }

        return rows.stream()
                .filter(n -> status == null || status.isBlank() || status.trim().equalsIgnoreCase(n.getStatus()))
                .filter(n -> severity == null || severity.isBlank() || severity.trim().equalsIgnoreCase(n.getSeverity()))
                .map(NcrService::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public NcrResponse getNcr(UUID id) {
        UUID tenantId = TenantContext.currentOrDefault();
        NcrEntity ncr = ncrRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("NCR not found: " + id));
        return toResponse(ncr);
    }

    @Transactional
    public NcrResponse updateDisposition(UUID id, NcrDispositionUpdateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        NcrEntity ncr = ncrRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("NCR not found: " + id));

        assertExpectedVersion(ncr, req.expectedVersion());
        if ("CLOSED".equals(ncr.getStatus())) {
            throw new BusinessRuleException("Cannot update disposition on a closed NCR");
        }

        String newDisposition = normalizeEnum(req.disposition(), null, VALID_DISPOSITIONS, "disposition");
        String prevDisposition = ncr.getDisposition();
        BigDecimal prevScrap = ncr.getScrapQuantitySqm() != null ? ncr.getScrapQuantitySqm() : BigDecimal.ZERO;

        BigDecimal newScrap = req.scrapQuantitySqm() != null ? req.scrapQuantitySqm() : prevScrap;
        if (newScrap.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessRuleException("scrapQuantitySqm cannot be negative");
        }

        if (req.status() != null && !req.status().isBlank()) {
            String targetStatus = req.status().trim().toUpperCase();
            if (!VALID_OPEN_STATUSES.contains(targetStatus)) {
                throw new BusinessRuleException("Invalid disposition update status (use /close to close NCR): " + req.status());
            }
            ncr.setStatus(targetStatus);
        }

        ncr.setDisposition(newDisposition);
        ncr.setScrapQuantitySqm(newScrap);
        if (req.rootCause() != null) {
            ncr.setRootCause(req.rootCause());
        }
        if (req.containmentAction() != null) {
            ncr.setContainmentAction(req.containmentAction());
        }

        NcrEntity saved = ncrRepository.saveAndFlush(ncr);

        if ("SCRAP".equals(newDisposition) && newScrap.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal eventScrapQty = !"SCRAP".equals(prevDisposition)
                    ? newScrap
                    : newScrap.subtract(prevScrap);
            if (eventScrapQty.compareTo(BigDecimal.ZERO) > 0) {
                publishScrapEvent(saved, eventScrapQty);
            }
        }

        return toResponse(saved);
    }

    @Transactional
    public NcrResponse closeNcr(UUID id, NcrCloseRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        NcrEntity ncr = ncrRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("NCR not found: " + id));

        assertExpectedVersion(ncr, req != null ? req.expectedVersion() : null);
        if ("CLOSED".equals(ncr.getStatus())) {
            throw new BusinessRuleException("NCR is already closed");
        }

        if (req != null) {
            if (req.rootCause() != null && !req.rootCause().isBlank()) {
                ncr.setRootCause(req.rootCause());
            }
            if (req.containmentAction() != null && !req.containmentAction().isBlank()) {
                ncr.setContainmentAction(req.containmentAction());
            }
        }

        ncr.setStatus("CLOSED");
        ncr.setClosedAt(Instant.now());
        NcrEntity saved = ncrRepository.saveAndFlush(ncr);
        return toResponse(saved);
    }

    private void verifyJobCardInTenant(UUID jobCardId, UUID tenantId) {
        JobCardEntity jc = jobCardRepository.findById(jobCardId)
                .orElseThrow(() -> new ResourceNotFoundException("Job card not found: " + jobCardId));
        ProductionOrderEntity order = productionOrderRepository.findById(jc.getProductionOrderId()).orElse(null);
        if (order != null && !tenantId.equals(order.getTenantId())) {
            throw new ResourceNotFoundException("Job card not found in tenant: " + jobCardId);
        }
    }

    private void publishScrapEvent(NcrEntity ncr, BigDecimal scrapQty) {
        eventPublisher.publishEvent(new QualityScrapRecordedEvent(
                ncr.getTenantId(),
                ncr.getId(),
                ncr.getJobCardId(),
                ncr.getPassportId(),
                scrapQty,
                Instant.now()
        ));
    }

    private static void assertExpectedVersion(NcrEntity ncr, Long expectedVersion) {
        if (expectedVersion != null && !Objects.equals(ncr.getVersion(), expectedVersion)) {
            throw new ConflictException("NCR was modified concurrently", Map.of(
                    "entity_type", "ncr_report",
                    "entity_id", ncr.getId().toString(),
                    "expected_version", expectedVersion,
                    "current_version", ncr.getVersion()
            ));
        }
    }

    private static String normalizeEnum(String value, String defaultVal, Set<String> allowed, String fieldName) {
        if (value == null || value.isBlank()) {
            if (defaultVal != null) {
                return defaultVal;
            }
            throw new BusinessRuleException(fieldName + " is required");
        }
        String normalized = value.trim().toUpperCase();
        if (!allowed.contains(normalized)) {
            throw new BusinessRuleException("Invalid " + fieldName + ": " + value + ". Allowed: " + allowed);
        }
        return normalized;
    }

    public static NcrResponse toResponse(NcrEntity e) {
        return new NcrResponse(
                e.getId(),
                e.getTenantId(),
                e.getNcrNumber(),
                e.getJobCardId(),
                e.getPassportId(),
                e.getDefectCategoryId(),
                e.getSeverity(),
                e.getRootCause(),
                e.getContainmentAction(),
                e.getDisposition(),
                e.getScrapQuantitySqm(),
                e.getStatus(),
                e.getAssignedToUserId(),
                e.getClosedAt(),
                e.getVersion(),
                e.getCreatedAt(),
                e.getUpdatedAt()
        );
    }
}
