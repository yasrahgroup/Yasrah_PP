package com.project;

import com.project.modules.organization.domain.model.StageEnum;
import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.production.api.ScheduleRescheduledEvent;
import com.project.modules.production.application.dto.PlanningDtos.*;
import com.project.modules.production.application.service.BottleneckDetectionService;
import com.project.modules.production.application.service.DynamicReschedulingService;
import com.project.modules.production.application.service.FiniteCapacitySchedulerService;
import com.project.modules.production.domain.model.*;
import com.project.modules.production.infrastructure.repository.*;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FiniteCapacitySchedulerTest {

    @Mock private JobCardRepository jobCardRepository;
    @Mock private RoutingStepRepository routingStepRepository;
    @Mock private ProductionOrderRepository productionOrderRepository;
    @Mock private WorkCenterRepository workCenterRepository;
    @Mock private MachineRepository machineRepository;
    @Mock private ProductionScheduleRepository legacyScheduleRepository;
    @Mock private ShopFloorTerminalRepository terminalRepository;
    @Mock private ShiftCalendarRepository shiftCalendarRepository;
    @Mock private FurnaceBatchProfileRepository furnaceBatchProfileRepository;
    @Mock private OperatorSkillCertificationRepository operatorCertRepository;
    @Mock private WorkCenterDowntimeRepository downtimeRepository;
    @Mock private ProductionScheduleAllocationRepository allocationRepository;
    @Mock private ApplicationEventPublisher eventPublisher;

    private final UUID tenantId = UUID.randomUUID();
    private FiniteCapacitySchedulerService schedulerService;
    private BottleneckDetectionService bottleneckService;
    private DynamicReschedulingService reschedulingService;

    @BeforeEach
    void setUp() {
        TenantContext.setTenantId(tenantId);
        schedulerService = new FiniteCapacitySchedulerService(
                jobCardRepository, routingStepRepository, productionOrderRepository,
                workCenterRepository, machineRepository, legacyScheduleRepository,
                terminalRepository, shiftCalendarRepository, furnaceBatchProfileRepository,
                operatorCertRepository, downtimeRepository, allocationRepository
        );
        bottleneckService = new BottleneckDetectionService(
                workCenterRepository, shiftCalendarRepository, downtimeRepository, allocationRepository
        );
        reschedulingService = new DynamicReschedulingService(
                allocationRepository, shiftCalendarRepository, downtimeRepository, schedulerService, eventPublisher
        );
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void respectsFiniteShiftCapacityAndSpillsToNextDay() {
        UUID wcId = UUID.randomUUID();
        UUID machineId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();

        ShiftCalendarEntity shift = shiftCalendar(wcId, LocalTime.of(8, 0), LocalTime.of(10, 0), 120);
        MachineEntity machine = machine(machineId, wcId, StageEnum.CUTTING, BigDecimal.TEN);
        JobCardEntity jc = jobCard(jobCardId, orderId);
        ProductionOrderEntity order = order(orderId, BigDecimal.valueOf(5));
        RoutingStepEntity step = routingStep(jobCardId, wcId, StageEnum.CUTTING, 1);

        // Existing allocation already consumes 90 of 120 minutes on 2026-12-10
        Instant day1Start = Instant.parse("2026-12-10T08:00:00Z");
        ProductionScheduleAllocationEntity existing = allocation(
                UUID.randomUUID(), wcId, machineId, shift.getId(), null,
                day1Start, day1Start.plus(Duration.ofMinutes(90)), 90, 50, BigDecimal.ONE
        );

        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jc));
        when(productionOrderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(routingStepRepository.findByJobCardIdOrderBySequenceAsc(jobCardId)).thenReturn(List.of(step));
        when(allocationRepository.findByTenantIdAndJobCardIdOrderByScheduledStartAsc(tenantId, jobCardId)).thenReturn(List.of());
        when(machineRepository.findByTenantIdOrderByMachineCodeAsc(tenantId)).thenReturn(List.of(machine));
        when(shiftCalendarRepository.findByTenantIdAndActiveTrueOrderByStartTimeAsc(tenantId)).thenReturn(List.of(shift));
        when(allocationRepository.findByTenantIdAndStatusInOrderByScheduledStartAsc(eq(tenantId), any()))
                .thenReturn(List.of(existing));
        when(downtimeRepository.findTop100ByWorkCenterIdOrderByStartedAtDesc(wcId)).thenReturn(List.of());
        when(allocationRepository.saveAndFlush(any())).thenAnswer(inv -> {
            ProductionScheduleAllocationEntity a = inv.getArgument(0);
            if (a.getId() == null) a.setId(UUID.randomUUID());
            return a;
        });

        FiniteScheduleResultResponse result = schedulerService.scheduleJobCard(
                new FiniteScheduleRequest(jobCardId, day1Start, 60, null, null, BigDecimal.valueOf(10), 60, false)
        );

        assertThat(result.allocatedSteps()).isEqualTo(1);
        ScheduleAllocationResponse alloc = result.allocations().get(0);
        // 90 + 60 > 120 on day 1, so it must spill to day 2 (2026-12-11T08:00Z)
        assertThat(alloc.scheduledStart()).isEqualTo(Instant.parse("2026-12-11T08:00:00Z"));
        assertThat(alloc.scheduledEnd()).isEqualTo(Instant.parse("2026-12-11T09:00:00Z"));
    }

    @Test
    void groupsCompatibleFurnaceJobsUpToMaxAreaCap() {
        UUID wcId = UUID.randomUUID();
        UUID furnaceMachineId = UUID.randomUUID();
        UUID shiftId = UUID.randomUUID();
        UUID existingBatchId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID jobCard2Id = UUID.randomUUID();
        UUID jobCard3Id = UUID.randomUUID();

        ShiftCalendarEntity shift = shiftCalendar(wcId, LocalTime.of(8, 0), LocalTime.of(16, 0), 480);
        shift.setId(shiftId);
        MachineEntity furnace = machine(furnaceMachineId, wcId, StageEnum.TEMPERING, BigDecimal.valueOf(20));
        FurnaceBatchProfileEntity profile = new FurnaceBatchProfileEntity();
        profile.setId(UUID.randomUUID());
        profile.setTenantId(tenantId);
        profile.setMachineId(furnaceMachineId);
        profile.setThermalProfileCode("TEMP-10MM");
        profile.setGlassThicknessMm(BigDecimal.TEN);
        profile.setTargetTempC(BigDecimal.valueOf(620));
        profile.setCycleMinutes(45);
        profile.setMaxAreaSqmPerBatch(BigDecimal.valueOf(25));
        profile.setActive(true);

        Instant batchStart = Instant.parse("2026-12-10T08:00:00Z");
        Instant batchEnd = batchStart.plus(Duration.ofMinutes(45));
        ProductionScheduleAllocationEntity batchAlloc1 = allocation(
                UUID.randomUUID(), wcId, furnaceMachineId, shiftId, existingBatchId,
                batchStart, batchEnd, 45, 50, BigDecimal.valueOf(15)
        );

        when(jobCardRepository.findById(jobCard2Id)).thenReturn(Optional.of(jobCard(jobCard2Id, orderId)));
        when(jobCardRepository.findById(jobCard3Id)).thenReturn(Optional.of(jobCard(jobCard3Id, orderId)));
        when(productionOrderRepository.findById(orderId)).thenReturn(Optional.of(order(orderId, BigDecimal.valueOf(8))));
        when(routingStepRepository.findByJobCardIdOrderBySequenceAsc(jobCard2Id))
                .thenReturn(List.of(routingStep(jobCard2Id, wcId, StageEnum.TEMPERING, 1)));
        when(routingStepRepository.findByJobCardIdOrderBySequenceAsc(jobCard3Id))
                .thenReturn(List.of(routingStep(jobCard3Id, wcId, StageEnum.TEMPERING, 1)));
        when(machineRepository.findByTenantIdOrderByMachineCodeAsc(tenantId)).thenReturn(List.of(furnace));
        when(shiftCalendarRepository.findByTenantIdAndActiveTrueOrderByStartTimeAsc(tenantId)).thenReturn(List.of(shift));
        when(furnaceBatchProfileRepository.findByTenantIdAndMachineIdAndThermalProfileCode(tenantId, furnaceMachineId, "TEMP-10MM"))
                .thenReturn(Optional.of(profile));
        when(downtimeRepository.findTop100ByWorkCenterIdOrderByStartedAtDesc(wcId)).thenReturn(List.of());
        when(allocationRepository.saveAndFlush(any())).thenAnswer(inv -> {
            ProductionScheduleAllocationEntity a = inv.getArgument(0);
            if (a.getId() == null) a.setId(UUID.randomUUID());
            return a;
        });

        // Job 2 (8 sqm): 15 + 8 = 23 <= 25 -> joins existingBatchId
        when(allocationRepository.findByTenantIdAndJobCardIdOrderByScheduledStartAsc(tenantId, jobCard2Id)).thenReturn(List.of());
        when(allocationRepository.findByTenantIdAndStatusInOrderByScheduledStartAsc(eq(tenantId), any()))
                .thenReturn(List.of(batchAlloc1));

        FiniteScheduleResultResponse joined = schedulerService.scheduleJobCard(
                new FiniteScheduleRequest(jobCard2Id, batchStart, 50, BigDecimal.TEN, "TEMP-10MM", BigDecimal.valueOf(8), 45, false)
        );
        assertThat(joined.allocations().get(0).furnaceBatchId()).isEqualTo(existingBatchId);
        assertThat(joined.allocations().get(0).scheduledStart()).isEqualTo(batchStart);

        // Job 3 (12 sqm): 15 + 12 = 27 > 25 -> cannot join existingBatchId, gets new batch after batchEnd
        when(allocationRepository.findByTenantIdAndJobCardIdOrderByScheduledStartAsc(tenantId, jobCard3Id)).thenReturn(List.of());
        FiniteScheduleResultResponse split = schedulerService.scheduleJobCard(
                new FiniteScheduleRequest(jobCard3Id, batchStart, 50, BigDecimal.TEN, "TEMP-10MM", BigDecimal.valueOf(12), 45, false)
        );
        assertThat(split.allocations().get(0).furnaceBatchId()).isNotEqualTo(existingBatchId);
        assertThat(split.allocations().get(0).scheduledStart()).isEqualTo(batchEnd);
    }

    @Test
    void enforcesValidOperatorCertificationAndRejectsExpiredWhenRequired() {
        UUID wcId = UUID.randomUUID();
        UUID machineId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        UUID validOperatorId = UUID.randomUUID();

        ShiftCalendarEntity shift = shiftCalendar(wcId, LocalTime.of(8, 0), LocalTime.of(16, 0), 480);
        MachineEntity machine = machine(machineId, wcId, StageEnum.GRINDING, BigDecimal.TEN);

        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard(jobCardId, orderId)));
        when(productionOrderRepository.findById(orderId)).thenReturn(Optional.of(order(orderId, BigDecimal.valueOf(5))));
        when(routingStepRepository.findByJobCardIdOrderBySequenceAsc(jobCardId))
                .thenReturn(List.of(routingStep(jobCardId, wcId, StageEnum.GRINDING, 1)));
        when(allocationRepository.findByTenantIdAndJobCardIdOrderByScheduledStartAsc(tenantId, jobCardId)).thenReturn(List.of());
        when(machineRepository.findByTenantIdOrderByMachineCodeAsc(tenantId)).thenReturn(List.of(machine));
        when(shiftCalendarRepository.findByTenantIdAndActiveTrueOrderByStartTimeAsc(tenantId)).thenReturn(List.of(shift));
        when(allocationRepository.findByTenantIdAndStatusInOrderByScheduledStartAsc(eq(tenantId), any())).thenReturn(List.of());
        when(downtimeRepository.findTop100ByWorkCenterIdOrderByStartedAtDesc(wcId)).thenReturn(List.of());
        when(allocationRepository.saveAndFlush(any())).thenAnswer(inv -> {
            ProductionScheduleAllocationEntity a = inv.getArgument(0);
            if (a.getId() == null) a.setId(UUID.randomUUID());
            return a;
        });

        OperatorSkillCertificationEntity expired = new OperatorSkillCertificationEntity();
        expired.setUserId(UUID.randomUUID());
        expired.setStage("GRINDING");
        expired.setValidUntil(LocalDate.of(2026, 12, 1));
        expired.setActive(true);

        OperatorSkillCertificationEntity valid = new OperatorSkillCertificationEntity();
        valid.setUserId(validOperatorId);
        valid.setStage("GRINDING");
        valid.setValidUntil(LocalDate.of(2027, 6, 30));
        valid.setActive(true);

        Instant horizon = Instant.parse("2026-12-10T08:00:00Z");
        when(operatorCertRepository.findByTenantIdAndStageAndActiveTrue(tenantId, "GRINDING"))
                .thenReturn(List.of(expired, valid));

        FiniteScheduleResultResponse ok = schedulerService.scheduleJobCard(
                new FiniteScheduleRequest(jobCardId, horizon, 50, null, null, BigDecimal.valueOf(5), 30, true)
        );
        assertThat(ok.allocations().get(0).allocatedOperatorId()).isEqualTo(validOperatorId);

        // If only expired certification exists, requireCertifiedOperator=true throws BusinessRuleException
        when(operatorCertRepository.findByTenantIdAndStageAndActiveTrue(tenantId, "GRINDING"))
                .thenReturn(List.of(expired));
        assertThatThrownBy(() -> schedulerService.scheduleJobCard(
                new FiniteScheduleRequest(jobCardId, horizon, 50, null, null, BigDecimal.valueOf(5), 30, true)
        )).isInstanceOf(BusinessRuleException.class)
          .hasMessageContaining("No valid certified operator");
    }

    @Test
    void avoidsDowntimeWindowWhenScheduling() {
        UUID wcId = UUID.randomUUID();
        UUID machineId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();

        ShiftCalendarEntity shift = shiftCalendar(wcId, LocalTime.of(8, 0), LocalTime.of(16, 0), 480);
        MachineEntity machine = machine(machineId, wcId, StageEnum.CUTTING, BigDecimal.TEN);
        Instant dtStart = Instant.parse("2026-12-10T08:00:00Z");
        Instant dtEnd = Instant.parse("2026-12-10T10:00:00Z");
        WorkCenterDowntimeEntity downtime = new WorkCenterDowntimeEntity();
        downtime.setWorkCenterId(wcId);
        downtime.setStartedAt(dtStart);
        downtime.setEndedAt(dtEnd);

        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard(jobCardId, orderId)));
        when(productionOrderRepository.findById(orderId)).thenReturn(Optional.of(order(orderId, BigDecimal.valueOf(5))));
        when(routingStepRepository.findByJobCardIdOrderBySequenceAsc(jobCardId))
                .thenReturn(List.of(routingStep(jobCardId, wcId, StageEnum.CUTTING, 1)));
        when(allocationRepository.findByTenantIdAndJobCardIdOrderByScheduledStartAsc(tenantId, jobCardId)).thenReturn(List.of());
        when(machineRepository.findByTenantIdOrderByMachineCodeAsc(tenantId)).thenReturn(List.of(machine));
        when(shiftCalendarRepository.findByTenantIdAndActiveTrueOrderByStartTimeAsc(tenantId)).thenReturn(List.of(shift));
        when(allocationRepository.findByTenantIdAndStatusInOrderByScheduledStartAsc(eq(tenantId), any())).thenReturn(List.of());
        when(downtimeRepository.findTop100ByWorkCenterIdOrderByStartedAtDesc(wcId)).thenReturn(List.of(downtime));
        when(allocationRepository.saveAndFlush(any())).thenAnswer(inv -> {
            ProductionScheduleAllocationEntity a = inv.getArgument(0);
            if (a.getId() == null) a.setId(UUID.randomUUID());
            return a;
        });

        FiniteScheduleResultResponse result = schedulerService.scheduleJobCard(
                new FiniteScheduleRequest(jobCardId, dtStart, 50, null, null, BigDecimal.valueOf(5), 30, false)
        );
        assertThat(result.allocations().get(0).scheduledStart()).isEqualTo(dtEnd);
    }

    @Test
    void detectsBottlenecksAndDynamicReschedulingEmitsEvent() {
        UUID wcId = UUID.randomUUID();
        WorkCenterEntity wc = new WorkCenterEntity();
        wc.setId(wcId);
        wc.setCode("WC-TEMP");
        wc.setName("Tempering Furnace");
        wc.setStage(StageEnum.TEMPERING);

        ShiftCalendarEntity shift = shiftCalendar(wcId, LocalTime.of(8, 0), LocalTime.of(16, 0), 480);
        Instant start = Instant.parse("2026-12-10T08:00:00Z");
        Instant end = Instant.parse("2026-12-10T16:00:00Z");

        // 450 mins out of 480 mins => 93.75% => BOTTLENECK
        ProductionScheduleAllocationEntity alloc = allocation(
                UUID.randomUUID(), wcId, UUID.randomUUID(), shift.getId(), null,
                start, start.plus(Duration.ofMinutes(450)), 450, 50, BigDecimal.valueOf(10)
        );

        when(workCenterRepository.findByDeletedAtIsNullAndActiveOrderByStageAscCodeAsc(true)).thenReturn(List.of(wc));
        when(shiftCalendarRepository.findByTenantIdAndActiveTrueOrderByStartTimeAsc(tenantId)).thenReturn(List.of(shift));
        when(allocationRepository.findByTenantIdAndStatusInOrderByScheduledStartAsc(eq(tenantId), any())).thenReturn(List.of(alloc));
        when(downtimeRepository.findTop100ByWorkCenterIdOrderByStartedAtDesc(wcId)).thenReturn(List.of());

        BottleneckReportResponse report = bottleneckService.detectBottlenecks(start, end);
        assertThat(report.bottleneckCount()).isEqualTo(1);
        assertThat(report.workCenters().get(0).severity()).isEqualTo("BOTTLENECK");
        assertThat(report.workCenters().get(0).utilizationPct()).isGreaterThanOrEqualTo(90.0);

        // Dynamic reschedule due to downtime on 2026-12-10T08:00Z..12:00Z
        when(allocationRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        DynamicRescheduleResponse resched = reschedulingService.reschedule(new DynamicRescheduleRequest(
                wcId, null,
                Instant.parse("2026-12-10T08:00:00Z"),
                Instant.parse("2026-12-10T12:00:00Z"),
                null, null, "UNPLANNED_FURNACE_MAINTENANCE"
        ));

        assertThat(resched.rescheduledCount()).isEqualTo(1);
        assertThat(resched.updatedAllocations().get(0).scheduledStart())
                .isAfterOrEqualTo(Instant.parse("2026-12-10T12:00:00Z"));
        ArgumentCaptor<ScheduleRescheduledEvent> eventCaptor = ArgumentCaptor.forClass(ScheduleRescheduledEvent.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        assertThat(eventCaptor.getValue().reason()).isEqualTo("UNPLANNED_FURNACE_MAINTENANCE");
    }

    private ShiftCalendarEntity shiftCalendar(UUID wcId, LocalTime start, LocalTime end, int capMinutes) {
        ShiftCalendarEntity s = new ShiftCalendarEntity();
        s.setId(UUID.randomUUID());
        s.setTenantId(tenantId);
        s.setWorkCenterId(wcId);
        s.setShiftName("DAY");
        s.setStartTime(start);
        s.setEndTime(end);
        s.setEffectiveCapacityMinutes(capMinutes);
        s.setActiveDaysMask(127);
        s.setActive(true);
        return s;
    }

    private MachineEntity machine(UUID id, UUID wcId, StageEnum stage, BigDecimal capPerHour) {
        MachineEntity m = new MachineEntity();
        m.setId(id);
        m.setTenantId(tenantId);
        m.setWorkCenterId(wcId);
        m.setMachineCode("M-" + stage.name());
        m.setName(stage.name() + " Machine");
        m.setStage(stage.name());
        m.setStatus("ACTIVE");
        m.setCapacityPerHour(capPerHour);
        return m;
    }

    private JobCardEntity jobCard(UUID id, UUID orderId) {
        JobCardEntity jc = new JobCardEntity();
        jc.setId(id);
        jc.setJobCardNo("JC-" + id.toString().substring(0, 6));
        jc.setProductionOrderId(orderId);
        return jc;
    }

    private ProductionOrderEntity order(UUID id, BigDecimal areaM2) {
        ProductionOrderEntity o = new ProductionOrderEntity();
        o.setId(id);
        o.setTenantId(tenantId);
        o.setAreaM2(areaM2);
        return o;
    }

    private RoutingStepEntity routingStep(UUID jobCardId, UUID wcId, StageEnum stage, int seq) {
        RoutingStepEntity step = new RoutingStepEntity();
        step.setId(UUID.randomUUID());
        step.setJobCardId(jobCardId);
        step.setWorkCenterId(wcId);
        step.setStage(stage);
        step.setSequence(seq);
        step.setPlannedQty(BigDecimal.ONE);
        step.setQtyUnit("SQM");
        step.setStatus(RoutingStepStatus.NOT_STARTED);
        return step;
    }

    private ProductionScheduleAllocationEntity allocation(
            UUID jobCardId, UUID wcId, UUID machineId, UUID shiftId, UUID furnaceBatchId,
            Instant start, Instant end, int minutes, int priority, BigDecimal areaSqm
    ) {
        ProductionScheduleAllocationEntity a = new ProductionScheduleAllocationEntity();
        a.setId(UUID.randomUUID());
        a.setTenantId(tenantId);
        a.setJobCardId(jobCardId);
        a.setWorkCenterId(wcId);
        a.setMachineId(machineId);
        a.setShiftCalendarId(shiftId);
        a.setFurnaceBatchId(furnaceBatchId);
        a.setScheduledStart(start);
        a.setScheduledEnd(end);
        a.setEstimatedMinutes(minutes);
        a.setPriorityScore(priority);
        a.setStatus("ALLOCATED");
        a.setAllocatedAreaSqm(areaSqm);
        return a;
    }
}
