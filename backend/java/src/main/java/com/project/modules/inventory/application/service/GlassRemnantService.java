package com.project.modules.inventory.application.service;

import com.project.modules.inventory.api.GlassRemnantPort;
import com.project.modules.inventory.application.dto.GlassRemnantDtos.*;
import com.project.modules.inventory.domain.model.GlassRemnantEntity;
import com.project.modules.inventory.infrastructure.repository.GlassRemnantRepository;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class GlassRemnantService implements GlassRemnantPort {

    private final GlassRemnantRepository remnantRepository;

    public GlassRemnantService(GlassRemnantRepository remnantRepository) {
        this.remnantRepository = remnantRepository;
    }

    @Transactional(readOnly = true)
    public List<GlassRemnantResponse> list(String status, BigDecimal thicknessMm, String glassType) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<GlassRemnantEntity> rows = (status != null && !status.isBlank())
                ? remnantRepository.findByTenantIdAndStatusOrderByAreaSqmAsc(tenantId, status.trim().toUpperCase(Locale.ROOT))
                : remnantRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
        return rows.stream()
                .filter(r -> thicknessMm == null || r.getThicknessMm().compareTo(thicknessMm) == 0)
                .filter(r -> glassType == null || glassType.isBlank() || r.getGlassType().equalsIgnoreCase(glassType.trim()))
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public GlassRemnantResponse get(UUID id) {
        GlassRemnantEntity entity = findTenantRemnant(id);
        return toResponse(entity);
    }

    @Transactional
    public GlassRemnantResponse create(GlassRemnantCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        String code = (req.remnantCode() != null && !req.remnantCode().isBlank())
                ? req.remnantCode().trim()
                : "REM-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        if (remnantRepository.findByTenantIdAndRemnantCode(tenantId, code).isPresent()) {
            throw new ConflictException("Remnant code already exists: " + code);
        }

        GlassRemnantEntity entity = new GlassRemnantEntity();
        entity.setTenantId(tenantId);
        entity.setSourceMaterialId(req.sourceMaterialId());
        entity.setSourceRunId(req.sourceRunId());
        entity.setRemnantCode(code);
        entity.setGlassType(req.glassType().trim());
        entity.setThicknessMm(req.thicknessMm());
        entity.setWidthMm(req.widthMm());
        entity.setHeightMm(req.heightMm());
        entity.setRackId(req.rackId());
        entity.setLocation(req.location() != null && !req.location().isBlank() ? req.location().trim() : "REMNANT_RACK");
        entity.setStatus("AVAILABLE");
        entity.setNotes(req.notes());
        entity.recomputeArea();
        return toResponse(remnantRepository.saveAndFlush(entity));
    }

    @Transactional
    public GlassRemnantResponse reserve(UUID id, GlassRemnantActionRequest req) {
        GlassRemnantEntity entity = findTenantRemnant(id);
        assertExpectedVersion(entity, req != null ? req.expectedVersion() : null);
        if (!"AVAILABLE".equals(entity.getStatus())) {
            throw new BusinessRuleException("Only AVAILABLE remnants can be reserved; current status=" + entity.getStatus());
        }
        entity.setStatus("RESERVED");
        entity.setReservedForRunId(req != null ? req.runId() : null);
        if (req != null && req.notes() != null && !req.notes().isBlank()) {
            entity.setNotes(req.notes());
        }
        return toResponse(remnantRepository.saveAndFlush(entity));
    }

    @Transactional
    public GlassRemnantResponse consume(UUID id, GlassRemnantActionRequest req) {
        GlassRemnantEntity entity = findTenantRemnant(id);
        assertExpectedVersion(entity, req != null ? req.expectedVersion() : null);
        if (!"AVAILABLE".equals(entity.getStatus()) && !"RESERVED".equals(entity.getStatus())) {
            throw new BusinessRuleException("Remnant cannot be consumed from status=" + entity.getStatus());
        }
        if ("RESERVED".equals(entity.getStatus()) && req != null && req.runId() != null
                && entity.getReservedForRunId() != null && !entity.getReservedForRunId().equals(req.runId())) {
            throw new BusinessRuleException("Remnant is reserved for a different cutting run");
        }
        entity.setStatus("CONSUMED");
        if (req != null && req.runId() != null) {
            entity.setReservedForRunId(req.runId());
        }
        entity.setConsumedAt(Instant.now());
        if (req != null && req.notes() != null && !req.notes().isBlank()) {
            entity.setNotes(req.notes());
        }
        return toResponse(remnantRepository.saveAndFlush(entity));
    }

    @Transactional
    public GlassRemnantResponse scrap(UUID id, GlassRemnantActionRequest req) {
        GlassRemnantEntity entity = findTenantRemnant(id);
        assertExpectedVersion(entity, req != null ? req.expectedVersion() : null);
        if ("CONSUMED".equals(entity.getStatus())) {
            throw new BusinessRuleException("Consumed remnant cannot be scrapped");
        }
        entity.setStatus("SCRAPPED");
        if (req != null && req.notes() != null && !req.notes().isBlank()) {
            entity.setNotes(req.notes());
        }
        return toResponse(remnantRepository.saveAndFlush(entity));
    }

    @Override
    @Transactional(readOnly = true)
    public List<RemnantView> findMatchingAvailable(RemnantMatchQuery query) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<GlassRemnantEntity> candidates = query.thicknessMm() != null
                ? remnantRepository.findByTenantIdAndStatusAndThicknessMmOrderByAreaSqmAsc(
                        tenantId, "AVAILABLE", query.thicknessMm())
                : remnantRepository.findByTenantIdAndStatusOrderByAreaSqmAsc(tenantId, "AVAILABLE");

        return candidates.stream()
                .filter(r -> query.glassType() == null || query.glassType().isBlank()
                        || r.getGlassType().equalsIgnoreCase(query.glassType().trim()))
                .filter(r -> fitsDimensions(r, query.minWidthMm(), query.minHeightMm()))
                .map(this::toView)
                .toList();
    }

    @Override
    @Transactional
    public RemnantView createRemnant(RemnantCreateCommand command) {
        GlassRemnantResponse created = create(new GlassRemnantCreateRequest(
                command.sourceMaterialId(),
                command.sourceRunId(),
                command.remnantCode(),
                command.glassType(),
                command.thicknessMm(),
                command.widthMm(),
                command.heightMm(),
                command.rackId(),
                command.location(),
                command.notes()
        ));
        return toView(created);
    }

    @Override
    @Transactional
    public RemnantView reserveRemnant(UUID remnantId, UUID runId, Long expectedVersion) {
        return toView(reserve(remnantId, new GlassRemnantActionRequest(runId, expectedVersion, null)));
    }

    @Override
    @Transactional
    public RemnantView consumeRemnant(UUID remnantId, UUID runId, Long expectedVersion) {
        return toView(consume(remnantId, new GlassRemnantActionRequest(runId, expectedVersion, null)));
    }

    private boolean fitsDimensions(GlassRemnantEntity r, BigDecimal minW, BigDecimal minH) {
        if (minW == null || minH == null) {
            return true;
        }
        boolean direct = r.getWidthMm().compareTo(minW) >= 0 && r.getHeightMm().compareTo(minH) >= 0;
        boolean rotated = r.getWidthMm().compareTo(minH) >= 0 && r.getHeightMm().compareTo(minW) >= 0;
        return direct || rotated;
    }

    private void assertExpectedVersion(GlassRemnantEntity entity, Long expectedVersion) {
        if (expectedVersion != null && !expectedVersion.equals(entity.getVersion())) {
            throw new ConflictException("Remnant version mismatch (expected " + expectedVersion
                    + ", current " + entity.getVersion() + ")");
        }
    }

    private GlassRemnantEntity findTenantRemnant(UUID id) {
        return remnantRepository.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Glass remnant not found: " + id));
    }

    private GlassRemnantResponse toResponse(GlassRemnantEntity e) {
        return new GlassRemnantResponse(
                e.getId(), e.getTenantId(), e.getSourceMaterialId(), e.getSourceRunId(),
                e.getRemnantCode(), e.getGlassType(), e.getThicknessMm(), e.getWidthMm(),
                e.getHeightMm(), e.getAreaSqm(), e.getRackId(), e.getLocation(),
                e.getStatus(), e.getReservedForRunId(), e.getConsumedAt(), e.getNotes(),
                e.getVersion(), e.getCreatedAt(), e.getUpdatedAt()
        );
    }

    private RemnantView toView(GlassRemnantEntity e) {
        return new RemnantView(
                e.getId(), e.getRemnantCode(), e.getSourceMaterialId(), e.getSourceRunId(),
                e.getGlassType(), e.getThicknessMm(), e.getWidthMm(), e.getHeightMm(),
                e.getAreaSqm(), e.getRackId(), e.getLocation(), e.getStatus(),
                e.getReservedForRunId(), e.getVersion()
        );
    }

    private RemnantView toView(GlassRemnantResponse r) {
        return new RemnantView(
                r.id(), r.remnantCode(), r.sourceMaterialId(), r.sourceRunId(),
                r.glassType(), r.thicknessMm(), r.widthMm(), r.heightMm(),
                r.areaSqm(), r.rackId(), r.location(), r.status(),
                r.reservedForRunId(), r.version()
        );
    }
}
