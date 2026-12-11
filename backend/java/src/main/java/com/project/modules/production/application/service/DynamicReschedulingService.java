package com.project.modules.production.application.service;

import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.production.api.ScheduleRescheduledEvent;
import com.project.modules.production.application.dto.PlanningDtos.DynamicRescheduleRequest;
import com.project.modules.production.application.dto.PlanningDtos.DynamicRescheduleResponse;
import com.project.modules.production.application.dto.PlanningDtos.ScheduleAllocationResponse;
import com.project.modules.production.application.service.FiniteCapacitySchedulerService.SlotCandidate;
import com.project.modules.production.domain.model.ProductionScheduleAllocationEntity;
import com.project.modules.production.domain.model.ShiftCalendarEntity;
import com.project.modules.production.domain.model.WorkCenterDowntimeEntity;
import com.project.modules.production.infrastructure.repository.ProductionScheduleAllocationRepository;
import com.project.modules.production.infrastructure.repository.ShiftCalendarRepository;
import com.project.modules.production.infrastructure.repository.WorkCenterDowntimeRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.*;

@Service
public class DynamicReschedulingService {

    private static final List<String> ACTIVE_STATUSES = List.of("ALLOCATED", "IN_PROGRESS");

    private final ProductionScheduleAllocationRepository allocationRepository;
    private final ShiftCalendarRepository shiftCalendarRepository;
    private final WorkCenterDowntimeRepository downtimeRepository;
    private final FiniteCapacitySchedulerService schedulerService;
    private final ApplicationEventPublisher eventPublisher;

    public DynamicReschedulingService(
            ProductionScheduleAllocationRepository allocationRepository,
            ShiftCalendarRepository shiftCalendarRepository,
            WorkCenterDowntimeRepository downtimeRepository,
            FiniteCapacitySchedulerService schedulerService,
            ApplicationEventPublisher eventPublisher
    ) {
        this.allocationRepository = allocationRepository;
        this.shiftCalendarRepository = shiftCalendarRepository;
        this.downtimeRepository = downtimeRepository;
        this.schedulerService = schedulerService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public DynamicRescheduleResponse reschedule(DynamicRescheduleRequest req) {
        if (req.workCenterId() == null && req.machineId() == null && req.rushJobCardId() == null) {
            throw new BusinessRuleException("Either workCenterId, machineId, or rushJobCardId must be provided");
        }

        UUID tenantId = TenantContext.currentOrDefault();
        String reason = req.reason() != null && !req.reason().isBlank()
                ? req.reason().trim()
                : (req.rushJobCardId() != null ? "RUSH_PRIORITY_CHANGE" : "MACHINE_DOWNTIME");

        List<ProductionScheduleAllocationEntity> activeAllocs = new ArrayList<>(
                allocationRepository.findByTenantIdAndStatusInOrderByScheduledStartAsc(tenantId, ACTIVE_STATUSES)
        );
        List<ShiftCalendarEntity> tenantShifts = shiftCalendarRepository.findByTenantIdAndActiveTrueOrderByStartTimeAsc(tenantId);

        Set<UUID> impactedAllocationIds = new LinkedHashSet<>();
        Map<UUID, Instant> jobEarliestShift = new HashMap<>();

        if (req.workCenterId() != null || req.machineId() != null) {
            Instant dtStart = req.downtimeStart() != null ? req.downtimeStart() : Instant.now();
            Instant dtEnd = req.downtimeEnd() != null ? req.downtimeEnd() : dtStart.plus(Duration.ofHours(4));
            for (ProductionScheduleAllocationEntity a : activeAllocs) {
                boolean matchesResource = (req.machineId() != null && req.machineId().equals(a.getMachineId()))
                        || (req.machineId() == null && req.workCenterId() != null && req.workCenterId().equals(a.getWorkCenterId()));
                if (matchesResource && a.getScheduledStart().isBefore(dtEnd) && a.getScheduledEnd().isAfter(dtStart)) {
                    impactedAllocationIds.add(a.getId());
                    jobEarliestShift.merge(a.getJobCardId(), dtEnd, (oldVal, newVal) -> oldVal.isAfter(newVal) ? oldVal : newVal);
                }
            }
        }

        if (req.rushJobCardId() != null) {
            int rushPriority = req.newPriorityScore() != null ? req.newPriorityScore() : 100;
            List<ProductionScheduleAllocationEntity> rushAllocs = activeAllocs.stream()
                    .filter(a -> req.rushJobCardId().equals(a.getJobCardId()))
                    .toList();
            for (ProductionScheduleAllocationEntity rush : rushAllocs) {
                rush.setPriorityScore(rushPriority);
                rush.setRescheduleReason(reason);
                allocationRepository.save(rush);
                for (ProductionScheduleAllocationEntity other : activeAllocs) {
                    if (req.rushJobCardId().equals(other.getJobCardId())) continue;
                    if (other.getPriorityScore() >= rushPriority) continue;
                    boolean sameResource = Objects.equals(rush.getMachineId(), other.getMachineId())
                            || Objects.equals(rush.getWorkCenterId(), other.getWorkCenterId());
                    if (sameResource && other.getScheduledStart().isBefore(rush.getScheduledEnd())
                            && other.getScheduledEnd().isAfter(rush.getScheduledStart())) {
                        impactedAllocationIds.add(other.getId());
                        jobEarliestShift.merge(other.getJobCardId(), rush.getScheduledEnd(),
                                (oldVal, newVal) -> oldVal.isAfter(newVal) ? oldVal : newVal);
                    }
                }
            }
        }

        // Include downstream steps of any impacted job card so routing sequence stays monotonic
        Set<UUID> impactedJobIds = new HashSet<>(jobEarliestShift.keySet());
        for (ProductionScheduleAllocationEntity a : activeAllocs) {
            if (impactedJobIds.contains(a.getJobCardId()) && !impactedAllocationIds.contains(a.getId())) {
                Instant minStart = jobEarliestShift.get(a.getJobCardId());
                if (a.getScheduledStart().isBefore(minStart) || !a.getScheduledEnd().isBefore(minStart)) {
                    impactedAllocationIds.add(a.getId());
                }
            }
        }

        if (impactedAllocationIds.isEmpty()) {
            return new DynamicRescheduleResponse(0, reason, List.of());
        }

        // Remove impacted allocations from conflict pool while computing new slots sequentially
        List<ProductionScheduleAllocationEntity> fixedPool = new ArrayList<>();
        List<ProductionScheduleAllocationEntity> toReschedule = new ArrayList<>();
        for (ProductionScheduleAllocationEntity a : activeAllocs) {
            if (impactedAllocationIds.contains(a.getId())) {
                toReschedule.add(a);
            } else {
                fixedPool.add(a);
            }
        }
        toReschedule.sort(Comparator.comparing(ProductionScheduleAllocationEntity::getScheduledStart));

        Map<UUID, Instant> jobCascadeEnd = new HashMap<>();
        List<ScheduleAllocationResponse> updated = new ArrayList<>();

        for (ProductionScheduleAllocationEntity alloc : toReschedule) {
            Instant prevStart = alloc.getScheduledStart();
            Instant prevEnd = alloc.getScheduledEnd();

            Instant candidateStart = jobEarliestShift.getOrDefault(alloc.getJobCardId(), prevStart);
            Instant cascade = jobCascadeEnd.get(alloc.getJobCardId());
            if (cascade != null && cascade.isAfter(candidateStart)) {
                candidateStart = cascade;
            }

            List<ShiftCalendarEntity> wcShifts = alloc.getWorkCenterId() != null
                    ? tenantShifts.stream().filter(s -> alloc.getWorkCenterId().equals(s.getWorkCenterId())).toList()
                    : List.of();
            if (wcShifts.isEmpty()) {
                wcShifts = tenantShifts.stream().filter(s -> s.getWorkCenterId() == null).toList();
            }

            List<WorkCenterDowntimeEntity> downtimes = new ArrayList<>(
                    alloc.getWorkCenterId() != null
                            ? downtimeRepository.findTop100ByWorkCenterIdOrderByStartedAtDesc(alloc.getWorkCenterId())
                            : List.of()
            );
            if (req.downtimeStart() != null) {
                WorkCenterDowntimeEntity synthetic = new WorkCenterDowntimeEntity();
                synthetic.setWorkCenterId(alloc.getWorkCenterId());
                synthetic.setStartedAt(req.downtimeStart());
                synthetic.setEndedAt(req.downtimeEnd() != null ? req.downtimeEnd() : req.downtimeStart().plus(Duration.ofHours(4)));
                downtimes.add(synthetic);
            }

            int duration = alloc.getEstimatedMinutes() != null ? alloc.getEstimatedMinutes() : 60;
            SlotCandidate slot = schedulerService.findNextFiniteSlot(
                    candidateStart,
                    duration,
                    alloc.getWorkCenterId(),
                    alloc.getMachineId(),
                    wcShifts,
                    downtimes,
                    fixedPool
            );

            alloc.setScheduledStart(slot.start());
            alloc.setScheduledEnd(slot.end());
            if (slot.shiftCalendarId() != null) {
                alloc.setShiftCalendarId(slot.shiftCalendarId());
            }
            alloc.setBottleneckFlagged(slot.utilizationAfterPct() > 90.0);
            alloc.setRescheduleReason(reason);

            ProductionScheduleAllocationEntity saved = allocationRepository.saveAndFlush(alloc);
            fixedPool.add(saved);
            jobCascadeEnd.put(alloc.getJobCardId(), saved.getScheduledEnd());
            updated.add(FiniteCapacitySchedulerService.toAllocationResponse(saved));

            eventPublisher.publishEvent(new ScheduleRescheduledEvent(
                    tenantId,
                    saved.getId(),
                    saved.getJobCardId(),
                    saved.getRoutingStepId(),
                    saved.getWorkCenterId(),
                    saved.getMachineId(),
                    prevStart,
                    prevEnd,
                    saved.getScheduledStart(),
                    saved.getScheduledEnd(),
                    reason,
                    Instant.now()
            ));
        }

        return new DynamicRescheduleResponse(updated.size(), reason, updated);
    }
}
