package com.project.modules.inventory.application.service;

import com.project.modules.subscriptionmanagement.api.QuotaUsageProvider;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class InventorySkusQuotaUsageProvider implements QuotaUsageProvider {

    private final com.project.modules.inventory.infrastructure.repository.RawMaterialRepository repository;

    public InventorySkusQuotaUsageProvider(com.project.modules.inventory.infrastructure.repository.RawMaterialRepository repository) {
        this.repository = repository;
    }

    @Override
    public String quotaCode() {
        return "INVENTORY_SKUS";
    }

    @Override
    public long countUsage(UUID tenantId) {
        return repository.countByTenantIdAndActiveTrueAndDeletedAtIsNull(tenantId);
    }
}
