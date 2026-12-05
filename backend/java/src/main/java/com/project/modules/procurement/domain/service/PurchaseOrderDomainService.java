package com.project.modules.procurement.domain.service;

import com.project.modules.procurement.domain.exception.InvalidPurchaseOrderStateException;
import com.project.modules.procurement.domain.model.PurchaseOrderEntity;
import com.project.modules.procurement.domain.model.PurchaseOrderItemEntity;
import com.project.modules.procurement.domain.model.PurchaseOrderStatus;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

/**
 * Pure domain rules for purchase order lifecycle transitions and totals.
 */
@Service
public class PurchaseOrderDomainService {

    public BigDecimal calculateTotalAmount(List<PurchaseOrderItemEntity> items) {
        if (items == null || items.isEmpty()) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        return items.stream()
                .map(item -> item.getOrderedQty().multiply(item.getUnitPrice()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
    }

    public void submit(PurchaseOrderEntity po) {
        if (po.getStatus() != PurchaseOrderStatus.DRAFT) {
            throw new InvalidPurchaseOrderStateException(
                    "Only DRAFT purchase orders can be submitted (current: " + po.getStatus() + ")"
            );
        }
        if (po.getItems() == null || po.getItems().isEmpty()) {
            throw new InvalidPurchaseOrderStateException("Purchase order must contain at least one line item");
        }
        po.setStatus(PurchaseOrderStatus.SUBMITTED);
    }

    public void approve(PurchaseOrderEntity po, java.util.UUID approverId) {
        if (po.getStatus() != PurchaseOrderStatus.SUBMITTED) {
            throw new InvalidPurchaseOrderStateException(
                    "Only SUBMITTED purchase orders can be approved (current: " + po.getStatus() + ")"
            );
        }
        // Maker-checker: the user who created the purchase order cannot approve it
        if (approverId != null && approverId.equals(po.getCreatedBy())) {
            throw new InvalidPurchaseOrderStateException(
                    "Self-approval is not permitted: the purchase order creator must be different from the approver"
            );
        }
        po.setStatus(PurchaseOrderStatus.APPROVED);
        po.setApprovedBy(approverId);
    }

    public void markReceived(PurchaseOrderEntity po) {
        if (po.getStatus() != PurchaseOrderStatus.APPROVED) {
            throw new InvalidPurchaseOrderStateException(
                    "Only APPROVED purchase orders can be received (current: " + po.getStatus() + ")"
            );
        }
        for (PurchaseOrderItemEntity item : po.getItems()) {
            item.setReceivedQty(item.getOrderedQty());
        }
        po.setStatus(PurchaseOrderStatus.RECEIVED);
    }

    public void cancel(PurchaseOrderEntity po) {
        if (po.getStatus() == PurchaseOrderStatus.RECEIVED || po.getStatus() == PurchaseOrderStatus.CANCELLED) {
            throw new InvalidPurchaseOrderStateException(
                    "Cannot cancel a purchase order in status " + po.getStatus()
            );
        }
        po.setStatus(PurchaseOrderStatus.CANCELLED);
    }
}
