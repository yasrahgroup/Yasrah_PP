package com.project.modules.inventory.web.controller;

import com.project.modules.inventory.domain.model.WarehouseRackEntity;
import com.project.modules.inventory.infrastructure.repository.WarehouseRackRepository;
import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.EntityManager;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/inventory")
public class InventoryExtensionController {

    private final WarehouseRackRepository rackRepo;
    private final EntityManager entityManager;

    public InventoryExtensionController(WarehouseRackRepository rackRepo, EntityManager entityManager) {
        this.rackRepo = rackRepo;
        this.entityManager = entityManager;
    }

    public record RackCreateRequest(UUID warehouseId, @NotBlank String rackCode, String zone, BigDecimal capacityQty, String notes) {}

    @GetMapping("/racks")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.READ', 'INVENTORY.STOCK_MANAGEMENT')")
    public List<WarehouseRackEntity> listRacks() {
        return rackRepo.findByTenantIdOrderByRackCodeAsc(TenantContext.currentOrDefault());
    }

    @PostMapping("/racks")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.WRITE', 'INVENTORY.STOCK_MANAGEMENT')")
    public WarehouseRackEntity createRack(@Valid @RequestBody RackCreateRequest req) {
        WarehouseRackEntity r = new WarehouseRackEntity();
        r.setTenantId(TenantContext.currentOrDefault());
        r.setWarehouseId(req.warehouseId());
        r.setRackCode(req.rackCode());
        r.setZone(req.zone());
        r.setCapacityQty(req.capacityQty() != null ? req.capacityQty() : BigDecimal.ZERO);
        r.setNotes(req.notes());
        return rackRepo.save(r);
    }

    @GetMapping("/valuation")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.READ', 'INVENTORY.STOCK_MANAGEMENT')")
    public Map<String, Object> valuation() {
        UUID tenantId = TenantContext.currentOrDefault();
        Object[] row = (Object[]) entityManager.createNativeQuery(
                "SELECT COUNT(DISTINCT rm.id), COALESCE(SUM(s.quantity_on_hand), 0), COALESCE(SUM(s.quantity_reserved), 0), " +
                "COALESCE(SUM(s.quantity_on_hand * s.unit_cost), 0) " +
                "FROM raw_materials rm LEFT JOIN raw_material_stock s ON s.material_id = rm.id " +
                "WHERE rm.tenant_id = :tid"
        ).setParameter("tid", tenantId).getSingleResult();
        return Map.of(
                "totalSkus", ((Number) row[0]).longValue(),
                "totalQtyOnHand", row[1],
                "totalQtyReserved", row[2],
                "totalValuation", row[3]
        );
    }
}
