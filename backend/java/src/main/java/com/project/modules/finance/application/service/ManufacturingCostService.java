package com.project.modules.finance.application.service;

import com.project.modules.estimation.api.EstimationCostPort;
import com.project.modules.estimation.api.EstimationCostPort.PlannedCostBreakdown;
import com.project.modules.finance.api.ManufacturingCostDtos.*;
import com.project.modules.finance.api.ManufacturingCostPort;
import com.project.modules.finance.domain.model.ManufacturingCostLedgerEntity;
import com.project.modules.finance.domain.model.ManufacturingCostLineEntity;
import com.project.modules.finance.infrastructure.repository.ManufacturingCostLedgerRepository;
import com.project.modules.finance.infrastructure.repository.ManufacturingCostLineRepository;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.production.api.GlassPassportRecordedEvent;
import com.project.modules.tenancy.api.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

@Service
public class ManufacturingCostService implements ManufacturingCostPort {

    private static final Logger log = LoggerFactory.getLogger(ManufacturingCostService.class);

    private static final BigDecimal DEFAULT_FURNACE_RATE_PER_HOUR = new BigDecimal("120.00");
    private static final BigDecimal DEFAULT_LABOR_RATE_PER_HOUR = new BigDecimal("45.00");
    private static final BigDecimal DEFAULT_REWORK_UNIT_COST = new BigDecimal("35.00");
    private static final BigDecimal DEFAULT_SCRAP_UNIT_COST = new BigDecimal("65.00");

    private final ManufacturingCostLedgerRepository ledgerRepository;
    private final ManufacturingCostLineRepository lineRepository;
    private final JdbcTemplate jdbcTemplate;
    private final EstimationCostPort estimationCostPort;

    public ManufacturingCostService(
            ManufacturingCostLedgerRepository ledgerRepository,
            ManufacturingCostLineRepository lineRepository,
            JdbcTemplate jdbcTemplate,
            ObjectProvider<EstimationCostPort> estimationCostPortProvider
    ) {
        this.ledgerRepository = ledgerRepository;
        this.lineRepository = lineRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.estimationCostPort = estimationCostPortProvider != null ? estimationCostPortProvider.getIfAvailable() : null;
    }

    @Override
    @Transactional(readOnly = true)
    public ManufacturingCostLedgerDto getOrderCostLedger(UUID orderId) {
        UUID tenantId = TenantContext.currentOrDefault();
        verifyOrderExists(tenantId, orderId);
        ManufacturingCostLedgerEntity ledger = ledgerRepository.findByTenantIdAndProductionOrderId(tenantId, orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Manufacturing cost ledger not found for order " + orderId));
        List<ManufacturingCostLineEntity> lines = lineRepository.findByTenantIdAndLedgerIdOrderByOccurredAtAsc(tenantId, ledger.getId());
        return toLedgerDto(ledger, lines);
    }

    @Override
    @Transactional
    public ManufacturingCostLedgerDto recalculateOrderCosts(UUID orderId, ManufacturingCostRecalculateRequest request) {
        UUID tenantId = TenantContext.currentOrDefault();
        OrderHeader order = verifyOrderExists(tenantId, orderId);

        ManufacturingCostLedgerEntity ledger = ledgerRepository.findByTenantIdAndProductionOrderId(tenantId, orderId)
                .orElseGet(() -> {
                    ManufacturingCostLedgerEntity created = new ManufacturingCostLedgerEntity();
                    created.setTenantId(tenantId);
                    created.setProductionOrderId(orderId);
                    created.setStatus("OPEN");
                    return created;
                });

        UUID requestedEstimationId = request != null && request.estimationId() != null
                ? request.estimationId()
                : ledger.getEstimationId();

        Optional<PlannedCostBreakdown> plannedOpt = Optional.empty();
        if (estimationCostPort != null) {
            if (requestedEstimationId != null) {
                plannedOpt = estimationCostPort.findPlannedCost(requestedEstimationId);
            } else {
                plannedOpt = estimationCostPort.findLatestApprovedPlannedCostForCustomerOrProject(
                        order.customerId(), order.projectId());
            }
        }

        if (plannedOpt.isPresent()) {
            ledger.setEstimationId(plannedOpt.get().estimationId());
            if (plannedOpt.get().currencyCode() != null && !plannedOpt.get().currencyCode().isBlank()) {
                ledger.setCurrencyCode(plannedOpt.get().currencyCode());
            }
        } else if (requestedEstimationId != null) {
            ledger.setEstimationId(requestedEstimationId);
        }

        BigDecimal plannedMaterial = resolveAmount(
                request != null ? request.plannedMaterialOverride() : null,
                plannedOpt.map(PlannedCostBreakdown::plannedMaterialCost).orElse(BigDecimal.ZERO));
        BigDecimal plannedFurnace = resolveAmount(
                request != null ? request.plannedFurnaceOverride() : null,
                plannedOpt.map(PlannedCostBreakdown::plannedFurnaceCost).orElse(BigDecimal.ZERO));
        BigDecimal plannedLabor = resolveAmount(
                request != null ? request.plannedLaborOverride() : null,
                plannedOpt.map(PlannedCostBreakdown::plannedLaborCost).orElse(BigDecimal.ZERO));
        BigDecimal plannedReworkScrap = resolveAmount(
                request != null ? request.plannedReworkScrapOverride() : null,
                plannedOpt.map(PlannedCostBreakdown::plannedReworkScrapCost).orElse(BigDecimal.ZERO));

        BigDecimal plannedTotal = plannedMaterial.add(plannedFurnace).add(plannedLabor).add(plannedReworkScrap)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal furnaceRate = request != null && request.furnaceRatePerHour() != null
                ? request.furnaceRatePerHour() : DEFAULT_FURNACE_RATE_PER_HOUR;
        BigDecimal laborRate = request != null && request.laborRatePerHour() != null
                ? request.laborRatePerHour() : DEFAULT_LABOR_RATE_PER_HOUR;
        BigDecimal reworkUnitCost = request != null && request.reworkUnitCost() != null
                ? request.reworkUnitCost() : DEFAULT_REWORK_UNIT_COST;
        BigDecimal scrapUnitCost = request != null && request.scrapUnitCost() != null
                ? request.scrapUnitCost() : DEFAULT_SCRAP_UNIT_COST;

        BigDecimal actualMaterial = computeActualMaterialCost(tenantId, orderId)
                .add(nz(request != null ? request.additionalMaterialCost() : null))
                .setScale(2, RoundingMode.HALF_UP);

        OperationCostBreakdown opCosts = computeOperationRunCosts(orderId, furnaceRate, laborRate);
        BigDecimal actualFurnace = opCosts.furnaceCost()
                .add(nz(request != null ? request.additionalFurnaceCost() : null))
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal actualLabor = opCosts.laborCost()
                .add(nz(request != null ? request.additionalLaborCost() : null))
                .setScale(2, RoundingMode.HALF_UP);

        ReworkScrapBreakdown reworkScrap = computeReworkAndScrapCost(tenantId, orderId, reworkUnitCost, scrapUnitCost);
        BigDecimal actualReworkScrap = reworkScrap.reworkCost().add(reworkScrap.scrapCost())
                .add(nz(request != null ? request.additionalReworkScrapCost() : null))
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal actualTotal = actualMaterial.add(actualFurnace).add(actualLabor).add(actualReworkScrap)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal varianceAmount = actualTotal.subtract(plannedTotal).setScale(2, RoundingMode.HALF_UP);
        BigDecimal variancePercent = plannedTotal.compareTo(BigDecimal.ZERO) > 0
                ? varianceAmount.multiply(BigDecimal.valueOf(100)).divide(plannedTotal, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        ledger.setPlannedMaterialCost(plannedMaterial);
        ledger.setPlannedFurnaceCost(plannedFurnace);
        ledger.setPlannedLaborCost(plannedLabor);
        ledger.setPlannedReworkScrapCost(plannedReworkScrap);
        ledger.setPlannedTotal(plannedTotal);
        ledger.setActualMaterialCost(actualMaterial);
        ledger.setActualFurnaceCost(actualFurnace);
        ledger.setActualLaborCost(actualLabor);
        ledger.setActualReworkScrapCost(actualReworkScrap);
        ledger.setActualTotal(actualTotal);
        ledger.setVarianceAmount(varianceAmount);
        ledger.setVariancePercent(variancePercent);
        ledger.setStatus(request != null && request.status() != null && List.of("OPEN", "RECALCULATED", "FINALIZED").contains(request.status().toUpperCase(Locale.ROOT))
                ? request.status().toUpperCase(Locale.ROOT)
                : "RECALCULATED");
        if (request != null && request.notes() != null) {
            ledger.setNotes(request.notes());
        }
        ledger.setLastCalculatedAt(Instant.now());

        ManufacturingCostLedgerEntity savedLedger = ledgerRepository.saveAndFlush(ledger);

        lineRepository.deleteByTenantIdAndLedgerId(tenantId, savedLedger.getId());
        Instant now = Instant.now();
        List<ManufacturingCostLineEntity> lines = new ArrayList<>();
        lines.add(buildLine(tenantId, savedLedger.getId(), "MATERIAL", "PRODUCTION_ORDER", orderId,
                "Raw glass & consumable material cost for " + order.orderNo(),
                BigDecimal.ONE, actualMaterial, plannedMaterial, actualMaterial, now));
        lines.add(buildLine(tenantId, savedLedger.getId(), "FURNACE", "OPERATION_RUN", orderId,
                "Tempering & heat-soak furnace energy/cycle cost",
                BigDecimal.ONE, actualFurnace, plannedFurnace, actualFurnace, now));
        lines.add(buildLine(tenantId, savedLedger.getId(), "LABOR", "OPERATION_RUN", orderId,
                "Shop-floor processing & assembly labor cost",
                BigDecimal.ONE, actualLabor, plannedLabor, actualLabor, now));
        if (reworkScrap.reworkCost().compareTo(BigDecimal.ZERO) > 0 || plannedReworkScrap.compareTo(BigDecimal.ZERO) > 0) {
            lines.add(buildLine(tenantId, savedLedger.getId(), "REWORK", "QC_REWORK", orderId,
                    "QC rework & re-processing cost",
                    BigDecimal.ONE, reworkScrap.reworkCost(), plannedReworkScrap, reworkScrap.reworkCost(), now));
        }
        if (reworkScrap.scrapCost().compareTo(BigDecimal.ZERO) > 0
                || (request != null && nz(request.additionalReworkScrapCost()).compareTo(BigDecimal.ZERO) > 0)) {
            BigDecimal scrapAmt = reworkScrap.scrapCost().add(nz(request != null ? request.additionalReworkScrapCost() : null));
            lines.add(buildLine(tenantId, savedLedger.getId(), "SCRAP", "NCR_SCRAP", orderId,
                    "Breakage, rejected units & NCR scrap cost",
                    BigDecimal.ONE, scrapAmt, BigDecimal.ZERO, scrapAmt, now));
        }
        List<ManufacturingCostLineEntity> savedLines = lineRepository.saveAll(lines);

        return toLedgerDto(savedLedger, savedLines);
    }

    @Override
    @Transactional(readOnly = true)
    public CostVarianceSummaryDto getVarianceSummary(String status) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<ManufacturingCostLedgerEntity> ledgers = (status != null && !status.isBlank())
                ? ledgerRepository.findByTenantIdAndStatusOrderByUpdatedAtDesc(tenantId, status.trim().toUpperCase(Locale.ROOT))
                : ledgerRepository.findByTenantIdOrderByUpdatedAtDesc(tenantId);

        BigDecimal totalPlanned = BigDecimal.ZERO;
        BigDecimal totalActual = BigDecimal.ZERO;
        BigDecimal totalVariance = BigDecimal.ZERO;
        List<ManufacturingCostLedgerDto> dtos = new ArrayList<>();

        for (ManufacturingCostLedgerEntity l : ledgers) {
            totalPlanned = totalPlanned.add(nz(l.getPlannedTotal()));
            totalActual = totalActual.add(nz(l.getActualTotal()));
            totalVariance = totalVariance.add(nz(l.getVarianceAmount()));
            List<ManufacturingCostLineEntity> lines = lineRepository.findByTenantIdAndLedgerIdOrderByOccurredAtAsc(tenantId, l.getId());
            dtos.add(toLedgerDto(l, lines));
        }

        BigDecimal avgVariancePct = totalPlanned.compareTo(BigDecimal.ZERO) > 0
                ? totalVariance.multiply(BigDecimal.valueOf(100)).divide(totalPlanned, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        return new CostVarianceSummaryDto(ledgers.size(), totalPlanned, totalActual, totalVariance, avgVariancePct, dtos);
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onPassportRecorded(GlassPassportRecordedEvent event) {
        if (event == null || event.productionOrderId() == null) {
            return;
        }
        UUID previousTenant = TenantContext.getTenantId();
        try {
            if (event.tenantId() != null) {
                TenantContext.setTenantId(event.tenantId());
            }
            recalculateOrderCosts(event.productionOrderId(), null);
        } catch (Exception ex) {
            log.warn("Auto-recalculation of manufacturing cost failed for order {}: {}",
                    event.productionOrderId(), ex.getMessage());
        } finally {
            TenantContext.setTenantId(previousTenant);
        }
    }

    private OrderHeader verifyOrderExists(UUID tenantId, UUID orderId) {
        List<OrderHeader> rows = jdbcTemplate.query(
                """
                SELECT id, order_no, customer_id, project_id, area_m2, quantity
                FROM production_orders
                WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL
                """,
                (rs, rowNum) -> new OrderHeader(
                        rs.getObject("id", UUID.class),
                        rs.getString("order_no"),
                        rs.getObject("customer_id", UUID.class),
                        rs.getObject("project_id", UUID.class),
                        rs.getBigDecimal("area_m2"),
                        rs.getInt("quantity")
                ),
                orderId, tenantId
        );
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Production order not found: " + orderId);
        }
        return rows.get(0);
    }

    private BigDecimal computeActualMaterialCost(UUID tenantId, UUID orderId) {
        try {
            List<BigDecimal> lineAmounts = jdbcTemplate.query(
                    """
                    SELECT rmm.quantity, rmm.unit_cost, rm.unit_cost AS mat_unit_cost
                    FROM raw_material_movements rmm
                    JOIN raw_materials rm ON rm.id = rmm.material_id
                    WHERE rm.tenant_id = ?
                      AND rmm.reference_id = ?
                      AND rmm.movement_type = 'ISSUE'
                    """,
                    (rs, rowNum) -> {
                        BigDecimal qty = nz(rs.getBigDecimal("quantity")).abs();
                        BigDecimal unit = rs.getBigDecimal("unit_cost");
                        if (unit == null) {
                            unit = nz(rs.getBigDecimal("mat_unit_cost"));
                        }
                        return qty.multiply(unit);
                    },
                    tenantId, orderId
            );
            return lineAmounts.stream().reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        } catch (DataAccessException ex) {
            log.warn("Material movement cost lookup skipped for order {}: {}", orderId, ex.getMessage());
            return BigDecimal.ZERO;
        }
    }

    private OperationCostBreakdown computeOperationRunCosts(UUID orderId, BigDecimal furnaceRatePerHour, BigDecimal laborRatePerHour) {
        try {
            List<OperationRunRow> rows = jdbcTemplate.query(
                    """
                    SELECT rs.stage, op.start_at, op.end_at, op.completed_qty
                    FROM operation_runs op
                    JOIN routing_steps rs ON rs.id = op.routing_step_id
                    JOIN job_cards jc ON jc.id = rs.job_card_id
                    WHERE jc.production_order_id = ?
                    """,
                    (rs, rowNum) -> new OperationRunRow(
                            rs.getString("stage"),
                            toInstant(rs.getTimestamp("start_at")),
                            toInstant(rs.getTimestamp("end_at")),
                            rs.getInt("completed_qty")
                    ),
                    orderId
            );

            BigDecimal furnaceCost = BigDecimal.ZERO;
            BigDecimal laborCost = BigDecimal.ZERO;

            for (OperationRunRow row : rows) {
                BigDecimal hours = BigDecimal.ZERO;
                if (row.startAt() != null && row.endAt() != null && !row.endAt().isBefore(row.startAt())) {
                    long minutes = Math.max(15L, Duration.between(row.startAt(), row.endAt()).toMinutes());
                    hours = BigDecimal.valueOf(minutes).divide(BigDecimal.valueOf(60), 4, RoundingMode.HALF_UP);
                } else if (row.completedQty() > 0) {
                    hours = BigDecimal.valueOf(row.completedQty()).multiply(new BigDecimal("0.10"));
                }

                if ("TEMPERING".equalsIgnoreCase(row.stage()) || "HEAT_SOAKING".equalsIgnoreCase(row.stage())) {
                    furnaceCost = furnaceCost.add(hours.multiply(furnaceRatePerHour));
                } else {
                    laborCost = laborCost.add(hours.multiply(laborRatePerHour));
                }
            }
            return new OperationCostBreakdown(
                    furnaceCost.setScale(2, RoundingMode.HALF_UP),
                    laborCost.setScale(2, RoundingMode.HALF_UP)
            );
        } catch (DataAccessException ex) {
            log.debug("Operation run cost lookup skipped for order {}: {}", orderId, ex.getMessage());
            return new OperationCostBreakdown(BigDecimal.ZERO, BigDecimal.ZERO);
        }
    }

    private ReworkScrapBreakdown computeReworkAndScrapCost(UUID tenantId, UUID orderId, BigDecimal reworkUnitCost, BigDecimal scrapUnitCost) {
        BigDecimal reworkQty = BigDecimal.ZERO;
        BigDecimal scrapQty = BigDecimal.ZERO;

        try {
            Integer rwSum = jdbcTemplate.queryForObject(
                    """
                    SELECT COALESCE(SUM(rw.quantity), 0)
                    FROM rework_items rw
                    JOIN qc_inspections qi ON qi.id = rw.qc_inspection_id
                    JOIN routing_steps rs ON rs.id = qi.routing_step_id
                    JOIN job_cards jc ON jc.id = rs.job_card_id
                    WHERE jc.production_order_id = ?
                    """,
                    Integer.class,
                    orderId
            );
            if (rwSum != null) {
                reworkQty = BigDecimal.valueOf(rwSum);
            }
        } catch (DataAccessException ex) {
            log.debug("Rework cost lookup skipped for order {}: {}", orderId, ex.getMessage());
        }

        try {
            Integer opBreakage = jdbcTemplate.queryForObject(
                    """
                    SELECT COALESCE(SUM(op.breakage_qty + op.rejected_qty), 0)
                    FROM operation_runs op
                    JOIN routing_steps rs ON rs.id = op.routing_step_id
                    JOIN job_cards jc ON jc.id = rs.job_card_id
                    WHERE jc.production_order_id = ?
                    """,
                    Integer.class,
                    orderId
            );
            if (opBreakage != null) {
                scrapQty = scrapQty.add(BigDecimal.valueOf(opBreakage));
            }
        } catch (DataAccessException ex) {
            log.debug("Operation breakage lookup skipped for order {}: {}", orderId, ex.getMessage());
        }

        try {
            BigDecimal ncrScrapSqm = jdbcTemplate.queryForObject(
                    """
                    SELECT COALESCE(SUM(n.scrap_quantity_sqm), 0)
                    FROM ncr_reports n
                    JOIN job_cards jc ON jc.id = n.job_card_id
                    WHERE n.tenant_id = ? AND jc.production_order_id = ? AND n.disposition = 'SCRAP'
                    """,
                    BigDecimal.class,
                    tenantId, orderId
            );
            if (ncrScrapSqm != null) {
                scrapQty = scrapQty.add(ncrScrapSqm);
            }
        } catch (DataAccessException ex) {
            // ncr_reports may not exist in H2 until NcrEntity is mapped
            log.debug("NCR scrap lookup skipped for order {}: {}", orderId, ex.getMessage());
        }

        return new ReworkScrapBreakdown(
                reworkQty.multiply(reworkUnitCost).setScale(2, RoundingMode.HALF_UP),
                scrapQty.multiply(scrapUnitCost).setScale(2, RoundingMode.HALF_UP)
        );
    }

    private ManufacturingCostLineEntity buildLine(
            UUID tenantId, UUID ledgerId, String category, String sourceType, UUID sourceId,
            String description, BigDecimal qty, BigDecimal unitCost,
            BigDecimal plannedAmount, BigDecimal actualAmount, Instant occurredAt
    ) {
        ManufacturingCostLineEntity line = new ManufacturingCostLineEntity();
        line.setTenantId(tenantId);
        line.setLedgerId(ledgerId);
        line.setCostCategory(category);
        line.setSourceType(sourceType);
        line.setSourceId(sourceId);
        line.setDescription(description);
        line.setQuantity(qty);
        line.setUnitCost(unitCost);
        line.setPlannedAmount(plannedAmount.setScale(2, RoundingMode.HALF_UP));
        line.setActualAmount(actualAmount.setScale(2, RoundingMode.HALF_UP));
        line.setVarianceAmount(actualAmount.subtract(plannedAmount).setScale(2, RoundingMode.HALF_UP));
        line.setOccurredAt(occurredAt);
        return line;
    }

    private ManufacturingCostLedgerDto toLedgerDto(ManufacturingCostLedgerEntity e, List<ManufacturingCostLineEntity> lines) {
        return new ManufacturingCostLedgerDto(
                e.getId(),
                e.getTenantId(),
                e.getProductionOrderId(),
                e.getEstimationId(),
                e.getCurrencyCode(),
                e.getPlannedMaterialCost(),
                e.getPlannedFurnaceCost(),
                e.getPlannedLaborCost(),
                e.getPlannedReworkScrapCost(),
                e.getPlannedTotal(),
                e.getActualMaterialCost(),
                e.getActualFurnaceCost(),
                e.getActualLaborCost(),
                e.getActualReworkScrapCost(),
                e.getActualTotal(),
                e.getVarianceAmount(),
                e.getVariancePercent(),
                e.getStatus(),
                e.getNotes(),
                e.getLastCalculatedAt(),
                e.getVersion(),
                e.getCreatedAt(),
                e.getUpdatedAt(),
                lines.stream().map(this::toLineDto).toList()
        );
    }

    private ManufacturingCostLineDto toLineDto(ManufacturingCostLineEntity l) {
        return new ManufacturingCostLineDto(
                l.getId(),
                l.getLedgerId(),
                l.getCostCategory(),
                l.getSourceType(),
                l.getSourceId(),
                l.getDescription(),
                l.getQuantity(),
                l.getUnitCost(),
                l.getPlannedAmount(),
                l.getActualAmount(),
                l.getVarianceAmount(),
                l.getOccurredAt(),
                l.getCreatedAt()
        );
    }

    private BigDecimal resolveAmount(BigDecimal override, BigDecimal fallback) {
        return (override != null ? override : nz(fallback)).setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal nz(BigDecimal val) {
        return val != null ? val : BigDecimal.ZERO;
    }

    private Instant toInstant(Timestamp ts) {
        return ts != null ? ts.toInstant() : null;
    }

    private record OrderHeader(UUID id, String orderNo, UUID customerId, UUID projectId, BigDecimal areaM2, int quantity) {}
    private record OperationRunRow(String stage, Instant startAt, Instant endAt, int completedQty) {}
    private record OperationCostBreakdown(BigDecimal furnaceCost, BigDecimal laborCost) {}
    private record ReworkScrapBreakdown(BigDecimal reworkCost, BigDecimal scrapCost) {}
}
