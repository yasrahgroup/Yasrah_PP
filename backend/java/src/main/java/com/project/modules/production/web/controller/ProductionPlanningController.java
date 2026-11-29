package com.project.modules.production.web.controller;

import com.project.modules.production.domain.model.*;
import com.project.modules.production.infrastructure.repository.*;
import com.project.modules.tenancy.api.TenantContext;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/planning")
public class ProductionPlanningController {

    private final MachineRepository machineRepo;
    private final ProductionScheduleRepository scheduleRepo;
    private final ShopFloorTerminalRepository terminalRepo;

    public ProductionPlanningController(
            MachineRepository machineRepo,
            ProductionScheduleRepository scheduleRepo,
            ShopFloorTerminalRepository terminalRepo
    ) {
        this.machineRepo = machineRepo;
        this.scheduleRepo = scheduleRepo;
        this.terminalRepo = terminalRepo;
    }

    public record MachineCreateRequest(UUID workCenterId, @NotBlank String machineCode, @NotBlank String name, @NotBlank String stage, BigDecimal capacityPerHour, String notes) {}
    public record ScheduleCreateRequest(UUID productionOrderId, UUID jobCardId, UUID workCenterId, UUID machineId, @NotNull Instant scheduledStart, @NotNull Instant scheduledEnd, String priority, String notes) {}
    public record TerminalCreateRequest(@NotBlank String terminalCode, @NotBlank String name, UUID workCenterId, String deviceIdentifier) {}

    @GetMapping("/machines")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.ORDER.VIEW', 'PRODUCTION.WORK_ORDER')")
    public List<MachineEntity> listMachines() {
        return machineRepo.findByTenantIdOrderByMachineCodeAsc(TenantContext.currentOrDefault());
    }

    @PostMapping("/machines")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'ORGANIZATION.MANAGE', 'PRODUCTION.ORDER.CREATE')")
    public MachineEntity createMachine(@Valid @RequestBody MachineCreateRequest req) {
        MachineEntity m = new MachineEntity();
        m.setTenantId(TenantContext.currentOrDefault());
        m.setWorkCenterId(req.workCenterId());
        m.setMachineCode(req.machineCode());
        m.setName(req.name());
        m.setStage(req.stage());
        m.setCapacityPerHour(req.capacityPerHour() != null ? req.capacityPerHour() : BigDecimal.TEN);
        m.setNotes(req.notes());
        return machineRepo.save(m);
    }

    @GetMapping("/schedules")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.ORDER.VIEW', 'PRODUCTION.WORK_ORDER')")
    public List<ProductionScheduleEntity> listSchedules() {
        return scheduleRepo.findByTenantIdOrderByScheduledStartAsc(TenantContext.currentOrDefault());
    }

    @PostMapping("/schedules")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.ORDER.CREATE', 'PRODUCTION.WORK_ORDER')")
    public ProductionScheduleEntity createSchedule(@Valid @RequestBody ScheduleCreateRequest req) {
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
        return scheduleRepo.save(s);
    }

    @GetMapping("/capacity")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.ORDER.VIEW', 'PRODUCTION.WORK_ORDER')")
    public Map<String, Object> capacitySummary() {
        UUID tenantId = TenantContext.currentOrDefault();
        List<MachineEntity> machines = machineRepo.findByTenantIdOrderByMachineCodeAsc(tenantId);
        List<ProductionScheduleEntity> schedules = scheduleRepo.findByTenantIdOrderByScheduledStartAsc(tenantId);
        BigDecimal totalHourlyCapacity = machines.stream()
                .filter(m -> "ACTIVE".equals(m.getStatus()))
                .map(MachineEntity::getCapacityPerHour)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return Map.of(
                "totalMachines", machines.size(),
                "activeMachines", machines.stream().filter(m -> "ACTIVE".equals(m.getStatus())).count(),
                "totalHourlyCapacity", totalHourlyCapacity,
                "scheduledJobs", schedules.size()
        );
    }

    @GetMapping("/terminals")
    @PreAuthorize("@authz.allow(authentication, 'PRODUCTION.EXECUTE', 'PRODUCTION.QR_SCANNING')")
    public List<ShopFloorTerminalEntity> listTerminals() {
        return terminalRepo.findByTenantIdOrderByTerminalCodeAsc(TenantContext.currentOrDefault());
    }

    @PostMapping("/terminals")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'ORGANIZATION.MANAGE', 'PRODUCTION.EXECUTE')")
    public ShopFloorTerminalEntity registerTerminal(@Valid @RequestBody TerminalCreateRequest req) {
        ShopFloorTerminalEntity t = new ShopFloorTerminalEntity();
        t.setTenantId(TenantContext.currentOrDefault());
        t.setTerminalCode(req.terminalCode());
        t.setName(req.name());
        t.setWorkCenterId(req.workCenterId());
        t.setDeviceIdentifier(req.deviceIdentifier());
        t.setLastSeenAt(Instant.now());
        return terminalRepo.save(t);
    }
}
