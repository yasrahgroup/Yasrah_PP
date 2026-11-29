package com.project.modules.procurement.domain.event;

import java.time.Instant;
import java.util.UUID;

public record PurchaseOrderReceivedEvent(
        UUID purchaseOrderId,
        UUID tenantId,
        String poNumber,
        UUID supplierId,
        String branchCode,
        Instant occurredAt
) {
}
