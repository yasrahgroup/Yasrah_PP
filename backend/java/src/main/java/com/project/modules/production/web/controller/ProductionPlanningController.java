package com.project.modules.production.web.controller;

import com.project.modules.production.application.dto.PlanningDtos.*;
import com.project.modules.production.application.service.BottleneckDetectionService;
import com.project.modules.production.application.service.DynamicReschedulingService;
import com.project.modules.production.application.service.FiniteCapacitySchedulerService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/planning")
public class ProductionPlanningController {

    private final FiniteCapacitySchedulerService schedulerService;
    private final BottleneckDetectionService bottleneckService;
    private final DynamicReschedulingService reschedulingService;

    public ProductionPlanningController(
            FiniteCapacitySchedulerService schedulerService,
            BottleneckDetectionService bottleneckService,
            DynamicReschedulingService reschedulingService
    ) {
        this.schedulerService = schedulerService;
        this.bottleneckService = bottleneckService;
        this.reschedulingService = reschedulingService;
    }

    @GetMapping("/machines")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.ORDER.VIEW', 'PRODUCTION.WORK_ORDER')")
    public List<MachineResponse> listMachines() {
        return schedulerService.listMachines();
    }

    @PostMapping("/machines")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'ORGANIZATION.MANAGE', 'PRODUCTION.ORDER.CREATE')")
    public MachineResponse createMachine(@Valid @RequestBody MachineCreateRequest req) {
        return schedulerService.createMachine(req);
    }

    @GetMapping("/schedules")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.ORDER.VIEW', 'PRODUCTION.WORK_ORDER')")
    public List<ScheduleResponse> listSchedules() {
        return schedulerService.listLegacySchedules();
    }

    @PostMapping("/schedules")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.ORDER.CREATE', 'PRODUCTION.WORK_ORDER')")
    public ScheduleResponse createSchedule(@Valid @RequestBody ScheduleCreateRequest req) {
        return schedulerService.createLegacySchedule(req);
    }

    @GetMapping({"/capacity", "/capacity-summary"})
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.ORDER.VIEW', 'PRODUCTION.WORK_ORDER')")
    public CapacitySummaryResponse capacitySummary() {
        return schedulerService.getCapacitySummary();
    }

    @GetMapping("/terminals")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.EXECUTE', 'PRODUCTION.QR_SCANNING')")
    public List<TerminalResponse> listTerminals() {
        return schedulerService.listTerminals();
    }

    @PostMapping("/terminals")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'ORGANIZATION.MANAGE', 'PRODUCTION.EXECUTE')")
    public TerminalResponse registerTerminal(@Valid @RequestBody TerminalCreateRequest req) {
        return schedulerService.registerTerminal(req);
    }

    @GetMapping("/shift-calendars")
    @PreAuthorize("@authz.allow(authentication, 'PLANNING.SCHEDULE', 'ADVANCED_PLANNING')")
    public List<ShiftCalendarResponse> listShiftCalendars(@RequestParam(required = false) UUID workCenterId) {
        return schedulerService.listShiftCalendars(workCenterId);
    }

    @PostMapping("/shift-calendars")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'PLANNING.SCHEDULE', 'ADVANCED_PLANNING')")
    public ShiftCalendarResponse createShiftCalendar(@Valid @RequestBody ShiftCalendarCreateRequest req) {
        return schedulerService.createShiftCalendar(req);
    }

    @GetMapping("/furnace-profiles")
    @PreAuthorize("@authz.allow(authentication, 'PLANNING.SCHEDULE', 'ADVANCED_PLANNING')")
    public List<FurnaceBatchProfileResponse> listFurnaceProfiles(@RequestParam(required = false) UUID machineId) {
        return schedulerService.listFurnaceProfiles(machineId);
    }

    @PostMapping("/furnace-profiles")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'PLANNING.SCHEDULE', 'ADVANCED_PLANNING')")
    public FurnaceBatchProfileResponse createFurnaceProfile(@Valid @RequestBody FurnaceBatchProfileCreateRequest req) {
        return schedulerService.createFurnaceProfile(req);
    }

    @GetMapping("/operator-certifications")
    @PreAuthorize("@authz.allow(authentication, 'PLANNING.SCHEDULE', 'ADVANCED_PLANNING')")
    public List<OperatorSkillCertificationResponse> listOperatorCertifications(@RequestParam(required = false) String stage) {
        return schedulerService.listOperatorCertifications(stage);
    }

    @PostMapping("/operator-certifications")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'PLANNING.SCHEDULE', 'ADVANCED_PLANNING')")
    public OperatorSkillCertificationResponse createOperatorCertification(
            @Valid @RequestBody OperatorSkillCertificationCreateRequest req
    ) {
        return schedulerService.createOperatorCertification(req);
    }

    @PostMapping("/finite-schedule")
    @PreAuthorize("@authz.allow(authentication, 'PLANNING.SCHEDULE', 'ADVANCED_PLANNING')")
    public FiniteScheduleResultResponse scheduleFinite(@Valid @RequestBody FiniteScheduleRequest req) {
        return schedulerService.scheduleJobCard(req);
    }

    @GetMapping("/allocations")
    @PreAuthorize("@authz.allow(authentication, 'PLANNING.SCHEDULE', 'ADVANCED_PLANNING')")
    public List<ScheduleAllocationResponse> listAllocations(
            @RequestParam(required = false) UUID workCenterId,
            @RequestParam(required = false) UUID jobCardId
    ) {
        return schedulerService.listAllocations(workCenterId, jobCardId);
    }

    @GetMapping("/bottlenecks")
    @PreAuthorize("@authz.allow(authentication, 'PLANNING.SCHEDULE', 'ADVANCED_PLANNING')")
    public BottleneckReportResponse detectBottlenecks(
            @RequestParam(required = false) Instant windowStart,
            @RequestParam(required = false) Instant windowEnd
    ) {
        return bottleneckService.detectBottlenecks(windowStart, windowEnd);
    }

    @PostMapping("/reschedule")
    @PreAuthorize("@authz.allow(authentication, 'PLANNING.SCHEDULE', 'ADVANCED_PLANNING')")
    public DynamicRescheduleResponse reschedule(@Valid @RequestBody DynamicRescheduleRequest req) {
        return reschedulingService.reschedule(req);
    }
}
