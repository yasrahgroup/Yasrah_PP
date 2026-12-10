package com.project.modules.production.application.service;

import com.project.modules.organization.domain.model.StageEnum;
import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.production.application.dto.PlanningDtos.*;
import com.project.modules.production.domain.model.*;
import com.project.modules.production.infrastructure.repository.*;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.util.*;

@Service
public class FiniteCapacitySchedulerService {

    private static final List<String> ACTIVE_STATUSES = List.of("ALLOCATED", "IN_PROGRESS");
    private static final int DEFAULT_SHIFT_CAPACITY_MINUTES = 480;
    private static final LocalTime DEFAULT_SHIFT_START = LocalTime.of(8, 0);
    private static final LocalTime DEFAULT_SHIFT_END = LocalTime.of(16, 0);
    private static final int MAX_HORIZON_DAYS = 60;

    private final JobCardRepository jobCardRepository;
    private final RoutingStepRepository routingStepRepository;
    private final ProductionOrderRepository productionOrderRepository;
    private final WorkCenterRepository workCenterRepository;
    private final MachineRepository machineRepository;
    private final ProductionScheduleRepository legacyScheduleRepository;
    private final ShopFloorTerminalRepository terminalRepository;
    private final ShiftCalendarRepository shiftCalendarRepository;
    private final FurnaceBatchProfileRepository furnaceBatchProfileRepository;
    private final OperatorSkillCertificationRepository operatorCertRepository;
    private final WorkCenterDowntimeRepository downtimeRepository;
    private final ProductionScheduleAllocationRepository allocationRepository;

    public FiniteCapacitySchedulerService(
            JobCardRepository jobCardRepository,
            RoutingStepRepository routingStepRepository,
            ProductionOrderRepository productionOrderRepository,
            WorkCenterRepository workCenterRepository,
            MachineRepository machineRepository,
            ProductionScheduleRepository legacyScheduleRepository,
            ShopFloorTerminalRepository terminalRepository,
            ShiftCalendarRepository shiftCalendarRepository,
            FurnaceBatchProfileRepository furnaceBatchProfileRepository,
            OperatorSkillCertificationRepository operatorCertRepository,
            WorkCenterDowntimeRepository downtimeRepository,
            ProductionScheduleAllocationRepository allocationRepository
    ) {
        this.jobCardRepository = jobCardRepository;
        this.routingStepRepository = routingStepRepository;
        this.productionOrderRepository = productionOrderRepository;
        this.workCenterRepository = workCenterRepository;
        this.machineRepository = machineRepository;
        this.legacyScheduleRepository = legacyScheduleRepository;
        this.terminalRepository = terminalRepository;
        this.shiftCalendarRepository = shiftCalendarRepository;
        this.furnaceBatchProfileRepository = furnaceBatchProfileRepository;
        this.operatorCertRepository = operatorCertRepository;
        this.downtimeRepository = downtimeRepository;
        this.allocationRepository = allocationRepository;
    }

    // --- Legacy Planning CRUD converted to DTOs ---

    @Transactional(readOnly = true)
    public List<MachineResponse> listMachines() {
        UUID tenantId = TenantContext.currentOrDefault();
        return machineRepository.findByTenantIdOrderByMachineCodeAsc(tenantId).stream()
                .map(FiniteCapacitySchedulerService::toMachineResponse)
                .toList();
    }

    @Transactional
    public MachineResponse createMachine(MachineCreateRequest req) {
        MachineEntity m = new MachineEntity();
        m.setTenantId(TenantContext.currentOrDefault());
        m.setWorkCenterId(req.workCenterId());
        m.setMachineCode(req.machineCode());
        m.setName(req.name());
        m.setStage(req.stage());
        m.setCapacityPerHour(req.capacityPerHour() != null ? req.capacityPerHour() : BigDecimal.TEN);
        m.setNotes(req.notes());
        return toMachineResponse(machineRepository.save(m));
    }

    @Transactional(readOnly = true)
    public List<ScheduleResponse> listLegacySchedules() {
        UUID tenantId = TenantContext.currentOrDefault();
        return legacyScheduleRepository.findByTenantIdOrderByScheduledStartAsc(tenantId).stream()
                .map(FiniteCapacitySchedulerService::toScheduleResponse)
                .toList();
    }

    @Transactional
    public ScheduleResponse createLegacySchedule(ScheduleCreateRequest req) {
        if (!req.scheduledEnd().isAfter(req.scheduledStart())) {
            throw new BusinessRuleException("scheduledEnd must be after scheduledStart");
        }
        ProductionScheduleEntity s = new ProductionScheduleEntity();
        s.setTenantId(TenantContext.currentOrDefault());
        s.setProductionOrderId(req.productionOrderId());
        s.setJobCardId(req.jobCardId());
        s.setWorkCenterId(req.workCenterId());
        s.setMachineId(req.machineId());
        s.setScheduledStart(req.scheduledStart());
        s.setScheduledEnd(req.scheduledEnd());
        s.setPriority(req.priority() != null ? req.priority() : "NORMAL");
        s.setNotes(req.notes());
        return toScheduleResponse(legacyScheduleRepository.save(s));
    }

    @Transactional(readOnly = true)
    public CapacitySummaryResponse getCapacitySummary() {
        UUID tenantId = TenantContext.currentOrDefault();
        List<MachineEntity> machines = machineRepository.findByTenantIdOrderByMachineCodeAsc(tenantId);
        List<ProductionScheduleEntity> schedules = legacyScheduleRepository.findByTenantIdOrderByScheduledStartAsc(tenantId);
        BigDecimal totalHourlyCapacity = machines.stream()
                .filter(m -> "ACTIVE".equals(m.getStatus()))
                .map(MachineEntity::getCapacityPerHour)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        long activeCount = machines.stream().filter(m -> "ACTIVE".equals(m.getStatus())).count();
        return new CapacitySummaryResponse(machines.size(), activeCount, totalHourlyCapacity, schedules.size());
    }

    @Transactional(readOnly = true)
    public List<TerminalResponse> listTerminals() {
        UUID tenantId = TenantContext.currentOrDefault();
        return terminalRepository.findByTenantIdOrderByTerminalCodeAsc(tenantId).stream()
                .map(FiniteCapacitySchedulerService::toTerminalResponse)
                .toList();
    }

    @Transactional
    public TerminalResponse registerTerminal(TerminalCreateRequest req) {
        ShopFloorTerminalEntity t = new ShopFloorTerminalEntity();
        t.setTenantId(TenantContext.currentOrDefault());
        t.setTerminalCode(req.terminalCode());
        t.setName(req.name());
        t.setWorkCenterId(req.workCenterId());
        t.setDeviceIdentifier(req.deviceIdentifier());
        t.setLastSeenAt(Instant.now());
        return toTerminalResponse(terminalRepository.save(t));
    }

    // --- Shift Calendars, Furnace Profiles, Operator Certifications ---

    @Transactional(readOnly = true)
    public List<ShiftCalendarResponse> listShiftCalendars(UUID workCenterId) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<ShiftCalendarEntity> rows = workCenterId != null
                ? shiftCalendarRepository.findByTenantIdAndWorkCenterIdAndActiveTrueOrderByStartTimeAsc(tenantId, workCenterId)
                : shiftCalendarRepository.findByTenantIdAndActiveTrueOrderByStartTimeAsc(tenantId);
        return rows.stream().map(FiniteCapacitySchedulerService::toShiftCalendarResponse).toList();
    }

    @Transactional
    public ShiftCalendarResponse createShiftCalendar(ShiftCalendarCreateRequest req) {
        ShiftCalendarEntity e = new ShiftCalendarEntity();
        e.setTenantId(TenantContext.currentOrDefault());
        e.setWorkCenterId(req.workCenterId());
        e.setShiftName(req.shiftName().trim());
        e.setStartTime(req.startTime());
        e.setEndTime(req.endTime());
        e.setEffectiveCapacityMinutes(req.effectiveCapacityMinutes());
        e.setActiveDaysMask(req.activeDaysMask() != null ? req.activeDaysMask() : 127);
        e.setActive(true);
        return toShiftCalendarResponse(shiftCalendarRepository.saveAndFlush(e));
    }

    @Transactional(readOnly = true)
    public List<FurnaceBatchProfileResponse> listFurnaceProfiles(UUID machineId) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<FurnaceBatchProfileEntity> rows = machineId != null
                ? furnaceBatchProfileRepository.findByTenantIdAndMachineIdAndActiveTrueOrderByGlassThicknessMmAsc(tenantId, machineId)
                : furnaceBatchProfileRepository.findByTenantIdAndActiveTrueOrderByThermalProfileCodeAsc(tenantId);
        return rows.stream().map(FiniteCapacitySchedulerService::toFurnaceProfileResponse).toList();
    }

    @Transactional
    public FurnaceBatchProfileResponse createFurnaceProfile(FurnaceBatchProfileCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        machineRepository.findById(req.machineId())
                .filter(m -> tenantId.equals(m.getTenantId()))
                .orElseThrow(() -> new ResourceNotFoundException("Machine not found: " + req.machineId()));

        FurnaceBatchProfileEntity e = new FurnaceBatchProfileEntity();
        e.setTenantId(tenantId);
        e.setMachineId(req.machineId());
        e.setThermalProfileCode(req.thermalProfileCode().trim());
        e.setGlassThicknessMm(req.glassThicknessMm());
        e.setTargetTempC(req.targetTempC());
        e.setCycleMinutes(req.cycleMinutes());
        e.setMaxAreaSqmPerBatch(req.maxAreaSqmPerBatch());
        e.setActive(true);
        return toFurnaceProfileResponse(furnaceBatchProfileRepository.saveAndFlush(e));
    }

    @Transactional(readOnly = true)
    public List<OperatorSkillCertificationResponse> listOperatorCertifications(String stage) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<OperatorSkillCertificationEntity> rows = (stage != null && !stage.isBlank())
                ? operatorCertRepository.findByTenantIdAndStageAndActiveTrue(tenantId, stage.trim().toUpperCase())
                : operatorCertRepository.findByTenantIdAndActiveTrueOrderByStageAsc(tenantId);
        return rows.stream().map(FiniteCapacitySchedulerService::toOperatorCertResponse).toList();
    }

    @Transactional
    public OperatorSkillCertificationResponse createOperatorCertification(OperatorSkillCertificationCreateRequest req) {
        OperatorSkillCertificationEntity e = new OperatorSkillCertificationEntity();
        e.setTenantId(TenantContext.currentOrDefault());
        e.setUserId(req.userId());
        e.setWorkCenterId(req.workCenterId());
        e.setStage(req.stage().trim().toUpperCase());
        e.setCertificationLevel(req.certificationLevel() != null && !req.certificationLevel().isBlank()
                ? req.certificationLevel().trim().toUpperCase()
                : "CERTIFIED");
        e.setValidUntil(req.validUntil());
        e.setActive(true);
        return toOperatorCertResponse(operatorCertRepository.saveAndFlush(e));
    }

    @Transactional(readOnly = true)
    public List<ScheduleAllocationResponse> listAllocations(UUID workCenterId, UUID jobCardId) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<ProductionScheduleAllocationEntity> rows;
        if (jobCardId != null) {
            rows = allocationRepository.findByTenantIdAndJobCardIdOrderByScheduledStartAsc(tenantId, jobCardId);
        } else if (workCenterId != null) {
            rows = allocationRepository.findByTenantIdAndWorkCenterIdOrderByScheduledStartAsc(tenantId, workCenterId);
        } else {
            rows = allocationRepository.findByTenantIdOrderByScheduledStartAsc(tenantId);
        }
        return rows.stream().map(FiniteCapacitySchedulerService::toAllocationResponse).toList();
    }

    // --- Core Finite-Capacity Scheduling Engine ---

    @Transactional
    public FiniteScheduleResultResponse scheduleJobCard(FiniteScheduleRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        JobCardEntity jobCard = jobCardRepository.findById(req.jobCardId())
                .orElseThrow(() -> new ResourceNotFoundException("Job card not found: " + req.jobCardId()));

        ProductionOrderEntity order = productionOrderRepository.findById(jobCard.getProductionOrderId()).orElse(null);
        if (order != null && !tenantId.equals(order.getTenantId())) {
            throw new ResourceNotFoundException("Job card not found in tenant: " + req.jobCardId());
        }

        List<RoutingStepEntity> steps = routingStepRepository.findByJobCardIdOrderBySequenceAsc(jobCard.getId());
        if (steps.isEmpty()) {
            throw new BusinessRuleException("Job card has no routing steps to schedule");
        }

        // Cancel any previous unstarted allocations for this job card so re-scheduling is idempotent
        List<ProductionScheduleAllocationEntity> existingForJob = allocationRepository
                .findByTenantIdAndJobCardIdOrderByScheduledStartAsc(tenantId, jobCard.getId());
        for (ProductionScheduleAllocationEntity prev : existingForJob) {
            if ("ALLOCATED".equals(prev.getStatus())) {
                prev.setStatus("CANCELLED");
                allocationRepository.save(prev);
            }
        }

        List<MachineEntity> tenantMachines = machineRepository.findByTenantIdOrderByMachineCodeAsc(tenantId);
        List<ShiftCalendarEntity> allTenantShifts = shiftCalendarRepository.findByTenantIdAndActiveTrueOrderByStartTimeAsc(tenantId);
        List<ProductionScheduleAllocationEntity> existingAllocations = new ArrayList<>(
                allocationRepository.findByTenantIdAndStatusInOrderByScheduledStartAsc(tenantId, ACTIVE_STATUSES)
        );

        Instant earliestCursor = req.horizonStart() != null ? req.horizonStart() : Instant.now();
        int priorityScore = req.priorityScore() != null ? req.priorityScore() : 50;
        BigDecimal jobAreaSqm = req.areaSqm() != null ? req.areaSqm()
                : (order != null && order.getAreaM2() != null ? order.getAreaM2() : BigDecimal.ONE);
        int baseStepMinutes = req.estimatedMinutesPerStep() != null && req.estimatedMinutesPerStep() > 0
                ? req.estimatedMinutesPerStep() : 60;
        boolean requireCert = Boolean.TRUE.equals(req.requireCertifiedOperator());

        List<ScheduleAllocationResponse> resultAllocations = new ArrayList<>();
        boolean anyBottleneck = false;

        for (RoutingStepEntity step : steps) {
            if (step.getStatus() == RoutingStepStatus.COMPLETED) {
                continue;
            }
            UUID workCenterId = step.getWorkCenterId();
            WorkCenterEntity wc = workCenterId != null ? workCenterRepository.findById(workCenterId).orElse(null) : null;

            MachineEntity selectedMachine = selectMachine(tenantMachines, workCenterId, step.getStage());
            UUID machineId = selectedMachine != null ? selectedMachine.getId() : null;

            List<ShiftCalendarEntity> shifts = resolveShiftsForWorkCenter(allTenantShifts, workCenterId);
            List<WorkCenterDowntimeEntity> downtimes = workCenterId != null
                    ? downtimeRepository.findTop100ByWorkCenterIdOrderByStartedAtDesc(workCenterId)
                    : List.of();

            int durationMinutes = estimateDurationMinutes(step, selectedMachine, baseStepMinutes, jobAreaSqm);
            FurnaceBatchProfileEntity furnaceProfile = resolveFurnaceProfile(
                    tenantId, machineId, step.getStage(), req.glassThicknessMm(), req.thermalProfileCode()
            );
            if (furnaceProfile != null) {
                durationMinutes = furnaceProfile.getCycleMinutes();
            }

            // Try to join an existing compatible furnace batch before creating a new slot
            SlotCandidate candidate = null;
            if (furnaceProfile != null && machineId != null) {
                candidate = tryJoinFurnaceBatch(
                        existingAllocations, machineId, furnaceProfile, earliestCursor, jobAreaSqm, shifts
                );
            }

            if (candidate == null) {
                candidate = findNextFiniteSlot(
                        earliestCursor,
                        durationMinutes,
                        workCenterId,
                        machineId,
                        shifts,
                        downtimes,
                        existingAllocations
                );
                if (furnaceProfile != null) {
                    candidate = candidate.withFurnaceBatchId(UUID.randomUUID());
                }
            }

            LocalDate scheduledDate = candidate.start().atZone(ZoneOffset.UTC).toLocalDate();
            UUID certifiedOperatorId = resolveCertifiedOperator(
                    tenantId, step.getStage().name(), workCenterId, scheduledDate, requireCert
            );

            boolean bottleneck = candidate.utilizationAfterPct() > 90.0;
            if (bottleneck) {
                anyBottleneck = true;
            }

            ProductionScheduleAllocationEntity alloc = new ProductionScheduleAllocationEntity();
            alloc.setTenantId(tenantId);
            alloc.setJobCardId(jobCard.getId());
            alloc.setRoutingStepId(step.getId());
            alloc.setMachineId(machineId);
            alloc.setWorkCenterId(workCenterId);
            alloc.setShiftCalendarId(candidate.shiftCalendarId());
            alloc.setFurnaceBatchId(candidate.furnaceBatchId());
            alloc.setScheduledStart(candidate.start());
            alloc.setScheduledEnd(candidate.end());
            alloc.setEstimatedMinutes(durationMinutes);
            alloc.setPriorityScore(priorityScore);
            alloc.setStatus("ALLOCATED");
            alloc.setBottleneckFlagged(bottleneck);
            alloc.setAllocatedOperatorId(certifiedOperatorId);
            alloc.setAllocatedAreaSqm(jobAreaSqm);

            ProductionScheduleAllocationEntity saved = allocationRepository.saveAndFlush(alloc);
            existingAllocations.add(saved);
            resultAllocations.add(toAllocationResponse(saved));

            // Next routing step cannot begin before previous step finishes
            earliestCursor = candidate.end();
        }

        return new FiniteScheduleResultResponse(
                jobCard.getId(),
                resultAllocations.size(),
                anyBottleneck,
                resultAllocations
        );
    }

    SlotCandidate findNextFiniteSlot(
            Instant earliestStart,
            int durationMinutes,
            UUID workCenterId,
            UUID machineId,
            List<ShiftCalendarEntity> shifts,
            List<WorkCenterDowntimeEntity> downtimes,
            List<ProductionScheduleAllocationEntity> existingAllocations
    ) {
        LocalDate startDate = earliestStart.atZone(ZoneOffset.UTC).toLocalDate();

        for (int dayOffset = 0; dayOffset < MAX_HORIZON_DAYS; dayOffset++) {
            LocalDate day = startDate.plusDays(dayOffset);
            for (ShiftCalendarEntity shift : effectiveShiftList(shifts)) {
                if (!isShiftActiveOnDay(shift, day.getDayOfWeek())) {
                    continue;
                }
                Instant shiftStart = day.atTime(shift.getStartTime()).toInstant(ZoneOffset.UTC);
                Instant shiftEnd = shift.getEndTime().isAfter(shift.getStartTime())
                        ? day.atTime(shift.getEndTime()).toInstant(ZoneOffset.UTC)
                        : day.plusDays(1).atTime(shift.getEndTime()).toInstant(ZoneOffset.UTC);

                // Respect finite shift capacity for this work center on this day
                int usedShiftMinutes = sumUsedMinutesInWindow(existingAllocations, workCenterId, shiftStart, shiftEnd);
                int capacityMinutes = shift.getEffectiveCapacityMinutes();
                if (usedShiftMinutes + durationMinutes > capacityMinutes) {
                    continue;
                }

                Instant cursor = earliestStart.isAfter(shiftStart) ? earliestStart : shiftStart;
                // Advance cursor past any downtimes and overlapping machine allocations
                boolean adjusted;
                do {
                    adjusted = false;
                    for (WorkCenterDowntimeEntity dt : downtimes) {
                        Instant dtStart = dt.getStartedAt();
                        Instant dtEnd = dt.getEndedAt() != null ? dt.getEndedAt() : dtStart.plus(Duration.ofHours(8));
                        Instant proposedEnd = cursor.plus(Duration.ofMinutes(durationMinutes));
                        if (overlaps(cursor, proposedEnd, dtStart, dtEnd)) {
                            cursor = dtEnd;
                            adjusted = true;
                        }
                    }
                    if (machineId != null) {
                        for (ProductionScheduleAllocationEntity alloc : existingAllocations) {
                            if (!machineId.equals(alloc.getMachineId())) continue;
                            if (!ACTIVE_STATUSES.contains(alloc.getStatus())) continue;
                            Instant proposedEnd = cursor.plus(Duration.ofMinutes(durationMinutes));
                            if (overlaps(cursor, proposedEnd, alloc.getScheduledStart(), alloc.getScheduledEnd())) {
                                cursor = alloc.getScheduledEnd();
                                adjusted = true;
                            }
                        }
                    }
                } while (adjusted && !cursor.plus(Duration.ofMinutes(durationMinutes)).isAfter(shiftEnd));

                Instant slotEnd = cursor.plus(Duration.ofMinutes(durationMinutes));
                if (!slotEnd.isAfter(shiftEnd)) {
                    double utilPct = ((usedShiftMinutes + durationMinutes) * 100.0) / Math.max(1, capacityMinutes);
                    return new SlotCandidate(cursor, slotEnd, shift.getId(), null, utilPct);
                }
            }
        }

        // Fallback beyond horizon if plant is saturated past 60 days — still flag bottleneck
        Instant fallbackEnd = earliestStart.plus(Duration.ofMinutes(durationMinutes));
        return new SlotCandidate(earliestStart, fallbackEnd, null, null, 100.0);
    }

    private SlotCandidate tryJoinFurnaceBatch(
            List<ProductionScheduleAllocationEntity> existingAllocations,
            UUID machineId,
            FurnaceBatchProfileEntity profile,
            Instant earliestCursor,
            BigDecimal jobAreaSqm,
            List<ShiftCalendarEntity> shifts
    ) {
        Map<UUID, List<ProductionScheduleAllocationEntity>> byBatch = new LinkedHashMap<>();
        for (ProductionScheduleAllocationEntity a : existingAllocations) {
            if (machineId.equals(a.getMachineId())
                    && a.getFurnaceBatchId() != null
                    && ACTIVE_STATUSES.contains(a.getStatus())
                    && !a.getScheduledStart().isBefore(earliestCursor)
                    && Objects.equals(a.getEstimatedMinutes(), profile.getCycleMinutes())) {
                byBatch.computeIfAbsent(a.getFurnaceBatchId(), k -> new ArrayList<>()).add(a);
            }
        }
        for (Map.Entry<UUID, List<ProductionScheduleAllocationEntity>> entry : byBatch.entrySet()) {
            BigDecimal currentArea = entry.getValue().stream()
                    .map(ProductionScheduleAllocationEntity::getAllocatedAreaSqm)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            if (currentArea.add(jobAreaSqm).compareTo(profile.getMaxAreaSqmPerBatch()) <= 0) {
                ProductionScheduleAllocationEntity rep = entry.getValue().get(0);
                double utilPct = currentArea.add(jobAreaSqm)
                        .multiply(BigDecimal.valueOf(100))
                        .divide(profile.getMaxAreaSqmPerBatch(), 2, RoundingMode.HALF_UP)
                        .doubleValue();
                return new SlotCandidate(
                        rep.getScheduledStart(),
                        rep.getScheduledEnd(),
                        rep.getShiftCalendarId(),
                        entry.getKey(),
                        Math.max(utilPct, 50.0)
                );
            }
        }
        return null;
    }

    private FurnaceBatchProfileEntity resolveFurnaceProfile(
            UUID tenantId,
            UUID machineId,
            StageEnum stage,
            BigDecimal thicknessMm,
            String thermalProfileCode
    ) {
        if (machineId == null) return null;
        if (stage != StageEnum.TEMPERING && stage != StageEnum.HEAT_SOAKING) {
            return null;
        }
        if (thermalProfileCode != null && !thermalProfileCode.isBlank()) {
            Optional<FurnaceBatchProfileEntity> byCode = furnaceBatchProfileRepository
                    .findByTenantIdAndMachineIdAndThermalProfileCode(tenantId, machineId, thermalProfileCode.trim());
            if (byCode.isPresent() && byCode.get().isActive()) {
                return byCode.get();
            }
        }
        if (thicknessMm != null) {
            List<FurnaceBatchProfileEntity> byThickness = furnaceBatchProfileRepository
                    .findByTenantIdAndMachineIdAndGlassThicknessMmAndActiveTrue(tenantId, machineId, thicknessMm);
            if (!byThickness.isEmpty()) {
                return byThickness.get(0);
            }
        }
        List<FurnaceBatchProfileEntity> machineProfiles = furnaceBatchProfileRepository
                .findByTenantIdAndMachineIdAndActiveTrueOrderByGlassThicknessMmAsc(tenantId, machineId);
        return machineProfiles.isEmpty() ? null : machineProfiles.get(0);
    }

    private UUID resolveCertifiedOperator(
            UUID tenantId,
            String stage,
            UUID workCenterId,
            LocalDate scheduledDate,
            boolean requireCertified
    ) {
        List<OperatorSkillCertificationEntity> certs = operatorCertRepository
                .findByTenantIdAndStageAndActiveTrue(tenantId, stage);
        for (OperatorSkillCertificationEntity cert : certs) {
            if (cert.getWorkCenterId() != null && workCenterId != null && !cert.getWorkCenterId().equals(workCenterId)) {
                continue;
            }
            if (cert.getValidUntil() != null && cert.getValidUntil().isBefore(scheduledDate)) {
                continue;
            }
            return cert.getUserId();
        }
        if (requireCertified) {
            throw new BusinessRuleException("No valid certified operator found for stage " + stage + " on " + scheduledDate);
        }
        return null;
    }

    private MachineEntity selectMachine(List<MachineEntity> machines, UUID workCenterId, StageEnum stage) {
        return machines.stream()
                .filter(m -> "ACTIVE".equals(m.getStatus()))
                .filter(m -> workCenterId == null || workCenterId.equals(m.getWorkCenterId()))
                .filter(m -> stage == null || stage.name().equalsIgnoreCase(m.getStage()))
                .findFirst()
                .orElseGet(() -> machines.stream()
                        .filter(m -> "ACTIVE".equals(m.getStatus()))
                        .filter(m -> stage != null && stage.name().equalsIgnoreCase(m.getStage()))
                        .findFirst()
                        .orElse(null));
    }

    private List<ShiftCalendarEntity> resolveShiftsForWorkCenter(List<ShiftCalendarEntity> allTenantShifts, UUID workCenterId) {
        if (workCenterId != null) {
            List<ShiftCalendarEntity> specific = allTenantShifts.stream()
                    .filter(s -> workCenterId.equals(s.getWorkCenterId()))
                    .toList();
            if (!specific.isEmpty()) return specific;
        }
        List<ShiftCalendarEntity> global = allTenantShifts.stream()
                .filter(s -> s.getWorkCenterId() == null)
                .toList();
        return global;
    }

    private List<ShiftCalendarEntity> effectiveShiftList(List<ShiftCalendarEntity> shifts) {
        if (!shifts.isEmpty()) return shifts;
        ShiftCalendarEntity fallback = new ShiftCalendarEntity();
        fallback.setShiftName("DEFAULT-DAY");
        fallback.setStartTime(DEFAULT_SHIFT_START);
        fallback.setEndTime(DEFAULT_SHIFT_END);
        fallback.setEffectiveCapacityMinutes(DEFAULT_SHIFT_CAPACITY_MINUTES);
        fallback.setActiveDaysMask(127);
        return List.of(fallback);
    }

    private boolean isShiftActiveOnDay(ShiftCalendarEntity shift, DayOfWeek dow) {
        int mask = shift.getActiveDaysMask() != null ? shift.getActiveDaysMask() : 127;
        int bit = 1 << (dow.getValue() - 1);
        return (mask & bit) != 0;
    }

    private int sumUsedMinutesInWindow(
            List<ProductionScheduleAllocationEntity> allocations,
            UUID workCenterId,
            Instant windowStart,
            Instant windowEnd
    ) {
        int total = 0;
        Set<UUID> countedFurnaceBatches = new HashSet<>();
        for (ProductionScheduleAllocationEntity a : allocations) {
            if (!ACTIVE_STATUSES.contains(a.getStatus())) continue;
            if (workCenterId != null && !workCenterId.equals(a.getWorkCenterId())) continue;
            if (!overlaps(a.getScheduledStart(), a.getScheduledEnd(), windowStart, windowEnd)) continue;
            if (a.getFurnaceBatchId() != null && !countedFurnaceBatches.add(a.getFurnaceBatchId())) {
                continue; // Furnace batch consumes furnace capacity once per shared batch
            }
            total += a.getEstimatedMinutes() != null ? a.getEstimatedMinutes() : 60;
        }
        return total;
    }

    private int estimateDurationMinutes(
            RoutingStepEntity step,
            MachineEntity machine,
            int fallbackMinutes,
            BigDecimal areaSqm
    ) {
        if (machine != null && machine.getCapacityPerHour() != null && machine.getCapacityPerHour().compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal qty = areaSqm != null && areaSqm.compareTo(BigDecimal.ZERO) > 0 ? areaSqm : step.getPlannedQty();
            if (qty != null && qty.compareTo(BigDecimal.ZERO) > 0) {
                int calc = qty.multiply(BigDecimal.valueOf(60))
                        .divide(machine.getCapacityPerHour(), 0, RoundingMode.CEILING)
                        .intValue();
                return Math.max(15, calc);
            }
        }
        return fallbackMinutes;
    }

    private static boolean overlaps(Instant aStart, Instant aEnd, Instant bStart, Instant bEnd) {
        return aStart.isBefore(bEnd) && aEnd.isAfter(bStart);
    }

    record SlotCandidate(
            Instant start,
            Instant end,
            UUID shiftCalendarId,
            UUID furnaceBatchId,
            double utilizationAfterPct
    ) {
        SlotCandidate withFurnaceBatchId(UUID batchId) {
            return new SlotCandidate(start, end, shiftCalendarId, batchId, utilizationAfterPct);
        }
    }

    // --- DTO Mappers ---

    public static MachineResponse toMachineResponse(MachineEntity m) {
        return new MachineResponse(
                m.getId(), m.getTenantId(), m.getWorkCenterId(), m.getMachineCode(),
                m.getName(), m.getStage(), m.getStatus(), m.getCapacityPerHour(),
                m.getNotes(), m.getCreatedAt()
        );
    }

    public static ScheduleResponse toScheduleResponse(ProductionScheduleEntity s) {
        return new ScheduleResponse(
                s.getId(), s.getTenantId(), s.getProductionOrderId(), s.getJobCardId(),
                s.getWorkCenterId(), s.getMachineId(), s.getScheduledStart(), s.getScheduledEnd(),
                s.getPriority(), s.getStatus(), s.getNotes(), s.getCreatedAt()
        );
    }

    public static TerminalResponse toTerminalResponse(ShopFloorTerminalEntity t) {
        return new TerminalResponse(
                t.getId(), t.getTenantId(), t.getTerminalCode(), t.getName(),
                t.getWorkCenterId(), t.getDeviceIdentifier(), t.getStatus(),
                t.getLastSeenAt(), t.getCreatedAt()
        );
    }

    public static ShiftCalendarResponse toShiftCalendarResponse(ShiftCalendarEntity e) {
        return new ShiftCalendarResponse(
                e.getId(), e.getTenantId(), e.getWorkCenterId(), e.getShiftName(),
                e.getStartTime(), e.getEndTime(), e.getEffectiveCapacityMinutes(),
                e.getActiveDaysMask(), e.isActive(), e.getCreatedAt()
        );
    }

    public static FurnaceBatchProfileResponse toFurnaceProfileResponse(FurnaceBatchProfileEntity e) {
        return new FurnaceBatchProfileResponse(
                e.getId(), e.getTenantId(), e.getMachineId(), e.getThermalProfileCode(),
                e.getGlassThicknessMm(), e.getTargetTempC(), e.getCycleMinutes(),
                e.getMaxAreaSqmPerBatch(), e.isActive(), e.getCreatedAt()
        );
    }

    public static OperatorSkillCertificationResponse toOperatorCertResponse(OperatorSkillCertificationEntity e) {
        return new OperatorSkillCertificationResponse(
                e.getId(), e.getTenantId(), e.getUserId(), e.getWorkCenterId(),
                e.getStage(), e.getCertificationLevel(), e.getValidUntil(),
                e.isActive(), e.getCreatedAt()
        );
    }

    public static ScheduleAllocationResponse toAllocationResponse(ProductionScheduleAllocationEntity a) {
        return new ScheduleAllocationResponse(
                a.getId(), a.getTenantId(), a.getJobCardId(), a.getRoutingStepId(),
                a.getMachineId(), a.getWorkCenterId(), a.getShiftCalendarId(), a.getFurnaceBatchId(),
                a.getScheduledStart(), a.getScheduledEnd(), a.getEstimatedMinutes(),
                a.getPriorityScore(), a.getStatus(), a.isBottleneckFlagged(),
                a.getAllocatedOperatorId(), a.getAllocatedAreaSqm(), a.getRescheduleReason(),
                a.getVersion(), a.getCreatedAt()
        );
    }
}
