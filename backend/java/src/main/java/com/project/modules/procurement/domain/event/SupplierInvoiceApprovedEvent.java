package com.project.modules.procurement.domain.event;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record SupplierInvoiceApprovedEvent(
        UUID tenantId,
        UUID invoiceId,
        String invoiceNumber,
        UUID supplierId,
        BigDecimal totalAmount,
        BigDecimal taxAmount,
        LocalDate invoiceDate,
        UUID actorId
) {}
