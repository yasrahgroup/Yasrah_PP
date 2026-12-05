package com.project.modules.glassengineering.application.service;

import com.project.modules.glassengineering.api.ApprovedDesignRevisionPort;
import com.project.modules.glassengineering.domain.model.EngineeringDesignRevisionEntity;
import com.project.modules.glassengineering.infrastructure.repository.EngineeringDesignRevisionRepository;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class EngineeringDesignRevisionService implements ApprovedDesignRevisionPort {
    public record CreateRevisionRequest(UUID designId, String specificationJson, String changeReason) {}
    public record ImpactAnalysisRequest(String impactAnalysisJson) {}
    public record RevisionApprovalRequest(String approvedBy) {}

    private final EngineeringDesignRevisionRepository repository;

    public EngineeringDesignRevisionService(EngineeringDesignRevisionRepository repository) {
        this.repository = repository;
    }

    private String actor() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null ? authentication.getName() : "system";
    }

    public List<EngineeringDesignRevisionEntity> list(UUID designId) {
        return repository.findByTenantIdAndDesignIdOrderByRevisionNoDesc(TenantContext.currentOrDefault(), designId);
    }

    @Transactional
    public EngineeringDesignRevisionEntity create(CreateRevisionRequest request) {
        if (request.designId() == null || request.specificationJson() == null || request.specificationJson().isBlank()) {
            throw new IllegalArgumentException("designId and specificationJson are required");
        }
        UUID tenantId = TenantContext.currentOrDefault();
        int nextRevision = repository.findByTenantIdAndDesignIdOrderByRevisionNoDesc(tenantId, request.designId())
                .stream().mapToInt(EngineeringDesignRevisionEntity::getRevisionNo).max().orElse(0) + 1;
        EngineeringDesignRevisionEntity revision = new EngineeringDesignRevisionEntity();
        revision.setTenantId(tenantId);
        revision.setDesignId(request.designId());
        revision.setRevisionNo(nextRevision);
        revision.setSpecificationJson(request.specificationJson());
        revision.setChangeReason(request.changeReason());
        revision.setCreatedBy(actor());
        return repository.save(revision);
    }

    @Transactional
    public EngineeringDesignRevisionEntity submitImpactAnalysis(UUID revisionId, ImpactAnalysisRequest request) {
        EngineeringDesignRevisionEntity revision = find(revisionId);
        if (!"DRAFT".equals(revision.getStatus())) {
            throw new IllegalArgumentException("Only draft design revisions can be submitted");
        }
        if (request.impactAnalysisJson() == null || request.impactAnalysisJson().isBlank()) {
            throw new IllegalArgumentException("impactAnalysisJson is required");
        }
        revision.setImpactAnalysisJson(request.impactAnalysisJson());
        revision.setStatus("SUBMITTED");
        return repository.save(revision);
    }

    @Transactional
    public EngineeringDesignRevisionEntity approve(UUID revisionId, RevisionApprovalRequest request) {
        EngineeringDesignRevisionEntity revision = find(revisionId);
        if (!"SUBMITTED".equals(revision.getStatus())) {
            throw new IllegalArgumentException("Only submitted design revisions can be approved");
        }
        List<EngineeringDesignRevisionEntity> history =
                repository.findByTenantIdAndDesignIdOrderByRevisionNoDesc(TenantContext.currentOrDefault(), revision.getDesignId());
        for (EngineeringDesignRevisionEntity older : history) {
            if (older.getRevisionNo() < revision.getRevisionNo() && "APPROVED".equals(older.getStatus())) {
                older.setStatus("SUPERSEDED");
                repository.save(older);
            }
        }
        revision.setStatus("APPROVED");
        revision.setApprovedBy(request.approvedBy() != null ? request.approvedBy() : actor());
        revision.setApprovedAt(Instant.now());
        return repository.save(revision);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isApprovedCurrentRevision(UUID revisionId) {
        return repository.findByIdAndTenantId(revisionId, TenantContext.currentOrDefault())
                .map(revision -> "APPROVED".equals(revision.getStatus()))
                .orElse(false);
    }

    private EngineeringDesignRevisionEntity find(UUID revisionId) {
        return repository.findByIdAndTenantId(revisionId, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Design revision not found"));
    }
}
