package com.project;

import com.project.modules.authorization.application.service.AuthorizationEvaluator;
import com.project.modules.inventory.application.dto.RawMaterialDtos.RawMaterialMovementCreate;
import com.project.modules.inventory.application.dto.RawMaterialDtos.RawMaterialStockResponse;
import com.project.modules.inventory.application.service.GlassRemnantService;
import com.project.modules.inventory.application.service.InventoryReconciliationService;
import com.project.modules.inventory.application.service.RawMaterialService;
import com.project.modules.inventory.domain.model.MovementType;
import com.project.modules.inventory.domain.model.RawMaterialEntity;
import com.project.modules.inventory.domain.model.RawMaterialMovementEntity;
import com.project.modules.inventory.domain.model.RawMaterialStockEntity;
import com.project.modules.inventory.infrastructure.repository.*;
import com.project.modules.reporting.api.SyncChangePublisher;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class InventoryProcurementPhase6Test {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
    }

    @Test
    void cuttingRunDeductionIssuesStockMovementLinkedToRun() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID materialId = UUID.randomUUID();
        UUID stockId = UUID.randomUUID();
        UUID runId = UUID.randomUUID();
        UUID actorId = UUID.randomUUID();

        RawMaterialService rawMaterialService = mock(RawMaterialService.class);
        when(rawMaterialService.getMaterialStock(materialId, null)).thenReturn(List.of(
                new RawMaterialStockResponse(
                        stockId, materialId, "MAIN", "BATCH-1",
                        new BigDecimal("20"), BigDecimal.ZERO, new BigDecimal("20"),
                        BigDecimal.ZERO, null, Instant.now(), "GL-10-CLR", "10mm Clear"
                )
        ));

        GlassRemnantService remnantService = new GlassRemnantService(
                mock(GlassRemnantRepository.class),
                mock(GlassRemnantEventRepository.class),
                mock(WarehouseRackRepository.class),
                mock(RawMaterialMovementRepository.class),
                mock(SyncChangePublisher.class),
                rawMaterialService
        );

        remnantService.deductRawMaterialForCuttingRun(
                materialId, runId, "RUN-100", new BigDecimal("3"), actorId
        );

        ArgumentCaptor<RawMaterialMovementCreate> captor = ArgumentCaptor.forClass(RawMaterialMovementCreate.class);
        verify(rawMaterialService).createMovement(captor.capture(), eq(actorId));
        RawMaterialMovementCreate req = captor.getValue();
        assertEquals("ISSUE", req.movementType());
        assertEquals(new BigDecimal("3"), req.quantity());
        assertEquals("CUTTING_RUN", req.referenceType());
        assertEquals(runId, req.referenceId());
    }

    @Test
    void reconcileLedgerDetectsMatchedAndVarianceSkus() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        UUID m1Id = UUID.randomUUID();
        RawMaterialEntity m1 = new RawMaterialEntity();
        m1.setId(m1Id);
        m1.setCode("MAT-01");
        m1.setName("Clear 10mm");

        UUID m2Id = UUID.randomUUID();
        RawMaterialEntity m2 = new RawMaterialEntity();
        m2.setId(m2Id);
        m2.setCode("MAT-02");
        m2.setName("Tinted 8mm");

        RawMaterialStockEntity s1 = new RawMaterialStockEntity();
        s1.setMaterialId(m1Id);
        s1.setQuantityOnHand(new BigDecimal("10"));

        RawMaterialStockEntity s2 = new RawMaterialStockEntity();
        s2.setMaterialId(m2Id);
        s2.setQuantityOnHand(new BigDecimal("12"));

        RawMaterialMovementEntity mv1 = new RawMaterialMovementEntity();
        mv1.setMaterialId(m1Id);
        mv1.setMovementType(MovementType.RECEIPT);
        mv1.setQuantity(new BigDecimal("10"));

        RawMaterialMovementEntity mv2 = new RawMaterialMovementEntity();
        mv2.setMaterialId(m2Id);
        mv2.setMovementType(MovementType.RECEIPT);
        mv2.setQuantity(new BigDecimal("15"));

        RawMaterialRepository matRepo = mock(RawMaterialRepository.class);
        RawMaterialStockRepository stockRepo = mock(RawMaterialStockRepository.class);
        RawMaterialMovementRepository moveRepo = mock(RawMaterialMovementRepository.class);

        when(matRepo.findAll()).thenReturn(List.of(m1, m2));
        when(stockRepo.findByMaterialId(m1Id)).thenReturn(List.of(s1));
        when(stockRepo.findByMaterialId(m2Id)).thenReturn(List.of(s2));
        when(moveRepo.findByMaterialIdOrderByCreatedAtDesc(eq(m1Id), any())).thenReturn(List.of(mv1));
        when(moveRepo.findByMaterialIdOrderByCreatedAtDesc(eq(m2Id), any())).thenReturn(List.of(mv2));

        InventoryReconciliationService reconService = new InventoryReconciliationService(
                matRepo, stockRepo, moveRepo,
                mock(StockAdjustmentRequestRepository.class),
                mock(AuthorizationEvaluator.class)
        );

        var summary = reconService.reconcileLedger();
        assertEquals(2, summary.totalSkus());
        assertEquals(1, summary.matchedSkus());
        assertEquals(1, summary.varianceSkus());
        assertTrue(summary.lines().get(0).reconciled());
        assertFalse(summary.lines().get(1).reconciled());
    }
}
