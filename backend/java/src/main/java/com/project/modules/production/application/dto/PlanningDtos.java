package com.project.modules.production.application.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

public final class PlanningDtos {

    private PlanningDtos() {}

    public record MachineCreateRequest(
            UUID workCenterId,
            @NotBlank String machineCode,
            @NotBlank String name,
            @NotBlank String stage,
            BigDecimal capacityPerHour,
            String notes
    ) {}

    public record MachineResponse(
            UUID id,
            UUID tenantId,
            UUID workCenterId,
            String machineCode,
            String name,
            String stage,
            String status,
            BigDecimal capacityPerHour,
            String notes,
            Instant createdAt
    ) {}

    public record ScheduleCreateRequest(
            UUID productionOrderId,
            UUID jobCardId,
            UUID workCenterId,
            UUID machineId,
            @NotNull Instant scheduledStart,
            @NotNull Instant scheduledEnd,
            String priority,
            String notes
    ) {}

    public record ScheduleResponse(
            UUID id,
            UUID tenantId,
            UUID productionOrderId,
            UUID jobCardId,
            UUID workCenterId,
            UUID machineId,
            Instant scheduledStart,
            Instant scheduledEnd,
            String priority,
            String status,
            String notes,
            Instant createdAt
    ) {}

    public record TerminalCreateRequest(
            @NotBlank String terminalCode,
            @NotBlank String name,
            UUID workCenterId,
            String deviceIdentifier
    ) {}

    public record TerminalResponse(
            UUID id,
            UUID tenantId,
            String terminalCode,
            String name,
            UUID workCenterId,
            String deviceIdentifier,
            String status,
            Instant lastSeenAt,
            Instant createdAt
    ) {}

    public record CapacitySummaryResponse(
            int totalMachines,
            long activeMachines,
            BigDecimal totalHourlyCapacity,
            int scheduledJobs
    ) {}

    public record ShiftCalendarCreateRequest(
            UUID workCenterId,
            @NotBlank String shiftName,
            @NotNull LocalTime startTime,
            @NotNull LocalTime endTime,
            @NotNull @Min(1) Integer effectiveCapacityMinutes,
            Integer activeDaysMask
    ) {}

    public record ShiftCalendarResponse(
            UUID id,
            UUID tenantId,
            UUID workCenterId,
            String shiftName,
            LocalTime startTime,
            LocalTime endTime,
            Integer effectiveCapacityMinutes,
            Integer activeDaysMask,
            boolean active,
            Instant createdAt
    ) {}

    public record FurnaceBatchProfileCreateRequest(
            @NotNull UUID machineId,
            @NotBlank String thermalProfileCode,
            @NotNull @DecimalMin("0.5") BigDecimal glassThicknessMm,
            @NotNull BigDecimal targetTempC,
            @NotNull @Min(1) Integer cycleMinutes,
            @NotNull @DecimalMin("0.1") BigDecimal maxAreaSqmPerBatch
    ) {}

    public record FurnaceBatchProfileResponse(
            UUID id,
            UUID tenantId,
            UUID machineId,
            String thermalProfileCode,
            BigDecimal glassThicknessMm,
            BigDecimal targetTempC,
            Integer cycleMinutes,
            BigDecimal maxAreaSqmPerBatch,
            boolean active,
            Instant createdAt
    ) {}

    public record OperatorSkillCertificationCreateRequest(
            @NotNull UUID userId,
            UUID workCenterId,
            @NotBlank String stage,
            String certificationLevel,
            LocalDate validUntil
    ) {}

    public record OperatorSkillCertificationResponse(
            UUID id,
            UUID tenantId,
            UUID userId,
            UUID workCenterId,
            String stage,
            String certificationLevel,
            LocalDate validUntil,
            boolean active,
            Instant createdAt
    ) {}

    public record FiniteScheduleRequest(
            @NotNull UUID jobCardId,
            Instant horizonStart,
            Integer priorityScore,
            BigDecimal glassThicknessMm,
            String thermalProfileCode,
            BigDecimal areaSqm,
            Integer estimatedMinutesPerStep,
            Boolean requireCertifiedOperator
    ) {}

    public record ScheduleAllocationResponse(
            UUID id,
            UUID tenantId,
            UUID jobCardId,
            UUID routingStepId,
            UUID machineId,
            UUID workCenterId,
            UUID shiftCalendarId,
            UUID furnaceBatchId,
            Instant scheduledStart,
            Instant scheduledEnd,
            Integer estimatedMinutes,
            Integer priorityScore,
            String status,
            boolean bottleneckFlagged,
            UUID allocatedOperatorId,
            BigDecimal allocatedAreaSqm,
            String rescheduleReason,
            Long version,
            Instant createdAt
    ) {}

    public record FiniteScheduleResultResponse(
            UUID jobCardId,
            int allocatedSteps,
            boolean bottleneckDetected,
            List<ScheduleAllocationResponse> allocations
    ) {}

    public record BottleneckWorkCenterItem(
            UUID workCenterId,
            String workCenterCode,
            String workCenterName,
            String stage,
            long availableCapacityMinutes,
            long downtimeMinutes,
            long allocatedMinutes,
            double utilizationPct,
            boolean bottleneck,
            boolean overloaded,
            String severity,
            int impactedJobCards
    ) {}

    public record BottleneckReportResponse(
            Instant windowStart,
            Instant windowEnd,
            int bottleneckCount,
            int overloadedCount,
            List<BottleneckWorkCenterItem> workCenters
    ) {}

    public record DynamicRescheduleRequest(
            UUID workCenterId,
            UUID machineId,
            Instant downtimeStart,
            Instant downtimeEnd,
            UUID rushJobCardId,
            Integer newPriorityScore,
            String reason
    ) {}

    public record DynamicRescheduleResponse(
            int rescheduledCount,
            String reason,
            List<ScheduleAllocationResponse> updatedAllocations
    ) {}
}
