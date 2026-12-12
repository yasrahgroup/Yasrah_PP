package com.project.modules.sales.api;

import java.util.UUID;

/**
 * Synchronizes Sales Order delivery status from Dispatch & Handover lifecycle events.
 */
public interface SalesOrderDeliveryPort {
    void syncDeliveryStatus(UUID salesOrderId, UUID tenantId, String deliveryStatus);
}
