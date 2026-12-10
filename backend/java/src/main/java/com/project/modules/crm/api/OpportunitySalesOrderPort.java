package com.project.modules.crm.api;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public interface OpportunitySalesOrderPort {

    CreatedSalesOrder createFromOpportunity(
            UUID customerId,
            UUID projectId,
            BigDecimal expectedValue,
            String currencyCode,
            BigDecimal taxPercent,
            LocalDate deliveryDate,
            String notes
    );

    record CreatedSalesOrder(
            UUID id,
            UUID tenantId,
            String salesOrderNo,
            UUID customerId,
            UUID projectId,
            UUID quotationId,
            String customerPoNumber,
            String status,
            String currencyCode,
            BigDecimal subtotal,
            BigDecimal discountAmount,
            BigDecimal taxPercent,
            BigDecimal taxAmount,
            BigDecimal totalAmount,
            LocalDate deliveryDate,
            Integer amendmentCount,
            UUID productionOrderId,
            String notes,
            Instant createdAt,
            Instant updatedAt
    ) {}
}
