package com.project.modules.qualitymanagement.web.controller;

import com.project.modules.qualitymanagement.domain.model.*;
import com.project.modules.qualitymanagement.infrastructure.repository.*;
import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.EntityManager;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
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

    public record TemplateCreateRequest(@NotBlank String name, String inspectionType, String stage, String checklistJson) {}
    public record DefectCreateRequest(@NotBlank String code, @NotBlank String name, String severity) {}

    @GetMapping("/templates")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY.INSPECTION')")
    public List<QcInspectionTemplateEntity> listTemplates() {
        return templateRepo.findByTenantIdAndActiveTrueOrderByNameAsc(TenantContext.currentOrDefault());
    }

    @PostMapping("/templates")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY.INSPECTION_CREATE')")
    public QcInspectionTemplateEntity createTemplate(@Valid @RequestBody TemplateCreateRequest req) {
        QcInspectionTemplateEntity t = new QcInspectionTemplateEntity();
        t.setTenantId(TenantContext.currentOrDefault());
        t.setName(req.name());
        t.setInspectionType(req.inspectionType() != null ? req.inspectionType() : "IN_PROCESS");
        t.setStage(req.stage());
        t.setChecklistJson(req.checklistJson());
        return templateRepo.save(t);
    }

    @GetMapping("/defect-categories")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY.INSPECTION')")
    public List<QcDefectCategoryEntity> listDefects() {
        return defectRepo.findByTenantIdAndActiveTrueOrderByCodeAsc(TenantContext.currentOrDefault());
    }

    @PostMapping("/defect-categories")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'QUALITY.INSPECTION_CREATE')")
    public QcDefectCategoryEntity createDefect(@Valid @RequestBody DefectCreateRequest req) {
        QcDefectCategoryEntity d = new QcDefectCategoryEntity();
        d.setTenantId(TenantContext.currentOrDefault());
        d.setCode(req.code());
        d.setName(req.name());
        d.setSeverity(req.severity() != null ? req.severity() : "MAJOR");
        return defectRepo.save(d);
    }

    @GetMapping("/summary")
    @PreAuthorize("@authz.allow(authentication, 'QUALITY.INSPECT', 'REPORTING.VIEW')")
    public Map<String, Object> qcReportSummary() {
        UUID tenantId = TenantContext.currentOrDefault();
        Object[] row = (Object[]) entityManager.createNativeQuery(
                "SELECT COUNT(*), COALESCE(SUM(checked_qty), 0), COALESCE(SUM(approved_qty), 0), COALESCE(SUM(hold_qty), 0) " +
                "FROM qc_inspections WHERE tenant_id = :tid"
        ).setParameter("tid", tenantId).getSingleResult();
        return Map.of(
                "totalInspections", ((Number) row[0]).longValue(),
                "totalChecked", ((Number) row[1]).longValue(),
                "totalApproved", ((Number) row[2]).longValue(),
                "totalHold", ((Number) row[3]).longValue()
        );
    }
}
