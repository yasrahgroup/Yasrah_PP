package com.project.modules.procurement.domain.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record PurchaseOrderApprovedEvent(
        UUID purchaseOrderId,
        UUID tenantId,
        String poNumber,
        UUID supplierId,
        String branchCode,
        BigDecimal totalAmount,
        UUID approvedBy,
        Instant occurredAt
) {
}
