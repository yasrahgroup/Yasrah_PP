package com.project.modules.production.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public class OperationsDtos {

    public record ShiftHandoverCreate(
            @NotNull LocalDate shiftDate,
            @NotBlank String shiftName,
            @NotBlank String fromShift,
            @NotBlank String toShift,
            UUID workCenterId,
            @NotBlank String outgoingNotes,
            @NotBlank String incomingNotes,
            @NotBlank String openIssues,
            @NotBlank String safetyNotes
    ) {}

    public record ShiftHandoverResponse(
            UUID id,
            LocalDate shiftDate,
            String shiftName,
            String fromShift,
            String toShift,
            UUID workCenterId,
            String outgoingNotes,
            String incomingNotes,
            String openIssues,
            String safetyNotes,
            String handedOverBy,
            Instant createdAt
    ) {}

    public record DowntimeCreate(
            @NotBlank String reason,
            @NotNull Instant startedAt,
            String notes
    ) {}

    public record DowntimeEnd(
            @NotNull Instant endedAt,
            String resolutionNotes
    ) {}

    public record DowntimeResponse(
            UUID id,
            UUID workCenterId,
            String workCenterCode,
            String workCenterName,
            String reason,
            Instant startedAt,
            Instant endedAt,
            String notes,
            String resolutionNotes,
            String reportedBy,
            long durationMinutes
    ) {}
}
