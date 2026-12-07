package com.project.modules.inventory.application.service;

import com.project.modules.inventory.application.dto.RawMaterialDtos.RawMaterialMovementCreate;
import com.project.modules.inventory.domain.model.MovementType;
import com.project.modules.inventory.infrastructure.repository.RawMaterialRepository;
import com.project.modules.procurement.domain.event.ProcurementGoodsAcceptedEvent;
import com.project.modules.tenancy.api.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
public class ProcurementInventoryEventListener {

    private static final Logger log = LoggerFactory.getLogger(ProcurementInventoryEventListener.class);
    private final RawMaterialRepository rawMaterialRepository;
    private final RawMaterialService rawMaterialService;

    public ProcurementInventoryEventListener(
            RawMaterialRepository rawMaterialRepository,
            RawMaterialService rawMaterialService
    ) {
        this.rawMaterialRepository = rawMaterialRepository;
        this.rawMaterialService = rawMaterialService;
    }

    @EventListener
    public void onGoodsAccepted(ProcurementGoodsAcceptedEvent event) {
        if (event.acceptedQty() == null || event.acceptedQty().compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }
        java.util.UUID tenantId = event.tenantId() != null ? event.tenantId() : TenantContext.currentOrDefault();
        rawMaterialRepository.findByTenantIdAndCode(tenantId, event.materialCode()).ifPresentOrElse(material -> {
            try {
                rawMaterialService.createMovement(new RawMaterialMovementCreate(
                        material.getId(),
                        null,
                        MovementType.RECEIPT.name(),
                        event.acceptedQty(),
                        material.getUnitCost(),
                        "GRN",
                        event.grnId(),
                        event.grnNumber(),
                        null,
                        "MAIN",
                        event.batchNo(),
                        "Auto-received from Procurement GRN " + event.grnNumber()
                ), event.actorId());
            } catch (Exception ex) {
                log.warn("Failed to auto-post inventory receipt for GRN {}: {}", event.grnNumber(), ex.getMessage());
            }
        }, () -> log.debug("Material code {} not found in raw_materials; skipping auto-receipt for GRN {}", event.materialCode(), event.grnNumber()));
    }
}
