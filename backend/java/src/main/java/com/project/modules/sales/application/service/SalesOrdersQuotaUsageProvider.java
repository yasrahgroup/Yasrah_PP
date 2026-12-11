package com.project.modules.sales.application.service;

import com.project.modules.subscriptionmanagement.api.QuotaUsageProvider;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class SalesOrdersQuotaUsageProvider implements QuotaUsageProvider {

    private final com.project.modules.sales.infrastructure.repository.SalesOrderRepository repository;

    public SalesOrdersQuotaUsageProvider(com.project.modules.sales.infrastructure.repository.SalesOrderRepository repository) {
        this.repository = repository;
    }

    @Override
    public String quotaCode() {
        return "SALES_ORDERS";
    }

    @Override
    public long countUsage(UUID tenantId) {
        return repository.countByTenantId(tenantId);
    }
}
