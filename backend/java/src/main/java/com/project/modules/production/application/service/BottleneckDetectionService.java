package com.project.modules.production.application.service;

import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.production.application.dto.PlanningDtos.BottleneckReportResponse;
import com.project.modules.production.application.dto.PlanningDtos.BottleneckWorkCenterItem;
import com.project.modules.production.domain.model.ProductionScheduleAllocationEntity;
import com.project.modules.production.domain.model.ShiftCalendarEntity;
import com.project.modules.production.domain.model.WorkCenterDowntimeEntity;
import com.project.modules.production.infrastructure.repository.ProductionScheduleAllocationRepository;
import com.project.modules.production.infrastructure.repository.ShiftCalendarRepository;
import com.project.modules.production.infrastructure.repository.WorkCenterDowntimeRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.util.*;

@Service
public class BottleneckDetectionService {

    private static final List<String> ACTIVE_STATUSES = List.of("ALLOCATED", "IN_PROGRESS");

    private final WorkCenterRepository workCenterRepository;
    private final ShiftCalendarRepository shiftCalendarRepository;
    private final WorkCenterDowntimeRepository downtimeRepository;
    private final ProductionScheduleAllocationRepository allocationRepository;

    public BottleneckDetectionService(
            WorkCenterRepository workCenterRepository,
            ShiftCalendarRepository shiftCalendarRepository,
            WorkCenterDowntimeRepository downtimeRepository,
            ProductionScheduleAllocationRepository allocationRepository
    ) {
        this.workCenterRepository = workCenterRepository;
        this.shiftCalendarRepository = shiftCalendarRepository;
        this.downtimeRepository = downtimeRepository;
        this.allocationRepository = allocationRepository;
    }

    @Transactional(readOnly = true)
    public BottleneckReportResponse detectBottlenecks(Instant windowStart, Instant windowEnd) {
        UUID tenantId = TenantContext.currentOrDefault();
        Instant start = windowStart != null ? windowStart : Instant.now();
        Instant end = windowEnd != null && windowEnd.isAfter(start)
                ? windowEnd
                : start.plus(Duration.ofDays(7));

        List<WorkCenterEntity> workCenters = workCenterRepository.findByDeletedAtIsNullAndActiveOrderByStageAscCodeAsc(true);
        List<ShiftCalendarEntity> tenantShifts = shiftCalendarRepository.findByTenantIdAndActiveTrueOrderByStartTimeAsc(tenantId);
        List<ProductionScheduleAllocationEntity> allocations = allocationRepository
                .findByTenantIdAndStatusInOrderByScheduledStartAsc(tenantId, ACTIVE_STATUSES);

        List<BottleneckWorkCenterItem> items = new ArrayList<>();
        int bottleneckCount = 0;
        int overloadedCount = 0;

        for (WorkCenterEntity wc : workCenters) {
            List<ShiftCalendarEntity> wcShifts = tenantShifts.stream()
                    .filter(s -> wc.getId().equals(s.getWorkCenterId()))
                    .toList();
            if (wcShifts.isEmpty()) {
                wcShifts = tenantShifts.stream().filter(s -> s.getWorkCenterId() == null).toList();
            }

            long grossCapacityMinutes = computeGrossCapacityMinutes(wcShifts, start, end);
            List<WorkCenterDowntimeEntity> downtimes = downtimeRepository.findTop100ByWorkCenterIdOrderByStartedAtDesc(wc.getId());
            long downtimeMinutes = computeDowntimeMinutes(downtimes, start, end);
            long netAvailableMinutes = Math.max(0L, grossCapacityMinutes - downtimeMinutes);

            long allocatedMinutes = 0L;
            Set<UUID> impactedJobs = new HashSet<>();
            Set<UUID> countedBatches = new HashSet<>();
            for (ProductionScheduleAllocationEntity alloc : allocations) {
                if (!wc.getId().equals(alloc.getWorkCenterId())) continue;
                if (!alloc.getScheduledEnd().isAfter(start) || !alloc.getScheduledStart().isBefore(end)) continue;

                impactedJobs.add(alloc.getJobCardId());
                if (alloc.getFurnaceBatchId() != null && !countedBatches.add(alloc.getFurnaceBatchId())) {
                    continue;
                }
                Instant overlapStart = alloc.getScheduledStart().isAfter(start) ? alloc.getScheduledStart() : start;
                Instant overlapEnd = alloc.getScheduledEnd().isBefore(end) ? alloc.getScheduledEnd() : end;
                long overlapMins = Math.max(1L, Duration.between(overlapStart, overlapEnd).toMinutes());
                allocatedMinutes += overlapMins;
            }

            double utilizationPct;
            if (netAvailableMinutes == 0L) {
                utilizationPct = allocatedMinutes > 0L ? 100.0 : 0.0;
            } else {
                utilizationPct = Math.round(((allocatedMinutes * 100.0) / netAvailableMinutes) * 100.0) / 100.0;
            }

            boolean overloaded = utilizationPct > 100.0 || (netAvailableMinutes == 0L && allocatedMinutes > 0L);
            boolean bottleneck = utilizationPct >= 90.0;
            String severity = overloaded ? "OVERLOADED"
                    : bottleneck ? "BOTTLENECK"
                    : utilizationPct >= 75.0 ? "WARNING"
                    : "NORMAL";

            if (bottleneck) bottleneckCount++;
            if (overloaded) overloadedCount++;

            items.add(new BottleneckWorkCenterItem(
                    wc.getId(),
                    wc.getCode(),
                    wc.getName(),
                    wc.getStage().name(),
                    netAvailableMinutes,
                    downtimeMinutes,
                    allocatedMinutes,
                    utilizationPct,
                    bottleneck,
                    overloaded,
                    severity,
                    impactedJobs.size()
            ));
        }

        items.sort(Comparator.comparingDouble(BottleneckWorkCenterItem::utilizationPct).reversed());
        return new BottleneckReportResponse(start, end, bottleneckCount, overloadedCount, items);
    }

    private long computeGrossCapacityMinutes(List<ShiftCalendarEntity> shifts, Instant start, Instant end) {
        LocalDate from = start.atZone(ZoneOffset.UTC).toLocalDate();
        LocalDate to = end.atZone(ZoneOffset.UTC).toLocalDate();
        if (shifts.isEmpty()) {
            long days = Math.max(1L, Duration.between(start, end).toDays());
            return days * 480L;
        }
        long total = 0L;
        for (LocalDate day = from; !day.isAfter(to); day = day.plusDays(1)) {
            int bit = 1 << (day.getDayOfWeek().getValue() - 1);
            for (ShiftCalendarEntity shift : shifts) {
                int mask = shift.getActiveDaysMask() != null ? shift.getActiveDaysMask() : 127;
                if ((mask & bit) != 0) {
                    Instant shiftStart = day.atTime(shift.getStartTime()).toInstant(ZoneOffset.UTC);
                    Instant shiftEnd = shift.getEndTime().isAfter(shift.getStartTime())
                            ? day.atTime(shift.getEndTime()).toInstant(ZoneOffset.UTC)
                            : day.plusDays(1).atTime(shift.getEndTime()).toInstant(ZoneOffset.UTC);
                    if (shiftEnd.isAfter(start) && shiftStart.isBefore(end)) {
                        total += shift.getEffectiveCapacityMinutes();
                    }
                }
            }
        }
        return total;
    }

    private long computeDowntimeMinutes(List<WorkCenterDowntimeEntity> downtimes, Instant start, Instant end) {
        long total = 0L;
        for (WorkCenterDowntimeEntity dt : downtimes) {
            Instant dtStart = dt.getStartedAt();
            Instant dtEnd = dt.getEndedAt() != null ? dt.getEndedAt() : end;
            if (dtEnd.isAfter(start) && dtStart.isBefore(end)) {
                Instant s = dtStart.isAfter(start) ? dtStart : start;
                Instant e = dtEnd.isBefore(end) ? dtEnd : end;
                total += Math.max(0L, Duration.between(s, e).toMinutes());
            }
        }
        return total;
    }
}
