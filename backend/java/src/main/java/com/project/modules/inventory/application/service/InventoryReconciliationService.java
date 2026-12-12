package com.project.modules.inventory.application.service;

import com.project.modules.authorization.application.service.AuthorizationEvaluator;
import com.project.modules.inventory.domain.model.*;
import com.project.modules.inventory.infrastructure.repository.*;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

@Service
public class InventoryReconciliationService {

    private final RawMaterialRepository materialRepository;
    private final RawMaterialStockRepository stockRepository;
    private final RawMaterialMovementRepository movementRepository;
    private final StockAdjustmentRequestRepository adjustmentRequestRepository;
    private final AuthorizationEvaluator authorizationEvaluator;

    public InventoryReconciliationService(
            RawMaterialRepository materialRepository,
            RawMaterialStockRepository stockRepository,
            RawMaterialMovementRepository movementRepository,
            StockAdjustmentRequestRepository adjustmentRequestRepository,
            AuthorizationEvaluator authorizationEvaluator
    ) {
        this.materialRepository = materialRepository;
        this.stockRepository = stockRepository;
        this.movementRepository = movementRepository;
        this.adjustmentRequestRepository = adjustmentRequestRepository;
        this.authorizationEvaluator = authorizationEvaluator;
    }

    public record AdjustmentRequestCreate(
            UUID materialId,
            String location,
            String batchNo,
            BigDecimal targetQty,
            String reason
    ) {}

    public record LedgerReconciliationLine(
            UUID materialId,
            String materialCode,
            String materialName,
            BigDecimal stockOnHand,
            BigDecimal ledgerNetQty,
            BigDecimal varianceQty,
            boolean reconciled
    ) {}

    public record LedgerReconciliationSummary(
            String reconciledAt,
            int totalSkus,
            int matchedSkus,
            int varianceSkus,
            BigDecimal totalAbsoluteVariance,
            List<LedgerReconciliationLine> lines
    ) {}

    private String actor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getName() != null ? auth.getName() : "system";
    }

    @Transactional(readOnly = true)
    public LedgerReconciliationSummary reconcileLedger() {
        List<RawMaterialEntity> materials = materialRepository.findAll().stream()
                .filter(m -> m.getDeletedAt() == null)
                .toList();

        List<LedgerReconciliationLine> lines = new ArrayList<>();
        int matched = 0;
        int variances = 0;
        BigDecimal totalAbsVariance = BigDecimal.ZERO;

        for (RawMaterialEntity mat : materials) {
            List<RawMaterialStockEntity> stockEntries = stockRepository.findByMaterialId(mat.getId());
            BigDecimal onHand = stockEntries.stream()
                    .map(RawMaterialStockEntity::getQuantityOnHand)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            List<RawMaterialMovementEntity> movements = movementRepository.findByMaterialIdOrderByCreatedAtDesc(mat.getId(), Pageable.unpaged());
            BigDecimal ledgerNet = BigDecimal.ZERO;
            for (RawMaterialMovementEntity mv : movements) {
                BigDecimal q = mv.getQuantity() != null ? mv.getQuantity() : BigDecimal.ZERO;
                switch (mv.getMovementType()) {
                    case RECEIPT, RETURN -> ledgerNet = ledgerNet.add(q);
                    case ISSUE, SCRAP -> ledgerNet = ledgerNet.subtract(q);
                    case ADJUSTMENT -> ledgerNet = ledgerNet.add(q);
                    default -> {
                        // RESERVE, RELEASE, TRANSFER do not change aggregate tenant on-hand quantity
                    }
                }
            }

            BigDecimal variance = onHand.subtract(ledgerNet);
            boolean isMatched = variance.compareTo(BigDecimal.ZERO) == 0;
            if (isMatched) matched++;
            else {
                variances++;
                totalAbsVariance = totalAbsVariance.add(variance.abs());
            }

            lines.add(new LedgerReconciliationLine(
                    mat.getId(),
                    mat.getCode(),
                    mat.getName(),
                    onHand,
                    ledgerNet,
                    variance,
                    isMatched
            ));
        }

        return new LedgerReconciliationSummary(
                Instant.now().toString(),
                materials.size(),
                matched,
                variances,
                totalAbsVariance,
                lines
        );
    }

    @Transactional(readOnly = true)
    public List<StockAdjustmentRequestEntity> listAdjustmentRequests(String status) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (status != null && !status.isBlank()) {
            return adjustmentRequestRepository.findByTenantIdAndStatusOrderByCreatedAtDesc(tenantId, status.trim().toUpperCase());
        }
        return adjustmentRequestRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
    }

    @Transactional
    public StockAdjustmentRequestEntity createAdjustmentRequest(AdjustmentRequestCreate req) {
        if (req.materialId() == null) throw new BusinessRuleException("materialId is required");
        if (req.targetQty() == null || req.targetQty().compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessRuleException("targetQty must be >= 0");
        }
        if (req.reason() == null || req.reason().isBlank()) {
            throw new BusinessRuleException("Adjustment reason is required");
        }
        materialRepository.findById(req.materialId())
                .orElseThrow(() -> new ResourceNotFoundException("Material not found"));

        String location = req.location() != null && !req.location().isBlank() ? req.location().trim() : "MAIN";
        BigDecimal currentQty = stockRepository
                .findByMaterialIdAndLocationAndBatchNo(req.materialId(), location, req.batchNo())
                .map(RawMaterialStockEntity::getQuantityOnHand)
                .orElse(BigDecimal.ZERO);

        StockAdjustmentRequestEntity entity = new StockAdjustmentRequestEntity();
        entity.setTenantId(TenantContext.currentOrDefault());
        entity.setRequestNo("ADJ-" + Long.toString(System.currentTimeMillis(), 36).toUpperCase());
        entity.setMaterialId(req.materialId());
        entity.setLocation(location);
        entity.setBatchNo(req.batchNo());
        entity.setCurrentQty(currentQty);
        entity.setTargetQty(req.targetQty());
        entity.setDeltaQty(req.targetQty().subtract(currentQty));
        entity.setReason(req.reason().trim());
        entity.setStatus("PENDING_APPROVAL");
        entity.setRequestedBy(actor());
        return adjustmentRequestRepository.saveAndFlush(entity);
    }

    @Transactional
    public StockAdjustmentRequestEntity approveAdjustmentRequest(UUID requestId, Authentication authentication) {
        UUID tenantId = TenantContext.currentOrDefault();
        StockAdjustmentRequestEntity req = adjustmentRequestRepository.findByIdAndTenantId(requestId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Stock adjustment request not found"));

        if (!"PENDING_APPROVAL".equals(req.getStatus())) {
            throw new ConflictException("Adjustment request is already " + req.getStatus());
        }

        // Strict Maker-Checker Segregation of Duties
        String actorName = authentication != null ? authentication.getName() : null;
        if (req.getRequestedBy() != null && actorName != null && req.getRequestedBy().equalsIgnoreCase(actorName)) {
            throw new AccessDeniedException("Segregation of Duties violation: requestor cannot approve their own stock adjustment");
        }
        if (!authorizationEvaluator.canApproveMakerChecker(authentication, "INVENTORY.STOCK_ADJUSTMENT.APPROVE", null)) {
            throw new AccessDeniedException("Segregation of Duties violation: requestor cannot approve their own stock adjustment");
        }

        RawMaterialStockEntity stock = stockRepository
                .findByMaterialIdAndLocationAndBatchNo(req.getMaterialId(), req.getLocation(), req.getBatchNo())
                .orElseGet(() -> {
                    RawMaterialStockEntity s = new RawMaterialStockEntity();
                    s.setMaterialId(req.getMaterialId());
                    s.setLocation(req.getLocation());
                    s.setBatchNo(req.getBatchNo());
                    s.setUnitCost(BigDecimal.ZERO);
                    return s;
                });

        BigDecimal actualDelta = req.getTargetQty().subtract(stock.getQuantityOnHand());
        stock.setQuantityOnHand(req.getTargetQty());
        stock.setQuantityAvailable(stock.getQuantityOnHand().subtract(stock.getQuantityReserved()));
        RawMaterialStockEntity savedStock = stockRepository.saveAndFlush(stock);

        // Append delta movement to stock ledger so ledger reconciles cleanly with on-hand quantity
        RawMaterialMovementEntity mv = new RawMaterialMovementEntity();
        mv.setMaterialId(req.getMaterialId());
        mv.setStockEntryId(savedStock.getId());
        mv.setMovementType(MovementType.ADJUSTMENT);
        mv.setQuantity(actualDelta);
        mv.setReferenceType("STOCK_ADJUSTMENT_REQUEST");
        mv.setReferenceId(req.getId());
        mv.setReferenceNo(req.getRequestNo());
        mv.setFromLocation(req.getLocation());
        mv.setToLocation(req.getLocation());
        mv.setNotes("Approved by " + actor() + ": " + req.getReason());
        movementRepository.saveAndFlush(mv);

        req.setStatus("APPROVED");
        req.setApprovedBy(actor());
        req.setApprovedAt(Instant.now());
        req.setDeltaQty(actualDelta);
        return adjustmentRequestRepository.saveAndFlush(req);
    }

    @Transactional
    public StockAdjustmentRequestEntity rejectAdjustmentRequest(UUID requestId, String reason) {
        UUID tenantId = TenantContext.currentOrDefault();
        StockAdjustmentRequestEntity req = adjustmentRequestRepository.findByIdAndTenantId(requestId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Stock adjustment request not found"));
        if (!"PENDING_APPROVAL".equals(req.getStatus())) {
            throw new ConflictException("Adjustment request is already " + req.getStatus());
        }
        req.setStatus("REJECTED");
        req.setApprovedBy(actor());
        req.setApprovedAt(Instant.now());
        req.setRejectionReason(reason != null && !reason.isBlank() ? reason.trim() : "Rejected during review");
        return adjustmentRequestRepository.saveAndFlush(req);
    }
}
