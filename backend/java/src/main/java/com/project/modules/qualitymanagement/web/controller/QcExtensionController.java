package com.project.modules.qualitymanagement.web.controller;

import com.project.modules.qualitymanagement.application.dto.QualityIntelligenceDtos.*;
import com.project.modules.qualitymanagement.domain.model.*;
import com.project.modules.qualitymanagement.infrastructure.repository.*;
import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.EntityManager;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/qc/extensions")
public class QcExtensionController {

    private final QcInspectionTemplateRepository templateRepo;
    private final QcDefectCategoryRepository defectRepo;
    private final EntityManager entityManager;

    public QcExtensionController(
            QcInspectionTemplateRepository templateRepo,
            QcDefectCategoryRepository defectRepo,
            EntityManager entityManager
    ) {
        this.templateRepo = templateRepo;
        this.defectRepo = defectRepo;
        this.entityManager = entityManager;
    }

    @GetMapping("/templates")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY.INSPECTION')")
    public List<TemplateResponse> listTemplates() {
        return templateRepo.findByTenantIdAndActiveTrueOrderByNameAsc(TenantContext.currentOrDefault()).stream()
                .map(QcExtensionController::toTemplateResponse)
                .toList();
    }

    @PostMapping("/templates")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY.INSPECTION_CREATE')")
    public TemplateResponse createTemplate(@Valid @RequestBody TemplateCreateRequest req) {
        QcInspectionTemplateEntity t = new QcInspectionTemplateEntity();
        t.setTenantId(TenantContext.currentOrDefault());
        t.setName(req.name());
        t.setInspectionType(req.inspectionType() != null ? req.inspectionType() : "IN_PROCESS");
        t.setStage(req.stage());
        t.setChecklistJson(req.checklistJson());
        return toTemplateResponse(templateRepo.save(t));
    }

    @GetMapping("/defect-categories")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY.INSPECTION')")
    public List<DefectCategoryResponse> listDefects() {
        return defectRepo.findByTenantIdAndActiveTrueOrderByCodeAsc(TenantContext.currentOrDefault()).stream()
                .map(QcExtensionController::toDefectResponse)
                .toList();
    }

    @PostMapping("/defect-categories")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY.INSPECTION_CREATE')")
    public DefectCategoryResponse createDefect(@Valid @RequestBody DefectCategoryCreateRequest req) {
        QcDefectCategoryEntity d = new QcDefectCategoryEntity();
        d.setTenantId(TenantContext.currentOrDefault());
        d.setCode(req.code());
        d.setName(req.name());
        d.setSeverity(req.severity() != null ? req.severity() : "MAJOR");
        return toDefectResponse(defectRepo.save(d));
    }

    @GetMapping("/summary")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'REPORTING.VIEW')")
    public QcSummaryResponse qcReportSummary() {
        UUID tenantId = TenantContext.currentOrDefault();
        Object[] row = (Object[]) entityManager.createNativeQuery(
                "SELECT COUNT(*), COALESCE(SUM(checked_qty), 0), COALESCE(SUM(approved_qty), 0), COALESCE(SUM(hold_qty), 0) " +
                "FROM qc_inspections WHERE tenant_id = :tid"
        ).setParameter("tid", tenantId).getSingleResult();
        return new QcSummaryResponse(
                ((Number) row[0]).longValue(),
                ((Number) row[1]).longValue(),
                ((Number) row[2]).longValue(),
                ((Number) row[3]).longValue()
        );
    }

    private static TemplateResponse toTemplateResponse(QcInspectionTemplateEntity t) {
        return new TemplateResponse(
                t.getId(),
                t.getTenantId(),
                t.getName(),
                t.getInspectionType(),
                t.getStage(),
                t.getChecklistJson(),
                t.isActive(),
                t.getCreatedAt()
        );
    }

    private static DefectCategoryResponse toDefectResponse(QcDefectCategoryEntity d) {
        return new DefectCategoryResponse(
                d.getId(),
                d.getTenantId(),
                d.getCode(),
                d.getName(),
                d.getSeverity(),
                d.isActive(),
                d.getCreatedAt()
        );
    }
}
