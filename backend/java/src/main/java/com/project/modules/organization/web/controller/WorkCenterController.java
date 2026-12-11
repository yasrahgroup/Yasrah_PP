package com.project.modules.organization.web.controller;

import com.project.modules.glassengineering.application.dto.MasterDataDtos.*;
import com.project.modules.organization.domain.model.StageEnum;
import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.reporting.api.SyncChangePublisher;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/work-centers")
public class WorkCenterController {

    private final WorkCenterRepository workCenterRepository;
    private final SyncChangePublisher syncChangePublisher;

    public WorkCenterController(WorkCenterRepository workCenterRepository, SyncChangePublisher syncChangePublisher) {
        this.workCenterRepository = workCenterRepository;
        this.syncChangePublisher = syncChangePublisher;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'ORGANIZATION.MANAGE')")
    @Transactional
    public WorkCenterResponse create(@Valid @RequestBody WorkCenterCreate req) {
        if (workCenterRepository.findByCode(req.code()).isPresent()) {
            throw new ConflictException("Work center code already exists");
        }
        WorkCenterEntity entity = new WorkCenterEntity();
        entity.setCode(req.code());
        entity.setName(req.name());
        entity.setStage(StageEnum.valueOf(req.stage().trim().toUpperCase()));
        entity.setActive(req.active() == null || req.active());
        WorkCenterEntity saved = workCenterRepository.saveAndFlush(entity);
        syncChangePublisher.publishUpsert("work_center", saved.getId().toString(), saved.getVersion());
        return toResponse(saved);
    }

    @GetMapping
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.EXECUTE') or @authz.hasPermission(authentication, 'PRODUCTION.ORDER.VIEW')")
    public List<WorkCenterResponse> list(@RequestParam(required = false, defaultValue = "true") Boolean active) {
        List<WorkCenterEntity> list = active != null
                ? workCenterRepository.findByDeletedAtIsNullAndActiveOrderByStageAscCodeAsc(active)
                : workCenterRepository.findByDeletedAtIsNullOrderByStageAscCodeAsc();
        return list.stream().map(this::toResponse).toList();
    }

    @GetMapping("/{wcId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.EXECUTE') or @authz.hasPermission(authentication, 'PRODUCTION.ORDER.VIEW')")
    public WorkCenterResponse get(@PathVariable UUID wcId) {
        WorkCenterEntity entity = workCenterRepository.findById(wcId)
                .filter(w -> w.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Work center not found"));
        return toResponse(entity);
    }

    @DeleteMapping("/{wcId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.hasPermission(authentication, 'ORGANIZATION.MANAGE')")
    @Transactional
    public void delete(@PathVariable UUID wcId) {
        WorkCenterEntity entity = workCenterRepository.findById(wcId)
                .filter(w -> w.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Work center not found"));
        entity.setDeletedAt(Instant.now());
        WorkCenterEntity saved = workCenterRepository.saveAndFlush(entity);
        syncChangePublisher.publishDelete("work_center", saved.getId().toString(), saved.getVersion());
    }

    private WorkCenterResponse toResponse(WorkCenterEntity wc) {
        return new WorkCenterResponse(
                wc.getId(), wc.getCode(), wc.getName(), wc.getStage().name(),
                wc.isActive(), wc.getCreatedAt(), wc.getVersion());
    }
}
