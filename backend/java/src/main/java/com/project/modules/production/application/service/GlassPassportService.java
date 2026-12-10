package com.project.modules.production.application.service;

import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.production.api.GlassPassportRecordedEvent;
import com.project.modules.production.application.dto.PassportDtos.*;
import com.project.modules.production.domain.model.GlassPassportEntity;
import com.project.modules.production.domain.model.GlassPassportEventEntity;
import com.project.modules.production.infrastructure.repository.GlassPassportEventRepository;
import com.project.modules.production.infrastructure.repository.GlassPassportRepository;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class GlassPassportService {

    private static final Set<String> FULL_DETAIL_PERMISSIONS = Set.of(
            "PASSPORT.TRACE",
            "PRODUCTION.ORDER.VIEW",
            "PRODUCTION.EXECUTE",
            "QUALITY.INSPECT",
            "QUALITY.NCR.MANAGE"
    );

    private final GlassPassportRepository passportRepository;
    private final GlassPassportEventRepository eventRepository;
    private final ApplicationEventPublisher eventPublisher;

    public GlassPassportService(
            GlassPassportRepository passportRepository,
            GlassPassportEventRepository eventRepository,
            ApplicationEventPublisher eventPublisher
    ) {
        this.passportRepository = passportRepository;
        this.eventRepository = eventRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public GlassPassportResponse createPassport(GlassPassportCreateRequest req, UserPrincipal actor) {
        UUID tenantId = TenantContext.currentOrDefault();
        int liteIndex = req.liteIndex() != null ? req.liteIndex() : 1;
        String code = req.passportCode() != null && !req.passportCode().isBlank()
                ? req.passportCode().trim()
                : "GP-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase() + "-L" + liteIndex;

        if (passportRepository.findByTenantIdAndPassportCode(tenantId, code).isPresent()) {
            throw new BusinessRuleException("Passport code already exists: " + code);
        }

        GlassPassportEntity p = new GlassPassportEntity();
        p.setTenantId(tenantId);
        p.setPassportCode(code);
        p.setQrToken(UUID.randomUUID());
        p.setProductionOrderId(req.productionOrderId());
        p.setJobCardId(req.jobCardId());
        p.setCustomerId(req.customerId());
        p.setGlassConfigurationId(req.glassConfigurationId());
        p.setRawMaterialBatchRef(req.rawMaterialBatchRef());
        p.setFurnaceBatchRef(req.furnaceBatchRef());
        p.setCurrentStage(req.currentStage() != null && !req.currentStage().isBlank()
                ? req.currentStage().trim().toUpperCase() : "CUTTING");
        p.setQcStatus("PENDING");
        p.setLiteIndex(liteIndex);

        GlassPassportEntity saved = passportRepository.saveAndFlush(p);

        UUID actorId = actor != null ? actor.getId() : null;
        GlassPassportEventEntity initEvent = new GlassPassportEventEntity();
        initEvent.setTenantId(tenantId);
        initEvent.setPassportId(saved.getId());
        initEvent.setEventType("PASSPORT_CREATED");
        initEvent.setStage(saved.getCurrentStage());
        initEvent.setOperatorUserId(actorId);
        initEvent.setPayloadJson("{\"lite_index\":" + liteIndex + "}");
        initEvent.setRecordedAt(Instant.now());
        GlassPassportEventEntity savedEvent = eventRepository.saveAndFlush(initEvent);

        eventPublisher.publishEvent(new GlassPassportRecordedEvent(
                tenantId,
                saved.getId(),
                saved.getPassportCode(),
                saved.getProductionOrderId(),
                saved.getJobCardId(),
                saved.getCurrentStage(),
                savedEvent.getEventType(),
                actorId,
                savedEvent.getRecordedAt()
        ));

        return toResponse(saved, List.of(savedEvent), hasFullManufacturingAccess(actor));
    }

    @Transactional
    public GlassPassportResponse recordEvent(UUID passportId, GlassPassportEventCreateRequest req, UserPrincipal actor) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassPassportEntity passport = passportRepository.findByIdAndTenantId(passportId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Glass passport not found: " + passportId));

        String stage = req.stage().trim().toUpperCase();
        String eventType = req.eventType().trim().toUpperCase();

        passport.setCurrentStage(stage);
        if (req.qcStatus() != null && !req.qcStatus().isBlank()) {
            passport.setQcStatus(req.qcStatus().trim().toUpperCase());
        }
        if (req.furnaceBatchRef() != null && !req.furnaceBatchRef().isBlank()) {
            passport.setFurnaceBatchRef(req.furnaceBatchRef().trim());
        }
        if (req.dispatchNoteId() != null) {
            passport.setDispatchNoteId(req.dispatchNoteId());
        }
        if (req.installationRef() != null && !req.installationRef().isBlank()) {
            passport.setInstallationRef(req.installationRef().trim());
        }
        GlassPassportEntity savedPassport = passportRepository.saveAndFlush(passport);

        UUID actorId = actor != null ? actor.getId() : null;
        GlassPassportEventEntity evt = new GlassPassportEventEntity();
        evt.setTenantId(tenantId);
        evt.setPassportId(savedPassport.getId());
        evt.setEventType(eventType);
        evt.setStage(stage);
        evt.setWorkCenterId(req.workCenterId());
        evt.setMachineId(req.machineId());
        evt.setOperatorUserId(actorId);
        evt.setPayloadJson(req.payloadJson());
        evt.setRecordedAt(Instant.now());
        GlassPassportEventEntity savedEvt = eventRepository.saveAndFlush(evt);

        eventPublisher.publishEvent(new GlassPassportRecordedEvent(
                tenantId,
                savedPassport.getId(),
                savedPassport.getPassportCode(),
                savedPassport.getProductionOrderId(),
                savedPassport.getJobCardId(),
                stage,
                eventType,
                actorId,
                savedEvt.getRecordedAt()
        ));

        List<GlassPassportEventEntity> events = eventRepository.findByTenantIdAndPassportIdOrderByRecordedAtAsc(tenantId, savedPassport.getId());
        return toResponse(savedPassport, events, hasFullManufacturingAccess(actor));
    }

    @Transactional(readOnly = true)
    public List<GlassPassportResponse> listPassports(UUID jobCardId, UUID productionOrderId, UserPrincipal caller) {
        UUID tenantId = TenantContext.currentOrDefault();
        boolean fullAccess = hasFullManufacturingAccess(caller);
        List<GlassPassportEntity> rows;
        if (jobCardId != null) {
            rows = passportRepository.findByTenantIdAndJobCardIdOrderByLiteIndexAsc(tenantId, jobCardId);
        } else if (productionOrderId != null) {
            rows = passportRepository.findByTenantIdAndProductionOrderIdOrderByLiteIndexAsc(tenantId, productionOrderId);
        } else {
            rows = passportRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
        }
        return rows.stream()
                .map(p -> toResponse(
                        p,
                        eventRepository.findByTenantIdAndPassportIdOrderByRecordedAtAsc(tenantId, p.getId()),
                        fullAccess
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public GlassPassportResponse getPassport(UUID passportId, UserPrincipal caller) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassPassportEntity p = passportRepository.findByIdAndTenantId(passportId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Glass passport not found: " + passportId));
        List<GlassPassportEventEntity> events = eventRepository.findByTenantIdAndPassportIdOrderByRecordedAtAsc(tenantId, p.getId());
        return toResponse(p, events, hasFullManufacturingAccess(caller));
    }

    @Transactional(readOnly = true)
    public GlassPassportResponse lookupByQrToken(UUID qrToken, UserPrincipal caller) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassPassportEntity p = passportRepository.findByQrTokenAndTenantId(qrToken, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Glass passport not found for QR token"));
        List<GlassPassportEventEntity> events = eventRepository.findByTenantIdAndPassportIdOrderByRecordedAtAsc(tenantId, p.getId());
        return toResponse(p, events, hasFullManufacturingAccess(caller));
    }

    public boolean hasFullManufacturingAccess(UserPrincipal caller) {
        if (caller == null) {
            return false;
        }
        if (caller.isPlatformSuperAdmin()) {
            return true;
        }
        for (String perm : FULL_DETAIL_PERMISSIONS) {
            if (caller.hasPermissionCode(perm)) {
                return true;
            }
        }
        return false;
    }

    private GlassPassportResponse toResponse(
            GlassPassportEntity p,
            List<GlassPassportEventEntity> events,
            boolean fullAccess
    ) {
        List<GlassPassportEventResponse> mappedEvents = events.stream()
                .map(e -> new GlassPassportEventResponse(
                        e.getId(),
                        e.getEventType(),
                        e.getStage(),
                        fullAccess ? e.getWorkCenterId() : null,
                        fullAccess ? e.getMachineId() : null,
                        fullAccess ? e.getOperatorUserId() : null,
                        fullAccess ? e.getPayloadJson() : null,
                        e.getRecordedAt()
                ))
                .toList();

        return new GlassPassportResponse(
                p.getId(),
                p.getTenantId(),
                p.getPassportCode(),
                p.getQrToken(),
                fullAccess ? "FULL" : "REDACTED",
                p.getProductionOrderId(),
                p.getJobCardId(),
                fullAccess ? p.getCustomerId() : null,
                p.getGlassConfigurationId(),
                fullAccess ? p.getRawMaterialBatchRef() : null,
                fullAccess ? p.getFurnaceBatchRef() : null,
                p.getCurrentStage(),
                p.getQcStatus(),
                fullAccess ? p.getDispatchNoteId() : null,
                p.getInstallationRef(),
                p.getLiteIndex(),
                p.getVersion(),
                p.getCreatedAt(),
                p.getUpdatedAt(),
                mappedEvents
        );
    }
}
