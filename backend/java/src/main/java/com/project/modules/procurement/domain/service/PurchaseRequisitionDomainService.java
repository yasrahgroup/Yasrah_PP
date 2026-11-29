package com.project.modules.procurement.domain.service;

import com.project.modules.procurement.domain.exception.InvalidPurchaseOrderStateException;
import com.project.modules.procurement.domain.model.PurchaseRequisitionEntity;
import com.project.modules.procurement.domain.model.PurchaseRequisitionStatus;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class PurchaseRequisitionDomainService {

    public void submit(PurchaseRequisitionEntity pr) {
        if (pr.getStatus() != PurchaseRequisitionStatus.DRAFT) {
            throw new InvalidPurchaseOrderStateException("Only DRAFT requisitions can be submitted");
        }
        pr.setStatus(PurchaseRequisitionStatus.SUBMITTED);
    }

    public void approve(PurchaseRequisitionEntity pr, UUID approverId) {
        if (pr.getStatus() != PurchaseRequisitionStatus.SUBMITTED) {
            throw new InvalidPurchaseOrderStateException("Only SUBMITTED requisitions can be approved");
        }
        pr.setStatus(PurchaseRequisitionStatus.APPROVED);
        pr.setApprovedBy(approverId);
    }

    public void reject(PurchaseRequisitionEntity pr) {
        if (pr.getStatus() != PurchaseRequisitionStatus.SUBMITTED) {
            throw new InvalidPurchaseOrderStateException("Only SUBMITTED requisitions can be rejected");
        }
        pr.setStatus(PurchaseRequisitionStatus.REJECTED);
    }

    public void cancel(PurchaseRequisitionEntity pr) {
        if (pr.getStatus() == PurchaseRequisitionStatus.CONVERTED || pr.getStatus() == PurchaseRequisitionStatus.CANCELLED) {
            throw new InvalidPurchaseOrderStateException("Cannot cancel requisition in status " + pr.getStatus());
        }
        pr.setStatus(PurchaseRequisitionStatus.CANCELLED);
    }
}
