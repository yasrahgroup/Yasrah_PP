package com.project.modules.inventory.application.service;

import com.project.modules.inventory.application.dto.RawMaterialDtos.RawMaterialMovementCreate;
import com.project.modules.inventory.domain.model.MaterialType;
import com.project.modules.inventory.domain.model.MovementType;
import com.project.modules.inventory.domain.model.RawMaterialEntity;
import com.project.modules.inventory.domain.model.RawMaterialStockEntity;
import com.project.modules.inventory.infrastructure.repository.RawMaterialRepository;
import com.project.modules.inventory.infrastructure.repository.RawMaterialStockRepository;
import com.project.modules.qualitymanagement.api.QualityScrapRecordedEvent;
import com.project.modules.tenancy.api.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Component
public class QualityScrapInventoryEventListener {

    private static final Logger log = LoggerFactory.getLogger(QualityScrapInventoryEventListener.class);

    private final RawMaterialRepository rawMaterialRepository;
    private final RawMaterialStockRepository stockRepository;
    private final RawMaterialService rawMaterialService;

    public QualityScrapInventoryEventListener(
            RawMaterialRepository rawMaterialRepository,
            RawMaterialStockRepository stockRepository,
            RawMaterialService rawMaterialService
    ) {
        this.rawMaterialRepository = rawMaterialRepository;
        this.stockRepository = stockRepository;
        this.rawMaterialService = rawMaterialService;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onQualityScrapRecorded(QualityScrapRecordedEvent event) {
        if (event == null || event.scrapQuantitySqm() == null
                || event.scrapQuantitySqm().compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        UUID tenantId = event.tenantId() != null ? event.tenantId() : TenantContext.currentOrDefault();
        UUID previousTenant = TenantContext.getTenantId();
        TenantContext.setTenantId(tenantId);
        try {
            List<RawMaterialEntity> materials = rawMaterialRepository
                    .findByTenantIdAndActiveTrueAndDeletedAtIsNullOrderByCodeAsc(tenantId);

            RawMaterialStockEntity matchingStock = null;
            RawMaterialEntity matchingMaterial = null;
            for (RawMaterialEntity mat : materials) {
                if (mat.getMaterialType() != MaterialType.GLASS_SHEET
                        && mat.getMaterialType() != MaterialType.PROCESSED_GLASS) {
                    continue;
                }
                List<RawMaterialStockEntity> stocks = stockRepository.findByMaterialId(mat.getId());
                for (RawMaterialStockEntity stock : stocks) {
                    if (stock.getQuantityAvailable().compareTo(event.scrapQuantitySqm()) >= 0) {
                        matchingStock = stock;
                        matchingMaterial = mat;
                        break;
                    }
                }
                if (matchingStock != null) {
                    break;
                }
            }

            if (matchingMaterial == null || matchingStock == null) {
                log.info("QualityScrapRecordedEvent ncrId={} jobCardId={} qty={}sqm: no sufficient glass stock entry found; skipping auto-deduction",
                        event.ncrId(), event.jobCardId(), event.scrapQuantitySqm());
                return;
            }

            rawMaterialService.createMovement(new RawMaterialMovementCreate(
                    matchingMaterial.getId(),
                    matchingStock.getId(),
                    MovementType.SCRAP.name(),
                    event.scrapQuantitySqm(),
                    matchingMaterial.getUnitCost(),
                    "NCR_SCRAP",
                    event.ncrId(),
                    event.ncrId() != null ? "NCR-" + event.ncrId().toString().substring(0, 8) : null,
                    matchingStock.getLocation(),
                    null,
                    matchingStock.getBatchNo(),
                    "Auto-posted scrap from QC NCR " + event.ncrId()
            ), null);
        } catch (RuntimeException ex) {
            log.error("Failed to auto-post scrap inventory movement for NCR {}: {}", event.ncrId(), ex.getMessage(), ex);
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
