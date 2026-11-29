package com.project.modules.procurement.domain.event;

import java.math.BigDecimal;
import java.util.UUID;

public record ProcurementGoodsAcceptedEvent(
        UUID tenantId,
        UUID grnId,
        String grnNumber,
        String materialCode,
        BigDecimal acceptedQty,
        String batchNo,
        UUID actorId
) {}
