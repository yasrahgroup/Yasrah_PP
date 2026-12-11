package com.project.modules.sales.application.service;

import com.project.modules.subscriptionmanagement.api.QuotaUsageProvider;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class SalesQuotationsQuotaUsageProvider implements QuotaUsageProvider {

    private final com.project.modules.sales.infrastructure.repository.QuotationRepository repository;

    public SalesQuotationsQuotaUsageProvider(com.project.modules.sales.infrastructure.repository.QuotationRepository repository) {
        this.repository = repository;
    }

    @Override
    public String quotaCode() {
        return "SALES_QUOTATIONS";
    }

    @Override
    public long countUsage(UUID tenantId) {
        return repository.countByTenantId(tenantId);
    }
}
