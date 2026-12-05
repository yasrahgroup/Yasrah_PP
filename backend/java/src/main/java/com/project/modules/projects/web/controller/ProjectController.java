package com.project.modules.projects.web.controller;

import com.project.modules.glassengineering.application.dto.MasterDataDtos.*;
import com.project.modules.projects.domain.model.ProjectEntity;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;
import com.project.modules.reporting.api.SyncChangePublisher;
import com.project.modules.tenancy.api.TenantContext;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/projects")
public class ProjectController {

    private final ProjectRepository projectRepository;
    private final SyncChangePublisher syncChangePublisher;

    public ProjectController(ProjectRepository projectRepository, SyncChangePublisher syncChangePublisher) {
        this.projectRepository = projectRepository;
        this.syncChangePublisher = syncChangePublisher;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    @Transactional
    public ProjectResponse create(@Valid @RequestBody ProjectCreate req) {
        ProjectEntity entity = new ProjectEntity();
        entity.setTenantId(TenantContext.currentOrDefault());
        entity.setCustomerId(req.customerId());
        entity.setName(req.name());
        entity.setCode(req.code());
        ProjectEntity saved = projectRepository.saveAndFlush(entity);
        syncChangePublisher.publishUpsert("project", saved.getId().toString(), saved.getVersion());
        return toResponse(saved);
    }

    @GetMapping
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public List<ProjectResponse> list(
            @RequestParam(name = "customer_id", required = false) UUID customerId,
            @RequestParam(required = false) String search
    ) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<ProjectEntity> list;
        if (customerId != null && search != null && !search.isBlank()) {
            list = projectRepository.findByTenantIdAndDeletedAtIsNullAndCustomerIdAndNameContainingIgnoreCaseOrderByNameAsc(tenantId, customerId, search.trim());
        } else if (customerId != null) {
            list = projectRepository.findByTenantIdAndDeletedAtIsNullAndCustomerIdOrderByNameAsc(tenantId, customerId);
        } else if (search != null && !search.isBlank()) {
            list = projectRepository.findByTenantIdAndDeletedAtIsNullAndNameContainingIgnoreCaseOrderByNameAsc(tenantId, search.trim());
        } else {
            list = projectRepository.findByTenantIdAndDeletedAtIsNullOrderByNameAsc(tenantId);
        }
        return list.stream().map(this::toResponse).toList();
    }

    @GetMapping("/{projectId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public ProjectResponse get(@PathVariable UUID projectId) {
        ProjectEntity entity = projectRepository.findByIdAndTenantId(projectId, TenantContext.currentOrDefault())
                .filter(p -> p.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        return toResponse(entity);
    }

    @DeleteMapping("/{projectId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    @Transactional
    public void delete(@PathVariable UUID projectId) {
        ProjectEntity entity = projectRepository.findByIdAndTenantId(projectId, TenantContext.currentOrDefault())
                .filter(p -> p.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        entity.setDeletedAt(Instant.now());
        ProjectEntity saved = projectRepository.saveAndFlush(entity);
        syncChangePublisher.publishDelete("project", saved.getId().toString(), saved.getVersion());
    }

    private ProjectResponse toResponse(ProjectEntity p) {
        return new ProjectResponse(p.getId(), p.getCustomerId(), p.getName(), p.getCode(), p.getCreatedAt(), p.getVersion());
    }
}
