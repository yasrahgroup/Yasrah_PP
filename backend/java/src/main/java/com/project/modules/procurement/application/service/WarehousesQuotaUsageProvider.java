package com.project.modules.procurement.application.service;

import com.project.modules.subscriptionmanagement.api.QuotaUsageProvider;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class WarehousesQuotaUsageProvider implements QuotaUsageProvider {

    private final com.project.modules.procurement.infrastructure.repository.WarehouseRepository repository;

    public WarehousesQuotaUsageProvider(com.project.modules.procurement.infrastructure.repository.WarehouseRepository repository) {
        this.repository = repository;
    }

    @Override
    public String quotaCode() {
        return "INVENTORY_WAREHOUSES";
    }

    @Override
    public long countUsage(UUID tenantId) {
        return repository.countByTenantIdAndDeletedAtIsNull(tenantId);
    }
}
