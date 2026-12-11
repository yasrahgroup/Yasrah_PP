package com.project.modules.inventory.application.service;

import com.project.modules.inventory.application.dto.RawMaterialDtos.RawMaterialMovementCreate;
import com.project.modules.inventory.domain.model.MovementType;
import com.project.modules.inventory.infrastructure.repository.RawMaterialRepository;
import com.project.modules.procurement.domain.event.ProcurementGoodsAcceptedEvent;
import com.project.modules.tenancy.api.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.math.BigDecimal;
import java.util.UUID;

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

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onGoodsAccepted(ProcurementGoodsAcceptedEvent event) {
        if (event.acceptedQty() == null || event.acceptedQty().compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }
        UUID tenantId = event.tenantId() != null ? event.tenantId() : TenantContext.currentOrDefault();
        UUID previousTenant = TenantContext.getTenantId();
        TenantContext.setTenantId(tenantId);
        try {
            rawMaterialRepository.findByTenantIdAndCode(tenantId, event.materialCode()).ifPresentOrElse(material -> {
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
            }, () -> log.debug("Material code {} not found in raw_materials; skipping auto-receipt for GRN {}",
                    event.materialCode(), event.grnNumber()));
        } catch (RuntimeException ex) {
            log.error("Failed to auto-post inventory receipt for GRN {}: {}", event.grnNumber(), ex.getMessage(), ex);
            throw ex;
        } finally {
            if (previousTenant != null) {
                TenantContext.setTenantId(previousTenant);
            } else {
                TenantContext.clear();
            }
        }
    }
}
