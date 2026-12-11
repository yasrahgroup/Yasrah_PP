package com.project.modules.crm.application.service;

import com.project.modules.subscriptionmanagement.api.QuotaUsageProvider;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class CrmCustomersQuotaUsageProvider implements QuotaUsageProvider {

    private final com.project.modules.crm.infrastructure.repository.CustomerRepository repository;

    public CrmCustomersQuotaUsageProvider(com.project.modules.crm.infrastructure.repository.CustomerRepository repository) {
        this.repository = repository;
    }

    @Override
    public String quotaCode() {
        return "CRM_CUSTOMERS";
    }

    @Override
    public long countUsage(UUID tenantId) {
        return repository.countByTenantIdAndDeletedAtIsNull(tenantId);
    }
}
