package com.project.modules.inventory.web.controller;

import com.project.modules.inventory.application.service.InventoryReconciliationService;
import com.project.modules.inventory.domain.model.StockAdjustmentRequestEntity;
import com.project.modules.inventory.domain.model.WarehouseRackEntity;
import com.project.modules.inventory.infrastructure.repository.WarehouseRackRepository;
import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.EntityManager;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/inventory")
public class InventoryExtensionController {

    private final WarehouseRackRepository rackRepo;
    private final EntityManager entityManager;
    private final InventoryReconciliationService reconciliationService;

    public InventoryExtensionController(
            WarehouseRackRepository rackRepo,
            EntityManager entityManager,
            InventoryReconciliationService reconciliationService
    ) {
        this.rackRepo = rackRepo;
        this.entityManager = entityManager;
        this.reconciliationService = reconciliationService;
    }

    public record RackCreateRequest(UUID warehouseId, @NotBlank String rackCode, String zone, BigDecimal capacityQty, String notes) {}

    public record WarehouseRackResponse(
            UUID id,
            UUID tenantId,
            UUID warehouseId,
            String rackCode,
            String zone,
            BigDecimal capacityQty,
            BigDecimal currentQty,
            String notes,
            Instant createdAt
    ) {}

    public record InventoryValuationResponse(
            long totalSkus,
            BigDecimal totalQtyOnHand,
            BigDecimal totalQtyReserved,
            BigDecimal totalValuation
    ) {}

    @GetMapping("/racks")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.READ', 'INVENTORY.STOCK_MANAGEMENT')")
    public List<WarehouseRackResponse> listRacks() {
        return rackRepo.findByTenantIdOrderByRackCodeAsc(TenantContext.currentOrDefault())
                .stream().map(InventoryExtensionController::toResponse).toList();
    }

    @PostMapping("/racks")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.WRITE', 'INVENTORY.STOCK_MANAGEMENT')")
    public WarehouseRackResponse createRack(@Valid @RequestBody RackCreateRequest req) {
        WarehouseRackEntity r = new WarehouseRackEntity();
        r.setTenantId(TenantContext.currentOrDefault());
        r.setWarehouseId(req.warehouseId());
        r.setRackCode(req.rackCode());
        r.setZone(req.zone());
        r.setCapacityQty(req.capacityQty() != null ? req.capacityQty() : BigDecimal.ZERO);
        r.setNotes(req.notes());
        return toResponse(rackRepo.save(r));
    }

    @GetMapping("/valuation")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.READ', 'INVENTORY.STOCK_MANAGEMENT')")
    public InventoryValuationResponse valuation() {
        UUID tenantId = TenantContext.currentOrDefault();
        Object[] row = (Object[]) entityManager.createNativeQuery(
                "SELECT COUNT(DISTINCT rm.id), COALESCE(SUM(s.quantity_on_hand), 0), COALESCE(SUM(s.quantity_reserved), 0), " +
                "COALESCE(SUM(s.quantity_on_hand * s.unit_cost), 0) " +
                "FROM raw_materials rm LEFT JOIN raw_material_stock s ON s.material_id = rm.id " +
                "WHERE rm.tenant_id = :tid"
        ).setParameter("tid", tenantId).getSingleResult();
        return new InventoryValuationResponse(
                ((Number) row[0]).longValue(),
                toBigDecimal(row[1]),
                toBigDecimal(row[2]),
                toBigDecimal(row[3])
        );
    }

    private static BigDecimal toBigDecimal(Object val) {
        if (val == null) return BigDecimal.ZERO;
        if (val instanceof BigDecimal bd) return bd;
        if (val instanceof Number n) return BigDecimal.valueOf(n.doubleValue());
        return new BigDecimal(val.toString());
    }

    private static WarehouseRackResponse toResponse(WarehouseRackEntity r) {
        return new WarehouseRackResponse(
                r.getId(),
                r.getTenantId(),
                r.getWarehouseId(),
                r.getRackCode(),
                r.getZone(),
                r.getCapacityQty(),
                r.getCurrentQty(),
                r.getNotes(),
                r.getCreatedAt()
        );
    }

    @GetMapping("/reconciliation")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.READ', 'INVENTORY.STOCK_MANAGEMENT')")
    public InventoryReconciliationService.LedgerReconciliationSummary reconcileLedger() {
        return reconciliationService.reconcileLedger();
    }

    @GetMapping("/adjustments/requests")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.READ', 'INVENTORY.STOCK_MANAGEMENT')")
    public List<StockAdjustmentRequestEntity> listAdjustmentRequests(@RequestParam(required = false) String status) {
        return reconciliationService.listAdjustmentRequests(status);
    }

    @PostMapping("/adjustments/requests")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.WRITE', 'INVENTORY.STOCK_MANAGEMENT')")
    public StockAdjustmentRequestEntity createAdjustmentRequest(
            @Valid @RequestBody InventoryReconciliationService.AdjustmentRequestCreate req
    ) {
        return reconciliationService.createAdjustmentRequest(req);
    }

    @PostMapping("/adjustments/requests/{id}/approve")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.STOCK_ADJUSTMENT.APPROVE', 'INVENTORY.STOCK_MANAGEMENT')")
    public StockAdjustmentRequestEntity approveAdjustmentRequest(@PathVariable UUID id, Authentication authentication) {
        return reconciliationService.approveAdjustmentRequest(id, authentication);
    }

    @PostMapping("/adjustments/requests/{id}/reject")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.STOCK_ADJUSTMENT.APPROVE', 'INVENTORY.STOCK_MANAGEMENT')")
    public StockAdjustmentRequestEntity rejectAdjustmentRequest(
            @PathVariable UUID id,
            @RequestBody(required = false) Map<String, String> body
    ) {
        return reconciliationService.rejectAdjustmentRequest(id, body != null ? body.get("reason") : null);
    }
}
