package com.project.modules.production.application.service;

import com.project.modules.production.application.dto.OperationsDtos.*;
import com.project.modules.production.domain.model.MachineTelemetryEntity;
import com.project.modules.production.domain.model.ShiftHandoverEntity;
import com.project.modules.production.domain.model.WorkCenterDowntimeEntity;
import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.production.infrastructure.repository.MachineTelemetryRepository;
import com.project.modules.production.infrastructure.repository.ShiftHandoverRepository;
import com.project.modules.production.infrastructure.repository.WorkCenterDowntimeRepository;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.tenancy.api.TenantContext;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.dao.DataIntegrityViolationException;

import java.math.BigDecimal;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class OperationsManagementService {

    private final ShiftHandoverRepository handoverRepository;
    private final WorkCenterDowntimeRepository downtimeRepository;
    private final WorkCenterRepository workCenterRepository;
    private final MachineTelemetryRepository telemetryRepository;

    public OperationsManagementService(
            ShiftHandoverRepository handoverRepository,
            WorkCenterDowntimeRepository downtimeRepository,
            WorkCenterRepository workCenterRepository
    ) {
        this(handoverRepository, downtimeRepository, workCenterRepository, (MachineTelemetryRepository) null);
    }

    @Autowired
    public OperationsManagementService(
            ShiftHandoverRepository handoverRepository,
            WorkCenterDowntimeRepository downtimeRepository,
            WorkCenterRepository workCenterRepository,
            ObjectProvider<MachineTelemetryRepository> telemetryRepositoryProvider
    ) {
        this(handoverRepository, downtimeRepository, workCenterRepository,
                telemetryRepositoryProvider != null ? telemetryRepositoryProvider.getIfAvailable() : null);
    }

    public OperationsManagementService(
            ShiftHandoverRepository handoverRepository,
            WorkCenterDowntimeRepository downtimeRepository,
            WorkCenterRepository workCenterRepository,
            MachineTelemetryRepository telemetryRepository
    ) {
        this.handoverRepository = handoverRepository;
        this.downtimeRepository = downtimeRepository;
        this.workCenterRepository = workCenterRepository;
        this.telemetryRepository = telemetryRepository;
    }

    /** INT-010/011: Machine & IoT Telemetry ingestion and query */
    @Transactional
    public MachineTelemetryEntity recordMachineTelemetry(
            UUID machineId, String status, BigDecimal temperatureC, Integer spindleRpm, BigDecimal powerKw
    ) {
        if (telemetryRepository == null) throw new IllegalStateException("MachineTelemetryRepository is not available");
        MachineTelemetryEntity t = new MachineTelemetryEntity();
        t.setTenantId(TenantContext.currentOrDefault());
        t.setMachineId(machineId);
        t.setStatus(status != null && !status.isBlank() ? status.trim().toUpperCase() : "RUNNING");
        t.setTemperatureC(temperatureC);
        t.setSpindleRpm(spindleRpm);
        t.setPowerKw(powerKw);
        return telemetryRepository.save(t);
    }

    @Transactional(readOnly = true)
    public List<MachineTelemetryEntity> listMachineTelemetry(UUID machineId) {
        if (telemetryRepository == null) return List.of();
        return telemetryRepository.findByTenantIdAndMachineIdOrderByRecordedAtDesc(
                TenantContext.currentOrDefault(), machineId);
    }

    @Transactional(readOnly = true)
    public List<ShiftHandoverResponse> listHandovers() {
        return handoverRepository.findTop100ByOrderByShiftDateDescCreatedAtDesc().stream()
                .map(this::toResponse).toList();
    }

    @Transactional
    public ShiftHandoverResponse createHandover(ShiftHandoverCreate request, UserPrincipal actor) {
        if (request.workCenterId() != null) {
            requireWorkCenter(request.workCenterId());
        }
        ShiftHandoverEntity entity = new ShiftHandoverEntity();
        entity.setShiftDate(request.shiftDate());
        entity.setShiftName(request.shiftName().trim());
        entity.setFromShift(request.fromShift().trim());
        entity.setToShift(request.toShift().trim());
        entity.setWorkCenterId(request.workCenterId());
        entity.setOutgoingNotes(request.outgoingNotes().trim());
        entity.setIncomingNotes(request.incomingNotes().trim());
        entity.setOpenIssues(request.openIssues().trim());
        entity.setSafetyNotes(request.safetyNotes().trim());
        entity.setHandedOverBy(actor.getUsername());
        return toResponse(handoverRepository.save(entity));
    }

    @Transactional(readOnly = true)
    public List<DowntimeResponse> listDowntime(UUID workCenterId) {
        List<WorkCenterDowntimeEntity> records = workCenterId == null
                ? downtimeRepository.findTop100ByOrderByStartedAtDesc()
                : downtimeRepository.findTop100ByWorkCenterIdOrderByStartedAtDesc(workCenterId);
        Map<UUID, WorkCenterEntity> workCenters = workCenterRepository.findAllById(
                        records.stream().map(WorkCenterDowntimeEntity::getWorkCenterId).distinct().toList())
                .stream().collect(Collectors.toMap(WorkCenterEntity::getId, Function.identity()));
        return records.stream()
                .map(record -> toResponse(record, workCenters.get(record.getWorkCenterId())))
                .toList();
    }

    @Transactional
    public DowntimeResponse createDowntime(UUID workCenterId, DowntimeCreate request, UserPrincipal actor) {
        requireWorkCenter(workCenterId);
        if (request.startedAt().isAfter(Instant.now())) {
            throw new BusinessRuleException("Downtime cannot start in the future");
        }
        if (downtimeRepository.existsByWorkCenterIdAndEndedAtIsNull(workCenterId)) {
            throw new ConflictException("This work center already has an open downtime event");
        }
        WorkCenterDowntimeEntity entity = new WorkCenterDowntimeEntity();
        entity.setWorkCenterId(workCenterId);
        entity.setReason(request.reason().trim());
        entity.setStartedAt(request.startedAt());
        entity.setNotes(request.notes() != null ? request.notes().trim() : null);
        entity.setReportedBy(actor.getUsername());
        try {
            WorkCenterDowntimeEntity saved = downtimeRepository.saveAndFlush(entity);
            return toResponse(saved, requireWorkCenter(saved.getWorkCenterId()));
        } catch (DataIntegrityViolationException exception) {
            Throwable cause = exception;
            while (cause != null) {
                if (cause instanceof ConstraintViolationException constraint
                        && "uq_work_center_open_downtime".equals(constraint.getConstraintName())) {
                    throw new ConflictException("This work center already has an open downtime event");
                }
                cause = cause.getCause();
            }
            throw exception;
        }
    }

    @Transactional
    public DowntimeResponse endDowntime(UUID id, DowntimeEnd request) {
        WorkCenterDowntimeEntity entity = downtimeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Downtime record not found"));
        if (entity.getEndedAt() != null) {
            throw new ConflictException("Downtime record is already closed");
        }
        if (request.endedAt().isBefore(entity.getStartedAt()) || request.endedAt().isAfter(Instant.now())) {
            throw new BusinessRuleException("End time must be between the downtime start and the current time");
        }
        entity.setEndedAt(request.endedAt());
        entity.setResolutionNotes(request.resolutionNotes() != null ? request.resolutionNotes().trim() : null);
        return toResponse(entity, findWorkCenter(entity.getWorkCenterId()));
    }

    private WorkCenterEntity requireWorkCenter(UUID id) {
        WorkCenterEntity workCenter = findWorkCenter(id);
        if (workCenter.getDeletedAt() != null) {
            throw new ResourceNotFoundException("Work center not found");
        }
        return workCenter;
    }

    private WorkCenterEntity findWorkCenter(UUID id) {
        return workCenterRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Work center not found"));
    }

    private ShiftHandoverResponse toResponse(ShiftHandoverEntity entity) {
        return new ShiftHandoverResponse(
                entity.getId(), entity.getShiftDate(), entity.getShiftName(), entity.getFromShift(),
                entity.getToShift(), entity.getWorkCenterId(), entity.getOutgoingNotes(), entity.getIncomingNotes(),
                entity.getOpenIssues(), entity.getSafetyNotes(), entity.getHandedOverBy(), entity.getCreatedAt()
        );
    }

    private DowntimeResponse toResponse(WorkCenterDowntimeEntity entity, WorkCenterEntity workCenter) {
        if (workCenter == null) {
            throw new ResourceNotFoundException("Work center not found for downtime record");
        }
        Instant end = entity.getEndedAt() != null ? entity.getEndedAt() : Instant.now();
        return new DowntimeResponse(
                entity.getId(), entity.getWorkCenterId(), workCenter.getCode(), workCenter.getName(),
                entity.getReason(), entity.getStartedAt(), entity.getEndedAt(), entity.getNotes(),
                entity.getResolutionNotes(), entity.getReportedBy(),
                Math.max(0, Duration.between(entity.getStartedAt(), end).toMinutes())
        );
    }
}
